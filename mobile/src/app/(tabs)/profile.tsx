import { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { ProfileScreen } from '../../screens/ProfileScreen';

// reload the profile (like My postcards) every time you open the Profile tab
export default function ProfileRoute() {
  const [refreshKey, setRefreshKey] = useState(0);
  useFocusEffect(useCallback(() => setRefreshKey((value) => value + 1), []));
  return (
    <ProfileScreen
      refreshKey={refreshKey}
      onWritePostcard={() =>
        router.push({ pathname: '/new-postcard', params: { from: 'profile' } })
      }
    />
  );
}
