import { NextResponse } from "next/server";
import { fetchCrossStoreDealsByTitle } from "@/lib/providers/cheapshark";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const appid = Number(searchParams.get("appid"));
  if (!Number.isFinite(appid) || appid <= 0) {
    return NextResponse.json({ error: "Invalid appid" }, { status: 400 });
  }
  const deal = await fetchCrossStoreDealsByTitle(appid);
  return NextResponse.json({ deal });
}
