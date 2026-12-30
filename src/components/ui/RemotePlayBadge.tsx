import React from "react";
import { Radio, Users, MonitorSmartphone, Server } from "lucide-react";
import { cn } from "@/lib/utils";

export function RemotePlayBadge({ compact = false }: { compact?: boolean }) {
  return (
    <span
      title="Steam Remote Play Together (Category 44) — Only 1 family copy needed!"
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-emerald-500/30 bg-emerald-500/12 font-mono font-semibold leading-none text-emerald-700 dark:border-emerald-400/35 dark:bg-emerald-400/15 dark:text-emerald-300",
        compact ? "px-2 py-0.5 text-[10px]" : "px-2.5 py-1 text-[11px]"
      )}
    >
      <Radio className={compact ? "h-3 w-3" : "h-3.5 w-3.5"} />
      <span>{compact ? "Remote Play" : "Remote Play Together"}</span>
    </span>
  );
}

export function OnlineCoopBadge({ copyCount }: { copyCount?: number }) {
  return (
    <span className="inline-flex h-5 items-center gap-1 whitespace-nowrap rounded-full border border-indigo-500/25 bg-indigo-500/10 px-2 font-mono text-[10px] font-medium leading-none text-indigo-700 dark:border-indigo-400/30 dark:bg-indigo-400/15 dark:text-indigo-300">
      <Users className="h-3 w-3" />
      <span>
        Online Co-op{copyCount !== undefined ? ` · ${copyCount}x` : ""}
      </span>
    </span>
  );
}

export function LocalCoopBadge() {
  return (
    <span className="inline-flex h-5 items-center gap-1 whitespace-nowrap rounded-full border border-sky-500/25 bg-sky-500/10 px-2 font-mono text-[10px] font-medium leading-none text-sky-700 dark:border-sky-400/30 dark:bg-sky-400/15 dark:text-sky-300">
      <MonitorSmartphone className="h-3 w-3" />
      <span>Split Screen</span>
    </span>
  );
}

export function SelfHostableBadge({
  compact = false,
  serverStatus,
}: {
  compact?: boolean;
  serverStatus?: string | null;
}) {
  const isOnline = serverStatus === "online";
  return (
    <span
      title={
        serverStatus
          ? `Dedicated server provisioned (${serverStatus})`
          : "Dedicated server supported on your home server via Squad Deck"
      }
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full border font-mono font-semibold leading-none",
        isOnline
          ? "border-teal-500/40 bg-teal-500/15 text-teal-700 dark:border-teal-400/40 dark:bg-teal-400/15 dark:text-teal-300"
          : "border-amber-500/30 bg-amber-500/12 text-amber-700 dark:border-amber-400/35 dark:bg-amber-400/15 dark:text-amber-300",
        compact ? "px-2 py-0.5 text-[10px]" : "px-2.5 py-1 text-[11px]"
      )}
    >
      <Server className={compact ? "h-3 w-3" : "h-3.5 w-3.5"} />
      <span>
        {serverStatus
          ? `Server · ${serverStatus.toUpperCase()}`
          : compact
            ? "Self-Hostable"
            : "Dedicated Server Hostable"}
      </span>
    </span>
  );
}
