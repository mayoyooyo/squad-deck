export interface FreeGameEntry {
  id: string;
  title: string;
  store: "epic" | "steam" | "gog" | "other";
  url: string;
  imageUrl: string | null;
  isCoop: boolean;
  originalPriceText: string | null;
  startsAt: number | null;
  expiresAt: number | null;
}

interface EpicOffer {
  id?: string;
  title?: string;
  description?: string;
  urlSlug?: string;
  productSlug?: string;
  keyImages?: Array<{ type?: string; url?: string }>;
  price?: {
    totalPrice?: {
      discountPrice?: number;
      originalPrice?: number;
      fmtPrice?: { originalPrice?: string };
    };
  };
  catalogNs?: { mappings?: Array<{ pageSlug?: string }> };
  offerMappings?: Array<{ pageSlug?: string }>;
  promotions?: {
    promotionalOffers?: Array<{
      promotionalOffers?: Array<{
        startDate?: string;
        endDate?: string;
        discountSetting?: { discountPercentage?: number };
      }>;
    }>;
    upcomingPromotionalOffers?: Array<{
      promotionalOffers?: Array<{
        startDate?: string;
        endDate?: string;
        discountSetting?: { discountPercentage?: number };
      }>;
    }>;
  };
}

const COOP_HINT_RE = /\b(co-op|coop|multiplayer|online|party|friends|survival|squad)\b/i;

export function parseEpicFreePromotions(raw: unknown): FreeGameEntry[] {
  const elements = (
    raw as { data?: { Catalog?: { searchStore?: { elements?: EpicOffer[] } } } }
  )?.data?.Catalog?.searchStore?.elements;

  if (!Array.isArray(elements)) return [];

  const results: FreeGameEntry[] = [];
  for (const el of elements) {
    if (!el.id || !el.title) continue;

    const activeOffer = el.promotions?.promotionalOffers?.[0]?.promotionalOffers?.find(
      (o) => o.discountSetting?.discountPercentage === 0
    );
    const upcomingOffer =
      el.promotions?.upcomingPromotionalOffers?.[0]?.promotionalOffers?.find(
        (o) => o.discountSetting?.discountPercentage === 0
      );
    const discountPrice = el.price?.totalPrice?.discountPrice;
    const isFreeNow = Boolean(activeOffer) && (discountPrice === 0 || discountPrice === undefined);
    const offer = isFreeNow ? activeOffer : upcomingOffer;
    if (!offer) continue;

    const slug =
      el.catalogNs?.mappings?.[0]?.pageSlug ||
      el.offerMappings?.[0]?.pageSlug ||
      el.productSlug ||
      el.urlSlug ||
      "";
    const url = slug
      ? `https://store.epicgames.com/en-US/p/${slug.replace(/\/home$/, "")}`
      : "https://store.epicgames.com/en-US/free-games";

    const imageUrl =
      el.keyImages?.find((i) => i.type === "OfferImageWide" || i.type === "DieselStoreFrontWide")
        ?.url ||
      el.keyImages?.[0]?.url ||
      null;

    results.push({
      id: `epic:${el.id}`,
      title: el.title.trim(),
      store: "epic",
      url,
      imageUrl,
      isCoop: COOP_HINT_RE.test(`${el.title} ${el.description || ""}`),
      originalPriceText: el.price?.totalPrice?.fmtPrice?.originalPrice || null,
      startsAt: offer.startDate ? Date.parse(offer.startDate) : null,
      expiresAt: offer.endDate ? Date.parse(offer.endDate) : null,
    });
  }
  return results;
}

export async function fetchEpicFreeGamesTH(): Promise<FreeGameEntry[]> {
  const url =
    "https://store-site-backend-static-ipv4.ak.epicgames.com/freeGamesPromotions?locale=th&country=TH&allowCountries=TH";
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
  });
  if (!res.ok) return [];
  const raw = await res.json();
  return parseEpicFreePromotions(raw);
}
