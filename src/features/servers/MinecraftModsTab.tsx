"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  HardDrive,
  Loader2,
  Package,
  Plus,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { CustomSelect } from "@/components/ui/CustomSelect";
import {
  MINECRAFT_PERF_MOD_PRESETS,
  type ServerConfigData,
} from "@/lib/servers/catalog";
import {
  MODRINTH_CATEGORIES,
  type ModrinthDepItem,
  type ModrinthDepsResult,
  type ModrinthHit,
  type ModrinthSideFilter,
  type ModrinthSort,
} from "@/lib/servers/modrinth";
import { cn } from "@/lib/utils";

const SORT_OPTIONS = [
  { value: "downloads", label: "Most Downloaded" },
  { value: "relevance", label: "Relevance" },
  { value: "follows", label: "Most Followed" },
  { value: "updated", label: "Recently Updated" },
  { value: "newest", label: "Newest" },
];

const SIDE_OPTIONS = [
  { value: "compatible", label: "Server Compatible" },
  { value: "server-only", label: "Server Only" },
  { value: "both", label: "Client + Server" },
  { value: "all", label: "All (incl. Client-Only)" },
];

const MODRINTH_DEPS_OPTIONS = [
  { value: "", label: "Default (required)" },
  { value: "required", label: "Required" },
  { value: "optional", label: "Optional" },
  { value: "none", label: "None" },
];

const MODRINTH_CHANNEL_OPTIONS = [
  { value: "", label: "Default (release)" },
  { value: "release", label: "Release" },
  { value: "beta", label: "Beta" },
  { value: "alpha", label: "Alpha" },
];

const INPUT_CLS =
  "h-10 w-full min-w-0 rounded-lg border border-[#e2e5ea] bg-white px-3.5 text-xs leading-none text-[#0f1115] placeholder:text-[#6b7280] focus:border-[#3b82f6] focus:outline-none dark:border-[#252a34] dark:bg-[#0a0b0e] dark:text-[#f0f2f5] dark:placeholder:text-[#6b7280]";
const LABEL_CLS =
  "mb-1.5 block text-[11px] font-medium text-[#4b5563] dark:text-[#9aa3b2]";

function formatCompactCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(n);
}

interface MinecraftModsTabProps {
  flavor: string;
  version: string;
  modsText: string;
  config: Partial<ServerConfigData>;
  recommendedRamMb: number | null;
  onModsTextChange: (next: string) => void;
  onAddSlugs: (slugs: string[]) => void;
  onRemoveSlug: (slug: string) => void;
  onConfigChange: (patch: Partial<ServerConfigData>) => void;
}

export function MinecraftModsTab({
  flavor,
  version,
  modsText,
  config,
  recommendedRamMb,
  onModsTextChange,
  onAddSlugs,
  onRemoveSlug,
  onConfigChange,
}: MinecraftModsTabProps) {
  const flavorKey = flavor.trim().toUpperCase();
  const loaderParam = flavorKey.toLowerCase();
  const isPaper = flavorKey === "PAPER";
  const noun = isPaper ? "Plugin" : "Mod";
  const nounPlural = isPaper ? "Plugins" : "Mods";

  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [sort, setSort] = useState<ModrinthSort>("downloads");
  const [side, setSide] = useState<ModrinthSideFilter>("compatible");
  const [category, setCategory] = useState("");
  const [page, setPage] = useState(1);

  const [hits, setHits] = useState<ModrinthHit[]>([]);
  const [totalHits, setTotalHits] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [showQuickPaste, setShowQuickPaste] = useState(false);
  const [depsBySlug, setDepsBySlug] = useState<Record<string, ModrinthDepsResult>>({});
  const [depsBusy, setDepsBusy] = useState<Record<string, boolean>>({});
  const [hitMetaBySlug, setHitMetaBySlug] = useState<Record<string, ModrinthHit>>({});
  const fetchSeqRef = useRef(0);

  const selectedSlugs = useMemo(
    () =>
      Array.from(
        new Set(
          modsText
            .split(/[,\n]/)
            .map((s) => s.trim())
            .filter(Boolean)
        )
      ),
    [modsText]
  );

  const selectedLowerSet = useMemo(
    () => new Set(selectedSlugs.map((s) => s.toLowerCase())),
    [selectedSlugs]
  );

  const perfMods = MINECRAFT_PERF_MOD_PRESETS[flavorKey] ?? [];
  const missingPerfMods = perfMods.filter((m) => !selectedLowerSet.has(m.toLowerCase()));

  // Debounce search query
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQuery(query.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [query]);

  // Reset pagination when loader/version changes
  useEffect(() => {
    setPage(1);
    setDepsBySlug({});
  }, [loaderParam, version]);

  const fetchMods = useCallback(async () => {
    const seq = ++fetchSeqRef.current;
    setLoading(true);
    setError(null);
    try {
      const sp = new URLSearchParams();
      if (debouncedQuery) sp.set("q", debouncedQuery);
      if (version) sp.set("version", version);
      if (loaderParam) sp.set("loader", loaderParam);
      if (category) sp.set("category", category);
      sp.set("sort", sort);
      sp.set("side", side);
      sp.set("page", String(page));
      sp.set("limit", "12");

      const res = await fetch(`/api/servers/mods/search?${sp.toString()}`, {
        cache: "no-store",
      });
      const data = (await res.json().catch(() => null)) as {
        hits?: ModrinthHit[];
        totalHits?: number;
        totalPages?: number;
        error?: string;
      } | null;

      if (seq !== fetchSeqRef.current) return;
      if (!res.ok) {
        setError(data?.error || `Modrinth request failed (HTTP ${res.status}).`);
        setHits([]);
        return;
      }

      const nextHits = data?.hits ?? [];
      setHits(nextHits);
      setTotalHits(data?.totalHits ?? nextHits.length);
      setTotalPages(Math.max(1, data?.totalPages ?? 1));
      setHitMetaBySlug((prev) => {
        const next = { ...prev };
        for (const h of nextHits) next[h.slug.toLowerCase()] = h;
        return next;
      });
    } catch (err) {
      if (seq !== fetchSeqRef.current) return;
      setError(err instanceof Error ? err.message : "Failed to fetch Modrinth catalog.");
      setHits([]);
    } finally {
      if (seq === fetchSeqRef.current) setLoading(false);
    }
  }, [debouncedQuery, version, loaderParam, category, sort, side, page]);

  useEffect(() => {
    void fetchMods();
  }, [fetchMods]);

  const inspectDeps = useCallback(
    async (slug: string) => {
      const key = slug.toLowerCase();
      if (depsBySlug[key] || depsBusy[key]) return;
      setDepsBusy((prev) => ({ ...prev, [key]: true }));
      try {
        const sp = new URLSearchParams({ slug });
        if (loaderParam) sp.set("loader", loaderParam);
        if (version) sp.set("version", version);
        const res = await fetch(`/api/servers/mods/modrinth/deps?${sp.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as ModrinthDepsResult;
        setDepsBySlug((prev) => ({ ...prev, [key]: data }));
      } catch {
        // non-blocking dependency inspection
      } finally {
        setDepsBusy((prev) => ({ ...prev, [key]: false }));
      }
    },
    [depsBySlug, depsBusy, loaderParam, version]
  );

  const handleToggleHit = (hit: ModrinthHit) => {
    const key = hit.slug.toLowerCase();
    if (selectedLowerSet.has(key)) {
      onRemoveSlug(hit.slug);
      return;
    }
    onAddSlugs([hit.slug]);
    void inspectDeps(hit.slug);
  };

  // Aggregate missing required dependencies & client-side warnings
  const missingRequiredDeps = useMemo(() => {
    const found = new Map<string, ModrinthDepItem>();
    for (const slug of selectedSlugs) {
      const info = depsBySlug[slug.toLowerCase()];
      if (!info) continue;
      for (const dep of info.requiredDeps) {
        if (!selectedLowerSet.has(dep.slug.toLowerCase())) {
          found.set(dep.slug.toLowerCase(), dep);
        }
      }
    }
    return Array.from(found.values());
  }, [selectedSlugs, depsBySlug, selectedLowerSet]);

  const clientOnlySelected = useMemo(
    () =>
      selectedSlugs.filter(
        (slug) => hitMetaBySlug[slug.toLowerCase()]?.serverCompatible === false
      ),
    [selectedSlugs, hitMetaBySlug]
  );

  const clientRequiredSelected = useMemo(
    () =>
      selectedSlugs.filter(
        (slug) => hitMetaBySlug[slug.toLowerCase()]?.sideLabel === "Client + Server"
      ),
    [selectedSlugs, hitMetaBySlug]
  );

  return (
    <div className="space-y-4">
      {/* Sticky Summary Strip: Selected Mods + Perf Preset + Policies */}
      <div className="overflow-hidden rounded-xl border border-[#e2e5ea] bg-[#f8f9fb] p-4 dark:border-[#252a34] dark:bg-[#171a21]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex h-6 items-center gap-1.5 rounded-full bg-blue-500/15 px-2.5 font-mono text-[11px] font-semibold leading-none text-blue-700 dark:text-blue-300">
              <Package className="h-3.5 w-3.5" />
              {selectedSlugs.length} selected
            </span>
            {recommendedRamMb !== null ? (
              <span className="inline-flex h-6 items-center gap-1 rounded-full border border-[#e2e5ea] bg-white px-2.5 font-mono text-[11px] font-medium leading-none text-[#4b5563] dark:border-[#252a34] dark:bg-[#111318] dark:text-[#9aa3b2]">
                <HardDrive className="h-3 w-3 text-blue-500" />
                Suggested {(recommendedRamMb / 1024).toFixed(1).replace(/\.0$/, "")} GB RAM
              </span>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {perfMods.length > 0 ? (
              <button
                type="button"
                disabled={missingPerfMods.length === 0}
                onClick={() => onAddSlugs(perfMods)}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-[#3b82f6] px-3 text-[11px] font-semibold leading-none text-white transition hover:bg-[#2563eb] disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  {missingPerfMods.length === 0
                    ? "Perf Preset Added"
                    : `+ Add Perf ${nounPlural} (${missingPerfMods.length})`}
                </span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setShowQuickPaste((v) => !v)}
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-[#e2e5ea] bg-white px-2.5 text-[11px] font-medium leading-none text-[#4b5563] transition hover:bg-[#f3f4f6] dark:border-[#252a34] dark:bg-[#111318] dark:text-[#9aa3b2]"
            >
              <span>Quick Paste</span>
              <ChevronDown
                className={cn(
                  "h-3.5 w-3.5 transition",
                  showQuickPaste && "rotate-180"
                )}
              />
            </button>
          </div>
        </div>

        {/* Selected Pills */}
        {selectedSlugs.length > 0 ? (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {selectedSlugs.map((slug) => {
              const meta = hitMetaBySlug[slug.toLowerCase()];
              const badSide = meta && !meta.serverCompatible;
              return (
                <span
                  key={slug}
                  className={cn(
                    "inline-flex h-6 items-center gap-1.5 rounded-full border px-2.5 font-mono text-[11px] leading-none",
                    badSide
                      ? "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                      : "border-[#cfd5de] bg-white text-[#0f1115] dark:border-[#323946] dark:bg-[#111318] dark:text-[#f0f2f5]"
                  )}
                >
                  <span className="max-w-[160px] truncate">{slug}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${slug}`}
                    onClick={() => onRemoveSlug(slug)}
                    className="rounded-full text-[#6b7280] transition hover:text-rose-500"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              );
            })}
          </div>
        ) : (
          <p className="mt-2.5 text-[11px] text-[#6b7280] dark:text-[#9aa3b2]">
            No {nounPlural.toLowerCase()} selected yet. Browse Modrinth below and click <strong>+ Add</strong> to install automatically on startup.
          </p>
        )}

        {/* Warnings */}
        {clientOnlySelected.length > 0 ? (
          <div className="mt-3 flex items-start gap-2 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-700 dark:text-rose-300">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              <strong>Client-only detected:</strong>{" "}
              <span className="font-mono">{clientOnlySelected.join(", ")}</span> cannot run on a dedicated server — remove before deploying.
            </span>
          </div>
        ) : null}

        {missingRequiredDeps.length > 0 ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-300">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>
                Missing required {nounPlural.toLowerCase()}:{" "}
                <span className="font-mono font-semibold">
                  {missingRequiredDeps.map((d) => d.slug).join(", ")}
                </span>
              </span>
            </div>
            <button
              type="button"
              onClick={() => onAddSlugs(missingRequiredDeps.map((d) => d.slug))}
              className="inline-flex h-6 items-center gap-1 rounded-md bg-amber-500 px-2 font-mono text-[10px] font-semibold leading-none text-white transition hover:bg-amber-600"
            >
              <Plus className="h-3 w-3" />
              Add Required
            </button>
          </div>
        ) : null}

        {clientRequiredSelected.length > 0 ? (
          <div className="mt-2.5 text-[11px] text-amber-700 dark:text-amber-400">
            Heads up: <span className="font-mono">{clientRequiredSelected.join(", ")}</span> require players to install the same {nounPlural.toLowerCase()} on their client.
          </div>
        ) : null}

        {/* Quick Paste Slugs */}
        {showQuickPaste ? (
          <div className="mt-3 space-y-2 border-t border-[#e2e5ea] pt-3 dark:border-[#252a34]">
            <label className={LABEL_CLS}>
              Paste Modrinth slugs (comma or newline separated)
            </label>
            <textarea
              rows={2}
              value={modsText}
              onChange={(e) => onModsTextChange(e.target.value)}
              placeholder={isPaper ? "spark, chunky, bluemap" : "fabric-api, lithium, ferrite-core"}
              className="w-full rounded-lg border border-[#e2e5ea] bg-white p-2.5 font-mono text-xs text-[#0f1115] placeholder:text-[#6b7280] focus:border-[#3b82f6] focus:outline-none dark:border-[#252a34] dark:bg-[#0a0b0e] dark:text-[#f0f2f5]"
            />
          </div>
        ) : null}

        {/* Modrinth Policy Selects */}
        <div className="mt-3 grid gap-3 border-t border-[#e2e5ea] pt-3 sm:grid-cols-2 dark:border-[#252a34]">
          <div className="min-w-0">
            <label className={LABEL_CLS}>Modrinth Dependencies</label>
            <CustomSelect
              value={config.mcModrinthDeps ?? ""}
              onChange={(v) => onConfigChange({ mcModrinthDeps: v })}
              options={MODRINTH_DEPS_OPTIONS}
            />
          </div>
          <div className="min-w-0">
            <label className={LABEL_CLS}>Release Channel</label>
            <CustomSelect
              value={config.mcModrinthChannel ?? ""}
              onChange={(v) => onConfigChange({ mcModrinthChannel: v })}
              options={MODRINTH_CHANNEL_OPTIONS}
            />
          </div>
        </div>
      </div>

      {/* Live Modrinth Browser */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="font-display text-sm font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
              Modrinth {nounPlural} Browser
            </h4>
            <p className="text-[11px] text-[#6b7280] dark:text-[#9aa3b2]">
              Live catalog filtered for{" "}
              <span className="font-mono font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                {flavorKey} {version}
              </span>
              {totalHits > 0 ? ` · ${totalHits.toLocaleString()} matches` : ""}
            </p>
          </div>
        </div>

        {/* Search + Sort + Side Filter */}
        <div className="grid gap-2.5 sm:grid-cols-[1fr_160px_175px]">
          <div className="relative min-w-0">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#6b7280]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search Modrinth ${nounPlural.toLowerCase()} (e.g. ${isPaper ? "chunky, spark" : "create, lithium, voice"})...`}
              className={cn(INPUT_CLS, "pl-9")}
            />
          </div>
          <CustomSelect
            value={sort}
            onChange={(v) => {
              setSort(v as ModrinthSort);
              setPage(1);
            }}
            options={SORT_OPTIONS}
          />
          <CustomSelect
            value={side}
            onChange={(v) => {
              setSide(v as ModrinthSideFilter);
              setPage(1);
            }}
            options={SIDE_OPTIONS}
          />
        </div>

        {/* Category Chips */}
        <div className="flex flex-wrap gap-1.5">
          {MODRINTH_CATEGORIES.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id || "all"}
                type="button"
                onClick={() => {
                  setCategory(cat.id);
                  setPage(1);
                }}
                className={cn(
                  "inline-flex h-7 items-center rounded-full border px-2.5 text-[11px] font-medium leading-none transition",
                  active
                    ? "border-blue-500 bg-blue-500 text-white"
                    : "border-[#e2e5ea] bg-white text-[#4b5563] hover:border-[#cfd5de] dark:border-[#252a34] dark:bg-[#111318] dark:text-[#9aa3b2]"
                )}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        {/* Error */}
        {error ? (
          <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        ) : null}

        {/* Grid / Loading Skeletons */}
        {loading ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="shimmer h-[126px] rounded-xl border border-[#e2e5ea] bg-[#f3f4f6] dark:border-[#252a34] dark:bg-[#171a21]"
              />
            ))}
          </div>
        ) : hits.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#cfd5de] bg-[#f8f9fb] px-4 py-8 text-center text-xs text-[#6b7280] dark:border-[#323946] dark:bg-[#111318] dark:text-[#9aa3b2]">
            No matching {nounPlural.toLowerCase()} found for <span className="font-mono">{flavorKey} {version}</span>. Try clearing search or changing category/side filters.
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {hits.map((hit) => {
              const selected = selectedLowerSet.has(hit.slug.toLowerCase());
              const depState = depsBySlug[hit.slug.toLowerCase()];
              const checkingDep = Boolean(depsBusy[hit.slug.toLowerCase()]);
              const sideCls =
                hit.sideLabel === "Server Only"
                  ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : hit.sideLabel === "Server Ready"
                    ? "border-sky-500/30 bg-sky-500/15 text-sky-700 dark:text-sky-300"
                    : hit.sideLabel === "Client + Server"
                      ? "border-amber-500/30 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                      : "border-rose-500/35 bg-rose-500/15 text-rose-700 dark:text-rose-300";

              return (
                <div
                  key={hit.projectId}
                  className={cn(
                    "flex min-w-0 flex-col justify-between gap-2.5 overflow-hidden rounded-xl border p-3.5 transition",
                    selected
                      ? "border-blue-500/60 bg-blue-500/[0.04]"
                      : "border-[#e2e5ea] bg-white hover:border-[#cfd5de] dark:border-[#252a34] dark:bg-[#111318] dark:hover:border-[#323946]"
                  )}
                >
                  <div className="flex min-w-0 items-start gap-3">
                    {hit.iconUrl ? (
                      <img
                        src={hit.iconUrl}
                        alt={hit.title}
                        loading="lazy"
                        decoding="async"
                        className="h-10 w-10 shrink-0 rounded-lg border border-[#e2e5ea] object-cover dark:border-[#252a34]"
                      />
                    ) : (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#e2e5ea] bg-[#f3f4f6] text-[#6b7280] dark:border-[#252a34] dark:bg-[#171a21]">
                        <Package className="h-5 w-5" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate font-display text-xs font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                            {hit.title}
                          </div>
                          <div className="truncate font-mono text-[10px] text-[#6b7280]">
                            {hit.author ? `by ${hit.author} · ` : ""}
                            {hit.slug}
                          </div>
                        </div>
                        <a
                          href={hit.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open ${hit.title} on Modrinth`}
                          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[#6b7280] transition hover:bg-[#f3f4f6] hover:text-[#0f1115] dark:hover:bg-[#171a21] dark:hover:text-[#f0f2f5]"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </div>
                      <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-[#4b5563] dark:text-[#9aa3b2]">
                        {hit.description}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e2e5ea] pt-2.5 dark:border-[#252a34]">
                    <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                      <span
                        className={cn(
                          "inline-flex h-5 items-center rounded-full border px-2 font-semibold leading-none",
                          sideCls
                        )}
                      >
                        {hit.sideLabel}
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums text-[#6b7280]">
                        <Download className="h-3 w-3" />
                        {formatCompactCount(hit.downloads)}
                      </span>
                      {checkingDep ? (
                        <Loader2 className="h-3 w-3 animate-spin text-[#6b7280]" />
                      ) : depState?.versionNumber ? (
                        <span className="truncate max-w-[90px] text-[#6b7280]">
                          {depState.versionNumber}
                        </span>
                      ) : null}
                    </div>

                    <button
                      type="button"
                      disabled={!selected && !hit.serverCompatible}
                      title={
                        !selected && !hit.serverCompatible
                          ? "Client-only mod — cannot run on a dedicated server."
                          : undefined
                      }
                      onClick={() => handleToggleHit(hit)}
                      className={cn(
                        "inline-flex h-7 shrink-0 items-center justify-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold leading-none transition disabled:cursor-not-allowed disabled:opacity-45",
                        selected
                          ? "border border-emerald-500/40 bg-emerald-500/15 text-emerald-700 hover:bg-rose-500/15 hover:text-rose-600 dark:text-emerald-300"
                          : hit.serverCompatible
                            ? "bg-[#3b82f6] text-white hover:bg-[#2563eb]"
                            : "border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-300"
                      )}
                    >
                      {selected ? (
                        <>
                          <Check className="h-3 w-3" />
                          <span>Added</span>
                        </>
                      ) : hit.serverCompatible ? (
                        <>
                          <Plus className="h-3 w-3" />
                          <span>Add</span>
                        </>
                      ) : (
                        <span>Skip</span>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 ? (
          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="font-mono text-[11px] tabular-nums text-[#6b7280]">
              Page {page} of {totalPages}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={loading || page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#e2e5ea] bg-white px-2.5 text-xs font-medium leading-none text-[#0f1115] transition hover:bg-[#f3f4f6] disabled:opacity-40 dark:border-[#252a34] dark:bg-[#111318] dark:text-[#f0f2f5]"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Prev</span>
              </button>
              <button
                type="button"
                disabled={loading || page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#e2e5ea] bg-white px-2.5 text-xs font-medium leading-none text-[#0f1115] transition hover:bg-[#f3f4f6] disabled:opacity-40 dark:border-[#252a34] dark:bg-[#111318] dark:text-[#f0f2f5]"
              >
                <span>Next</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
