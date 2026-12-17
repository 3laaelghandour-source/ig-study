import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const owner = await requireUser();
    if (owner.role !== "owner") return NextResponse.json({ error: "Owner access required." }, { status: 403 });
    const { id } = await context.params;
    const rows = await db()`
      SELECT u.id, u.name, u.email, u.role, m.can_view, m.can_upload, m.can_edit, m.can_delete
      FROM users u LEFT JOIN subject_memberships m ON m.user_id=u.id AND m.subject_id=${id}
      WHERE u.is_active=TRUE ORDER BY u.role, u.name
    `;
    return NextResponse.json({ members: rows });
  } catch {
    return NextResponse.json({ error: "Could not load members." }, { status: 401 });
  }
}

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const owner = await requireUser();
    if (owner.role !== "owner") return NextResponse.json({ error: "Owner access required." }, { status: 403 });
    const { id } = await context.params;
    const body = await request.json();
    const userId = String(body?.userId ?? "");
    const canView = body?.canView === true;
    const canUpload = body?.canUpload === true;
    const canEdit = body?.canEdit === true;
    const canDelete = body?.canDelete === true;
    const member = await db()`SELECT id, role FROM users WHERE id=${userId} AND is_active=TRUE LIMIT 1`;
    if (!member.length || member[0].role === "owner") return NextResponse.json({ error: "Invalid member." }, { status: 400 });
    await db()`
      INSERT INTO subject_memberships (subject_id, user_id, can_view, can_upload, can_edit, can_delete)
      VALUES (${id}, ${userId}, ${canView}, ${canUpload && canView && member[0].role === "editor"}, ${canEdit && canView && member[0].role === "editor"}, ${canDelete && canView && member[0].role === "editor"})
      ON CONFLICT (subject_id, user_id) DO UPDATE SET
        can_view=EXCLUDED.can_view, can_upload=EXCLUDED.can_upload,
        can_edit=EXCLUDED.can_edit, can_delete=EXCLUDED.can_delete
    `;
    await audit(owner.id, "subject_permissions_updated", "subject", id, { userId });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Could not update permissions." }, { status: 500 });
  }
}
