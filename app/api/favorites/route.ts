import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { hasSubjectAccess } from "@/lib/permissions";
import { audit } from "@/lib/audit";

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json();
    const fileId = typeof body?.fileId === "string" ? body.fileId : "";
    if (!fileId) return NextResponse.json({ error: "File is required." }, { status: 400 });
    const rows = await db()`SELECT id, subject_id FROM files WHERE id=${fileId} AND is_deleted=FALSE LIMIT 1`;
    if (!rows.length || !(await hasSubjectAccess(user, rows[0].subject_id, "view"))) {
      return NextResponse.json({ error: "File not found." }, { status: 404 });
    }
    await db()`INSERT INTO favorites (user_id, item_type, item_id) VALUES (${user.id}, 'file', ${fileId}) ON CONFLICT DO NOTHING`;
    await audit(user.id, "file_favorited", "file", fileId);
    return NextResponse.json({ ok: true, isFavorite: true });
  } catch (error) {
    const unauthorized = error instanceof Error && error.message === "UNAUTHORIZED";
    return NextResponse.json({ error: "Could not save favorite." }, { status: unauthorized ? 401 : 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json();
    const fileId = typeof body?.fileId === "string" ? body.fileId : "";
    if (!fileId) return NextResponse.json({ error: "File is required." }, { status: 400 });
    const rows = await db()`SELECT id, subject_id FROM files WHERE id=${fileId} LIMIT 1`;
    if (!rows.length || !(await hasSubjectAccess(user, rows[0].subject_id, "view"))) {
      return NextResponse.json({ error: "File not found." }, { status: 404 });
    }
    await db()`DELETE FROM favorites WHERE user_id=${user.id} AND item_type='file' AND item_id=${fileId}`;
    await audit(user.id, "file_unfavorited", "file", fileId);
    return NextResponse.json({ ok: true, isFavorite: false });
  } catch (error) {
    const unauthorized = error instanceof Error && error.message === "UNAUTHORIZED";
    return NextResponse.json({ error: "Could not remove favorite." }, { status: unauthorized ? 401 : 500 });
  }
}
