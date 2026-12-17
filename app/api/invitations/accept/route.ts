import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { createSession } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { getWorkspaceMemberLimit } from "@/lib/workspace";

export async function GET(request: Request) {
  try {
    const token = new URL(request.url).searchParams.get("token") || "";
    if (!token || token.length > 200) return NextResponse.json({ error: "Invalid invitation." }, { status: 400 });
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const rows = await db()`
      SELECT username, name, role, expires_at
      FROM invitations
      WHERE token_hash=${tokenHash} AND accepted_at IS NULL AND expires_at > NOW()
      LIMIT 1
    `;
    if (!rows.length) return NextResponse.json({ error: "This invitation is invalid, expired, or already used." }, { status: 404 });
    return NextResponse.json({ invitation: rows[0] });
  } catch {
    return NextResponse.json({ error: "Could not verify invitation." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const token = typeof body?.token === "string" ? body.token : "";
    const password = typeof body?.password === "string" ? body.password : "";
    if (!token || password.length < 12) return NextResponse.json({ error: "Use a valid invitation and a password of at least 12 characters." }, { status: 400 });
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const created = await db().begin(async tx => {
      await tx`SELECT pg_advisory_xact_lock(91622701)`;
      const invites = await tx`SELECT * FROM invitations WHERE token_hash=${tokenHash} AND accepted_at IS NULL AND expires_at > NOW() LIMIT 1 FOR UPDATE`;
      const invite = invites[0];
      if (!invite) throw new Error("INVITE_INVALID");
      const existing = await tx`SELECT id FROM users WHERE LOWER(username)=LOWER(${invite.username}) LIMIT 1`;
      if (existing.length) throw new Error("USERNAME_EXISTS");
      const counts = await tx`SELECT COUNT(*)::int AS count FROM users WHERE is_active=TRUE`;
      if (Number(counts[0].count) >= getWorkspaceMemberLimit()) throw new Error("TEAM_LIMIT");
      const hash = await bcrypt.hash(password, 12);
      const users = await tx`
        INSERT INTO users (username, name, password_hash, role, can_upload)
        VALUES (${invite.username}, ${invite.name}, ${hash}, ${invite.role}, ${invite.can_upload})
        RETURNING id, username, name, role, can_upload
      `;
      const account = users[0];
      await tx`
        INSERT INTO subject_memberships (subject_id, user_id, can_view, can_upload, can_edit, can_delete)
        SELECT id, ${account.id}, TRUE, (${account.role}='editor' AND ${account.can_upload}), (${account.role}='editor'), FALSE
        FROM subjects ON CONFLICT (subject_id, user_id) DO NOTHING
      `;
      await tx`UPDATE invitations SET accepted_at=NOW() WHERE id=${invite.id}`;
      return account;
    });
    await createSession(created.id);
    await audit(created.id, "invitation_accepted", "user", created.id);
    return NextResponse.json({ user: created });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status = message === "INVITE_INVALID" ? 400 : message === "USERNAME_EXISTS" || message === "TEAM_LIMIT" ? 409 : 500;
    const text = message === "INVITE_INVALID" ? "This invitation is invalid, expired, or already used." : message === "USERNAME_EXISTS" ? "This username is already in use." : message === "TEAM_LIMIT" ? `The workspace account limit (${getWorkspaceMemberLimit()}) has been reached.` : "Could not accept invitation.";
    return NextResponse.json({ error: text }, { status });
  }
}
