import { NextResponse } from "next/server";
import { APP_CONFIG } from "@/lib/config";

export async function GET() {
  return NextResponse.json({
    ok: true,
    name: APP_CONFIG.APP_NAME,
    version: APP_CONFIG.APP_VERSION,
  });
}
