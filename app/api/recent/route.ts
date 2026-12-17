import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET() {
  try {
    const user = await requireUser();
    const rows = await db()`
      WITH RECURSIVE folder_paths AS (
        SELECT id, subject_id, parent_id, name::text AS path FROM folders WHERE parent_id IS NULL
        UNION ALL
        SELECT child.id, child.subject_id, child.parent_id, parent.path || ' / ' || child.name
        FROM folders child JOIN folder_paths parent ON parent.id=child.parent_id
      )
      SELECT f.*, s.name AS subject_name, s.term_id, t.name AS term_name, t.level_id, l.name AS level_name,
        fo.name AS folder_name, fp.path AS folder_path, v.last_opened_at,
        EXISTS (SELECT 1 FROM favorites fav WHERE fav.user_id=${user.id} AND fav.item_type='file' AND fav.item_id=f.id) AS is_favorite,
        CASE WHEN f.sha256 IS NOT NULL THEN
          (SELECT COUNT(*)::int FROM files dup WHERE dup.sha256=f.sha256 AND dup.is_deleted=FALSE AND dup.subject_id=f.subject_id)
        ELSE 0 END AS duplicate_count,
        (${user.role === "owner"} OR (${user.role === "editor"} AND EXISTS (SELECT 1 FROM subject_memberships permission WHERE permission.subject_id=f.subject_id AND permission.user_id=${user.id} AND permission.can_edit=TRUE))) AS can_edit,
        (${user.role === "owner"} OR (${user.role === "editor"} AND EXISTS (SELECT 1 FROM subject_memberships permission WHERE permission.subject_id=f.subject_id AND permission.user_id=${user.id} AND permission.can_delete=TRUE))) AS can_delete,
        (${user.role === "owner"} OR (${user.role === "editor"} AND EXISTS (SELECT 1 FROM subject_memberships permission WHERE permission.subject_id=f.subject_id AND permission.user_id=${user.id} AND permission.can_upload=TRUE))) AS can_upload
      FROM file_views v
      JOIN files f ON f.id=v.file_id
      JOIN subjects s ON s.id=f.subject_id
      LEFT JOIN folders fo ON fo.id=f.folder_id
      LEFT JOIN folder_paths fp ON fp.id=f.folder_id
      LEFT JOIN academic_terms t ON t.id=s.term_id
      LEFT JOIN study_levels l ON l.id=t.level_id
      WHERE v.user_id=${user.id} AND f.is_deleted=FALSE
        AND (${user.role === "owner"} OR EXISTS (
          SELECT 1 FROM subject_memberships m WHERE m.subject_id=f.subject_id AND m.user_id=${user.id} AND m.can_view=TRUE
        ))
      ORDER BY v.last_opened_at DESC LIMIT 50
    `;
    return NextResponse.json({ files: rows });
  } catch (error) {
    const unauthorized = error instanceof Error && error.message === "UNAUTHORIZED";
    return NextResponse.json({ error: "Could not load recent files." }, { status: unauthorized ? 401 : 500 });
  }
}
