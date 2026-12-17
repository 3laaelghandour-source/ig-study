import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";

export async function GET() {
  try {
    const user = await requireUser();
    const rows = user.role === "owner"
      ? await db()`SELECT s.*, (SELECT COUNT(*)::int FROM files f WHERE f.subject_id=s.id AND f.is_deleted=FALSE) AS file_count FROM subjects s ORDER BY s.name`
      : await db()`
          SELECT s.*, (SELECT COUNT(*)::int FROM files f WHERE f.subject_id=s.id AND f.is_deleted=FALSE) AS file_count
          FROM subjects s JOIN subject_memberships m ON m.subject_id=s.id
          WHERE m.user_id=${user.id} AND m.can_view=TRUE ORDER BY s.name
        `;
    return NextResponse.json({ subjects: rows });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error && error.message === "UNAUTHORIZED" ? "Sign in required." : "Could not load subjects." }, { status: error instanceof Error && error.message === "UNAUTHORIZED" ? 401 : 503 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    if (user.role !== "owner") return NextResponse.json({ error: "Only the owner can create subjects." }, { status: 403 });
    const body = await request.json();
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const description = typeof body?.description === "string" ? body.description.trim() : "";
    const color = typeof body?.color === "string" && /^#[0-9a-fA-F]{6}$/.test(body.color) ? body.color : "#6D9EFF";
    if (!name || name.length > 80) return NextResponse.json({ error: "Subject name is required (maximum 80 characters)." }, { status: 400 });
    const created = await db().begin(async tx => {
      const rows = await tx`INSERT INTO subjects (name, description, color, created_by) VALUES (${name}, ${description}, ${color}, ${user.id}) RETURNING *`;
      await tx`
        INSERT INTO subject_memberships (subject_id, user_id, can_view, can_upload, can_edit, can_delete)
        SELECT ${rows[0].id}, id, TRUE, (role='editor' AND can_upload), (role='editor'), FALSE
        FROM users WHERE is_active=TRUE
        ON CONFLICT (subject_id, user_id) DO NOTHING
      `;
      return rows[0];
    });
    await audit(user.id, "subject_created", "subject", created.id, { name });
    return NextResponse.json({ subject: created }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error && error.message === "UNAUTHORIZED" ? "Sign in required." : "Could not create subject." }, { status: error instanceof Error && error.message === "UNAUTHORIZED" ? 401 : 500 });
  }
}
