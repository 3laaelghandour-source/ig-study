import { NextResponse } from "next/server";
import { destroySession, sessionUser } from "@/lib/auth";
import { audit } from "@/lib/audit";

export async function POST() {
  const user = await sessionUser();
  if (user) await audit(user.id, "logout", "user", user.id);
  await destroySession();
  return NextResponse.json({ ok: true });
}
