import { describe, expect, test } from "bun:test";
import {
  allocateFreePort,
  generateDockerComposeSnippet,
  getCatalogByAppId,
  getCatalogById,
  SERVER_CATALOG,
} from "../src/lib/servers/catalog";

describe("Squad Deck Dedicated Server Catalog", () => {
  test("matches Steam AppIDs for known self-hostable games", () => {
    expect(getCatalogByAppId(105600)?.id).toBe("terraria");
    expect(getCatalogByAppId(892970)?.id).toBe("valheim");
    expect(getCatalogByAppId(1623730)?.id).toBe("palworld");
    expect(getCatalogByAppId(251570)?.id).toBe("7-days-to-die");
    expect(getCatalogByAppId(108600)).toBe(undefined);
    expect(getCatalogByAppId(99999999)).toBe(undefined);
  });

  test("includes non-Steam Minecraft entry with BlueMap companion port", () => {
    const mc = getCatalogById("minecraft");
    expect(mc).not.toBe(undefined);
    expect(mc?.appid).toBe(null);
    expect(mc?.companionPort).toBe(8100);
    expect(SERVER_CATALOG.length).toBeGreaterThan(9);
  });

  test("allocates next free port when default port is already taken", () => {
    expect(allocateFreePort(25565, [])).toBe(25565);
    expect(allocateFreePort(25565, [25565, 25566])).toBe(25567);
  });

  test("generates valid Docker Compose YAML for Minecraft with mods and memory limit", () => {
    const mc = getCatalogById("minecraft")!;
    const yaml = generateDockerComposeSnippet(
      {
        id: "minecraft-squad",
        catalogId: "minecraft",
        name: "Minecraft Squad",
        containerName: "sd-minecraft-squad",
        image: mc.image,
        flavor: "PAPER",
        version: "1.21.4",
        ramLimitMb: 4096,
        cpuLimit: 2,
        hostPort: 25565,
        protocol: "tcp",
        idleTimeoutMinutes: 30,
        maxPlayers: 10,
        mods: ["bluemap", "lithium"],
        config: { seed: "123456" },
      },
      mc
    );

    expect(yaml).toContain("image: itzg/minecraft-server:latest");
    expect(yaml).toContain("mem_limit: 4096m");
    expect(yaml).toContain('TYPE: "PAPER"');
    expect(yaml).toContain('VERSION: "1.21.4"');
    expect(yaml).toContain('MODRINTH_PROJECTS: "bluemap,lithium"');
    expect(yaml).toContain("8100:8100/tcp");
    expect(yaml).toContain("stop_grace_period: 60s");
  });
});
