import { router, useLocalSearchParams } from 'expo-router';
import { UserProfileScreen } from '../../screens/UserProfileScreen';

export default function UserProfileRoute() {
  const { userId } = useLocalSearchParams<{ userId?: string }>();
  const id = typeof userId === 'string' ? userId : '';
  return (
    <UserProfileScreen
      key={id}
      userId={id}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      onOpenPlace={(placeId, recommendationId) =>
        router.navigate({ pathname: '/', params: { placeId, recommendationId } })
      }
    />
  );
}
