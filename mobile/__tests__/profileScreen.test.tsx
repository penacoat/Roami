import { beforeEach, expect, it, jest } from '@jest/globals';
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { callApi, resetFixtures } from '../src/api';
import { ProfileScreen } from '../src/screens/ProfileScreen';
import { pickProfilePhoto } from '../src/components/profile/profilePhotos';

// stand-ins so the test doesn't need real sign-in or a real photo library
jest.mock('../src/auth/AuthService', () => ({ signOut: jest.fn() }));
jest.mock('../src/components/profile/profilePhotos', () => ({
  getProfilePhoto: jest.fn(() => null),
  pickProfilePhoto: jest.fn(),
}));

beforeEach(() => {
  resetFixtures();
});

// opens the Profile tab and waits for the profile to load
async function openProfile() {
  await render(<ProfileScreen onSignOut={async () => {}} />);
  await screen.findByText('Edit profile');
  const { profile } = await callApi('getProfile', {});
  await screen.findByText(profile.name);
}

// opens the edit form
async function openEditForm() {
  await openProfile();
  await fireEvent.press(screen.getByText('Edit profile'));
}

// saves and updates the profile
it('shows the profile, then saves changes from the edit form', async () => {
  await openEditForm();
  await fireEvent.changeText(screen.getByLabelText('Name'), 'Banara');
  await fireEvent.changeText(screen.getByLabelText('Username'), '@banara_travels');
  await fireEvent.changeText(screen.getByLabelText('Bio'), 'Exchange student who loves cafes.');
  await fireEvent.press(screen.getByText('museums'));
  await fireEvent.press(screen.getByText('books'));
  await fireEvent.press(screen.getByText('books')); // tapping again removes it
  await fireEvent.press(screen.getByText('Save profile'));
  await screen.findByText('Saved!');

  // back to the profile view, showing the new info
  expect(screen.getByText('Banara')).toBeTruthy();
  expect(screen.getByText('@banara_travels')).toBeTruthy();

  const { profile } = await callApi('getProfile', {});
  expect(profile.name).toBe('Banara');
  expect(profile.username).toBe('banara_travels');
  expect(profile.bio).toBe('Exchange student who loves cafes.');
  expect(profile.interests).toContain('museums');
  expect(profile.interests).not.toContain('books');
});

// username that's being used
it('shows why a username was not saved', async () => {
  await openEditForm();
  await fireEvent.changeText(screen.getByLabelText('Username'), 'maya_travels');
  await fireEvent.press(screen.getByText('Save profile'));
  expect(await screen.findByText('@maya_travels is taken. Try another username.')).toBeTruthy();
});

// there's no name being saved
it('asks for a name before saving', async () => {
  await openEditForm();
  await fireEvent.changeText(screen.getByLabelText('Name'), '   ');
  await fireEvent.press(screen.getByText('Save profile'));
  expect(screen.getByText('Please enter a name.')).toBeTruthy();
});

// finding and searching for other travelers
it('finds people by username and follows them', async () => {
  await openEditForm();
  await fireEvent.changeText(screen.getByLabelText('Search usernames'), 'maya');
  await fireEvent.press(screen.getByText('Search'));
  await screen.findByText('@maya_travels');
  await fireEvent.press(screen.getByText('Follow'));
  await screen.findByText('Following');

  // tap Maya to see her profile
  await fireEvent.press(screen.getByLabelText("View Maya's profile"));
  expect(screen.getByText('Exchange student. Loves live music.')).toBeTruthy();

  const { userIds } = await callApi('getFollowing', {});
  expect(userIds).toContain('u-maya');
});

// adding a profile photo
it('adds a profile photo', async () => {
  jest.mocked(pickProfilePhoto).mockResolvedValue('file:///photos/me.jpg');
  await openProfile();
  await fireEvent.press(screen.getByText('Add photo'));
  await screen.findByText('Change photo');
  expect(pickProfilePhoto).toHaveBeenCalled();
});
