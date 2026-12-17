import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { hasSubjectAccess } from "@/lib/permissions";
import { audit } from "@/lib/audit";

export async function GET() {
  try {
    const user = await requireUser();
    const rows = user.role === "owner"
      ? await db()`SELECT f.*, s.name AS subject_name, TRUE AS can_restore FROM files f JOIN subjects s ON s.id=f.subject_id WHERE f.is_deleted=TRUE ORDER BY f.deleted_at DESC LIMIT 100`
      : await db()`SELECT f.*, s.name AS subject_name, (${user.role === "editor"} AND m.can_delete) AS can_restore FROM files f JOIN subjects s ON s.id=f.subject_id JOIN subject_memberships m ON m.subject_id=f.subject_id WHERE f.is_deleted=TRUE AND m.user_id=${user.id} AND m.can_view=TRUE ORDER BY f.deleted_at DESC LIMIT 100`;
    return NextResponse.json({ files: rows });
  } catch {
    return NextResponse.json({ error: "Could not load trash." }, { status: 401 });
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireUser();
    const { id } = await request.json();
    const rows = await db()`SELECT id, subject_id FROM files WHERE id=${String(id)} AND is_deleted=TRUE LIMIT 1`;
    if (!rows.length || !(await hasSubjectAccess(user, rows[0].subject_id, "delete"))) return NextResponse.json({ error: "Access denied." }, { status: 403 });
    await db()`UPDATE files SET is_deleted=FALSE, deleted_at=NULL WHERE id=${rows[0].id}`;
    await audit(user.id, "file_restored", "file", rows[0].id);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Could not restore file." }, { status: 500 });
  }
}
