import { eq } from "drizzle-orm";
import { db } from "@/db";
import { appSettings } from "@/db/schema";
import { APP_CONFIG } from "@/lib/config";
import { safeJsonParse } from "@/lib/utils";

export interface RuntimeSettings {
  defaultLanIp: string;
  defaultTailscaleIp: string;
  defaultPublicAddr: string;
  hostRamMb: number;
  hostRamReserveMb: number;
  defaultIdleTimeoutMinutes: number;
}

const SETTINGS_KEY = "server_defaults";

export function getRuntimeSettings(): RuntimeSettings {
  const defaults: RuntimeSettings = {
    defaultLanIp: APP_CONFIG.DEFAULT_LAN_IP,
    defaultTailscaleIp: APP_CONFIG.DEFAULT_TAILSCALE_IP,
    defaultPublicAddr: APP_CONFIG.DEFAULT_PUBLIC_ADDR,
    hostRamMb: APP_CONFIG.HOST_RAM_MB,
    hostRamReserveMb: APP_CONFIG.HOST_RAM_RESERVE_MB,
    defaultIdleTimeoutMinutes: APP_CONFIG.DEFAULT_IDLE_TIMEOUT_MINUTES,
  };
  try {
    const row = db
      .select()
      .from(appSettings)
      .where(eq(appSettings.key, SETTINGS_KEY))
      .get();
    if (!row) return defaults;
    const saved = safeJsonParse<Partial<RuntimeSettings>>(row.valueJson, {});
    return {
      defaultLanIp:
        typeof saved.defaultLanIp === "string" && saved.defaultLanIp.trim()
          ? saved.defaultLanIp.trim()
          : defaults.defaultLanIp,
      defaultTailscaleIp:
        typeof saved.defaultTailscaleIp === "string" && saved.defaultTailscaleIp.trim()
          ? saved.defaultTailscaleIp.trim()
          : defaults.defaultTailscaleIp,
      defaultPublicAddr:
        typeof saved.defaultPublicAddr === "string"
          ? saved.defaultPublicAddr.trim()
          : defaults.defaultPublicAddr,
      hostRamMb:
        typeof saved.hostRamMb === "number" && saved.hostRamMb >= 2048
          ? Math.round(saved.hostRamMb)
          : defaults.hostRamMb,
      hostRamReserveMb:
        typeof saved.hostRamReserveMb === "number" && saved.hostRamReserveMb >= 512
          ? Math.round(saved.hostRamReserveMb)
          : defaults.hostRamReserveMb,
      defaultIdleTimeoutMinutes:
        typeof saved.defaultIdleTimeoutMinutes === "number" &&
        saved.defaultIdleTimeoutMinutes >= 5
          ? Math.round(saved.defaultIdleTimeoutMinutes)
          : defaults.defaultIdleTimeoutMinutes,
    };
  } catch {
    return defaults;
  }
}

export function updateRuntimeSettings(
  patch: Partial<RuntimeSettings>
): RuntimeSettings {
  const merged: RuntimeSettings = {
    ...getRuntimeSettings(),
    ...patch,
  };
  const now = Date.now();
  db.insert(appSettings)
    .values({
      key: SETTINGS_KEY,
      valueJson: JSON.stringify(merged),
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: appSettings.key,
      set: {
        valueJson: JSON.stringify(merged),
        updatedAt: now,
      },
    })
    .run();
  return merged;
}
