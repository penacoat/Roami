import { router, useLocalSearchParams } from 'expo-router';
import { notifyPostcardCreated, type PostcardOrigin } from '../hooks/usePostcardChanges';
import { NewPostcardScreen } from '../screens/NewPostcardScreen';

export default function NewPostcardRoute() {
  const { placeId, from } = useLocalSearchParams<{ placeId?: string; from?: string }>();
  const origin: PostcardOrigin =
    from === 'home' || from === 'profile' || from === 'postcards' ? from : 'place';
  return (
    <NewPostcardScreen
      placeId={placeId}
      onBack={() => router.back()}
      onCreated={(city) => {
        notifyPostcardCreated(origin, city);
        router.back();
      }}
    />
  );
}
