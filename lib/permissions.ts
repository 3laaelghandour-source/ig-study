import { db } from "@/lib/db";
import type { sessionUser } from "@/lib/auth";

type User = NonNullable<Awaited<ReturnType<typeof sessionUser>>>;
type Action = "view" | "upload" | "edit" | "delete";

export async function hasSubjectAccess(user: User, subjectId: string, action: Action) {
  if (user.role === "owner") return true;
  const rows = await db()`
    SELECT can_view, can_upload, can_edit, can_delete
    FROM subject_memberships
    WHERE subject_id = ${subjectId} AND user_id = ${user.id}
    LIMIT 1
  `;
  const access = rows[0];
  if (!access) return false;
  if (action === "view") return Boolean(access.can_view);
  if (action === "upload") return Boolean(access.can_view && access.can_upload && user.role === "editor");
  if (action === "edit") return Boolean(access.can_view && access.can_edit && user.role === "editor");
  return Boolean(access.can_view && access.can_delete && user.role === "editor");
}

export function isOwner(user: User) {
  return user.role === "owner";
}
