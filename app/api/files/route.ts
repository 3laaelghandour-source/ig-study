import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { hasSubjectAccess } from "@/lib/permissions";
import { audit } from "@/lib/audit";

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const subjectId = new URL(request.url).searchParams.get("subjectId");
    let rows;
    if (subjectId) {
      rows = await hasSubjectAccess(user, subjectId, "view")
        ? await db()`WITH RECURSIVE folder_paths AS (
            SELECT id, subject_id, parent_id, name::text AS path FROM folders WHERE parent_id IS NULL
            UNION ALL
            SELECT child.id, child.subject_id, child.parent_id, parent.path || ' / ' || child.name
            FROM folders child JOIN folder_paths parent ON parent.id=child.parent_id
          )
          SELECT f.*, s.name AS subject_name, fo.name AS folder_name, fp.path AS folder_path,
            EXISTS (SELECT 1 FROM favorites fav WHERE fav.user_id=${user.id} AND fav.item_type='file' AND fav.item_id=f.id) AS is_favorite,
            CASE WHEN f.sha256 IS NOT NULL THEN (SELECT COUNT(*)::int FROM files dup WHERE dup.sha256=f.sha256 AND dup.is_deleted=FALSE AND dup.subject_id=f.subject_id) ELSE 0 END AS duplicate_count,
            (${user.role === "owner"} OR (${user.role === "editor"} AND EXISTS (SELECT 1 FROM subject_memberships permission WHERE permission.subject_id=f.subject_id AND permission.user_id=${user.id} AND permission.can_edit=TRUE))) AS can_edit,
            (${user.role === "owner"} OR (${user.role === "editor"} AND EXISTS (SELECT 1 FROM subject_memberships permission WHERE permission.subject_id=f.subject_id AND permission.user_id=${user.id} AND permission.can_delete=TRUE))) AS can_delete,
            (${user.role === "owner"} OR (${user.role === "editor"} AND EXISTS (SELECT 1 FROM subject_memberships permission WHERE permission.subject_id=f.subject_id AND permission.user_id=${user.id} AND permission.can_upload=TRUE))) AS can_upload,
            s.term_id,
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
        SELECT f.*, s.name AS subject_name, fo.name AS folder_name, fp.path AS folder_path,
            EXISTS (SELECT 1 FROM favorites fav WHERE fav.user_id=${user.id} AND fav.item_type='file' AND fav.item_id=f.id) AS is_favorite,
            CASE WHEN f.sha256 IS NOT NULL THEN (SELECT COUNT(*)::int FROM files dup WHERE dup.sha256=f.sha256 AND dup.is_deleted=FALSE AND dup.subject_id=f.subject_id) ELSE 0 END AS duplicate_count,
            TRUE AS can_edit, TRUE AS can_delete, TRUE AS can_upload,
            s.term_id,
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
        SELECT f.*, s.name AS subject_name, fo.name AS folder_name, fp.path AS folder_path,
            EXISTS (SELECT 1 FROM favorites fav WHERE fav.user_id=${user.id} AND fav.item_type='file' AND fav.item_id=f.id) AS is_favorite,
            CASE WHEN f.sha256 IS NOT NULL THEN (SELECT COUNT(*)::int FROM files dup WHERE dup.sha256=f.sha256 AND dup.is_deleted=FALSE AND dup.subject_id=f.subject_id) ELSE 0 END AS duplicate_count,
            (${user.role === "editor"} AND m.can_edit) AS can_edit,
            (${user.role === "editor"} AND m.can_delete) AS can_delete,
            (${user.role === "editor"} AND m.can_upload) AS can_upload,
            s.term_id,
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
    const subjectId = typeof body?.subjectId === "string" ? body.subjectId : "";
    const idCandidates: unknown[] = Array.isArray(body?.fileIds) ? body.fileIds : [body?.id];
    const rawIds: string[] = idCandidates.filter((value): value is string => typeof value === "string");
    const ids: string[] = [...new Set<string>(rawIds)].slice(0, 100);
    const hasFolderChange = Object.prototype.hasOwnProperty.call(body || {}, "folderId");
    const folderId = typeof body?.folderId === "string" && body.folderId ? body.folderId : null;
    const academicType = typeof body?.academicType === "string" ? body.academicType : null;
    const hasDescriptionChange = Object.prototype.hasOwnProperty.call(body || {}, "description");
    const hasTagsChange = Object.prototype.hasOwnProperty.call(body || {}, "tags");
    const description = typeof body?.description === "string" ? body.description.trim().slice(0, 3000) : "";
    const tagCandidates: unknown[] = Array.isArray(body?.tags) ? body.tags : [];
    const tags: string[] = [...new Set<string>(tagCandidates
      .filter((tag): tag is string => typeof tag === "string")
      .map(tag => tag.trim().slice(0, 40))
      .filter(Boolean))].slice(0, 20);
    const validAcademicTypes = ["lecture", "summary", "section", "exam", "assignment", "reference", "other"];

    if (!subjectId || !ids.length) return NextResponse.json({ error: "File and subject are required." }, { status: 400 });
    if (rawIds.length > 100) return NextResponse.json({ error: "Organize up to 100 files at a time." }, { status: 400 });
    if (!hasFolderChange && !academicType && !hasDescriptionChange && !hasTagsChange) return NextResponse.json({ error: "Choose an organization change." }, { status: 400 });
    if ((hasDescriptionChange || hasTagsChange) && ids.length !== 1) return NextResponse.json({ error: "Edit details for one file at a time." }, { status: 400 });
    if (academicType && !validAcademicTypes.includes(academicType)) return NextResponse.json({ error: "Choose a valid study content type." }, { status: 400 });
    if (!(await hasSubjectAccess(user, subjectId, "edit"))) return NextResponse.json({ error: "You cannot organize files in this subject." }, { status: 403 });

    const idArray = db().array(ids);
    const found = await db()`SELECT id FROM files WHERE id=ANY(${idArray}::uuid[]) AND subject_id=${subjectId} AND is_deleted=FALSE`;
    if (found.length !== ids.length) return NextResponse.json({ error: "One or more files were not found in this subject." }, { status: 404 });

    if (hasFolderChange && folderId) {
      const folder = await db()`SELECT id FROM folders WHERE id=${folderId} AND subject_id=${subjectId} LIMIT 1`;
      if (!folder.length) return NextResponse.json({ error: "Choose a folder inside this subject." }, { status: 400 });
    }

    if (hasFolderChange) {
      await db()`UPDATE files SET folder_id=${folderId} WHERE id=ANY(${idArray}::uuid[]) AND subject_id=${subjectId}`;
    }
    if (academicType) {
      await db()`UPDATE files SET academic_type=${academicType} WHERE id=ANY(${idArray}::uuid[]) AND subject_id=${subjectId}`;
    }
    if (hasDescriptionChange) {
      await db()`UPDATE files SET description=${description} WHERE id=${ids[0]} AND subject_id=${subjectId}`;
    }
    if (hasTagsChange) {
      const tagArray = db().array(tags);
      await db()`UPDATE files SET tags=${tagArray}::text[] WHERE id=${ids[0]} AND subject_id=${subjectId}`;
    }

    await audit(user.id, ids.length > 1 ? "files_organized" : "file_organized", "file", ids[0], {
      fileIds: ids, folderId: hasFolderChange ? folderId : undefined, academicType: academicType || undefined,
      detailsUpdated: hasDescriptionChange || hasTagsChange
    });
    return NextResponse.json({ ok: true, fileIds: ids, folderId: hasFolderChange ? folderId : undefined, academicType: academicType || undefined });
  } catch (error) {
    const unauthorized = error instanceof Error && error.message === "UNAUTHORIZED";
    return NextResponse.json({ error: "Could not organize files." }, { status: unauthorized ? 401 : 500 });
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
