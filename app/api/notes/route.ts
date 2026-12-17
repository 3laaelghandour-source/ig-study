import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { hasSubjectAccess } from "@/lib/permissions";
import { audit } from "@/lib/audit";

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const subjectId = new URL(request.url).searchParams.get("subjectId");
    if (!subjectId) return NextResponse.json({ error: "subjectId is required." }, { status: 400 });
    if (!(await hasSubjectAccess(user, subjectId, "view"))) return NextResponse.json({ error: "Access denied." }, { status: 403 });
    const rows = await db()`SELECT n.*, u.name AS author_name FROM notes n LEFT JOIN users u ON u.id=n.created_by WHERE n.subject_id=${subjectId} ORDER BY n.is_pinned DESC, n.updated_at DESC`;
    return NextResponse.json({ notes: rows });
  } catch {
    return NextResponse.json({ error: "Could not load notes." }, { status: 401 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json();
    const subjectId = String(body?.subjectId ?? "");
    const title = typeof body?.title === "string" ? body.title.trim() : "";
    const content = typeof body?.body === "string" ? body.body : "";
    if (!subjectId || !title || title.length > 180 || content.length > 100000) return NextResponse.json({ error: "A title and valid note content are required." }, { status: 400 });
    if (!(await hasSubjectAccess(user, subjectId, "edit"))) return NextResponse.json({ error: "You do not have permission to create notes here." }, { status: 403 });
    const rows = await db()`INSERT INTO notes (subject_id, created_by, title, body) VALUES (${subjectId}, ${user.id}, ${title}, ${content}) RETURNING *`;
    await audit(user.id, "note_created", "note", rows[0].id);
    return NextResponse.json({ note: rows[0] }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Could not save note." }, { status: 401 });
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json();
    const noteId = String(body?.id ?? "");
    const title = typeof body?.title === "string" ? body.title.trim() : "";
    const content = typeof body?.body === "string" ? body.body : "";
    const found = await db()`SELECT id, subject_id, created_by FROM notes WHERE id=${noteId} LIMIT 1`;
    if (!found.length) return NextResponse.json({ error: "Note not found." }, { status: 404 });
    if (user.role !== "owner" && found[0].created_by !== user.id && !(await hasSubjectAccess(user, found[0].subject_id, "edit"))) return NextResponse.json({ error: "Access denied." }, { status: 403 });
    if (!title || title.length > 180 || content.length > 100000) return NextResponse.json({ error: "Invalid note content." }, { status: 400 });
    const rows = await db()`UPDATE notes SET title=${title}, body=${content}, updated_at=NOW() WHERE id=${noteId} RETURNING *`;
    await audit(user.id, "note_updated", "note", noteId);
    return NextResponse.json({ note: rows[0] });
  } catch {
    return NextResponse.json({ error: "Could not update note." }, { status: 500 });
  }
}
