import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { hasSubjectAccess } from "@/lib/permissions";
import { audit } from "@/lib/audit";

function cleanName(value: unknown) {
  return typeof value === "string" ? value.trim().replace(/\\s+/g, " ") : "";
}

async function folderExists(subjectId: string, folderId: string) {
  const rows = await db()`SELECT id FROM folders WHERE id=${folderId} AND subject_id=${subjectId} LIMIT 1`;
  return rows.length > 0;
}

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const { searchParams } = new URL(request.url);
    const subjectId = searchParams.get("subjectId") || "";
    if (!subjectId) return NextResponse.json({ error: "Subject is required." }, { status: 400 });
    if (!(await hasSubjectAccess(user, subjectId, "view"))) return NextResponse.json({ error: "Access denied." }, { status: 403 });
    const rows = await db()`
      SELECT f.*,
        (SELECT COUNT(*)::int FROM folders child WHERE child.parent_id=f.id) AS child_count,
        (SELECT COUNT(*)::int FROM files item WHERE item.folder_id=f.id AND item.is_deleted=FALSE) AS file_count
      FROM folders f
      WHERE f.subject_id=${subjectId}
      ORDER BY LOWER(f.name), f.created_at
    `;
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
    const subjectId = typeof body?.subjectId === "string" ? body.subjectId : "";
    const name = cleanName(body?.name);
    const parentId = typeof body?.parentId === "string" && body.parentId ? body.parentId : null;
    if (!subjectId || !name || name.length > 100) return NextResponse.json({ error: "Subject and folder name are required (maximum 100 characters)." }, { status: 400 });
    if (!(await hasSubjectAccess(user, subjectId, "edit"))) return NextResponse.json({ error: "You do not have permission to create folders here." }, { status: 403 });
    if (parentId && !(await folderExists(subjectId, parentId))) return NextResponse.json({ error: "Invalid parent folder." }, { status: 400 });
    const duplicate = await db()`
      SELECT id FROM folders
      WHERE subject_id=${subjectId}
        AND parent_id IS NOT DISTINCT FROM ${parentId}::uuid
        AND LOWER(name)=LOWER(${name})
      LIMIT 1
    `;
    if (duplicate.length) return NextResponse.json({ error: "A folder with this name already exists here." }, { status: 409 });
    const rows = await db()`
      INSERT INTO folders (subject_id, parent_id, name, created_by)
      VALUES (${subjectId}, ${parentId}, ${name}, ${user.id})
      RETURNING *
    `;
    await audit(user.id, "folder_created", "folder", rows[0].id, { name, subjectId, parentId });
    return NextResponse.json({ folder: rows[0] }, { status: 201 });
  } catch (error) {
    const unauthorized = error instanceof Error && error.message === "UNAUTHORIZED";
    return NextResponse.json({ error: "Could not create folder." }, { status: unauthorized ? 401 : 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json();
    const subjectId = typeof body?.subjectId === "string" ? body.subjectId : "";
    const folderId = typeof body?.id === "string" ? body.id : "";
    const name = cleanName(body?.name);
    if (!subjectId || !folderId || !name || name.length > 100) return NextResponse.json({ error: "Folder and a valid name are required." }, { status: 400 });
    if (!(await hasSubjectAccess(user, subjectId, "edit"))) return NextResponse.json({ error: "You do not have permission to edit folders here." }, { status: 403 });
    if (!(await folderExists(subjectId, folderId))) return NextResponse.json({ error: "Folder not found." }, { status: 404 });
    const duplicate = await db()`
      SELECT id FROM folders
      WHERE subject_id=${subjectId} AND id<>${folderId}
        AND parent_id IS NOT DISTINCT FROM (SELECT parent_id FROM folders WHERE id=${folderId})
        AND LOWER(name)=LOWER(${name})
      LIMIT 1
    `;
    if (duplicate.length) return NextResponse.json({ error: "A folder with this name already exists here." }, { status: 409 });
    const rows = await db()`UPDATE folders SET name=${name} WHERE id=${folderId} AND subject_id=${subjectId} RETURNING *`;
    await audit(user.id, "folder_renamed", "folder", folderId, { name });
    return NextResponse.json({ folder: rows[0] });
  } catch (error) {
    const unauthorized = error instanceof Error && error.message === "UNAUTHORIZED";
    return NextResponse.json({ error: "Could not rename folder." }, { status: unauthorized ? 401 : 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json();
    const subjectId = typeof body?.subjectId === "string" ? body.subjectId : "";
    const folderId = typeof body?.id === "string" ? body.id : "";
    if (!subjectId || !folderId) return NextResponse.json({ error: "Folder is required." }, { status: 400 });
    if (!(await hasSubjectAccess(user, subjectId, "edit"))) return NextResponse.json({ error: "You do not have permission to delete folders here." }, { status: 403 });
    if (!(await folderExists(subjectId, folderId))) return NextResponse.json({ error: "Folder not found." }, { status: 404 });
    const [children, files, notes] = await Promise.all([
      db()`SELECT COUNT(*)::int AS count FROM folders WHERE parent_id=${folderId}`,
      db()`SELECT COUNT(*)::int AS count FROM files WHERE folder_id=${folderId}`,
      db()`SELECT COUNT(*)::int AS count FROM notes WHERE folder_id=${folderId}`
    ]);
    if (Number(children[0]?.count || 0) + Number(files[0]?.count || 0) + Number(notes[0]?.count || 0) > 0) {
      return NextResponse.json({ error: "This folder is not empty. Move its contents before deleting it." }, { status: 409 });
    }
    await db()`DELETE FROM folders WHERE id=${folderId} AND subject_id=${subjectId}`;
    await audit(user.id, "folder_deleted", "folder", folderId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const unauthorized = error instanceof Error && error.message === "UNAUTHORIZED";
    return NextResponse.json({ error: "Could not delete folder." }, { status: unauthorized ? 401 : 500 });
  }
}
