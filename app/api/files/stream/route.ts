import { NextResponse } from "next/server";
import { get } from "@vercel/blob";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { hasSubjectAccess } from "@/lib/permissions";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const pathname = new URL(request.url).searchParams.get("pathname");
    if (!pathname || pathname.length > 1024) return new NextResponse("Missing file.", { status: 400 });
    const rows = await db()`SELECT id, subject_id, content_type FROM files WHERE pathname=${pathname} AND is_deleted=FALSE LIMIT 1`;
    if (!rows.length || !(await hasSubjectAccess(user, rows[0].subject_id, "view"))) return new NextResponse("Not found.", { status: 404 });
    await db()`INSERT INTO file_views (user_id, file_id, last_opened_at)
      VALUES (${user.id}, ${rows[0].id}, NOW())
      ON CONFLICT (user_id, file_id) DO UPDATE SET last_opened_at=EXCLUDED.last_opened_at`;
    const blob = await get(pathname, { access: "private" });
    if (!blob || blob.statusCode !== 200 || !blob.stream) return new NextResponse("Not found.", { status: 404 });
    return new NextResponse(blob.stream, {
      headers: {
        "Content-Type": rows[0].content_type || blob.blob.contentType || "application/octet-stream",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
        "Content-Disposition": "inline"
      }
    });
  } catch (error) {
    const unauthorized = error instanceof Error && error.message === "UNAUTHORIZED";
    return new NextResponse(unauthorized ? "Sign in required." : "Could not retrieve file.", { status: unauthorized ? 401 : 500 });
  }
}
