import React from 'react';
import { expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { Root } from '../App';
import { callApi, resetFixtures } from '../src/api';
import { AuthProvider } from '../src/auth/AuthProvider';
import { signUp, subscribeToAuthChanges, type AuthUser } from '../src/auth/AuthService';

jest.mock('../src/auth/AuthService', () => ({
  subscribeToAuthChanges: jest.fn(),
  signIn: jest.fn(),
  signUp: jest.fn(),
  signOut: jest.fn(),
  sendPasswordReset: jest.fn(),
}));
jest.mock('expo-router', () => {
  const React = require('react');
  const { Text } = require('react-native');
  const Stack = ({ children }: { children: React.ReactNode }) => children;
  Stack.Protected = ({ guard, children }: { guard: boolean; children: React.ReactNode }) =>
    guard ? children : null;
  Stack.Screen = ({ name }: { name: string }) => {
    if (name === 'sign-in') {
      return React.createElement(require('../src/auth/AuthScreens').AuthScreen);
    }
    return name === '(tabs)' ? React.createElement(Text, null, 'Main app') : null;
  };
  return { Stack };
});

it('opens username setup after sign-up without racing the profile name', async () => {
  resetFixtures();
  let notify: (user: AuthUser | null) => void = () => {};
  jest.mocked(subscribeToAuthChanges).mockImplementation((callback) => {
    notify = callback;
    callback(null);
    return () => {};
  });
  let finishSignup: (user: AuthUser) => void = () => {};
  const signedIn = { uid: 'new-user', email: 'roamer@example.com', displayName: 'Roamer' };
  jest.mocked(signUp).mockImplementation(() => {
    notify({ ...signedIn, displayName: null });
    return new Promise((resolve) => {
      finishSignup = resolve;
    });
  });

  await render(
    <AuthProvider>
      <Root fontsReady />
    </AuthProvider>,
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Create account' }));
  await fireEvent.changeText(screen.getByLabelText('Name'), 'Roamer');
  await fireEvent.changeText(screen.getByLabelText('Email'), 'roamer@example.com');
  await fireEvent.changeText(screen.getByLabelText('Password'), 'secret1');
  await fireEvent.press(screen.getByRole('button', { name: 'Create account' }));
  expect(screen.queryByText('Choose a username')).toBeNull();
  expect(screen.queryByText('Main app')).toBeNull();

  await act(() => finishSignup(signedIn));
  expect(await screen.findByText('Choose a username')).toBeTruthy();
  expect(await callApi('getProfile', {})).toMatchObject({ profile: { name: 'Roamer' } });
  await fireEvent.changeText(screen.getByLabelText('Username'), 'roamer');
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  expect(await screen.findByText('Main app')).toBeTruthy();
});
