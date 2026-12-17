import { NextResponse } from "next/server";
import { sessionUser } from "@/lib/auth";

export async function GET() {
  const user = await sessionUser();
  if (!user) return NextResponse.json({ user: null }, { status: 401 });
  return NextResponse.json({ user: { id: user.id, username: user.username, name: user.name, role: user.role, can_upload: user.can_upload } });
}
