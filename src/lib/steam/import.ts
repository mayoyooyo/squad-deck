import { steamHeaderUrl } from "@/lib/utils";
import type { NormalizedLibraryApp } from "./family";

/**
 * Parses JSON or CSV exports (including `steam-family-library` format).
 */
export function parseLibraryImport(
  rawText: string,
  format: "json" | "csv" | "auto" = "auto"
): NormalizedLibraryApp[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  const detectedFormat =
    format === "auto"
      ? trimmed.startsWith("[") || trimmed.startsWith("{")
        ? "json"
        : "csv"
      : format;

  if (detectedFormat === "json") {
    const parsed = JSON.parse(trimmed) as unknown;
    const rows: Record<string, unknown>[] = Array.isArray(parsed)
      ? parsed
      : typeof parsed === "object" &&
          parsed !== null &&
          Array.isArray((parsed as Record<string, unknown>).apps)
        ? ((parsed as Record<string, unknown>).apps as Record<string, unknown>[])
        : typeof parsed === "object" &&
            parsed !== null &&
            Array.isArray((parsed as Record<string, unknown>).games)
          ? ((parsed as Record<string, unknown>).games as Record<string, unknown>[])
          : [];

    const out: NormalizedLibraryApp[] = [];
    for (const row of rows) {
      const appid = Number(row.appid ?? row.app_id ?? row.id);
      if (!Number.isFinite(appid) || appid <= 0) continue;
      const ownersRaw = row.owner_steamids ?? row.owners;
      const owners = Array.isArray(ownersRaw)
        ? ownersRaw.map(String)
        : typeof ownersRaw === "string" && ownersRaw.trim()
          ? ownersRaw.split(/[|;,]/).map((s) => s.trim()).filter(Boolean)
          : [];
      const copyCount = Math.max(
        1,
        Number(row.copy_count ?? row.copies ?? (owners.length || 1))
      );
      const sourceRaw = String(row.source ?? "family").toLowerCase();
      const source: "own" | "family" | "squad" =
        sourceRaw === "own" || sourceRaw === "squad" ? sourceRaw : "family";

      out.push({
        appid,
        name: String(row.name ?? row.title ?? `Steam App ${appid}`).trim(),
        headerImage: String(row.header_image ?? row.headerImage ?? steamHeaderUrl(appid)),
        source,
        ownerSteamids: owners,
        copyCount,
        playable: row.playable === undefined ? true : Boolean(row.playable),
        excludeReason: row.exclude_reason ? String(row.exclude_reason) : null,
        playtimeMinutes: Math.max(
          0,
          Number(row.playtime_minutes ?? row.playtime_forever ?? 0)
        ),
        lastPlayedAt: row.last_played_at ? Number(row.last_played_at) : null,
        acquiredAt: row.acquired_at ? Number(row.acquired_at) : null,
      });
    }
    return out;
  }

  // CSV parser (supports quoted fields)
  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const splitCsvLine = (line: string): string[] => {
    const result: string[] = [];
    let current = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === "," && !inQuotes) {
        result.push(current.trim());
        current = "";
      } else {
        current += ch;
      }
    }
    result.push(current.trim());
    return result;
  };

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const idx = (names: string[]) =>
    headers.findIndex((h) => names.includes(h));

  const appidIdx = idx(["appid", "app_id", "id"]);
  const nameIdx = idx(["name", "title", "game"]);
  const copiesIdx = idx(["copy_count", "copies"]);
  const sourceIdx = idx(["source"]);
  const ownersIdx = idx(["owner_steamids", "owners"]);
  const playtimeIdx = idx(["playtime_minutes", "playtime", "playtime_forever"]);

  if (appidIdx === -1) return [];

  const out: NormalizedLibraryApp[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    const appid = Number(cols[appidIdx]);
    if (!Number.isFinite(appid) || appid <= 0) continue;
    const owners =
      ownersIdx >= 0 && cols[ownersIdx]
        ? cols[ownersIdx].split(/[|;]/).map((s) => s.trim()).filter(Boolean)
        : [];
    const copyCount = Math.max(
      1,
      copiesIdx >= 0 && cols[copiesIdx] ? Number(cols[copiesIdx]) : owners.length || 1
    );
    const sourceRaw = (sourceIdx >= 0 ? cols[sourceIdx] : "family").toLowerCase();
    const source: "own" | "family" | "squad" =
      sourceRaw === "own" || sourceRaw === "squad" ? sourceRaw : "family";

    out.push({
      appid,
      name:
        (nameIdx >= 0 && cols[nameIdx]) || `Steam App ${appid}`,
      headerImage: steamHeaderUrl(appid),
      source,
      ownerSteamids: owners,
      copyCount,
      playable: true,
      excludeReason: null,
      playtimeMinutes:
        playtimeIdx >= 0 && cols[playtimeIdx]
          ? Math.max(0, Number(cols[playtimeIdx]) || 0)
          : 0,
      lastPlayedAt: null,
      acquiredAt: null,
    });
  }

  return out;
}
