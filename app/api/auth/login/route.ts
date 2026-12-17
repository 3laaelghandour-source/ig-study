import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { createSession } from "@/lib/auth";
import { audit } from "@/lib/audit";

export const runtime = "nodejs";

const USERNAME_PATTERN = /^[a-zA-Z0-9_.-]{3,24}$/;

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const username = typeof body?.username === "string" ? body.username.trim().toLowerCase() : "";
    const password = typeof body?.password === "string" ? body.password : "";
    if (!USERNAME_PATTERN.test(username) || !password) {
      return NextResponse.json({ error: "Enter a valid username and password." }, { status: 400 });
    }
    const rows = await db()`
      SELECT id, username, name, password_hash, role, can_upload, is_active
      FROM users WHERE LOWER(username) = ${username} LIMIT 1
    `;
    const user = rows[0];
    if (!user || !user.is_active || !(await bcrypt.compare(password, user.password_hash))) {
      return NextResponse.json({ error: "Username or password is incorrect." }, { status: 401 });
    }
    await createSession(user.id);
    await db()`UPDATE users SET last_login_at = NOW() WHERE id = ${user.id}`;
    await audit(user.id, "login", "user", user.id);
    return NextResponse.json({ user: { id: user.id, username: user.username, name: user.name, role: user.role, can_upload: user.can_upload } });
  } catch {
    return NextResponse.json({ error: "Login is temporarily unavailable." }, { status: 503 });
  }
}
