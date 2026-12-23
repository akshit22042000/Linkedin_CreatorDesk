import { db } from "./db/client";
import { auditLog } from "./db/schema";

export async function audit(actorUserId: string | null, action: string, entity: string, entityId: string, data?: unknown, ip?: string | null) {
  await db.insert(auditLog).values({ actorUserId, action, entity, entityId, data: data ?? null, ip: ip ?? null });
}
