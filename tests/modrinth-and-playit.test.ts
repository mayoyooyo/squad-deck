import { describe, expect, it } from "bun:test";
import {
  buildModrinthSearchUrl,
  classifyModrinthSide,
  resolveModrinthProjectType,
} from "../src/lib/servers/modrinth";
import {
  buildPlayitDashboardUrl,
  getPlayitTunnelPreset,
  parsePlayitLogs,
  redactPlayitSecrets,
} from "../src/lib/servers/playit";

describe("Modrinth helper", () => {
  it("maps paper to plugin and fabric/neoforge/forge to mod", () => {
    expect(resolveModrinthProjectType("PAPER")).toBe("plugin");
    expect(resolveModrinthProjectType("fabric")).toBe("mod");
    expect(resolveModrinthProjectType("neoforge")).toBe("mod");
    expect(resolveModrinthProjectType("forge")).toBe("mod");
  });

  it("classifies client-only mods as incompatible with dedicated servers", () => {
    const sodium = classifyModrinthSide("required", "unsupported");
    expect(sodium.sideLabel).toBe("Client Only");
    expect(sodium.serverCompatible).toBe(false);

    const serverOnly = classifyModrinthSide("unsupported", "required");
    expect(serverOnly.sideLabel).toBe("Server Only");
    expect(serverOnly.serverCompatible).toBe(true);

    const both = classifyModrinthSide("required", "required");
    expect(both.sideLabel).toBe("Client + Server");
    expect(both.serverCompatible).toBe(true);

    const optional = classifyModrinthSide("optional", "optional");
    expect(optional.sideLabel).toBe("Server Ready");
    expect(optional.serverCompatible).toBe(true);
  });

  it("builds Modrinth search URL with loader, version, category, and side facets", () => {
    const built = buildModrinthSearchUrl({
      query: "chunky",
      version: "1.21.4",
      loader: "paper",
      category: "utility",
      sort: "downloads",
      side: "compatible",
      page: 2,
      limit: 12,
    });
    expect(built.projectType).toBe("plugin");
    const u = new URL(built.url);
    expect(u.origin + u.pathname).toBe("https://api.modrinth.com/v2/search");
    expect(u.searchParams.get("query")).toBe("chunky");
    expect(u.searchParams.get("offset")).toBe("12");
    expect(u.searchParams.get("limit")).toBe("12");
    const facets = JSON.parse(u.searchParams.get("facets") || "[]") as string[][];
    expect(facets).toContainEqual(["project_type:plugin"]);
    expect(facets).toContainEqual(["versions:1.21.4"]);
    expect(facets).toContainEqual(["categories:paper"]);
    expect(facets).toContainEqual(["categories:utility"]);
    expect(facets).toContainEqual(["server_side:required", "server_side:optional"]);
  });

  it("skips version facet for LATEST and allows unfiltered all side mode", () => {
    const built = buildModrinthSearchUrl({
      version: "LATEST",
      loader: "fabric",
      side: "all",
    });
    const facets = JSON.parse(new URL(built.url).searchParams.get("facets") || "[]") as string[][];
    expect(facets).toEqual([["project_type:mod"], ["categories:fabric"]]);
  });
});

describe("playit.gg log parser & redaction", () => {
  it("extracts agent metadata, tunnel counts, claim URL, and last error safely", () => {
    const sample = [
      '2026-12-29T14:28:11Z INFO playitd::daemon: Starting playitd version=2.1.0',
      '2026-12-29T14:28:13Z INFO playitd::daemon: playit connected; tunnels loaded agent_id=6132c15a-9078-4116-888e-a00eaca2e31c tunnel_count=2 pending_tunnel_count=1 disabled_tunnel_count=0 account_status="verified"',
      '2026-12-29T14:28:15Z INFO claim: visit https://playit.gg/claim/abc-123_XYZ to claim',
      '2026-12-31T05:52:16Z ERROR playit_api_client: failed SECRET_KEY=deadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef token=mysecret Connection reset by peer',
    ].join("\n");

    const parsed = parsePlayitLogs(sample);
    expect(parsed.connected).toBe(true);
    expect(parsed.agentId).toBe("6132c15a-9078-4116-888e-a00eaca2e31c");
    expect(parsed.accountStatus).toBe("verified");
    expect(parsed.tunnelCount).toBe(2);
    expect(parsed.pendingTunnelCount).toBe(1);
    expect(parsed.disabledTunnelCount).toBe(0);
    expect(parsed.claimUrl).toBe("https://playit.gg/claim/abc-123_XYZ");
    expect(parsed.lastError).toBeTruthy();
    expect(parsed.lastError).not.toContain("deadbeef");
    expect(parsed.lastError).not.toContain("mysecret");
    expect(parsed.lastError).toContain("REDACTED");
  });

  it("redacts long hex secrets and builds dashboard URL", () => {
    const clean = redactPlayitSecrets("api_key=abc123 7e6aa4c68a14ee1db297018199b8b26a12c2aebed4fca071946fafd652d97449");
    expect(clean).not.toContain("abc123");
    expect(clean).not.toContain("7e6aa4c68a");
    expect(buildPlayitDashboardUrl("6132c15a-9078-4116-888e-a00eaca2e31c")).toBe(
      "https://playit.gg/account/agents/6132c15a-9078-4116-888e-a00eaca2e31c"
    );
    expect(buildPlayitDashboardUrl(null)).toBe("https://playit.gg/account/agents");
  });

  it("returns tunnel presets for minecraft and core-keeper", () => {
    expect(getPlayitTunnelPreset("minecraft").tunnelType).toBe("Minecraft Java");
    expect(getPlayitTunnelPreset("minecraft").protocol).toBe("tcp");
    expect(getPlayitTunnelPreset("core-keeper").protocol).toBe("udp");
  });
});
