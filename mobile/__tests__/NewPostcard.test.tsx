import React from 'react';
import { beforeEach, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as api from '../src/api/ApiClient';
import { callApi, resetFixtures } from '../src/api';
import { PlacePicker } from '../src/components/recommendations/PlacePicker';
import { NewPostcardScreen } from '../src/screens/NewPostcardScreen';

jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { SafeAreaView: View };
});

beforeEach(() => {
  jest.restoreAllMocks();
  resetFixtures();
});

it('searches and selects a place using the Explore search', async () => {
  const select = jest.fn();
  await render(<PlacePicker onSelect={select} onCancel={jest.fn()} />);
  await screen.findByRole('button', { name: 'Jazz Alley, music venue' });
  await fireEvent.changeText(screen.getByLabelText('Search places'), 'sunset');
  await screen.findByRole('button', { name: 'Kerry Park, viewpoint' });
  expect(screen.queryByRole('button', { name: 'Seattle Art Museum, museum' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Kerry Park, viewpoint' }));
  expect(select).toHaveBeenCalledWith(
    expect.objectContaining({ id: 'p-kerry' }),
    expect.objectContaining({ name: 'Seattle' }),
  );
});

it('shows an empty result and retries a failed place load', async () => {
  const original = api.callApi;
  let fail = true;
  jest.spyOn(api, 'callApi').mockImplementation((name, request) => {
    if (name === 'listPlaces' && fail) return Promise.reject(new Error('offline'));
    return original(name, request);
  });
  await render(<PlacePicker onSelect={jest.fn()} onCancel={jest.fn()} />);
  await screen.findByText('Could not load places. Try again.');
  fail = false;
  await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
  await screen.findByRole('button', { name: 'Jazz Alley, music venue' });
  await fireEvent.changeText(screen.getByLabelText('Search places'), 'nothing-matches-this');
  await screen.findByText('No places found.');
});

it('offers a retry when recommendation search fails', async () => {
  const original = api.callApi;
  let fail = true;
  jest.spyOn(api, 'callApi').mockImplementation((name, request) => {
    if (name === 'searchRecommendations' && fail) return Promise.reject(new Error('offline'));
    return original(name, request);
  });
  await render(<PlacePicker onSelect={jest.fn()} onCancel={jest.fn()} />);
  await screen.findByRole('button', { name: 'Jazz Alley, music venue' });
  await fireEvent.changeText(screen.getByLabelText('Search places'), 'sunset');
  await screen.findByText('Could not search places. Try again.');
  fail = false;
  await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
  await screen.findByRole('button', { name: 'Kerry Park, viewpoint' });
});

it('requires a place and creates a fixture postcard with every field', async () => {
  const created = jest.fn();
  const calls = jest.spyOn(api, 'callApi');
  await render(<NewPostcardScreen onBack={jest.fn()} onCreated={created} />);
  expect(
    screen.getByRole('button', { name: 'Send postcard' }).props.accessibilityState.disabled,
  ).toBe(true);
  expect(screen.getByText('Location (required)')).toBeTruthy();
  expect(screen.getByText('Choose a location to continue')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Your note'), 'A lovely sunset.');
  await fireEvent.press(screen.getByText('views'));
  await fireEvent.changeText(screen.getByLabelText('Visit date'), '2026-03-04');
  await fireEvent.changeText(
    screen.getByLabelText('Source links'),
    'https://example.com/one\nhttps://example.org/two',
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Choose location' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Kerry Park, viewpoint' }));
  expect(screen.queryByText('Choose a location to continue')).toBeNull();
  expect(
    screen.getByRole('button', { name: 'Send postcard' }).props.accessibilityState.disabled,
  ).toBe(false);
  expect(screen.getByLabelText('Your note').props.value).toBe('A lovely sunset.');
  await fireEvent.press(screen.getByRole('button', { name: 'Send postcard' }));
  await waitFor(() => expect(created).toHaveBeenCalled());
  expect(calls).toHaveBeenCalledWith('createRecommendation', {
    placeId: 'p-kerry',
    description: 'A lovely sunset.',
    tags: ['views'],
    visitDate: '2026-03-04',
    sourceLinks: ['https://example.com/one', 'https://example.org/two'],
  });
  const { recommendations } = await callApi('listMyRecommendations', {});
  expect(recommendations[0]).toEqual(
    expect.objectContaining({
      description: 'A lovely sunset.',
      visitDate: '2026-03-04',
      sourceLinks: ['https://example.com/one', 'https://example.org/two'],
    }),
  );
});

it('preselects a place and keeps the draft after failure, allowing retry', async () => {
  const original = api.callApi;
  let fail = true;
  jest.spyOn(api, 'callApi').mockImplementation((name, request) => {
    if (name === 'createRecommendation' && fail) return Promise.reject(new Error('offline'));
    return original(name, request);
  });
  const created = jest.fn();
  await render(<NewPostcardScreen placeId="p-jazz" onBack={jest.fn()} onCreated={created} />);
  await screen.findByText('Jazz Alley · music venue');
  await fireEvent.changeText(screen.getByLabelText('Your note'), 'Keep this draft');
  await fireEvent.press(screen.getByText('music'));
  await fireEvent.changeText(screen.getByLabelText('Visit date'), '2026-02-01');
  await fireEvent.changeText(screen.getByLabelText('Source links'), 'https://example.com/');
  await fireEvent.press(screen.getByRole('button', { name: 'Send postcard' }));
  await screen.findByText('Could not send your postcard. Try again.');
  expect(screen.getByLabelText('Your note').props.value).toBe('Keep this draft');
  expect(screen.getByLabelText('Visit date').props.value).toBe('2026-02-01');
  expect(screen.getByLabelText('Source links').props.value).toBe('https://example.com/');
  expect(screen.getByRole('button', { name: 'music' }).props.accessibilityState.selected).toBe(
    true,
  );
  fail = false;
  await fireEvent.press(screen.getByRole('button', { name: 'Send postcard' }));
  await waitFor(() => expect(created).toHaveBeenCalled());
});

it('uses the existing validator for optional fields and can change a preselected place', async () => {
  const calls = jest.spyOn(api, 'callApi');
  await render(<NewPostcardScreen placeId="p-jazz" onBack={jest.fn()} onCreated={jest.fn()} />);
  await screen.findByText('Jazz Alley · music venue');
  await fireEvent.changeText(screen.getByLabelText('Your note'), 'A note');
  await fireEvent.changeText(screen.getByLabelText('Visit date'), 'not a date');
  await fireEvent.press(screen.getByRole('button', { name: 'Send postcard' }));
  expect(screen.getByText('Enter the visit date as a valid YYYY-MM-DD date.')).toBeTruthy();
  expect(calls).not.toHaveBeenCalledWith('createRecommendation', expect.anything());
  await fireEvent.changeText(screen.getByLabelText('Visit date'), '');
  await fireEvent.changeText(screen.getByLabelText('Source links'), 'not a link');
  await fireEvent.press(screen.getByRole('button', { name: 'Send postcard' }));
  expect(screen.getByText('Source links must be valid external HTTP or HTTPS URLs.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Choose location' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Kerry Park, viewpoint' }));
  expect(screen.getByText('Kerry Park · viewpoint')).toBeTruthy();
  expect(screen.getByLabelText('Your note').props.value).toBe('A note');
});
