import { NextResponse } from "next/server";
import { get } from "@vercel/blob";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { hasSubjectAccess } from "@/lib/permissions";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const versionId = new URL(request.url).searchParams.get("versionId") || "";
    if (!versionId) return new NextResponse("Missing version.", { status: 400 });
    const rows = await db()`
      SELECT v.pathname, v.content_type, f.subject_id
      FROM file_versions v JOIN files f ON f.id=v.file_id
      WHERE v.id=${versionId} AND f.is_deleted=FALSE LIMIT 1
    `;
    if (!rows.length || !(await hasSubjectAccess(user, rows[0].subject_id, "view"))) {
      return new NextResponse("Not found.", { status: 404 });
    }
    const blob = await get(rows[0].pathname, { access: "private" });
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
    return new NextResponse(unauthorized ? "Sign in required." : "Could not retrieve version.", { status: unauthorized ? 401 : 500 });
  }
}
