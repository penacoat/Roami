import React from 'react';
import { beforeEach, expect, it, jest } from '@jest/globals';
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { act } from '@testing-library/react-native';

import App from '../App';
import SignIn from '../src/app/sign-in';
import AppTabs from '../src/app/(tabs)/_layout';
import ExploreRoute from '../src/app/(tabs)/index';
import PostcardsRoute from '../src/app/(tabs)/postcards';
import NewTripRoute from '../src/app/(tabs)/trip';
import CreateTripRoute from '../src/app/new-trip';
import ItineraryRoute from '../src/app/itinerary/[tripId]';
import SavedRoute from '../src/app/(tabs)/saved';
import ProfileRoute from '../src/app/(tabs)/profile';
import UserProfileRoute from '../src/app/user/[userId]';
import { callApi, resetFixtures } from '../src/api';
import HomeRoute from '../src/app/(tabs)/home';
import NewPostcardRoute from '../src/app/new-postcard';

jest.mock('../src/cities/citySearch', () => ({
  searchCities: async ({ query }: { query: string }) => ({
    cities: (require('../test-utils/cities').testCities as { name: string }[]).filter(
      (city) => city.name.toLowerCase() === query.trim().toLowerCase(),
    ),
  }),
}));
jest.mock('../src/design/useReducedMotion', () => ({ useReducedMotion: () => true }));
jest.mock('../src/services', () => ({ registerServices: jest.fn() }));
// Font rendering is checked in the actual preview; Jest has no native font asset registry.
jest.mock('expo-font', () => ({
  isLoaded: () => true,
  loadAsync: jest.fn(),
  useFonts: () => [true, null],
}));
jest.mock('../src/auth/AuthService', () => {
  const user = { uid: 'demo-user', displayName: 'Demo', email: 'demo@example.test' };
  let notify: (value: typeof user | null) => void = () => {};
  return {
    signIn: jest.fn(async () => {
      notify(user);
      return user;
    }),
    signUp: jest.fn(async () => {
      notify(user);
      return user;
    }),
    signOut: jest.fn(async () => {
      notify(null);
    }),
    subscribeToAuthChanges: (callback: typeof notify) => {
      notify = callback;
      callback(null);
      return () => {};
    },
  };
});
jest.mock('react-native-maps', () => {
  const ReactModule = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  class Map extends ReactModule.Component<React.PropsWithChildren<{ onMapReady: () => void }>> {
    animateToRegion = jest.fn();
    fitToCoordinates = jest.fn();
    componentDidMount() {
      this.props.onMapReady();
    }
    render() {
      return ReactModule.createElement(View, null, this.props.children);
    }
  }
  return { __esModule: true, default: Map, Marker: View };
});
jest.mock(
  'react-native-safe-area-context',
  () =>
    jest.requireActual<{ default: unknown }>('react-native-safe-area-context/jest/mock').default,
);

beforeEach(() => {
  jest.clearAllMocks();
  resetFixtures();
});

it('protects deep links, signs in, visits the empty profile, switches real screens, opens postcards on the map, and signs out', async () => {
  await renderRouter(
    {
      _layout: App,
      'sign-in': SignIn,
      '(tabs)/_layout': AppTabs,
      '(tabs)/index': ExploreRoute,
      '(tabs)/postcards': PostcardsRoute,
      '(tabs)/trip': NewTripRoute,
      '(tabs)/saved': SavedRoute,
      '(tabs)/profile': ProfileRoute,
      'new-trip': CreateTripRoute,
      'itinerary/[tripId]': ItineraryRoute,
      'user/[userId]': UserProfileRoute,
    },
    { initialUrl: '/postcards' },
  );
  await screen.findByRole('button', { name: 'Sign in' });
  expect(screen).toHavePathname('/sign-in');
  await fireEvent.changeText(screen.getByLabelText('Email'), 'demo@example.test');
  await fireEvent.changeText(screen.getByLabelText('Password'), 'demo-test-password');
  await fireEvent.press(screen.getByText('Sign in'));
  await screen.findByText('Choose a username');
  await fireEvent.press(screen.getByRole('button', { name: 'Sign out' }));
  await screen.findByRole('button', { name: 'Sign in' });
  await fireEvent.changeText(screen.getByLabelText('Email'), 'demo@example.test');
  await fireEvent.changeText(screen.getByLabelText('Password'), 'demo-test-password');
  await fireEvent.press(screen.getByText('Sign in'));
  await screen.findByText('Choose a username');
  await fireEvent.changeText(screen.getByLabelText('Username'), 'demo_user');
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  await screen.findByLabelText('Open Jazz Alley');
  await fireEvent.press(screen.getByLabelText('Profile, tab, 5 of 5'));
  expect(screen.getByRole('header', { name: 'Profile' })).toBeTruthy();
  expect(screen).toHavePathname('/profile');
  await fireEvent.press(screen.getByLabelText('Explore, tab, 1 of 5'));
  await fireEvent.press(screen.getByRole('button', { name: 'Expand places panel' }));
  await fireEvent.changeText(screen.getByLabelText('Search places'), 'jazz');
  await fireEvent.press(screen.getByLabelText('Open Jazz Alley'));
  await fireEvent.press(screen.getByRole('button', { name: 'Save place' }));
  await screen.findByText('Unsave');
  await fireEvent.press(screen.getByLabelText('Saved, tab, 4 of 5'));
  expect(screen).toHavePathname('/saved');
  await screen.findByRole('button', { name: 'Open saved place: Jazz Alley' });
  await fireEvent.press(screen.getByRole('button', { name: 'Unsave Jazz Alley' }));
  await screen.findByText('Save a place in Explore to find it here.');
  await fireEvent.press(screen.getByLabelText('Explore, tab, 1 of 5'));
  await screen.findByRole('button', { name: 'Save place' });
  await fireEvent.press(screen.getByRole('button', { name: 'Save place' }));
  await screen.findByText('Unsave');
  await fireEvent.press(screen.getByLabelText('Saved, tab, 4 of 5'));
  await fireEvent.press(
    await screen.findByRole('button', { name: 'Open saved place: Jazz Alley' }),
  );
  expect(screen).toHavePathname('/');
  await screen.findByText('Unsave');
  await fireEvent.press(screen.getByLabelText('Close place details'));
  await fireEvent.changeText(screen.getByLabelText('Search places'), 'jazz');
  await fireEvent.press(screen.getByLabelText('Postcards, tab, 2 of 5'));
  expect(screen.getByRole('header', { name: 'Postcards' })).toBeTruthy();
  expect(screen).toHavePathname('/postcards');
  await screen.findByLabelText('Read postcard for Jazz Alley by Maya');
  await fireEvent.press(screen.getByLabelText('Read postcard for Jazz Alley by Maya'));
  await screen.findByLabelText('Show photo for Jazz Alley by Maya');
  await fireEvent.press(screen.getByLabelText('Explore, tab, 1 of 5'));
  expect(screen).toHavePathname('/');
  expect(screen.getByLabelText('Search places')).toHaveDisplayValue('jazz');
  await screen.findByRole('button', { name: 'Saved · 1' });
  await fireEvent.press(screen.getByLabelText('Postcards, tab, 2 of 5'));
  await fireEvent.press(screen.getByLabelText('See place: Jazz Alley, recommended by Maya'));
  // Complete the place handoff while another tab is focused; only Explore's params should clear.
  await fireEvent.press(screen.getByLabelText('Itineraries, tab, 3 of 5'));
  await jest.advanceTimersByTimeAsync(250);
  await fireEvent.press(screen.getByLabelText('Explore, tab, 1 of 5'));
  await screen.findByText('Unsave');
  expect(screen).toHavePathname('/');
  await screen.findByRole('header', { name: 'Selected recommendation' });
  await fireEvent.press(screen.getByLabelText('Close place details'));
  expect(await screen.findByLabelText('Search places')).toHaveDisplayValue('');
  await fireEvent.press(screen.getByLabelText('Postcards, tab, 2 of 5'));
  await fireEvent.press(screen.getByLabelText('See place: Jazz Alley, recommended by Maya'));
  await screen.findByText('Unsave');
  await fireEvent.press(screen.getByRole('button', { name: 'Unsave place' }));
  await screen.findByText('Removed from Saved. You can save this place again.');
  await fireEvent.press(screen.getByLabelText('Close place details'));
  await fireEvent.press(screen.getByLabelText('Change city: Seattle'));
  await fireEvent.changeText(screen.getByLabelText('City name'), 'Los Angeles');
  await fireEvent.press(await screen.findByRole('button', { name: /^Select city: Los Angeles/ }));
  await screen.findByText('No Roami places in Los Angeles yet. You can still explore the map.');
  await fireEvent.press(screen.getByLabelText('Postcards, tab, 2 of 5'));
  await screen.findByText('No postcards for Los Angeles yet.');
  await fireEvent.press(screen.getByLabelText('Change city: Los Angeles'));
  await fireEvent.changeText(screen.getByLabelText('City name'), 'Seattle');
  await fireEvent.press(await screen.findByRole('button', { name: /^Select city: Seattle/ }));
  await screen.findByLabelText('See place: Jazz Alley, recommended by Maya');
  await fireEvent.press(screen.getByLabelText('See place: Jazz Alley, recommended by Maya'));
  await screen.findByLabelText('Change city: Seattle');
  await screen.findByLabelText('Close place details');
  await fireEvent.press(screen.getByLabelText('Itineraries, tab, 3 of 5'));
  expect(screen).toHavePathname('/trip');
  await fireEvent.press(await screen.findByRole('button', { name: 'New itinerary' }));
  await screen.findByRole('button', { name: 'Choose city' });
  await fireEvent.press(screen.getByRole('button', { name: 'Choose city' }));
  await fireEvent.press(screen.getByRole('button', { name: /^Select city: Seattle/ }));
  const today = new Date().toLocaleDateString('en-US', { dateStyle: 'full' });
  await fireEvent.press(screen.getByRole('button', { name: today }));
  await fireEvent.press(screen.getByRole('button', { name: today }));
  const create = fireEvent.press(screen.getByRole('button', { name: 'Create trip' }));
  await jest.advanceTimersByTimeAsync(200);
  await create;
  await screen.findByRole('button', { name: 'Explore places to add' });
  const listing = callApi('listTrips', {});
  await jest.advanceTimersByTimeAsync(200);
  expect((await listing).trips.some((trip) => trip.city === 'Seattle')).toBe(true);
  await fireEvent.press(screen.getByRole('button', { name: 'Explore places to add' }));
  await fireEvent.press(await screen.findByLabelText('Open Jazz Alley'));
  await screen.findByLabelText('Close place details');
  await fireEvent.press(screen.getByRole('button', { name: 'Add Jazz Alley to an itinerary' }));
  await fireEvent.press(await screen.findByRole('button', { name: /Seattle.*–/ }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Add place' }));
  await screen.findByText('Added to Seattle · Day 1');
  await fireEvent.press(screen.getByRole('button', { name: 'View itinerary' }));
  await screen.findByRole('button', { name: 'Open Jazz Alley' });
  await fireEvent.press(screen.getByRole('button', { name: 'Explore places to add' }));
  await fireEvent.press(screen.getByLabelText('Profile, tab, 5 of 5'));
  await screen.findByRole('button', { name: 'Sign out' });
  await fireEvent.press(screen.getByRole('button', { name: 'Sign out' }));
  await screen.findByRole('button', { name: 'Sign in' });
  expect(screen).toHavePathname('/sign-in');
  expect(screen.queryByLabelText('Postcards, tab, 2 of 5')).toBeNull();
}, 20000);

it('creates a postcard from Profile and returns to a refreshed list', async () => {
  await renderRouter(
    {
      _layout: App,
      'sign-in': SignIn,
      '(tabs)/_layout': AppTabs,
      '(tabs)/home': HomeRoute,
      '(tabs)/index': ExploreRoute,
      '(tabs)/postcards': PostcardsRoute,
      '(tabs)/trip': NewTripRoute,
      '(tabs)/saved': SavedRoute,
      '(tabs)/profile': ProfileRoute,
      'new-trip': CreateTripRoute,
      'new-postcard': NewPostcardRoute,
      'itinerary/[tripId]': ItineraryRoute,
      'user/[userId]': UserProfileRoute,
    },
    { initialUrl: '/' },
  );
  await screen.findByRole('button', { name: 'Sign in' });
  await fireEvent.changeText(screen.getByLabelText('Email'), 'demo@example.test');
  await fireEvent.changeText(screen.getByLabelText('Password'), 'demo-test-password');
  await fireEvent.press(screen.getByText('Sign in'));
  await screen.findByText('Choose a username');
  await fireEvent.changeText(screen.getByLabelText('Username'), 'demo_user');
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  await screen.findByLabelText('Open Jazz Alley');
  await fireEvent.press(screen.getByLabelText('Profile, tab, 6 of 6'));
  await screen.findByText('No postcards yet.');
  await fireEvent.press(screen.getByRole('button', { name: 'Write a postcard' }));
  expect(screen).toHavePathname('/new-postcard');
  await fireEvent.press(screen.getByRole('button', { name: 'Choose location' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Kerry Park, viewpoint' }));
  await fireEvent.changeText(screen.getByLabelText('Your note'), 'A new postcard from my profile.');
  const sending = fireEvent.press(screen.getByRole('button', { name: 'Send postcard' }));
  await jest.advanceTimersByTimeAsync(300);
  await sending;
  expect(screen).toHavePathname('/profile');
  await screen.findByText('A new postcard from my profile.');
  expect(screen.getByText('Postcard sent!')).toBeTruthy();
}, 20000);

it('opens author profiles from feed, search results and place details, and opens my profile for my own postcard', async () => {
  await renderRouter({
    _layout: App,
    'sign-in': SignIn,
    '(tabs)/_layout': AppTabs,
    '(tabs)/index': ExploreRoute,
    '(tabs)/postcards': PostcardsRoute,
    '(tabs)/trip': NewTripRoute,
    '(tabs)/saved': SavedRoute,
    '(tabs)/profile': ProfileRoute,
    'new-trip': CreateTripRoute,
    'itinerary/[tripId]': ItineraryRoute,
    'user/[userId]': UserProfileRoute,
  });
  await screen.findByRole('button', { name: 'Sign in' });
  await fireEvent.changeText(screen.getByLabelText('Email'), 'demo@example.test');
  await fireEvent.changeText(screen.getByLabelText('Password'), 'demo-test-password');
  await fireEvent.press(screen.getByText('Sign in'));
  await screen.findByText('Choose a username');
  await fireEvent.changeText(screen.getByLabelText('Username'), 'demo_user');
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  await screen.findByLabelText('Open Jazz Alley');
  await fireEvent.press(screen.getByLabelText('Postcards, tab, 2 of 5'));
  await screen.findByLabelText('Read postcard for Jazz Alley by Maya');
  await fireEvent.press(screen.getAllByRole('button', { name: 'View profile: Maya' })[0]);
  await screen.findByText('@maya_travels');
  expect(screen).toHavePathname('/user/u-maya');
  await fireEvent.press(screen.getByRole('button', { name: '‹ Back' }));

  await fireEvent.press(screen.getAllByRole('button', { name: 'Follow Maya' })[0]);
  await screen.findAllByRole('button', { name: 'Unfollow Maya' });
  await fireEvent.press(screen.getByRole('button', { name: 'Following' }));
  await fireEvent.press((await screen.findAllByRole('button', { name: 'View profile: Maya' }))[0]);
  await screen.findByText('@maya_travels');
  expect(screen).toHavePathname('/user/u-maya');
  await fireEvent.press(screen.getByRole('button', { name: '‹ Back' }));

  await fireEvent.press(screen.getByLabelText('Explore, tab, 1 of 5'));
  await fireEvent.press(screen.getByRole('button', { name: 'Expand places panel' }));
  await fireEvent.changeText(screen.getByLabelText('Search places'), 'jazz');
  await fireEvent.press(await screen.findByRole('button', { name: 'View profile: Maya' }));
  await screen.findByText('@maya_travels');
  await fireEvent.press(screen.getByRole('button', { name: '‹ Back' }));
  await fireEvent.press(await screen.findByLabelText('Open Jazz Alley'));
  await fireEvent.press(await screen.findByRole('button', { name: 'View profile: Maya' }));
  await screen.findByText('@maya_travels');
  await fireEvent.press(screen.getByRole('button', { name: '‹ Back' }));

  const created = callApi('createRecommendation', {
    placeId: 'p-jazz',
    description: 'My visit',
    tags: ['jazz'],
  });
  await jest.advanceTimersByTimeAsync(200);
  await created;
  await fireEvent.press(screen.getByLabelText('Postcards, tab, 2 of 5'));
  await fireEvent.press(screen.getByRole('button', { name: 'Postcards' }));
  await act(() => screen.getByTestId('postcards-list').props.refreshControl.props.onRefresh());
  await screen.findByLabelText('Read postcard for Jazz Alley by Test User');
  await fireEvent.press(screen.getAllByRole('button', { name: 'View profile: Test User' })[0]);
  await screen.findByRole('header', { name: 'Profile' });
  expect(screen).toHavePathname('/profile');
}, 20000);
