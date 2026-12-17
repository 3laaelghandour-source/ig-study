import { NextResponse } from "next/server";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { head } from "@vercel/blob";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { hasSubjectAccess } from "@/lib/permissions";
import { audit } from "@/lib/audit";

export const runtime = "nodejs";

const ALLOWED_TYPES = [
  "application/pdf", "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "image/jpeg", "image/png", "image/webp", "image/gif",
  "audio/mpeg", "audio/mp4", "audio/wav", "audio/x-wav", "audio/ogg", "audio/webm",
  "video/mp4", "video/webm", "application/zip", "application/x-zip-compressed",
  "text/plain"
];

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as HandleUploadBody;
    const response = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (_pathname, clientPayload) => {
        const user = await requireUser();
        const payload = JSON.parse(clientPayload || "{}") as { subjectId?: string; folderId?: string | null; fileName?: string };
        const fileName = typeof payload.fileName === "string" ? payload.fileName.replace(/[\\/]/g, "").trim().slice(0, 255) : "Uploaded file";
        const subjectId = payload.subjectId || "";
        if (!(await hasSubjectAccess(user, subjectId, "upload"))) throw new Error("You are not allowed to upload to this subject.");
        if (payload.folderId) {
          const folder = await db()`SELECT id FROM folders WHERE id=${payload.folderId} AND subject_id=${subjectId} LIMIT 1`;
          if (!folder.length) throw new Error("Invalid folder.");
        }
        return {
          allowedContentTypes: ALLOWED_TYPES,
          maximumSizeInBytes: 250 * 1024 * 1024,
          addRandomSuffix: true,
          tokenPayload: JSON.stringify({ userId: user.id, subjectId, folderId: payload.folderId ?? null, fileName })
        };
      },
      onUploadCompleted: async ({ blob, tokenPayload }) => {
        const payload = JSON.parse(tokenPayload || "{}") as { userId: string; subjectId: string; folderId: string | null; fileName?: string };
        const metadata = await head(blob.pathname);
        const rawName = typeof (payload as { fileName?: string }).fileName === "string" ? (payload as { fileName: string }).fileName : (blob.pathname.split("/").pop() || "Uploaded file");
        const name = rawName.replace(/[\\/]/g, "").trim().slice(0, 255) || "Uploaded file";
        const rows = await db()`
          INSERT INTO files (subject_id, folder_id, uploaded_by, file_name, pathname, content_type, size_bytes)
          VALUES (${payload.subjectId}, ${payload.folderId}, ${payload.userId}, ${name}, ${blob.pathname}, ${blob.contentType || "application/octet-stream"}, ${Number(metadata.size || 0)})
          RETURNING id
        `;
        await audit(payload.userId, "file_uploaded", "file", rows[0].id, { name, pathname: blob.pathname });
      }
    });
    return NextResponse.json(response);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Upload failed.";
    const status = message === "UNAUTHORIZED" ? 401 : message.includes("not allowed") ? 403 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
