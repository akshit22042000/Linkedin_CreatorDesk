import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import { files } from "@/server/db/schema";
import { storage } from "@/server/storage";
import { getCtx } from "@/server/auth/ctx";

/** Serves uploads. Public files (media-kit assets) are open; others need a signed-in user. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const f = await db.query.files.findFirst({ where: eq(files.id, id) });
  if (!f) return new NextResponse("Not found", { status: 404 });
  if (!f.isPublic && !(await getCtx())) return new NextResponse("Unauthorized", { status: 401 });
  const bytes = await storage.get(f.key);
  if (!bytes) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(Buffer.from(bytes), { headers: { "content-type": f.mime, "content-disposition": `inline; filename="${f.name.replace(/"/g, "")}"`, "cache-control": "private, max-age=3600", "x-content-type-options": "nosniff" } });
}
