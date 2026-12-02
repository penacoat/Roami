import { useCallback, useState } from 'react';
import { useFocusEffect, useLocalSearchParams, useNavigation } from 'expo-router';
import { MapScreen } from '../../screens/MapScreen';
import { useOpenUserProfile } from '../../hooks/useOpenUserProfile';

export default function ExploreRoute() {
  const navigation = useNavigation<{
    setParams(params: { placeId?: string; recommendationId?: string }): void;
  }>();
  const onOpenAuthor = useOpenUserProfile();
  const { placeId, recommendationId } = useLocalSearchParams<{
    placeId?: string;
    recommendationId?: string;
  }>();
  const [savedRefreshKey, setSavedRefreshKey] = useState(0);
  useFocusEffect(useCallback(() => setSavedRefreshKey((value) => value + 1), []));
  const clearRequest = useCallback(
    () => navigation.setParams({ placeId: undefined, recommendationId: undefined }),
    [navigation],
  );
  return (
    <MapScreen
      onOpenAuthor={onOpenAuthor}
      savedRefreshKey={savedRefreshKey}
      requestedPlaceId={typeof placeId === 'string' ? placeId : undefined}
      requestedRecommendationId={
        typeof recommendationId === 'string' ? recommendationId : undefined
      }
      onPlaceRequestHandled={clearRequest}
    />
  );
}
