import React from 'react';
import { beforeEach, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { resetFixtures } from '../src/api';
import HomeRoute from '../src/app/(tabs)/home';
import ProfileRoute from '../src/app/(tabs)/profile';
import PostcardsRoute from '../src/app/(tabs)/postcards';
import NewPostcardRoute from '../src/app/new-postcard';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), navigate: jest.fn() },
  useLocalSearchParams: () => ({ from: 'home', placeId: 'p-kerry' }),
  useFocusEffect: (callback: () => void) => {
    const ReactModule = require('react') as typeof import('react');
    ReactModule.useEffect(callback, [callback]);
  },
}));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { SafeAreaView: View };
});
jest.mock('../src/auth/AuthService', () => ({ signOut: jest.fn() }));

beforeEach(() => {
  jest.clearAllMocks();
  resetFixtures();
});

it.each([
  ['home', HomeRoute],
  ['profile', ProfileRoute],
  ['postcards', PostcardsRoute],
] as const)('navigates from the %s + button', async (from, Component) => {
  await render(<Component />);
  await fireEvent.press(screen.getByRole('button', { name: 'Write a postcard' }));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/new-postcard', params: { from } });
});

it('returns home with confirmation after creating a postcard', async () => {
  await render(
    <>
      <HomeRoute />
      <NewPostcardRoute />
    </>,
  );
  await screen.findByText('Kerry Park · viewpoint');
  await fireEvent.changeText(screen.getByLabelText('Your note'), 'A postcard from Home');
  await fireEvent.press(screen.getByRole('button', { name: 'Send postcard' }));
  await waitFor(() => expect(router.back).toHaveBeenCalledTimes(1));
  expect(screen.getByText('Postcard sent!')).toBeTruthy();
});
