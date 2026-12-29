import { readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextResponse } from "next/server";
import { getSqlite } from "@/db";
import { requireAdminAuth } from "@/lib/auth";

/**
 * Produces a consistent, WAL-safe snapshot of the SQLite database using VACUUM INTO
 * and streams it back as a downloadable attachment (Admin PIN required).
 */
export async function GET(req: Request) {
  const authError = requireAdminAuth(req);
  if (authError) return authError;

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const tmpFile = join(tmpdir(), `squad-deck-db-backup-${stamp}-${Math.random().toString(36).slice(2, 8)}.db`);
  try {
    const escaped = tmpFile.replaceAll("'", "''");
    getSqlite().exec(`VACUUM INTO '${escaped}'`);
    const buf = readFileSync(tmpFile);
    const filename = `squad-deck-db-${stamp}.db`;
    return new Response(buf, {
      status: 200,
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Length": String(buf.byteLength),
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to export SQLite backup" },
      { status: 500 }
    );
  } finally {
    rmSync(tmpFile, { force: true });
  }
}
