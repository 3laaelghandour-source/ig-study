import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";

function canManageLibrary(user: { role: string }) {
  return user.role === "owner" || user.role === "editor";
}

function cleanName(value: unknown) {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
}

function responseError(error: unknown, fallback: string) {
  if (error && typeof error === "object" && "code" in error && error.code === "23505") {
    return NextResponse.json({ error: "An item with this name already exists." }, { status: 409 });
  }
  const unauthorized = error instanceof Error && error.message === "UNAUTHORIZED";
  return NextResponse.json(
    { error: unauthorized ? "Sign in required." : fallback },
    { status: unauthorized ? 401 : 500 }
  );
}

export async function GET() {
  try {
    const user = await requireUser();
    const [levels, terms] = await Promise.all([
      db()`SELECT l.*,
          (SELECT COUNT(*)::int FROM academic_terms t WHERE t.level_id=l.id) AS term_count
        FROM study_levels l
        ORDER BY l.sort_order, l.name`,
      db()`SELECT t.*, l.name AS level_name,
          (SELECT COUNT(*)::int FROM subjects s WHERE s.term_id=t.id) AS subject_count
        FROM academic_terms t
        JOIN study_levels l ON l.id=t.level_id
        ORDER BY l.sort_order, t.sort_order, t.name`
    ]);
    return NextResponse.json({ levels, terms, role: user.role });
  } catch (error) {
    return responseError(error, "Could not load the library structure.");
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    if (!canManageLibrary(user)) return NextResponse.json({ error: "Library management access required." }, { status: 403 });
    const body = await request.json();
    const type = body?.type;
    const name = cleanName(body?.name);
    if (!["level", "term"].includes(type)) return NextResponse.json({ error: "Choose a level or semester." }, { status: 400 });
    if (!name || name.length > 80) return NextResponse.json({ error: "Name is required (maximum 80 characters)." }, { status: 400 });

    if (type === "level") {
      const rows = await db()`INSERT INTO study_levels (name, sort_order, created_by)
        VALUES (${name}, (SELECT COALESCE(MAX(sort_order), -1) + 1 FROM study_levels), ${user.id})
        RETURNING *`;
      await audit(user.id, "study_level_created", "study_level", rows[0].id, { name });
      return NextResponse.json({ level: rows[0] }, { status: 201 });
    }

    const levelId = typeof body?.levelId === "string" ? body.levelId : "";
    if (!levelId) return NextResponse.json({ error: "Select a study level first." }, { status: 400 });
    const level = await db()`SELECT id FROM study_levels WHERE id=${levelId} LIMIT 1`;
    if (!level.length) return NextResponse.json({ error: "Selected level was not found." }, { status: 404 });
    const rows = await db()`INSERT INTO academic_terms (level_id, name, sort_order, created_by)
      VALUES (${levelId}, ${name}, (SELECT COALESCE(MAX(sort_order), -1) + 1 FROM academic_terms WHERE level_id=${levelId}), ${user.id})
      RETURNING *`;
    await audit(user.id, "academic_term_created", "academic_term", rows[0].id, { name, levelId });
    return NextResponse.json({ term: rows[0] }, { status: 201 });
  } catch (error) {
    return responseError(error, "Could not create this library item.");
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireUser();
    if (!canManageLibrary(user)) return NextResponse.json({ error: "Library management access required." }, { status: 403 });
    const body = await request.json();
    const type = body?.type;
    const id = typeof body?.id === "string" ? body.id : "";
    const name = cleanName(body?.name);
    if (!["level", "term"].includes(type) || !id || !name || name.length > 80) {
      return NextResponse.json({ error: "A valid item and name are required." }, { status: 400 });
    }
    if (type === "level") {
      const rows = await db()`UPDATE study_levels SET name=${name}, updated_at=NOW() WHERE id=${id} RETURNING *`;
      if (!rows.length) return NextResponse.json({ error: "Level not found." }, { status: 404 });
      await audit(user.id, "study_level_updated", "study_level", id, { name });
      return NextResponse.json({ level: rows[0] });
    }
    const rows = await db()`UPDATE academic_terms SET name=${name}, updated_at=NOW() WHERE id=${id} RETURNING *`;
    if (!rows.length) return NextResponse.json({ error: "Semester not found." }, { status: 404 });
    await audit(user.id, "academic_term_updated", "academic_term", id, { name });
    return NextResponse.json({ term: rows[0] });
  } catch (error) {
    return responseError(error, "Could not update this library item.");
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await requireUser();
    if (!canManageLibrary(user)) return NextResponse.json({ error: "Library management access required." }, { status: 403 });
    const body = await request.json();
    const type = body?.type;
    const id = typeof body?.id === "string" ? body.id : "";
    if (!["level", "term"].includes(type) || !id) {
      return NextResponse.json({ error: "A valid item is required." }, { status: 400 });
    }

    if (type === "level") {
      const used = await db()`SELECT COUNT(*)::int AS count FROM academic_terms WHERE level_id=${id}`;
      if (Number(used[0]?.count ?? 0) > 0) {
        return NextResponse.json({ error: "Move or remove this level's semesters before deleting it." }, { status: 409 });
      }
      const rows = await db()`DELETE FROM study_levels WHERE id=${id} RETURNING id`;
      if (!rows.length) return NextResponse.json({ error: "Level not found." }, { status: 404 });
      await audit(user.id, "study_level_deleted", "study_level", id);
      return NextResponse.json({ ok: true });
    }

    const used = await db()`SELECT COUNT(*)::int AS count FROM subjects WHERE term_id=${id}`;
    if (Number(used[0]?.count ?? 0) > 0) {
      return NextResponse.json({ error: "Move this semester's subjects before deleting it." }, { status: 409 });
    }
    const rows = await db()`DELETE FROM academic_terms WHERE id=${id} RETURNING id`;
    if (!rows.length) return NextResponse.json({ error: "Semester not found." }, { status: 404 });
    await audit(user.id, "academic_term_deleted", "academic_term", id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return responseError(error, "Could not delete this library item.");
  }
}
