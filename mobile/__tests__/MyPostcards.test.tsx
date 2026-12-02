import { beforeEach, expect, it, jest } from '@jest/globals';
import React from 'react';
import { Alert } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import * as api from '../src/api/ApiClient';
import { callApi, resetFixtures } from '../src/api';
import { MyPostcards } from '../src/components/profile/MyPostcards';

beforeEach(() => {
  jest.restoreAllMocks();
  resetFixtures();
});

it('lists the caller’s postcards and deletes one after confirmation', async () => {
  await callApi('createRecommendation', {
    placeId: 'p-jazz',
    description: 'A postcard from the show.',
    tags: ['jazz'],
  });
  const confirm = jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
    buttons?.find((button) => button.text === 'Delete')?.onPress?.();
  });

  await render(<MyPostcards />);
  await screen.findByText('A postcard from the show.');
  expect(screen.getByText('Jazz Alley')).toBeTruthy();

  await fireEvent.press(screen.getByRole('button', { name: 'Delete postcard: Jazz Alley' }));

  expect(confirm).toHaveBeenCalledWith(
    'Delete postcard?',
    'This cannot be undone.',
    expect.any(Array),
  );
  await waitFor(() => expect(screen.queryByText('A postcard from the show.')).toBeNull());
  await expect(callApi('listMyRecommendations', {})).resolves.toEqual({ recommendations: [] });
});

it('shows an empty state when the caller has no postcards', async () => {
  await render(<MyPostcards />);
  expect(await screen.findByText('No postcards yet.')).toBeTruthy();
});

it('shows a retry state after a load error and recovers', async () => {
  jest.spyOn(api, 'callApi').mockRejectedValueOnce(new Error('offline'));

  await render(<MyPostcards />);
  await screen.findByText('Could not load postcards.');

  await fireEvent.press(screen.getByRole('button', { name: 'Retry postcards' }));
  expect(await screen.findByText('No postcards yet.')).toBeTruthy();
  expect(screen.queryByText('Could not load postcards.')).toBeNull();
});

// tapping a tag shows only the postcards with that tag
it('shows only the postcards with the tag you tap', async () => {
  await callApi('createRecommendation', {
    placeId: 'p-jazz',
    description: 'Great show.',
    tags: ['music'],
  });
  await callApi('createRecommendation', {
    placeId: 'p-kerry',
    description: 'Best sunset.',
    tags: ['views'],
  });
  await render(<MyPostcards />);
  await screen.findByText('Great show.');

  // tap "views": only the Kerry Park postcard is left
  await fireEvent.press(screen.getByText('views'));
  expect(screen.getByText('Best sunset.')).toBeTruthy();
  expect(screen.queryByText('Great show.')).toBeNull();

  // tap it again to see all of them
  await fireEvent.press(screen.getByText('views'));
  expect(screen.getByText('Great show.')).toBeTruthy();
});
