import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { customTemplates } from "@/db/schema";
import { requireAdminAuth } from "@/lib/auth";

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authError = requireAdminAuth(req);
  if (authError) return authError;

  const { id } = await context.params;
  const existing = db
    .select({ id: customTemplates.id })
    .from(customTemplates)
    .where(eq(customTemplates.id, id))
    .get();

  if (!existing) {
    return NextResponse.json({ error: "Custom template not found" }, { status: 404 });
  }

  db.delete(customTemplates).where(eq(customTemplates.id, id)).run();
  return NextResponse.json({ ok: true, deleted: id });
}
