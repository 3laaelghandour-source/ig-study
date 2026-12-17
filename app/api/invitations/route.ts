import { NextResponse } from "next/server";
import { createHash, randomBytes } from "node:crypto";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { getWorkspaceMemberLimit } from "@/lib/workspace";

const USERNAME_PATTERN = /^[a-zA-Z0-9_.-]{3,24}$/;

export async function GET() {
  try {
    const user = await requireUser();
    if (user.role !== "owner") return NextResponse.json({ error: "Owner access required." }, { status: 403 });
    const rows = await db()`SELECT i.id, i.username, i.name, i.role, i.can_upload, i.expires_at, i.accepted_at, i.created_at
      FROM invitations i
      WHERE i.accepted_at IS NULL OR NOT EXISTS (SELECT 1 FROM users u WHERE LOWER(u.username)=LOWER(i.username))
      ORDER BY i.created_at DESC`;
    return NextResponse.json({ invitations: rows, accountLimit: getWorkspaceMemberLimit() });
  } catch {
    return NextResponse.json({ error: "Could not load invitations." }, { status: 401 });
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    if (user.role !== "owner") return NextResponse.json({ error: "Owner access required." }, { status: 403 });
    const body = await request.json();
    const username = typeof body?.username === "string" ? body.username.trim().toLowerCase() : "";
    const name = typeof body?.name === "string" && body.name.trim() ? body.name.trim() : username;
    const role = body?.role === "editor" ? "editor" : "viewer";
    const canUpload = role === "editor" && body?.canUpload === true;
    if (!USERNAME_PATTERN.test(username) || name.length > 60) {
      return NextResponse.json({ error: "Username must be 3–24 characters using letters, numbers, dot, underscore, or hyphen." }, { status: 400 });
    }
    const token = randomBytes(32).toString("base64url");
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const created = await db().begin(async tx => {
      await tx`SELECT pg_advisory_xact_lock(91622701)`;
      const counts = await tx`
        SELECT
          (SELECT COUNT(*)::int FROM users WHERE is_active=TRUE) AS users_count,
          (SELECT COUNT(*)::int FROM invitations WHERE accepted_at IS NULL AND expires_at > NOW()) AS pending_count
      `;
      if (Number(counts[0].users_count) + Number(counts[0].pending_count) >= getWorkspaceMemberLimit()) throw new Error("TEAM_LIMIT");
      const existing = await tx`
        SELECT id FROM users WHERE LOWER(username)=${username}
        UNION
        SELECT id FROM invitations WHERE LOWER(username)=${username} AND accepted_at IS NULL
        LIMIT 1
      `;
      if (existing.length) throw new Error("USERNAME_EXISTS");
      const rows = await tx`
        INSERT INTO invitations (username, name, role, can_upload, token_hash, expires_at, created_by)
        VALUES (${username}, ${name}, ${role}, ${canUpload}, ${tokenHash}, NOW() + INTERVAL '72 hours', ${user.id})
        RETURNING id, username, name, role, can_upload, expires_at
      `;
      return rows[0];
    });
    await audit(user.id, "invitation_created", "invitation", created.id, { username, role, canUpload });
    const base = process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin;
    return NextResponse.json({ invitation: created, inviteUrl: `${base}/accept-invite?token=${token}` }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "TEAM_LIMIT") return NextResponse.json({ error: `The workspace limit is ${getWorkspaceMemberLimit()} active or invited accounts.` }, { status: 409 });
    if (message === "USERNAME_EXISTS") return NextResponse.json({ error: "This username already has an account or pending invitation." }, { status: 409 });
    return NextResponse.json({ error: "Could not create invitation." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireUser();
    if (user.role !== "owner") return NextResponse.json({ error: "Owner access required." }, { status: 403 });
    const body = await request.json();
    const id = typeof body?.id === "string" ? body.id : "";
    if (!id) return NextResponse.json({ error: "Invitation id is required." }, { status: 400 });

    const token = randomBytes(32).toString("base64url");
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const renewed = await db().begin(async tx => {
      await tx`SELECT pg_advisory_xact_lock(91622701)`;
      const found = await tx`SELECT id, username, accepted_at, (expires_at <= NOW()) AS is_expired FROM invitations WHERE id=${id} LIMIT 1 FOR UPDATE`;
      if (!found.length) throw new Error("INVITE_NOT_REISSUABLE");
      const existing = await tx`SELECT id FROM users WHERE LOWER(username)=LOWER(${found[0].username}) LIMIT 1`;
      if (existing.length) throw new Error("USERNAME_EXISTS");
      const needsReservation = Boolean(found[0].accepted_at) || Boolean(found[0].is_expired);
      if (needsReservation) {
        const duplicatePending = await tx`SELECT id FROM invitations WHERE LOWER(username)=LOWER(${found[0].username}) AND accepted_at IS NULL AND id<>${id} LIMIT 1`;
        if (duplicatePending.length) throw new Error("INVITE_ALREADY_PENDING");
        const counts = await tx`
          SELECT
            (SELECT COUNT(*)::int FROM users WHERE is_active=TRUE) +
            (SELECT COUNT(*)::int FROM invitations WHERE accepted_at IS NULL AND expires_at > NOW()) AS reserved_count
        `;
        if (Number(counts[0].reserved_count) >= getWorkspaceMemberLimit()) throw new Error("TEAM_LIMIT");
      }
      const rows = await tx`
        UPDATE invitations
        SET token_hash=${tokenHash}, expires_at=NOW() + INTERVAL '72 hours', accepted_at=NULL
        WHERE id=${id}
        RETURNING id, username, name, role, can_upload, expires_at, accepted_at, created_at
      `;
      return rows[0];
    });
    await audit(user.id, "invitation_reissued", "invitation", renewed.id, { username: renewed.username });
    const base = process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin;
    return NextResponse.json({ invitation: renewed, inviteUrl: `${base}/accept-invite?token=${token}` });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "INVITE_NOT_REISSUABLE") return NextResponse.json({ error: "This invitation no longer exists." }, { status: 404 });
    if (message === "INVITE_ALREADY_PENDING") return NextResponse.json({ error: "A newer pending invitation already exists for this username." }, { status: 409 });
    if (message === "TEAM_LIMIT") return NextResponse.json({ error: `The workspace limit is ${getWorkspaceMemberLimit()} active or invited accounts.` }, { status: 409 });
    if (message === "USERNAME_EXISTS") return NextResponse.json({ error: "This username already has an active account." }, { status: 409 });
    return NextResponse.json({ error: "Could not create a new activation link." }, { status: 500 });
  }
}
