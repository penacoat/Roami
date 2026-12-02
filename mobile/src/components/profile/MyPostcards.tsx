import type { RecommendationView } from '@roami/shared';
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { callApi } from '../../api';
import { buttonOutline } from '../buttonStyles';
import { palette, type } from '../../design/tokens';

export function MyPostcards() {
  const [recommendations, setRecommendations] = useState<RecommendationView[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [deleteFailed, setDeleteFailed] = useState(false);
  const [deletingId, setDeletingId] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const { recommendations } = await callApi('listMyRecommendations', {});
      setRecommendations(recommendations);
    } catch {
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

   useEffect(() => {
    async function firstLoad() {
      try {
        const { recommendations } = await callApi('listMyRecommendations', {});
        setRecommendations(recommendations);
      } catch {
        setLoadFailed(true);
      } finally {
        setLoading(false);
      }
    }
    firstLoad();
  }, []);

  async function remove(recommendationId: string) {
    setDeletingId(recommendationId);
    setDeleteFailed(false);
    try {
      await callApi('deleteRecommendation', { recommendationId });
      setRecommendations((current) => current.filter((item) => item.id !== recommendationId));
    } catch {
      setDeleteFailed(true);
    } finally {
      setDeletingId('');
    }
  }

  function confirmDelete(recommendation: RecommendationView) {
    Alert.alert('Delete postcard?', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => void remove(recommendation.id),
      },
    ]);
  }

  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.heading}>
        My postcards
      </Text>
      {loading ? <Text style={styles.message}>Loading postcards…</Text> : null}
      {loadFailed ? (
        <View>
          <Text accessibilityRole="alert" style={styles.error}>
            Could not load postcards.
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Retry postcards"
            onPress={() => void load()}
            style={styles.actionButton}
          >
            <Text style={styles.action}>Try again</Text>
          </Pressable>
        </View>
      ) : null}
      {!loading && !loadFailed && recommendations.length === 0 ? (
        <Text style={styles.message}>No postcards yet.</Text>
      ) : null}
      {deleteFailed ? (
        <Text accessibilityRole="alert" style={styles.error}>
          Could not delete postcard. Try again.
        </Text>
      ) : null}
      {recommendations.map((recommendation) => (
        <View key={recommendation.id} style={styles.card}>
          <Text style={styles.place}>{recommendation.place.name}</Text>
          {recommendation.place.city ? (
            <Text style={styles.city}>{recommendation.place.city}</Text>
          ) : null}
          <Text style={styles.description}>{recommendation.description}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Delete postcard: ${recommendation.place.name}`}
            accessibilityState={{ disabled: deletingId === recommendation.id }}
            disabled={Boolean(deletingId)}
            onPress={() => confirmDelete(recommendation)}
            style={styles.actionButton}
          >
            <Text style={styles.action}>
              {deletingId === recommendation.id ? 'Deleting…' : 'Delete'}
            </Text>
          </Pressable>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  heading: { ...type.heading, color: palette.primary },
  message: { ...type.body, color: palette.ink },
  error: { ...type.caption, color: palette.red },
  card: {
    backgroundColor: palette.card,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 10,
    padding: 14,
    gap: 6,
  },
  place: { ...type.action, color: palette.primary },
  city: { ...type.caption, color: palette.muted },
  description: { ...type.body, color: palette.ink },
  actionButton: {
    ...buttonOutline,
    minHeight: 40,
    paddingHorizontal: 12,
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  action: { ...type.action, color: palette.primary },
});
