import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { hasSubjectAccess } from "@/lib/permissions";

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const fileId = new URL(request.url).searchParams.get("fileId") || "";
    if (!fileId) return NextResponse.json({ error: "File is required." }, { status: 400 });
    const files = await db()`SELECT id, subject_id FROM files WHERE id=${fileId} AND is_deleted=FALSE LIMIT 1`;
    if (!files.length || !(await hasSubjectAccess(user, files[0].subject_id, "view"))) {
      return NextResponse.json({ error: "File not found." }, { status: 404 });
    }
    const versions = await db()`
      SELECT id, version_number, file_name, content_type, size_bytes, created_at
      FROM file_versions WHERE file_id=${fileId}
      ORDER BY version_number DESC
    `;
    return NextResponse.json({ versions, currentVersion: versions.length + 1 });
  } catch (error) {
    const unauthorized = error instanceof Error && error.message === "UNAUTHORIZED";
    return NextResponse.json({ error: "Could not load version history." }, { status: unauthorized ? 401 : 500 });
  }
}
