import React from 'react';
import { beforeEach, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { callApi, resetFixtures } from '../src/api';
import { RECOMMENDATIONS } from '../src/api/fixtureData';
import { matchesInterests } from '../src/components/recommendations/forYou';
import { RecommendationsScreen } from '../src/components/recommendations/recommendationsScreen';
import { SavedPlacesScreen } from '../src/screens/SavedPlacesScreen';

// stand-in so there's no sign in
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { SafeAreaView: View };
});

beforeEach(() => {
  resetFixtures();
});

const jazz = RECOMMENDATIONS[0]; // tags: jazz, live music, nightlife
const kerry = RECOMMENDATIONS[1]; // tags: views, sunset, free

// shows postcards that match your interests
it('matches a postcard to your interests by tag', () => {
  expect(matchesInterests(jazz, ['jazz'])).toBe(true);
  expect(matchesInterests(jazz, ['music'])).toBe(true); // "music" is part of "live music"
  expect(matchesInterests(kerry, ['coffee'])).toBe(false);
  expect(matchesInterests(kerry, [])).toBe(false);
});

// shows the postcards the match your interests
it('labels postcards that match your interests', async () => {
  // the sample profile likes jazz and coffee
  await render(<RecommendationsScreen onOpenPlace={() => {}} />);
  await screen.findByLabelText('Read postcard for Jazz Alley by Maya');
  const matching = RECOMMENDATIONS.filter((rec) => matchesInterests(rec, ['jazz', 'coffee']));
  expect(screen.getAllByText('★ For you · matches your interests')).toHaveLength(matching.length);
});

// save postcard from feed
it('saves a postcard from the feed', async () => {
  await render(<RecommendationsScreen onOpenPlace={() => {}} />);
  await fireEvent.press(await screen.findByLabelText('Save postcard for Kerry Park'));
  await screen.findByLabelText('Unsave postcard for Kerry Park');

  const { saved } = await callApi('listSavedPlaces', {});
  const kerrySave = saved.find((item) => item.place.id === 'p-kerry');
  expect(kerrySave?.recommendations.map((rec) => rec.id)).toEqual([kerry.id]);

  // tap the bookmark again to unsave it
  await fireEvent.press(screen.getByLabelText('Unsave postcard for Kerry Park'));
  await screen.findByLabelText('Save postcard for Kerry Park');
  const after = await callApi('listSavedPlaces', {});
  const kerryAfter = after.saved.find((item) => item.place.id === 'p-kerry');
  expect(kerryAfter?.recommendations ?? []).toEqual([]);
});

// show postcard text on saved tab
it('shows what each saved postcard says on the Saved tab', async () => {
  await callApi('savePlace', { placeId: 'p-jazz', recommendationId: jazz.id });
  await render(<SavedPlacesScreen refreshKey={1} onExplore={() => {}} onOpenPlace={() => {}} />);
  expect(await screen.findByText(`Maya: “${jazz.description}”`)).toBeTruthy();
});
