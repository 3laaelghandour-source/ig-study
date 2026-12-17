import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { hasSubjectAccess } from "@/lib/permissions";
import { audit } from "@/lib/audit";

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const subjectId = new URL(request.url).searchParams.get("subjectId");
    const folderPathCte = `WITH RECURSIVE folder_paths AS (
      SELECT id, subject_id, parent_id, name::text AS path
      FROM folders
      WHERE parent_id IS NULL
      UNION ALL
      SELECT child.id, child.subject_id, child.parent_id, parent.path || ' / ' || child.name
      FROM folders child
      JOIN folder_paths parent ON parent.id = child.parent_id
    ) `;

    let rows;
    if (subjectId) {
      rows = await hasSubjectAccess(user, subjectId, "view")
        ? await db()`WITH RECURSIVE folder_paths AS (
            SELECT id, subject_id, parent_id, name::text AS path FROM folders WHERE parent_id IS NULL
            UNION ALL
            SELECT child.id, child.subject_id, child.parent_id, parent.path || ' / ' || child.name
            FROM folders child JOIN folder_paths parent ON parent.id=child.parent_id
          )
          SELECT f.*, s.name AS subject_name, fo.name AS folder_name, fp.path AS folder_path, s.term_id,
            t.name AS term_name, t.level_id, l.name AS level_name, u.name AS uploader_name
          FROM files f JOIN subjects s ON s.id=f.subject_id
          LEFT JOIN folders fo ON fo.id=f.folder_id
          LEFT JOIN folder_paths fp ON fp.id=f.folder_id
          LEFT JOIN academic_terms t ON t.id=s.term_id
          LEFT JOIN study_levels l ON l.id=t.level_id
          LEFT JOIN users u ON u.id=f.uploaded_by
          WHERE f.subject_id=${subjectId} AND f.is_deleted=FALSE
          ORDER BY f.created_at DESC LIMIT 500`
        : [];
    } else if (user.role === "owner") {
      rows = await db()`WITH RECURSIVE folder_paths AS (
          SELECT id, subject_id, parent_id, name::text AS path FROM folders WHERE parent_id IS NULL
          UNION ALL
          SELECT child.id, child.subject_id, child.parent_id, parent.path || ' / ' || child.name
          FROM folders child JOIN folder_paths parent ON parent.id=child.parent_id
        )
        SELECT f.*, s.name AS subject_name, fo.name AS folder_name, fp.path AS folder_path, s.term_id,
          t.name AS term_name, t.level_id, l.name AS level_name, u.name AS uploader_name
        FROM files f JOIN subjects s ON s.id=f.subject_id
        LEFT JOIN folders fo ON fo.id=f.folder_id
        LEFT JOIN folder_paths fp ON fp.id=f.folder_id
        LEFT JOIN academic_terms t ON t.id=s.term_id
        LEFT JOIN study_levels l ON l.id=t.level_id
        LEFT JOIN users u ON u.id=f.uploaded_by
        WHERE f.is_deleted=FALSE ORDER BY f.created_at DESC LIMIT 500`;
    } else {
      rows = await db()`WITH RECURSIVE folder_paths AS (
          SELECT id, subject_id, parent_id, name::text AS path FROM folders WHERE parent_id IS NULL
          UNION ALL
          SELECT child.id, child.subject_id, child.parent_id, parent.path || ' / ' || child.name
          FROM folders child JOIN folder_paths parent ON parent.id=child.parent_id
        )
        SELECT f.*, s.name AS subject_name, fo.name AS folder_name, fp.path AS folder_path, s.term_id,
          t.name AS term_name, t.level_id, l.name AS level_name, u.name AS uploader_name
        FROM files f JOIN subjects s ON s.id=f.subject_id
        JOIN subject_memberships m ON m.subject_id=f.subject_id
        LEFT JOIN folders fo ON fo.id=f.folder_id
        LEFT JOIN folder_paths fp ON fp.id=f.folder_id
        LEFT JOIN academic_terms t ON t.id=s.term_id
        LEFT JOIN study_levels l ON l.id=t.level_id
        LEFT JOIN users u ON u.id=f.uploaded_by
        WHERE m.user_id=${user.id} AND m.can_view=TRUE AND f.is_deleted=FALSE
        ORDER BY f.created_at DESC LIMIT 500`;
    }
    return NextResponse.json({ files: rows });
  } catch {
    return NextResponse.json({ error: "Could not load files." }, { status: 401 });
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json();
    const id = typeof body?.id === "string" ? body.id : "";
    const subjectId = typeof body?.subjectId === "string" ? body.subjectId : "";
    const folderId = typeof body?.folderId === "string" && body.folderId ? body.folderId : null;
    if (!id || !subjectId) return NextResponse.json({ error: "File and subject are required." }, { status: 400 });
    if (!(await hasSubjectAccess(user, subjectId, "edit"))) return NextResponse.json({ error: "You cannot organize files in this subject." }, { status: 403 });
    const found = await db()`SELECT id, subject_id FROM files WHERE id=${id} AND is_deleted=FALSE LIMIT 1`;
    if (!found.length || found[0].subject_id !== subjectId) return NextResponse.json({ error: "File not found in this subject." }, { status: 404 });
    if (folderId) {
      const folder = await db()`SELECT id FROM folders WHERE id=${folderId} AND subject_id=${subjectId} LIMIT 1`;
      if (!folder.length) return NextResponse.json({ error: "Choose a folder inside this subject." }, { status: 400 });
    }
    const rows = await db()`UPDATE files SET folder_id=${folderId} WHERE id=${id} RETURNING id, folder_id`;
    await audit(user.id, "file_moved", "file", id, { folderId });
    return NextResponse.json({ file: rows[0] });
  } catch (error) {
    const unauthorized = error instanceof Error && error.message === "UNAUTHORIZED";
    return NextResponse.json({ error: "Could not move file." }, { status: unauthorized ? 401 : 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await requireUser();
    const { id } = await request.json();
    const found = await db()`SELECT id, subject_id FROM files WHERE id=${String(id)} AND is_deleted=FALSE LIMIT 1`;
    if (!found.length) return NextResponse.json({ error: "File not found." }, { status: 404 });
    if (!(await hasSubjectAccess(user, found[0].subject_id, "delete"))) return NextResponse.json({ error: "You cannot delete this file." }, { status: 403 });
    await db()`UPDATE files SET is_deleted=TRUE, deleted_at=NOW() WHERE id=${found[0].id}`;
    await audit(user.id, "file_trashed", "file", found[0].id);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Could not move file to trash." }, { status: 500 });
  }
}
