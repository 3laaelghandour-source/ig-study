import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { createSession } from "@/lib/auth";
import { audit } from "@/lib/audit";

export const runtime = "nodejs";
const USERNAME_PATTERN = /^[a-zA-Z0-9_.-]{3,24}$/;

export async function GET() {
  try {
    const rows = await db()`SELECT COUNT(*)::int AS count FROM users`;
    return NextResponse.json({ setupRequired: Number(rows[0]?.count ?? 0) === 0 });
  } catch {
    return NextResponse.json({ error: "Database is not ready." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { secret, username, password } = body ?? {};
    const normalizedUsername = typeof username === "string" ? username.trim().toLowerCase() : "";
    if (!process.env.BOOTSTRAP_SECRET || secret !== process.env.BOOTSTRAP_SECRET) {
      return NextResponse.json({ error: "Invalid setup key." }, { status: 403 });
    }
    if (!USERNAME_PATTERN.test(normalizedUsername) || typeof password !== "string" || password.length < 12) {
      return NextResponse.json({ error: "Username must be 3–24 characters (letters, numbers, dot, underscore, hyphen) and password at least 12 characters." }, { status: 400 });
    }
    const created = await db().begin(async tx => {
      const count = await tx`SELECT COUNT(*)::int AS count FROM users`;
      if (Number(count[0]?.count ?? 0) !== 0) throw new Error("SETUP_ALREADY_COMPLETED");
      const hash = await bcrypt.hash(password, 12);
      const rows = await tx`
        INSERT INTO users (username, name, password_hash, role, can_upload)
        VALUES (${normalizedUsername}, ${normalizedUsername}, ${hash}, 'owner', TRUE)
        RETURNING id, username, name, role, can_upload
      `;
      return rows[0];
    });
    await createSession(created.id);
    await audit(created.id, "owner_created", "user", created.id);
    return NextResponse.json({ user: created });
  } catch (error) {
    if (error instanceof Error && error.message === "SETUP_ALREADY_COMPLETED") return NextResponse.json({ error: "Setup has already been completed." }, { status: 409 });
    return NextResponse.json({ error: "Could not complete setup. Check database settings and try again." }, { status: 500 });
  }
}
