export interface LibraryTagProfileItem {
  tagName: string;
  weight: number;
}

export interface DiscoverCandidate {
  appid: number;
  name: string;
  headerImage: string;
  remotePlayTogether: boolean;
  onlineCoop: boolean;
  reviewPct: number | null;
  priceThb: number | null; // satang
  discountPct: number;
  tags: string[];
}

export interface ScoredRecommendation extends DiscoverCandidate {
  score: number;
  matchedTags: string[];
  reason: string;
}

export interface DiscoverFilterOptions {
  customTags?: string[];
  onSaleOnly?: boolean;
  maxPriceThb?: number | null; // in baht (e.g. 300)
  remotePlayOnly?: boolean;
  onlineCoopOnly?: boolean;
  minReviewPct?: number | null;
}

/**
 * Pure tag-affinity recommender that strictly excludes all owned/family appids
 * and scores unowned candidates by tag overlap, review quality, Remote Play bonus, and active deals.
 */
export function rankDiscoverCandidates(
  candidates: DiscoverCandidate[],
  ownedAppIds: Set<number>,
  libraryProfile: LibraryTagProfileItem[],
  options: DiscoverFilterOptions = {}
): ScoredRecommendation[] {
  const customSet = new Set(
    (options.customTags ?? []).map((t) => t.toLowerCase())
  );
  const weightMap = new Map<string, number>();

  if (customSet.size > 0) {
    for (const t of customSet) {
      weightMap.set(t, 100);
    }
  } else {
    const maxWeight = Math.max(1, ...libraryProfile.map((p) => p.weight));
    for (const item of libraryProfile) {
      weightMap.set(item.tagName.toLowerCase(), (item.weight / maxWeight) * 100);
    }
  }

  const results: ScoredRecommendation[] = [];

  for (const candidate of candidates) {
    // Hard invariant: NEVER return an already-owned or family-shared appid
    if (ownedAppIds.has(candidate.appid)) continue;

    if (options.onSaleOnly && candidate.discountPct <= 0) continue;
    if (options.remotePlayOnly && !candidate.remotePlayTogether) continue;
    if (options.onlineCoopOnly && !candidate.onlineCoop) continue;
    if (
      options.minReviewPct !== null &&
      options.minReviewPct !== undefined &&
      (candidate.reviewPct === null || candidate.reviewPct < options.minReviewPct)
    ) {
      continue;
    }
    if (
      options.maxPriceThb !== null &&
      options.maxPriceThb !== undefined &&
      candidate.priceThb !== null &&
      candidate.priceThb > options.maxPriceThb * 100
    ) {
      continue;
    }

    const matchedTags: string[] = [];
    let tagScore = 0;

    for (const tag of candidate.tags) {
      const w = weightMap.get(tag.toLowerCase());
      if (w !== undefined) {
        matchedTags.push(tag);
        tagScore += w;
      }
    }

    if (customSet.size > 0 && matchedTags.length === 0) {
      continue;
    }

    const reviewBonus =
      candidate.reviewPct !== null ? (candidate.reviewPct / 100) * 35 : 10;
    const remotePlayBonus = candidate.remotePlayTogether ? 14 : 0;
    const saleBonus = candidate.discountPct > 0 ? Math.min(20, candidate.discountPct / 3) : 0;

    const score = Math.round((tagScore + reviewBonus + remotePlayBonus + saleBonus) * 10) / 10;

    const reason =
      matchedTags.length > 0
        ? `Matches your tags: ${matchedTags.slice(0, 3).join(", ")}`
        : candidate.remotePlayTogether
          ? "Popular Remote Play Together pick for co-op nights"
          : "Highly rated co-op pick on Steam";

    results.push({
      ...candidate,
      score,
      matchedTags: matchedTags.slice(0, 4),
      reason,
    });
  }

  results.sort((a, b) => b.score - a.score);
  return results;
}
