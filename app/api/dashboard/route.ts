import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET() {
  try {
    const user = await requireUser();
    const [subjects, files, notes, activity, storage] = await Promise.all([
      user.role === "owner"
        ? db()`SELECT COUNT(*)::int AS count FROM subjects`
        : db()`SELECT COUNT(*)::int AS count FROM subject_memberships WHERE user_id=${user.id} AND can_view=TRUE`,
      user.role === "owner"
        ? db()`SELECT COUNT(*)::int AS count FROM files WHERE is_deleted=FALSE`
        : db()`SELECT COUNT(*)::int AS count FROM files f JOIN subject_memberships m ON m.subject_id=f.subject_id WHERE m.user_id=${user.id} AND m.can_view=TRUE AND f.is_deleted=FALSE`,
      user.role === "owner"
        ? db()`SELECT COUNT(*)::int AS count FROM notes`
        : db()`SELECT COUNT(*)::int AS count FROM notes n JOIN subject_memberships m ON m.subject_id=n.subject_id WHERE m.user_id=${user.id} AND m.can_view=TRUE`,
      db()`SELECT a.action, a.entity_type, a.details, a.created_at, u.name AS user_name FROM activity_logs a LEFT JOIN users u ON u.id=a.user_id ORDER BY a.created_at DESC LIMIT 8`,
      user.role === "owner"
        ? db()`SELECT COALESCE(SUM(size_bytes),0)::bigint AS bytes FROM files WHERE is_deleted=FALSE`
        : db()`SELECT COALESCE(SUM(f.size_bytes),0)::bigint AS bytes FROM files f JOIN subject_memberships m ON m.subject_id=f.subject_id WHERE m.user_id=${user.id} AND m.can_view=TRUE AND f.is_deleted=FALSE`
    ]);
    return NextResponse.json({
      stats: { subjects: Number(subjects[0]?.count ?? 0), files: Number(files[0]?.count ?? 0), notes: Number(notes[0]?.count ?? 0), bytes: Number(storage[0]?.bytes ?? 0) },
      activity
    });
  } catch (error) {
    const unauthorized = error instanceof Error && error.message === "UNAUTHORIZED";
    return NextResponse.json(
      { error: unauthorized ? "Sign in required." : "Could not load dashboard." },
      { status: unauthorized ? 401 : 503 }
    );
  }
}
