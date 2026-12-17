import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { createSession } from "@/lib/auth";
import { audit } from "@/lib/audit";

export const runtime = "nodejs";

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
    const { secret, name, email, password } = body ?? {};
    if (!process.env.BOOTSTRAP_SECRET || secret !== process.env.BOOTSTRAP_SECRET) {
      return NextResponse.json({ error: "Invalid setup key." }, { status: 403 });
    }
    if (typeof name !== "string" || name.trim().length < 2 || typeof email !== "string" || !email.includes("@") || typeof password !== "string" || password.length < 12) {
      return NextResponse.json({ error: "Enter a name, valid email, and password with at least 12 characters." }, { status: 400 });
    }
    const created = await db().begin(async tx => {
      const count = await tx`SELECT COUNT(*)::int AS count FROM users`;
      if (Number(count[0]?.count ?? 0) !== 0) throw new Error("SETUP_ALREADY_COMPLETED");
      const hash = await bcrypt.hash(password, 12);
      const rows = await tx`
        INSERT INTO users (email, name, password_hash, role, can_upload)
        VALUES (${email.trim().toLowerCase()}, ${name.trim()}, ${hash}, 'owner', TRUE)
        RETURNING id, email, name, role, can_upload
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
