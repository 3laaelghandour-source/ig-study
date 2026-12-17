import { db } from "@/lib/db";

export async function audit(userId: string | null, action: string, entityType?: string, entityId?: string, details: Record<string, unknown> = {}) {
  await db()`
    INSERT INTO activity_logs (user_id, action, entity_type, entity_id, details)
    VALUES (${userId}, ${action}, ${entityType ?? null}, ${entityId ?? null}, ${JSON.stringify(details)}::jsonb)
  `;
}
