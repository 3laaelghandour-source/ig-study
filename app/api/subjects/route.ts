import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";

const SUBJECT_COLOR = /^#[0-9a-fA-F]{6}$/;

function canManageLibrary(user: { role: string }) {
  return user.role === "owner" || user.role === "editor";
}

function cleanName(value: unknown) {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
}

async function getSubject(id: string) {
  const rows = await db()`SELECT s.*, t.name AS term_name, t.level_id, l.name AS level_name,
      (SELECT COUNT(*)::int FROM files f WHERE f.subject_id=s.id AND f.is_deleted=FALSE) AS file_count
    FROM subjects s
    LEFT JOIN academic_terms t ON t.id=s.term_id
    LEFT JOIN study_levels l ON l.id=t.level_id
    WHERE s.id=${id} LIMIT 1`;
  return rows[0] ?? null;
}

async function subjectListing(userId: string, owner: boolean, role: "owner" | "editor" | "viewer") {
  return owner
    ? db()`SELECT s.*, t.name AS term_name, t.level_id, l.name AS level_name,
        (SELECT COUNT(*)::int FROM files f WHERE f.subject_id=s.id AND f.is_deleted=FALSE) AS file_count,
        TRUE AS can_edit, TRUE AS can_delete, TRUE AS can_upload
      FROM subjects s
      LEFT JOIN academic_terms t ON t.id=s.term_id
      LEFT JOIN study_levels l ON l.id=t.level_id
      ORDER BY l.sort_order NULLS LAST, l.name, t.sort_order NULLS LAST, t.name, s.name`
    : db()`SELECT s.*, t.name AS term_name, t.level_id, l.name AS level_name,
        (SELECT COUNT(*)::int FROM files f WHERE f.subject_id=s.id AND f.is_deleted=FALSE) AS file_count,
        (${role === "editor"} AND m.can_edit) AS can_edit,
        (${role === "editor"} AND m.can_delete) AS can_delete,
        (${role === "editor"} AND m.can_upload) AS can_upload
      FROM subjects s
      JOIN subject_memberships m ON m.subject_id=s.id
      LEFT JOIN academic_terms t ON t.id=s.term_id
      LEFT JOIN study_levels l ON l.id=t.level_id
      WHERE m.user_id=${userId} AND m.can_view=TRUE
      ORDER BY l.sort_order NULLS LAST, l.name, t.sort_order NULLS LAST, t.name, s.name`;
}

export async function GET() {
  try {
    const user = await requireUser();
    const rows = await subjectListing(user.id, user.role === "owner", user.role);
    return NextResponse.json({ subjects: rows });
  } catch (error) {
    const unauthorized = error instanceof Error && error.message === "UNAUTHORIZED";
    return NextResponse.json(
      { error: unauthorized ? "Sign in required." : "Could not load subjects." },
      { status: unauthorized ? 401 : 503 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    if (!canManageLibrary(user)) return NextResponse.json({ error: "Library management access required." }, { status: 403 });
    const body = await request.json();
    const name = cleanName(body?.name);
    const description = typeof body?.description === "string" ? body.description.trim() : "";
    const color = typeof body?.color === "string" && SUBJECT_COLOR.test(body.color) ? body.color : "#6D9EFF";
    const termId = typeof body?.termId === "string" && body.termId ? body.termId : null;
    if (!name || name.length > 80) return NextResponse.json({ error: "Subject name is required (maximum 80 characters)." }, { status: 400 });
    if (termId) {
      const term = await db()`SELECT id FROM academic_terms WHERE id=${termId} LIMIT 1`;
      if (!term.length) return NextResponse.json({ error: "Selected semester was not found." }, { status: 400 });
    }
    const created = await db().begin(async tx => {
      const rows = await tx`INSERT INTO subjects (name, description, color, term_id, created_by)
        VALUES (${name}, ${description}, ${color}, ${termId}, ${user.id}) RETURNING *`;
      await tx`
        INSERT INTO subject_memberships (subject_id, user_id, can_view, can_upload, can_edit, can_delete)
        SELECT ${rows[0].id}, id, TRUE, (role='editor' AND can_upload), (role='editor'), FALSE
        FROM users WHERE is_active=TRUE
        ON CONFLICT (subject_id, user_id) DO NOTHING
      `;
      return rows[0];
    });
    await audit(user.id, "subject_created", "subject", created.id, { name, termId });
    const subject = await getSubject(created.id);
    return NextResponse.json({ subject: subject ?? { ...created, term_id: termId } }, { status: 201 });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "23505") {
      return NextResponse.json({ error: "A subject with this name already exists in the selected semester." }, { status: 409 });
    }
    const unauthorized = error instanceof Error && error.message === "UNAUTHORIZED";
    return NextResponse.json({ error: unauthorized ? "Sign in required." : "Could not create subject." }, { status: unauthorized ? 401 : 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireUser();
    if (!canManageLibrary(user)) return NextResponse.json({ error: "Library management access required." }, { status: 403 });
    const body = await request.json();
    const id = typeof body?.id === "string" ? body.id : "";
    const name = cleanName(body?.name);
    const description = typeof body?.description === "string" ? body.description.trim() : "";
    const color = typeof body?.color === "string" && SUBJECT_COLOR.test(body.color) ? body.color : "#6D9EFF";
    const termId = typeof body?.termId === "string" && body.termId ? body.termId : null;
    if (!id || !name || name.length > 80) return NextResponse.json({ error: "A valid subject and name are required." }, { status: 400 });
    if (termId) {
      const term = await db()`SELECT id FROM academic_terms WHERE id=${termId} LIMIT 1`;
      if (!term.length) return NextResponse.json({ error: "Selected semester was not found." }, { status: 400 });
    }
    const rows = await db()`UPDATE subjects SET name=${name}, description=${description}, color=${color}, term_id=${termId}, updated_at=NOW()
      WHERE id=${id} RETURNING id`;
    if (!rows.length) return NextResponse.json({ error: "Subject not found." }, { status: 404 });
    await audit(user.id, "subject_updated", "subject", id, { name, termId });
    const subject = await getSubject(id);
    return NextResponse.json({ subject });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "23505") {
      return NextResponse.json({ error: "A subject with this name already exists in the selected semester." }, { status: 409 });
    }
    const unauthorized = error instanceof Error && error.message === "UNAUTHORIZED";
    return NextResponse.json({ error: unauthorized ? "Sign in required." : "Could not update subject." }, { status: unauthorized ? 401 : 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await requireUser();
    if (!canManageLibrary(user)) return NextResponse.json({ error: "Library management access required." }, { status: 403 });
    const body = await request.json();
    const id = typeof body?.id === "string" ? body.id : "";
    if (!id) return NextResponse.json({ error: "Subject id is required." }, { status: 400 });
    const [files, notes] = await Promise.all([
      db()`SELECT COUNT(*)::int AS count FROM files WHERE subject_id=${id}`,
      db()`SELECT COUNT(*)::int AS count FROM notes WHERE subject_id=${id}`
    ]);
    if (Number(files[0]?.count ?? 0) > 0 || Number(notes[0]?.count ?? 0) > 0) {
      return NextResponse.json({ error: "This subject still contains files or notes. Move them before removing the subject." }, { status: 409 });
    }
    const rows = await db()`DELETE FROM subjects WHERE id=${id} RETURNING id, name`;
    if (!rows.length) return NextResponse.json({ error: "Subject not found." }, { status: 404 });
    await audit(user.id, "subject_deleted", "subject", id, { name: rows[0].name });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const unauthorized = error instanceof Error && error.message === "UNAUTHORIZED";
    return NextResponse.json({ error: unauthorized ? "Sign in required." : "Could not remove subject." }, { status: unauthorized ? 401 : 500 });
  }
}
