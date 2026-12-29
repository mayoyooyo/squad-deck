export function extractWorkshopIdsFromHtml(
  html: string,
  excludeCollectionId?: string
): string[] {
  const found = new Set<string>();
  const re = /sharedfiles\/filedetails\/\?id=(\d{5,15})/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    const id = m[1];
    if (id !== excludeCollectionId) found.add(id);
    if (found.size >= 200) break;
  }
  return Array.from(found);
}

export function isAllowedWorkshopUrl(
  rawUrl: string
): { ok: true; url: URL; collectionId: string } | { ok: false; error: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, error: "Invalid URL" };
  }
  if (
    parsed.protocol !== "https:" ||
    parsed.hostname.toLowerCase() !== "steamcommunity.com" ||
    !parsed.pathname.startsWith("/sharedfiles/filedetails")
  ) {
    return {
      ok: false,
      error:
        "Only https://steamcommunity.com/sharedfiles/filedetails/?id=... URLs are allowed.",
    };
  }
  const id = parsed.searchParams.get("id") || "";
  if (!/^\d{5,15}$/.test(id)) {
    return {
      ok: false,
      error: "URL is missing a valid Workshop numeric ?id= parameter.",
    };
  }
  return { ok: true, url: parsed, collectionId: id };
}
