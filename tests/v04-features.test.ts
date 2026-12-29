import { afterAll, describe, expect, test } from "bun:test";
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseEpicFreePromotions } from "../src/lib/providers/epic-free";
import {
  parseCheapSharkCrossStoreDeals,
  parseCheapSharkFreeDeals,
} from "../src/lib/providers/cheapshark";
import { SERVER_CATALOG, getCatalogById } from "../src/lib/servers/catalog";

const prevDb = process.env.DATABASE_PATH;
const testDbPath = join(tmpdir(), `squad-deck-v04-test-${Date.now()}.db`);
process.env.DATABASE_PATH = testDbPath;

const g = globalThis as {
  __squadDeckSqlite?: { close: () => void };
  __squadDeckDrizzle?: unknown;
};
g.__squadDeckSqlite?.close();
g.__squadDeckSqlite = undefined;
g.__squadDeckDrizzle = undefined;

const { db } = await import("../src/db");
const { freeGames } = await import("../src/db/schema");
const { POST: toggleClaim } = await import("../src/app/api/free-games/claim/route");
const { GET: getSchedule, POST: createSchedule, DELETE: deleteSchedule } = await import(
  "../src/app/api/schedule/route"
);
const { POST: rsvpSchedule } = await import(
  "../src/app/api/schedule/[id]/rsvp/route"
);

afterAll(() => {
  g.__squadDeckSqlite?.close();
  g.__squadDeckSqlite = undefined;
  g.__squadDeckDrizzle = undefined;
  if (prevDb === undefined) delete process.env.DATABASE_PATH;
  else process.env.DATABASE_PATH = prevDb;
  for (const suffix of ["", "-shm", "-wal"]) {
    rmSync(`${testDbPath}${suffix}`, { force: true });
  }
});

describe("v0.4.0 Catalog, Free Games, Deals & Scheduler", () => {
  test("catalog removes Project Zomboid and ships 17 built-in games", () => {
    expect(getCatalogById("project-zomboid")).toBe(undefined);
    expect(getCatalogById("7-days-to-die")).not.toBe(undefined);
    expect(getCatalogById("sons-of-the-forest")).not.toBe(undefined);
    expect(SERVER_CATALOG).toHaveLength(17);
  });

  test("parses Epic freeGamesPromotions active & upcoming offers", () => {
    const parsed = parseEpicFreePromotions({
      data: {
        Catalog: {
          searchStore: {
            elements: [
              {
                id: "abc123",
                title: "Overcooked Co-op Fun",
                description: "Online multiplayer party game",
                catalogNs: { mappings: [{ pageSlug: "overcooked-fun" }] },
                price: { totalPrice: { discountPrice: 0, fmtPrice: { originalPrice: "฿299" } } },
                promotions: {
                  promotionalOffers: [
                    {
                      promotionalOffers: [
                        {
                          startDate: "2026-12-25T16:00:00Z",
                          endDate: "2027-01-01T16:00:00Z",
                          discountSetting: { discountPercentage: 0 },
                        },
                      ],
                    },
                  ],
                },
              },
              {
                id: "paid1",
                title: "Paid Only Game",
                price: { totalPrice: { discountPrice: 50000 } },
                promotions: { promotionalOffers: [] },
              },
            ],
          },
        },
      },
    });
    expect(parsed).toHaveLength(1);
    expect(parsed[0].store).toBe("epic");
    expect(parsed[0].isCoop).toBe(true);
    expect(parsed[0].originalPriceText).toBe("฿299");
  });

  test("parses CheapShark freebies (excluding always-F2P) and cross-store deals", () => {
    const freebies = parseCheapSharkFreeDeals([
      { dealID: "d1", title: "Temp Free", storeID: "1", salePrice: "0.00", normalPrice: "19.99" },
      { dealID: "d2", title: "Always F2P", storeID: "1", salePrice: "0.00", normalPrice: "0.00" },
    ]);
    expect(freebies).toHaveLength(1);
    expect(freebies[0].store).toBe("steam");

    const deals = parseCheapSharkCrossStoreDeals([
      { dealID: "d3", title: "Valheim", storeID: "7", salePrice: "9.99", normalPrice: "19.99", savings: "50", steamAppID: "892970" },
    ]);
    expect(deals).toHaveLength(1);
    expect(deals[0].storeName).toBe("GOG");
    expect(deals[0].savingsPct).toBe(50);
  });

  test("toggles free game claim status cleanly", async () => {
    db.insert(freeGames)
      .values({
        id: "epic:test1",
        title: "Free Test",
        store: "epic",
        url: "https://store.epicgames.com",
        fetchedAt: Date.now(),
      })
      .run();

    const claimOn = (await (
      await toggleClaim(
        new Request("http://localhost:3000/api/free-games/claim", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ freeGameId: "epic:test1", claimerName: "Pim" }),
        })
      )
    ).json()) as { claimed: boolean };
    expect(claimOn.claimed).toBe(true);

    const claimOff = (await (
      await toggleClaim(
        new Request("http://localhost:3000/api/free-games/claim", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ freeGameId: "epic:test1", claimerName: "Pim" }),
        })
      )
    ).json()) as { claimed: boolean };
    expect(claimOff.claimed).toBe(false);
  });

  test("creates, RSVPs, lists, and deletes a scheduled game night", async () => {
    const createRes = (await (
      await createSchedule(
        new Request("http://localhost:3000/api/schedule", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: "Friday Valheim",
            scheduledAt: Date.now() + 24 * 60 * 60 * 1000,
          }),
        })
      )
    ).json()) as { id: string };

    const rsvpRes = (await (
      await rsvpSchedule(
        new Request(`http://localhost:3000/api/schedule/${createRes.id}/rsvp`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: "Beam", status: "going" }),
        }),
        { params: Promise.resolve({ id: createRes.id }) }
      )
    ).json()) as { rsvps: Array<{ name: string; status: string }> };
    expect(rsvpRes.rsvps).toHaveLength(1);
    expect(rsvpRes.rsvps[0].name).toBe("Beam");

    const listJson = (await (await getSchedule()).json()) as { nights: Array<{ id: string }> };
    expect(listJson.nights.some((n) => n.id === createRes.id)).toBe(true);

    const delRes = await deleteSchedule(
      new Request(`http://localhost:3000/api/schedule?id=${createRes.id}`, {
        method: "DELETE",
      })
    );
    expect(delRes.status).toBe(200);
  });
});
