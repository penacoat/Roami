import React from 'react';
import { Text } from 'react-native';
import { beforeEach, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { callApi, resetFixtures } from '../src/api';
import { signOut } from '../src/auth/AuthService';
import { setProfileSignupPending } from '../src/auth/profileSetup';
import { UsernameGate } from '../src/auth/UsernameGate';

jest.mock('../src/auth/AuthService', () => ({ signOut: jest.fn() }));
jest.mock('../src/api', () => {
  const actual = jest.requireActual<typeof import('../src/api')>('../src/api');
  return { ...actual, callApi: jest.fn(actual.callApi) };
});

beforeEach(() => {
  resetFixtures();
  setProfileSignupPending(false);
  jest.clearAllMocks();
  jest.mocked(signOut).mockResolvedValue();
});

async function openGate() {
  await render(
    <UsernameGate>
      <Text>Main app</Text>
    </UsernameGate>,
  );
}

it('requires a username and shows existing validation and taken-name errors', async () => {
  await openGate();
  await screen.findByText('Choose a username');
  expect(screen.queryByText('Main app')).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('Username'), 'ab');
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  expect(await screen.findByText(/Usernames are 3 to 20 characters/)).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Username'), '@MAYA_TRAVELS');
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  expect(await screen.findByText('@maya_travels is taken. Try another username.')).toBeTruthy();
  expect(screen.queryByText('Main app')).toBeNull();
});

it('continues to the app after the existing claim succeeds', async () => {
  await openGate();
  await screen.findByText('Choose a username');
  await fireEvent.changeText(screen.getByLabelText('Username'), '  @New_User ');
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  expect(await screen.findByText('Main app')).toBeTruthy();
  expect(await callApi('getProfile', {})).toMatchObject({ profile: { username: 'new_user' } });
});

it('lets the user sign out without choosing a name', async () => {
  await openGate();
  await screen.findByText('Choose a username');
  await fireEvent.press(screen.getByRole('button', { name: 'Sign out' }));
  expect(signOut).toHaveBeenCalledTimes(1);
});

it('allows sign out while profile loading is stalled', async () => {
  jest.mocked(callApi).mockImplementationOnce(() => new Promise<never>(() => {}));
  await openGate();
  expect(screen.getByText('Loading your profile…')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Sign out' }));
  expect(signOut).toHaveBeenCalledTimes(1);
});

it('allows sign out while a username claim is stalled', async () => {
  await openGate();
  await screen.findByText('Choose a username');
  jest.mocked(callApi).mockImplementationOnce(() => new Promise<never>(() => {}));
  await fireEvent.changeText(screen.getByLabelText('Username'), 'traveler');
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Sign out' }));
  expect(signOut).toHaveBeenCalledTimes(1);
});

it('shows sign-out failures instead of trapping the user silently', async () => {
  jest.mocked(signOut).mockRejectedValueOnce(new Error('offline'));
  await openGate();
  await screen.findByText('Choose a username');
  await fireEvent.press(screen.getByRole('button', { name: 'Sign out' }));
  expect(await screen.findByText('Could not sign out. Try again.')).toBeTruthy();
});

it('lets an existing user with a username into the app', async () => {
  await callApi('setUsername', { username: 'existing_user' });
  await openGate();
  expect(await screen.findByText('Main app')).toBeTruthy();
  expect(screen.queryByText('Choose a username')).toBeNull();
});

it('waits for sign-up profile setup before checking the profile', async () => {
  setProfileSignupPending(true);
  await openGate();
  expect(callApi).not.toHaveBeenCalled();
  await act(() => setProfileSignupPending(false));
  expect(await screen.findByText('Choose a username')).toBeTruthy();
});

it('blocks the app on profile failure and allows retry or sign out', async () => {
  const warning = jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.mocked(callApi).mockRejectedValueOnce(new Error('offline'));
  await openGate();
  expect(await screen.findByText(/Could not load your profile/)).toBeTruthy();
  expect(screen.queryByText('Main app')).toBeNull();
  expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('Choose a username')).toBeTruthy();
  warning.mockRestore();
});
