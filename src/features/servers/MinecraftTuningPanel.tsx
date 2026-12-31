"use client";

import React, { useState } from "react";
import {
  ChevronDown,
  Cpu,
  Globe,
  HardDrive,
  Package,
  Shield,
  Sparkles,
  Zap,
} from "lucide-react";
import { CustomSelect } from "@/components/ui/CustomSelect";
import {
  MINECRAFT_PERF_MOD_PRESETS,
  MINECRAFT_TUNING_PRESETS,
  type MinecraftTuningPresetId,
  type ServerConfigData,
} from "@/lib/servers/catalog";
import { cn } from "@/lib/utils";

const INPUT_CLS =
  "h-10 w-full min-w-0 rounded-lg border border-[#e2e5ea] bg-white px-3.5 text-xs leading-none text-[#0f1115] placeholder:text-[#6b7280] focus:border-[#3b82f6] focus:outline-none dark:border-[#252a34] dark:bg-[#0a0b0e] dark:text-[#f0f2f5] dark:placeholder:text-[#6b7280]";
const LABEL_CLS =
  "mb-1.5 block text-[11px] font-medium text-[#4b5563] dark:text-[#9aa3b2]";

const GC_MODE_OPTIONS = [
  { value: "meowice", label: "MeowIce Flags (Recommended)" },
  { value: "aikar", label: "Aikar's G1GC Flags" },
  { value: "zgc", label: "Generational ZGC (8 GB+)" },
  { value: "default", label: "JVM Default" },
];

const REGION_COMPRESSION_OPTIONS = [
  { value: "", label: "Default (deflate)" },
  { value: "deflate", label: "deflate" },
  { value: "lz4", label: "lz4 (Faster I/O)" },
  { value: "none", label: "none (Uncompressed)" },
];

const LEVEL_TYPE_OPTIONS = [
  { value: "", label: "Default (normal)" },
  { value: "minecraft:normal", label: "Normal" },
  { value: "minecraft:flat", label: "Flat" },
  { value: "minecraft:large_biomes", label: "Large Biomes" },
  { value: "minecraft:amplified", label: "Amplified" },
  { value: "minecraft:single_biome_surface", label: "Single Biome" },
];

const MODRINTH_DEPS_OPTIONS = [
  { value: "", label: "Default (required)" },
  { value: "required", label: "required" },
  { value: "optional", label: "optional" },
  { value: "none", label: "none" },
];

const MODRINTH_CHANNEL_OPTIONS = [
  { value: "", label: "Default (release)" },
  { value: "release", label: "release" },
  { value: "beta", label: "beta" },
  { value: "alpha", label: "alpha" },
];

type GroupKey = "perf" | "world" | "access" | "mods" | "network";

interface MinecraftTuningPanelProps {
  flavor: string;
  config: Partial<ServerConfigData>;
  modsText: string;
  onChange: (patch: Partial<ServerConfigData>, markCustom?: boolean) => void;
  onApplyPreset: (presetId: Exclude<MinecraftTuningPresetId, "custom">) => void;
  hideModsGroup?: boolean;
  onOpenModsTab?: () => void;
  onAddPerfMods?: (slugs: string[]) => void;
}

function BoolToggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-[#e2e5ea] bg-white px-3 py-2 text-xs transition hover:border-[#cfd5de] dark:border-[#252a34] dark:bg-[#111318] dark:hover:border-[#323946]">
      <span className="min-w-0">
        <span className="block truncate font-medium text-[#0f1115] dark:text-[#f0f2f5]">
          {label}
        </span>
        {hint ? (
          <span className="block truncate font-mono text-[10px] text-[#6b7280]">
            {hint}
          </span>
        ) : null}
      </span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 shrink-0 rounded border-[#cfd5de] accent-[#3b82f6]"
      />
    </label>
  );
}

function GroupHeader({
  icon: Icon,
  title,
  subtitle,
  open,
  onToggle,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  subtitle: string;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      className="flex w-full items-center justify-between gap-3 bg-[#f8f9fb] px-4 py-3 text-left transition hover:bg-[#f3f4f6] dark:bg-[#171a21] dark:hover:bg-[#1f242d]"
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <Icon className="h-4 w-4 shrink-0 text-[#6b7280]" />
        <span className="min-w-0">
          <span className="block truncate text-xs font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
            {title}
          </span>
          <span className="block truncate text-[10px] text-[#6b7280] dark:text-[#9aa3b2]">
            {subtitle}
          </span>
        </span>
      </span>
      <ChevronDown
        className={cn(
          "h-4 w-4 shrink-0 text-[#6b7280] transition-transform",
          open && "rotate-180"
        )}
      />
    </button>
  );
}

export function MinecraftTuningPanel({
  flavor,
  config,
  modsText,
  hideModsGroup = false,
  onOpenModsTab,
  onChange,
  onApplyPreset,
  onAddPerfMods,
}: MinecraftTuningPanelProps) {
  const [openGroups, setOpenGroups] = useState<Record<GroupKey, boolean>>({
    perf: true,
    world: false,
    access: false,
    mods: false,
    network: false,
  });

  const toggleGroup = (key: GroupKey) =>
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));

  const activePreset = (config.mcPreset as MinecraftTuningPresetId) || "balanced";
  const flavorKey = flavor.trim().toUpperCase();
  const perfMods = MINECRAFT_PERF_MOD_PRESETS[flavorKey] ?? [];
  const existingMods = new Set(
    modsText
      .split(/[,\n]/)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
  const missingPerfMods = perfMods.filter((m) => !existingMods.has(m.toLowerCase()));

  return (
    <div className="space-y-4">
      {/* 1-Click Performance Presets */}
      <div className="overflow-hidden rounded-xl border border-[#e2e5ea] bg-[#f8f9fb] p-4 dark:border-[#252a34] dark:bg-[#171a21]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
            <Zap className="h-3.5 w-3.5 text-amber-500" />
            <span>Minecraft Performance Preset</span>
          </div>
          {activePreset === "custom" ? (
            <span className="inline-flex h-5 items-center rounded-full border border-blue-500/30 bg-blue-500/10 px-2 font-mono text-[10px] font-semibold leading-none text-blue-600 dark:text-blue-400">
              Custom
            </span>
          ) : null}
        </div>
        <div className="mt-2.5 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {(
            Object.entries(MINECRAFT_TUNING_PRESETS) as Array<
              [
                Exclude<MinecraftTuningPresetId, "custom">,
                (typeof MINECRAFT_TUNING_PRESETS)["balanced"],
              ]
            >
          ).map(([id, preset]) => {
            const active = activePreset === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onApplyPreset(id)}
                className={cn(
                  "rounded-lg border px-3 py-2 text-left transition",
                  active
                    ? "border-[#3b82f6] bg-[#3b82f6]/10 text-[#0f1115] dark:text-[#f0f2f5]"
                    : "border-[#e2e5ea] bg-white text-[#4b5563] hover:border-[#cfd5de] dark:border-[#252a34] dark:bg-[#111318] dark:text-[#9aa3b2] dark:hover:border-[#323946]"
                )}
              >
                <div className="text-xs font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                  {preset.label}
                </div>
                <div className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-[#6b7280] dark:text-[#9aa3b2]">
                  {preset.description}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Group 1: Performance & JVM */}
      <div className="overflow-hidden rounded-xl border border-[#e2e5ea] dark:border-[#252a34]">
        <GroupHeader
          icon={Cpu}
          title="Performance & JVM"
          subtitle="GC flags, heap headroom, view/sim distance, chunk I/O"
          open={openGroups.perf}
          onToggle={() => toggleGroup("perf")}
        />
        {openGroups.perf ? (
          <div className="grid gap-3 border-t border-[#e2e5ea] p-4 sm:grid-cols-2 lg:grid-cols-3 dark:border-[#252a34]">
            <div className="min-w-0 sm:col-span-2 lg:col-span-2">
              <label className={LABEL_CLS}>GC Mode</label>
              <CustomSelect
                value={config.mcGcMode || "meowice"}
                onChange={(v) => onChange({ mcGcMode: v })}
                options={GC_MODE_OPTIONS}
              />
            </div>
            <div className="min-w-0">
              <label className={LABEL_CLS}>JVM Heap % (60–85)</label>
              <input
                type="number"
                min={60}
                max={85}
                value={config.mcHeapPct ?? "75"}
                onChange={(e) => onChange({ mcHeapPct: e.target.value })}
                className={cn(INPUT_CLS, "font-mono")}
              />
            </div>
            <div className="min-w-0">
              <label className={LABEL_CLS}>View Distance (4–32)</label>
              <input
                type="number"
                min={4}
                max={32}
                value={config.mcViewDistance ?? "10"}
                onChange={(e) => onChange({ mcViewDistance: e.target.value })}
                className={cn(INPUT_CLS, "font-mono")}
              />
            </div>
            <div className="min-w-0">
              <label className={LABEL_CLS}>Simulation Distance (4–16)</label>
              <input
                type="number"
                min={4}
                max={16}
                value={config.mcSimulationDistance ?? "6"}
                onChange={(e) => onChange({ mcSimulationDistance: e.target.value })}
                className={cn(INPUT_CLS, "font-mono")}
              />
            </div>
            <div className="min-w-0">
              <label className={LABEL_CLS}>Entity Broadcast % (50–200)</label>
              <input
                type="number"
                min={50}
                max={200}
                value={config.mcEntityBroadcastRange ?? ""}
                placeholder="100"
                onChange={(e) => onChange({ mcEntityBroadcastRange: e.target.value })}
                className={cn(INPUT_CLS, "font-mono")}
              />
            </div>
            <div className="min-w-0">
              <label className={LABEL_CLS}>Network Compression (64–1024)</label>
              <input
                type="number"
                min={64}
                max={1024}
                value={config.mcNetworkCompression ?? ""}
                placeholder="256"
                onChange={(e) => onChange({ mcNetworkCompression: e.target.value })}
                className={cn(INPUT_CLS, "font-mono")}
              />
            </div>
            <div className="min-w-0">
              <label className={LABEL_CLS}>Max Tick Time ms (-1 or 10k–600k)</label>
              <input
                type="number"
                value={config.mcMaxTickTime ?? "60000"}
                onChange={(e) => onChange({ mcMaxTickTime: e.target.value })}
                className={cn(INPUT_CLS, "font-mono")}
              />
            </div>
            <div className="min-w-0">
              <label className={LABEL_CLS}>Region Compression</label>
              <CustomSelect
                value={config.mcRegionCompression ?? ""}
                onChange={(v) => onChange({ mcRegionCompression: v })}
                options={REGION_COMPRESSION_OPTIONS}
              />
            </div>
            <div className="min-w-0 sm:col-span-2 lg:col-span-3">
              <BoolToggle
                label="Sync Chunk Writes"
                hint="SYNC_CHUNK_WRITES — keep OFF for better SSD/TPS performance"
                checked={config.mcSyncChunkWrites === "true"}
                onChange={(v) => onChange({ mcSyncChunkWrites: String(v) })}
              />
            </div>
          </div>
        ) : null}
      </div>

      {/* Group 2: World & Gameplay */}
      <div className="overflow-hidden rounded-xl border border-[#e2e5ea] dark:border-[#252a34]">
        <GroupHeader
          icon={HardDrive}
          title="World & Gameplay"
          subtitle="Level type, hardcore, nether, flight, spawns, command blocks"
          open={openGroups.world}
          onToggle={() => toggleGroup("world")}
        />
        {openGroups.world ? (
          <div className="grid gap-3 border-t border-[#e2e5ea] p-4 sm:grid-cols-2 lg:grid-cols-3 dark:border-[#252a34]">
            <div className="min-w-0">
              <label className={LABEL_CLS}>Level Type</label>
              <CustomSelect
                value={config.mcLevelType ?? ""}
                onChange={(v) => onChange({ mcLevelType: v })}
                options={LEVEL_TYPE_OPTIONS}
              />
            </div>
            <div className="min-w-0">
              <label className={LABEL_CLS}>Spawn Protection (0–64)</label>
              <input
                type="number"
                min={0}
                max={64}
                value={config.mcSpawnProtection ?? ""}
                placeholder="16"
                onChange={(e) => onChange({ mcSpawnProtection: e.target.value })}
                className={cn(INPUT_CLS, "font-mono")}
              />
            </div>
            <div className="min-w-0">
              <label className={LABEL_CLS}>Function Perm Level (1–4)</label>
              <input
                type="number"
                min={1}
                max={4}
                value={config.mcFunctionPermLevel ?? ""}
                placeholder="2"
                onChange={(e) => onChange({ mcFunctionPermLevel: e.target.value })}
                className={cn(INPUT_CLS, "font-mono")}
              />
            </div>
            <BoolToggle
              label="Hardcore Mode"
              hint="HARDCORE"
              checked={config.mcHardcore === "true"}
              onChange={(v) => onChange({ mcHardcore: String(v) })}
            />
            <BoolToggle
              label="Force Gamemode"
              hint="FORCE_GAMEMODE"
              checked={config.mcForceGamemode === "true"}
              onChange={(v) => onChange({ mcForceGamemode: String(v) })}
            />
            <BoolToggle
              label="Allow Flight"
              hint="ALLOW_FLIGHT (recommended for modded)"
              checked={config.mcAllowFlight === "true"}
              onChange={(v) => onChange({ mcAllowFlight: String(v) })}
            />
            <BoolToggle
              label="Allow Nether"
              hint="ALLOW_NETHER"
              checked={config.mcAllowNether !== "false"}
              onChange={(v) => onChange({ mcAllowNether: String(v) })}
            />
            <BoolToggle
              label="Spawn Animals"
              hint="SPAWN_ANIMALS"
              checked={config.mcSpawnAnimals !== "false"}
              onChange={(v) => onChange({ mcSpawnAnimals: String(v) })}
            />
            <BoolToggle
              label="Spawn Monsters"
              hint="SPAWN_MONSTERS"
              checked={config.mcSpawnMonsters !== "false"}
              onChange={(v) => onChange({ mcSpawnMonsters: String(v) })}
            />
            <BoolToggle
              label="Spawn NPCs"
              hint="SPAWN_NPCS"
              checked={config.mcSpawnNpcs !== "false"}
              onChange={(v) => onChange({ mcSpawnNpcs: String(v) })}
            />
            <BoolToggle
              label="Enable Command Blocks"
              hint="ENABLE_COMMAND_BLOCK"
              checked={config.mcEnableCommandBlock === "true"}
              onChange={(v) => onChange({ mcEnableCommandBlock: String(v) })}
            />
          </div>
        ) : null}
      </div>

      {/* Group 3: Access & Security */}
      <div className="overflow-hidden rounded-xl border border-[#e2e5ea] dark:border-[#252a34]">
        <GroupHeader
          icon={Shield}
          title="Access & Security"
          subtitle="Online mode, whitelist enforcement, ops, idle kick, proxy guard"
          open={openGroups.access}
          onToggle={() => toggleGroup("access")}
        />
        {openGroups.access ? (
          <div className="grid gap-3 border-t border-[#e2e5ea] p-4 sm:grid-cols-2 lg:grid-cols-3 dark:border-[#252a34]">
            <div className="min-w-0 sm:col-span-2">
              <label className={LABEL_CLS}>Operators (OPS, comma-separated usernames)</label>
              <input
                type="text"
                value={config.mcOps ?? ""}
                placeholder="Steve,Alex"
                onChange={(e) => onChange({ mcOps: e.target.value })}
                className={cn(INPUT_CLS, "font-mono")}
              />
            </div>
            <div className="min-w-0">
              <label className={LABEL_CLS}>Player Idle Timeout min (0–120)</label>
              <input
                type="number"
                min={0}
                max={120}
                value={config.mcPlayerIdleTimeout ?? ""}
                placeholder="0"
                onChange={(e) => onChange({ mcPlayerIdleTimeout: e.target.value })}
                className={cn(INPUT_CLS, "font-mono")}
              />
            </div>
            <BoolToggle
              label="Online Mode"
              hint="ONLINE_MODE (Mojang auth)"
              checked={config.mcOnlineMode !== "false"}
              onChange={(v) => onChange({ mcOnlineMode: String(v) })}
            />
            <BoolToggle
              label="Enforce Whitelist"
              hint="ENFORCE_WHITELIST"
              checked={config.mcEnforceWhitelist === "true"}
              onChange={(v) => onChange({ mcEnforceWhitelist: String(v) })}
            />
            <BoolToggle
              label="Hide Online Players"
              hint="HIDE_ONLINE_PLAYERS"
              checked={config.mcHideOnlinePlayers === "true"}
              onChange={(v) => onChange({ mcHideOnlinePlayers: String(v) })}
            />
            <BoolToggle
              label="Enable Server Status"
              hint="ENABLE_STATUS"
              checked={config.mcEnableStatus !== "false"}
              onChange={(v) => onChange({ mcEnableStatus: String(v) })}
            />
            <BoolToggle
              label="Prevent Proxy Connections"
              hint="PREVENT_PROXY_CONNECTIONS"
              checked={config.mcPreventProxy === "true"}
              onChange={(v) => onChange({ mcPreventProxy: String(v) })}
            />
            <BoolToggle
              label="Enforce Secure Profile"
              hint="ENFORCE_SECURE_PROFILE"
              checked={config.mcEnforceSecureProfile !== "false"}
              onChange={(v) => onChange({ mcEnforceSecureProfile: String(v) })}
            />
          </div>
        ) : null}
      </div>

      {/* Group 4: Mods & Dependencies */}
      {hideModsGroup ? (
        onOpenModsTab ? (
          <button
            type="button"
            onClick={onOpenModsTab}
            className="flex w-full items-center justify-between gap-3 rounded-xl border border-blue-500/30 bg-blue-500/[0.05] px-4 py-3 text-left transition hover:border-blue-500/55"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <Package className="h-4 w-4 shrink-0 text-blue-500" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#0f1115] dark:text-[#f0f2f5]">
                  {flavorKey === "PAPER" ? "Plugins" : "Mods"} moved to dedicated tab
                </div>
                <div className="text-[11px] text-[#6b7280] dark:text-[#9aa3b2]">
                  Browse Modrinth live, check compatibility &amp; required deps, and install in 1 click.
                </div>
              </div>
            </div>
            <span className="shrink-0 font-mono text-[11px] font-semibold text-blue-600 dark:text-blue-400">
              Open Tab &rarr;
            </span>
          </button>
        ) : null
      ) : (
      <div className="overflow-hidden rounded-xl border border-[#e2e5ea] dark:border-[#252a34]">
        <GroupHeader
          icon={Package}
          title="Mods & Dependencies"
          subtitle="1-click perf mods for flavor, Modrinth dependency & channel policy"
          open={openGroups.mods}
          onToggle={() => toggleGroup("mods")}
        />
        {openGroups.mods ? (
          <div className="space-y-3 border-t border-[#e2e5ea] p-4 dark:border-[#252a34]">
            {perfMods.length > 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#e2e5ea] bg-[#f8f9fb] px-3 py-2.5 dark:border-[#252a34] dark:bg-[#171a21]">
                <div className="min-w-0 text-xs">
                  <div className="font-medium text-[#0f1115] dark:text-[#f0f2f5]">
                    Recommended {flavorKey} Performance Mods
                  </div>
                  <div className="mt-0.5 truncate font-mono text-[10px] text-[#6b7280]">
                    {perfMods.join(", ")}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={missingPerfMods.length === 0}
                  onClick={() => onAddPerfMods?.(perfMods)}
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-[#3b82f6] px-3 text-[11px] font-semibold leading-none text-white transition hover:bg-[#2563eb] disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>
                    {missingPerfMods.length === 0
                      ? "Perf Mods Added"
                      : `+ Add Perf Mods (${missingPerfMods.length})`}
                  </span>
                </button>
              </div>
            ) : null}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="min-w-0">
                <label className={LABEL_CLS}>Modrinth Dependencies</label>
                <CustomSelect
                  value={config.mcModrinthDeps ?? ""}
                  onChange={(v) => onChange({ mcModrinthDeps: v })}
                  options={MODRINTH_DEPS_OPTIONS}
                />
              </div>
              <div className="min-w-0">
                <label className={LABEL_CLS}>Modrinth Release Channel</label>
                <CustomSelect
                  value={config.mcModrinthChannel ?? ""}
                  onChange={(v) => onChange({ mcModrinthChannel: v })}
                  options={MODRINTH_CHANNEL_OPTIONS}
                />
              </div>
            </div>
          </div>
        ) : null}
      </div>
      )}

      {/* Group 5: Network & Branding */}
      <div className="overflow-hidden rounded-xl border border-[#e2e5ea] dark:border-[#252a34]">
        <GroupHeader
          icon={Globe}
          title="Network & Branding"
          subtitle="HTTPS server icon, resource pack, packet rate limit, query"
          open={openGroups.network}
          onToggle={() => toggleGroup("network")}
        />
        {openGroups.network ? (
          <div className="grid gap-3 border-t border-[#e2e5ea] p-4 sm:grid-cols-2 dark:border-[#252a34]">
            <div className="min-w-0 sm:col-span-2">
              <label className={LABEL_CLS}>Server Icon URL (HTTPS only)</label>
              <input
                type="url"
                value={config.mcIconUrl ?? ""}
                placeholder="https://example.com/server-icon.png"
                onChange={(e) => onChange({ mcIconUrl: e.target.value })}
                className={cn(INPUT_CLS, "font-mono")}
              />
            </div>
            <div className="min-w-0 sm:col-span-2">
              <label className={LABEL_CLS}>Resource Pack URL (HTTPS only)</label>
              <input
                type="url"
                value={config.mcResourcePack ?? ""}
                placeholder="https://example.com/pack.zip"
                onChange={(e) => onChange({ mcResourcePack: e.target.value })}
                className={cn(INPUT_CLS, "font-mono")}
              />
            </div>
            <div className="min-w-0">
              <label className={LABEL_CLS}>Rate Limit packets/sec (0–1000)</label>
              <input
                type="number"
                min={0}
                max={1000}
                value={config.mcRateLimit ?? ""}
                placeholder="0"
                onChange={(e) => onChange({ mcRateLimit: e.target.value })}
                className={cn(INPUT_CLS, "font-mono")}
              />
            </div>
            <div className="flex flex-col gap-2">
              <BoolToggle
                label="Require Resource Pack"
                hint="REQUIRE_RESOURCE_PACK"
                checked={config.mcRequireResourcePack === "true"}
                onChange={(v) => onChange({ mcRequireResourcePack: String(v) })}
              />
              <BoolToggle
                label="Enable Query"
                hint="ENABLE_QUERY"
                checked={config.mcEnableQuery === "true"}
                onChange={(v) => onChange({ mcEnableQuery: String(v) })}
              />
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
