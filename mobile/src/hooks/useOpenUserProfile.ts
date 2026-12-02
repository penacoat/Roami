import { router } from 'expo-router';
import { useCallback } from 'react';
import { Alert } from 'react-native';

import { callApi, getApiMode } from '../api';
import { useAuth } from '../auth/AuthProvider';

export function useOpenUserProfile() {
  const { user } = useAuth();
  return useCallback(
    (userId: string) => {
      async function open() {
        try {
          const ownId =
            getApiMode() === 'fixtures' ? (await callApi('getProfile', {})).profile.id : user?.uid;
          if (userId === ownId) router.navigate('/profile');
          else router.push({ pathname: '/user/[userId]', params: { userId } });
        } catch {
          Alert.alert('Could not open profile', 'Please try again.');
        }
      }
      void open();
    },
    [user?.uid],
  );
}
