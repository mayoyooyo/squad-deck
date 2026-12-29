import { describe, expect, test } from "bun:test";
import familyFixture from "./fixtures/family.json";
import appdetailsFixture from "./fixtures/appdetails.json";
import steamspyFixture from "./fixtures/steamspy.json";
import { parseFamilySharedAppsResponse } from "../src/lib/steam/family";
import { mergeSquadOwnedGames } from "../src/lib/steam/public";
import { parseLibraryImport } from "../src/lib/steam/import";
import { parseStoreAppDetails } from "../src/lib/steam/appdetails";
import { parseSteamSpyAppDetails } from "../src/lib/steam/steamspy";
import { rankDiscoverCandidates } from "../src/lib/steam/recommender";
import { isPlayableTonight } from "../src/lib/utils";
import { CURATED_DISCOVER_CATALOG } from "../src/lib/steam/demo-seed";

describe("Steam Family Adapter (golden fixture)", () => {
  test("parses owned, family-shared, copy counts, and excluded titles accurately", () => {
    const apps = parseFamilySharedAppsResponse(
      familyFixture.response.apps,
      familyFixture.response.owner_steamid
    );
    expect(apps).toHaveLength(3);

    const overcooked = apps.find((a) => a.appid === 1243830)!;
    expect(overcooked.source).toBe("own");
    expect(overcooked.copyCount).toBe(1);
    expect(overcooked.playable).toBe(true);
    expect(overcooked.playtimeMinutes).toBe(420);

    const plateup = apps.find((a) => a.appid === 1599600)!;
    expect(plateup.source).toBe("family");
    expect(plateup.copyCount).toBe(2);
    expect(plateup.playable).toBe(true);

    const excluded = apps.find((a) => a.appid === 999999)!;
    expect(excluded.playable).toBe(false);
    expect(excluded.excludeReason).toContain("Region or DRM");
  });
});

describe("Public Squad Merge & Import Parser", () => {
  test("merges multiple squad members and counts copies accurately", () => {
    const merged = mergeSquadOwnedGames(
      [
        {
          steamId: "76561198000000001",
          games: [{ appid: 892970, name: "Valheim", playtime_forever: 500 }],
        },
        {
          steamId: "76561198000000002",
          games: [
            { appid: 892970, name: "Valheim", playtime_forever: 200 },
            { appid: 1599600, name: "PlateUp!", playtime_forever: 90 },
          ],
        },
      ],
      "76561198000000001"
    );

    const vh = merged.find((g) => g.appid === 892970)!;
    expect(vh.copyCount).toBe(2);
    expect(vh.source).toBe("own");
    expect(vh.playtimeMinutes).toBe(500);

    const pu = merged.find((g) => g.appid === 1599600)!;
    expect(pu.copyCount).toBe(1);
    expect(pu.source).toBe("squad");
  });

  test("parses CSV and JSON library imports", () => {
    const csv = `appid,name,copy_count,source,playtime_minutes
105600,"Terraria",3,own,1200
1016920,"Unrailed!",1,family,0`;
    const parsedCsv = parseLibraryImport(csv, "csv");
    expect(parsedCsv).toHaveLength(2);
    expect(parsedCsv[0].name).toBe("Terraria");
    expect(parsedCsv[0].copyCount).toBe(3);

    const json = JSON.stringify([{ appid: 548430, name: "Deep Rock Galactic", copy_count: 4 }]);
    const parsedJson = parseLibraryImport(json, "json");
    expect(parsedJson).toHaveLength(1);
    expect(parsedJson[0].copyCount).toBe(4);
  });
});

describe("Store appdetails & SteamSpy Enrichment (golden fixtures)", () => {
  test("extracts category 44 Remote Play Together and THB pricing", () => {
    const parsed = parseStoreAppDetails(1243830, appdetailsFixture)!;
    expect(parsed).not.toBeNull();
    expect(parsed.remotePlayTogether).toBe(true);
    expect(parsed.onlineCoop).toBe(true);
    expect(parsed.localCoop).toBe(true);
    expect(parsed.priceThb).toBe(24786);
    expect(parsed.discountPct).toBe(66);
  });

  test("extracts weighted SteamSpy tags and review percentage", () => {
    const parsed = parseSteamSpyAppDetails(steamspyFixture)!;
    expect(parsed).not.toBeNull();
    expect(parsed.reviewPct).toBeCloseTo(85.5, 1);
    expect(parsed.tags[0]).toEqual({ name: "Co-op", votes: 920 });
  });
});

describe("Playable Tonight Smart Filter & Recommender Invariants", () => {
  test("allows 1-copy Remote Play Together for 4 players, requires N copies for Online Co-op only", () => {
    expect(
      isPlayableTonight(
        { playable: 1, copyCount: 1, onlineCoop: 0, remotePlayTogether: 1 },
        4
      )
    ).toBe(true);

    expect(
      isPlayableTonight(
        { playable: 1, copyCount: 2, onlineCoop: 1, remotePlayTogether: 0 },
        4
      )
    ).toBe(false);

    expect(
      isPlayableTonight(
        { playable: 1, copyCount: 4, onlineCoop: 1, remotePlayTogether: 0 },
        4
      )
    ).toBe(true);
  });

  test("recommender strictly excludes already-owned appids and respects THB + Remote Play filters", () => {
    const owned = new Set<number>([1621690, 242760, 1284210]);
    const profile = [
      { tagName: "Survival", weight: 5000 },
      { tagName: "Co-op", weight: 4500 },
      { tagName: "Local Co-Op", weight: 3000 },
    ];

    const recs = rankDiscoverCandidates(CURATED_DISCOVER_CATALOG, owned, profile, {
      remotePlayOnly: true,
      maxPriceThb: 300,
    });

    expect(recs.length).toBeGreaterThan(0);
    for (const r of recs) {
      expect(owned.has(r.appid)).toBe(false);
      expect(r.remotePlayTogether).toBe(true);
      if (r.priceThb !== null) {
        expect(r.priceThb).toBeLessThanOrEqual(30000);
      }
    }
  });
});
