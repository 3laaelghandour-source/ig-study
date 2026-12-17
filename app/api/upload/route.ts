import { NextResponse } from "next/server";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { get, head } from "@vercel/blob";
import { createHash } from "node:crypto";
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
        const payload = JSON.parse(clientPayload || "{}") as { subjectId?: string; folderId?: string | null; fileName?: string; academicType?: string; replaceFileId?: string | null };
        const fileName = typeof payload.fileName === "string" ? payload.fileName.replace(/[\\/]/g, "").trim().slice(0, 255) : "Uploaded file";
        const subjectId = payload.subjectId || "";
        if (!(await hasSubjectAccess(user, subjectId, "upload"))) throw new Error("You are not allowed to upload to this subject.");
        if (payload.folderId) {
          const folder = await db()`SELECT id FROM folders WHERE id=${payload.folderId} AND subject_id=${subjectId} LIMIT 1`;
          if (!folder.length) throw new Error("Invalid folder.");
        }
        if (payload.replaceFileId) {
          if (!(await hasSubjectAccess(user, subjectId, "edit"))) throw new Error("You are not allowed to replace files in this subject.");
          const target = await db()`SELECT id FROM files WHERE id=${payload.replaceFileId} AND subject_id=${subjectId} AND is_deleted=FALSE LIMIT 1`;
          if (!target.length) throw new Error("The file selected for replacement no longer exists.");
        }
        const allowedAcademicTypes = ["lecture", "summary", "section", "exam", "assignment", "reference", "other"];
        const academicType = allowedAcademicTypes.includes(payload.academicType || "") ? payload.academicType! : "other";
        return {
          allowedContentTypes: ALLOWED_TYPES,
          maximumSizeInBytes: 250 * 1024 * 1024,
          addRandomSuffix: true,
          tokenPayload: JSON.stringify({ userId: user.id, subjectId, folderId: payload.folderId ?? null, fileName, academicType, replaceFileId: payload.replaceFileId ?? null })
        };
      },
      onUploadCompleted: async ({ blob, tokenPayload }) => {
        const payload = JSON.parse(tokenPayload || "{}") as { userId: string; subjectId: string; folderId: string | null; fileName?: string; academicType?: string; replaceFileId?: string | null };
        const metadata = await head(blob.pathname);
        const rawName = typeof (payload as { fileName?: string }).fileName === "string" ? (payload as { fileName: string }).fileName : (blob.pathname.split("/").pop() || "Uploaded file");
        const name = rawName.replace(/[\\/]/g, "").trim().slice(0, 255) || "Uploaded file";
        let sha256: string | null = null;
        try {
          const stored = await get(blob.pathname, { access: "private" });
          if (stored?.statusCode === 200 && stored.stream) {
            const hash = createHash("sha256");
            const reader = stored.stream.getReader();
            try {
              while (true) {
                const chunk = await reader.read();
                if (chunk.done) break;
                hash.update(chunk.value);
              }
              sha256 = hash.digest("hex");
            } finally {
              reader.releaseLock();
            }
          }
        } catch {
          // File upload must complete even when optional duplicate fingerprinting is unavailable.
        }
        if (payload.replaceFileId) {
          const current = await db()`SELECT * FROM files WHERE id=${payload.replaceFileId} AND subject_id=${payload.subjectId} AND is_deleted=FALSE LIMIT 1`;
          if (!current.length) throw new Error("The file selected for replacement no longer exists.");
          const old = current[0];
          await db()`
            INSERT INTO file_versions (file_id, version_number, file_name, pathname, content_type, size_bytes, sha256, uploaded_by)
            SELECT ${old.id}, COALESCE(MAX(version_number), 0) + 1, ${old.file_name}, ${old.pathname}, ${old.content_type},
              ${old.size_bytes}, ${old.sha256}, ${old.uploaded_by}
            FROM file_versions WHERE file_id=${old.id}
          `;
          await db()`
            UPDATE files SET file_name=${name}, pathname=${blob.pathname}, content_type=${blob.contentType || "application/octet-stream"},
              size_bytes=${Number(metadata.size || 0)}, sha256=${sha256}, uploaded_by=${payload.userId},
              academic_type=${payload.academicType || old.academic_type}
            WHERE id=${old.id} AND subject_id=${payload.subjectId}
          `;
          await audit(payload.userId, "file_version_replaced", "file", old.id, {
            name: old.file_name, pathname: blob.pathname, previousPathname: old.pathname
          });
        } else {
          const rows = await db()`
            INSERT INTO files (subject_id, folder_id, uploaded_by, file_name, pathname, content_type, size_bytes, academic_type, sha256)
            VALUES (${payload.subjectId}, ${payload.folderId}, ${payload.userId}, ${name}, ${blob.pathname}, ${blob.contentType || "application/octet-stream"}, ${Number(metadata.size || 0)}, ${payload.academicType || "other"}, ${sha256})
            RETURNING id
          `;
          await audit(payload.userId, "file_uploaded", "file", rows[0].id, { name, pathname: blob.pathname });
        }
      }
    });
    return NextResponse.json(response);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Upload failed.";
    const status = message === "UNAUTHORIZED" ? 401 : message.includes("not allowed") ? 403 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
