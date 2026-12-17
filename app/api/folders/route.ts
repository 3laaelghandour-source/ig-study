import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { hasSubjectAccess } from "@/lib/permissions";
import { audit } from "@/lib/audit";

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const { searchParams } = new URL(request.url);
    const subjectId = searchParams.get("subjectId");
    if (!subjectId) return NextResponse.json({ error: "subjectId is required." }, { status: 400 });
    if (!(await hasSubjectAccess(user, subjectId, "view"))) return NextResponse.json({ error: "Access denied." }, { status: 403 });
    const rows = await db()`SELECT * FROM folders WHERE subject_id=${subjectId} ORDER BY name`;
    return NextResponse.json({ folders: rows });
  } catch (error) {
    const unauthorized = error instanceof Error && error.message === "UNAUTHORIZED";
    return NextResponse.json({ error: "Could not load folders." }, { status: unauthorized ? 401 : 500 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json();
    const subjectId = String(body?.subjectId ?? "");
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const parentId = body?.parentId ? String(body.parentId) : null;
    if (!subjectId || !name || name.length > 100) return NextResponse.json({ error: "Subject and folder name are required." }, { status: 400 });
    if (!(await hasSubjectAccess(user, subjectId, "edit"))) return NextResponse.json({ error: "You do not have permission to create folders here." }, { status: 403 });
    if (parentId) {
      const parent = await db()`SELECT id FROM folders WHERE id=${parentId} AND subject_id=${subjectId} LIMIT 1`;
      if (!parent.length) return NextResponse.json({ error: "Invalid parent folder." }, { status: 400 });
    }
    const rows = await db()`INSERT INTO folders (subject_id, parent_id, name, created_by) VALUES (${subjectId}, ${parentId}, ${name}, ${user.id}) RETURNING *`;
    await audit(user.id, "folder_created", "folder", rows[0].id, { name });
    return NextResponse.json({ folder: rows[0] }, { status: 201 });
  } catch (error) {
    const unauthorized = error instanceof Error && error.message === "UNAUTHORIZED";
    return NextResponse.json({ error: "Could not create folder." }, { status: unauthorized ? 401 : 500 });
  }
}
