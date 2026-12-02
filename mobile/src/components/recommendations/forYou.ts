import type { RecommendationView } from '@roami/shared';

// true if the postcard matches any of your profile interests
// e.g. interest "music" matches the tag "live music"
export function matchesInterests(rec: RecommendationView, interests: string[]): boolean {
  const words = [...rec.tags, rec.place.category];
  for (const interest of interests) {
    for (const word of words) {
      const a = interest.toLowerCase();
      const b = word.toLowerCase();
      if (a.includes(b) || b.includes(a)) return true;
    }
  }
  return false;
}
