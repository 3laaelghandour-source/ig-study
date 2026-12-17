import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { db } from "@/lib/db";

const COOKIE_NAME = "igs_session";
const SESSION_SECONDS = 60 * 60 * 24 * 7;

function secret() {
  const value = process.env.SESSION_SECRET;
  if (!value || value.length < 32) throw new Error("SESSION_SECRET must contain at least 32 characters.");
  return new TextEncoder().encode(value);
}

export async function createSession(userId: string) {
  const token = await new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_SECONDS}s`)
    .sign(secret());
  const jar = await cookies();
  jar.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_SECONDS
  });
}

export async function destroySession() {
  const jar = await cookies();
  jar.set(COOKIE_NAME, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
}

export async function sessionUser() {
  const jar = await cookies();
  const token = jar.get(COOKIE_NAME)?.value;
  if (!token) return null;
  let userId: string;
  try {
    const verified = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    if (typeof verified.payload.sub !== "string") return null;
    userId = verified.payload.sub;
  } catch {
    return null;
  }

  // Keep database failures distinguishable from an invalid or expired session.
  const rows = await db()`
    SELECT id, username, name, role, can_upload, is_active
    FROM users WHERE id = ${userId} LIMIT 1
  `;
  const user = rows[0];
  if (!user || !user.is_active) return null;
  return user as { id: string; username: string; name: string; role: "owner" | "editor" | "viewer"; can_upload: boolean; is_active: boolean };
}

export async function requireUser() {
  const user = await sessionUser();
  if (!user) throw new Error("UNAUTHORIZED");
  return user;
}
