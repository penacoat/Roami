import React from 'react';
import { beforeEach, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { callApi, resetFixtures } from '../src/api';
import { RECOMMENDATIONS } from '../src/api/fixtureData';
import { UserProfileScreen } from '../src/screens/UserProfileScreen';

jest.mock('../src/api', () => {
  const actual = jest.requireActual<typeof import('../src/api')>('../src/api');
  return { ...actual, callApi: jest.fn(actual.callApi) };
});

beforeEach(() => {
  resetFixtures();
  jest.clearAllMocks();
});

async function open(userId = 'u-maya') {
  await render(<UserProfileScreen userId={userId} onBack={jest.fn()} onOpenPlace={jest.fn()} />);
}

it('shows a public profile and filters postcards with toggleable tag chips', async () => {
  await open();
  expect(await screen.findByText('@maya_travels')).toBeTruthy();
  expect(screen.getByText('All (4)')).toBeTruthy();
  expect(screen.getAllByLabelText(/^Read postcard for/)).toHaveLength(4);
  const chip = screen.getByRole('button', { name: 'jazz (1)' });
  await fireEvent.press(chip);
  expect(screen.getAllByLabelText(/^Read postcard for/)).toHaveLength(1);
  expect(screen.getByLabelText('Read postcard for Jazz Alley by Maya')).toBeTruthy();
  await fireEvent.press(chip);
  expect(screen.getAllByLabelText(/^Read postcard for/)).toHaveLength(4);
  expect(screen.queryByText('Delete')).toBeNull();
});

it('shows an empty profile and a retryable error', async () => {
  jest.mocked(callApi).mockRejectedValueOnce(new Error('offline'));
  await open('fixture-user');
  expect(await screen.findByText('Could not load this profile.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('No postcards yet.')).toBeTruthy();
});

it('shows the filtered empty state if a refresh removes the selected tag', async () => {
  await open();
  await screen.findByText('@maya_travels');
  await fireEvent.press(screen.getByRole('button', { name: 'jazz (1)' }));
  const postcard = RECOMMENDATIONS.find((item) => item.id === 'r1');
  if (!postcard) throw new Error('Missing fixture postcard.');
  const tags = postcard.tags;
  try {
    postcard.tags = tags.filter((tag) => tag !== 'jazz');
    await fireEvent(screen.getByTestId('user-profile-postcards'), 'refresh');
    expect(await screen.findByText('No postcards with this tag')).toBeTruthy();
  } finally {
    postcard.tags = tags;
  }
});
