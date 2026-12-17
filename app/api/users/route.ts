import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";

export async function GET() {
  try {
    const owner = await requireUser();
    if (owner.role !== "owner") return NextResponse.json({ error: "Owner access required." }, { status: 403 });
    const rows = await db()`
      SELECT id, username, name, role, can_upload, is_active, created_at, last_login_at
      FROM users ORDER BY CASE role WHEN 'owner' THEN 0 WHEN 'editor' THEN 1 ELSE 2 END, username
    `;
    return NextResponse.json({ users: rows });
  } catch {
    return NextResponse.json({ error: "Could not load members." }, { status: 401 });
  }
}

export async function PATCH(request: Request) {
  try {
    const owner = await requireUser();
    if (owner.role !== "owner") return NextResponse.json({ error: "Owner access required." }, { status: 403 });
    const body = await request.json();
    const id = typeof body?.id === "string" ? body.id : "";
    const isActive = body?.isActive === true;
    if (!id || id === owner.id) return NextResponse.json({ error: "Invalid member." }, { status: 400 });
    const rows = await db()`UPDATE users SET is_active=${isActive} WHERE id=${id} AND role <> 'owner' RETURNING id`;
    if (!rows.length) return NextResponse.json({ error: "Member not found." }, { status: 404 });
    await audit(owner.id, isActive ? "member_activated" : "member_suspended", "user", id);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Could not update member." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const owner = await requireUser();
    if (owner.role !== "owner") return NextResponse.json({ error: "Owner access required." }, { status: 403 });
    const body = await request.json();
    const id = typeof body?.id === "string" ? body.id : "";
    if (!id || id === owner.id) return NextResponse.json({ error: "Invalid member." }, { status: 400 });

    const deleted = await db().begin(async tx => {
      const found = await tx`SELECT id, username, role FROM users WHERE id=${id} LIMIT 1 FOR UPDATE`;
      if (!found.length) throw new Error("MEMBER_NOT_FOUND");
      if (found[0].role === "owner") throw new Error("OWNER_PROTECTED");
      const rows = await tx`DELETE FROM users WHERE id=${id} AND role <> 'owner' RETURNING id, username`;
      if (!rows.length) throw new Error("MEMBER_NOT_FOUND");
      return rows[0];
    });
    await audit(owner.id, "member_deleted", "user", deleted.id, { username: deleted.username });
    return NextResponse.json({ ok: true, deleted });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "MEMBER_NOT_FOUND") return NextResponse.json({ error: "Member not found." }, { status: 404 });
    if (message === "OWNER_PROTECTED") return NextResponse.json({ error: "Owner accounts cannot be deleted here." }, { status: 403 });
    const unauthorized = message === "UNAUTHORIZED";
    return NextResponse.json({ error: "Could not delete member." }, { status: unauthorized ? 401 : 500 });
  }
}
