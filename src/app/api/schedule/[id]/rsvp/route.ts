import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { gameNights } from "@/db/schema";
import { safeJsonParse } from "@/lib/utils";

const RsvpSchema = z.object({
  name: z.string().trim().min(1).max(40),
  status: z.enum(["going", "maybe", "pass"]),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const night = db.select().from(gameNights).where(eq(gameNights.id, id)).get();
  if (!night) {
    return NextResponse.json({ error: "Game night not found" }, { status: 404 });
  }

  const body = await req.json();
  const parsed = RsvpSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid RSVP" },
      { status: 400 }
    );
  }

  const rsvps = safeJsonParse<Array<{ name: string; status: "going" | "maybe" | "pass" }>>(
    night.rsvpsJson,
    []
  );
  const idx = rsvps.findIndex(
    (r) => r.name.toLowerCase() === parsed.data.name.toLowerCase()
  );
  if (idx >= 0) rsvps[idx] = parsed.data;
  else rsvps.push(parsed.data);

  db.update(gameNights)
    .set({ rsvpsJson: JSON.stringify(rsvps) })
    .where(eq(gameNights.id, id))
    .run();

  return NextResponse.json({ ok: true, rsvps });
}
