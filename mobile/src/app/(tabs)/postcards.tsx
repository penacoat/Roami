import { router } from 'expo-router';
import { RecommendationsScreen } from '../../components/recommendations/recommendationsScreen';
import { useOpenUserProfile } from '../../hooks/useOpenUserProfile';

export default function PostcardsRoute() {
  const onOpenAuthor = useOpenUserProfile();
  return (
    <RecommendationsScreen
      onWritePostcard={() =>
        router.push({ pathname: '/new-postcard', params: { from: 'postcards' } })
      }
      onOpenAuthor={onOpenAuthor}
      onOpenPlace={(placeId, recommendationId) =>
        router.navigate({ pathname: '/', params: { placeId, recommendationId } })
      }
    />
  );
}
