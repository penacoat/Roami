import { router } from 'expo-router';
import { RecommendationsScreen } from '../../components/recommendations/recommendationsScreen';
import { useOpenUserProfile } from '../../hooks/useOpenUserProfile';

export default function PostcardsRoute() {
  const onOpenAuthor = useOpenUserProfile();
  return (
    <RecommendationsScreen
      onOpenAuthor={onOpenAuthor}
      onOpenPlace={(placeId, recommendationId) =>
        router.navigate({ pathname: '/', params: { placeId, recommendationId } })
      }
    />
  );
}
