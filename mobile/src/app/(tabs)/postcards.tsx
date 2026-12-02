import { router } from 'expo-router';
import { RecommendationsScreen } from '../../components/recommendations/recommendationsScreen';

export default function PostcardsRoute() {
  return (
    <RecommendationsScreen
      onWritePostcard={() =>
        router.push({ pathname: '/new-postcard', params: { from: 'postcards' } })
      }
      onOpenPlace={(placeId, recommendationId) =>
        router.navigate({ pathname: '/', params: { placeId, recommendationId } })
      }
    />
  );
}
