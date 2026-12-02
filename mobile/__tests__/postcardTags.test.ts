import { expect, it } from '@jest/globals';
import { RECOMMENDATIONS } from '../src/api/fixtureData';
import { buildPostcardTags, filterPostcards } from '../src/logic/postcardTags';

it('counts each tag once per postcard and filters without changing order', () => {
  const postcards = [
    { ...RECOMMENDATIONS[0], tags: ['jazz', 'coffee', 'jazz'] },
    { ...RECOMMENDATIONS[1], tags: ['jazz'] },
    { ...RECOMMENDATIONS[2], tags: [] },
  ];
  expect(buildPostcardTags(postcards)).toEqual([
    { tag: 'coffee', count: 1 },
    { tag: 'jazz', count: 2 },
  ]);
  expect(filterPostcards(postcards, 'jazz').map((item) => item.id)).toEqual([
    postcards[0].id,
    postcards[1].id,
  ]);
  expect(filterPostcards(postcards, 'missing')).toEqual([]);
  expect(filterPostcards(postcards, null)).toEqual(postcards);
});
