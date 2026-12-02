import type { RecommendationView } from '@roami/shared';

export function buildPostcardTags(
  postcards: RecommendationView[],
): { tag: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const postcard of postcards) {
    for (const tag of new Set(postcard.tags)) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return [...counts]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => a.tag.localeCompare(b.tag));
}

export function filterPostcards(
  postcards: RecommendationView[],
  selectedTag: string | null,
): RecommendationView[] {
  return selectedTag === null
    ? postcards
    : postcards.filter((postcard) => postcard.tags.includes(selectedTag));
}
