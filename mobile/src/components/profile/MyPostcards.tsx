import type { RecommendationView } from '@roami/shared';
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { callApi } from '../../api';
import { buttonOutline } from '../buttonStyles';
import { fonts, palette, type } from '../../design/tokens';
import { WritePostcardButton } from '../recommendations/WritePostcardButton';
import { usePostcardChanges } from '../../hooks/usePostcardChanges';

export function MyPostcards({
  refreshKey = 0,
  onWritePostcard,
}: {
  refreshKey?: number;
  onWritePostcard?: () => void;
}) {
  const { version, notice, change, clearNotice } = usePostcardChanges('profile');
  const [recommendations, setRecommendations] = useState<RecommendationView[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [deleteFailed, setDeleteFailed] = useState(false);
  const [deletingId, setDeletingId] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  useEffect(() => {
    if (change?.origin === 'profile') setTagFilter('');
  }, [change]);

  // every tag used on your postcards, once each
  const allTags: string[] = [];
  for (const recommendation of recommendations) {
    for (const tag of recommendation.tags) {
      if (!allTags.includes(tag)) allTags.push(tag);
    }
  }
  // only the postcards with the picked tag (or all of them if none is picked)
  const shown =
    tagFilter === ''
      ? recommendations
      : recommendations.filter((recommendation) => recommendation.tags.includes(tagFilter));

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

  // load when the screen opens, and again each time the user comes back to the Profile
  useEffect(() => {
    let active = true;
    async function firstLoad() {
      try {
        const { recommendations } = await callApi('listMyRecommendations', {});
        if (active) {
          setRecommendations(recommendations);
          setLoadFailed(false);
        }
      } catch {
        if (active) setLoadFailed(true);
      } finally {
        if (active) setLoading(false);
      }
    }
    firstLoad();
    return () => {
      active = false;
    };
  }, [refreshKey, version]);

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
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.heading}>
          My postcards
        </Text>
        <WritePostcardButton
          onPress={() => {
            clearNotice();
            onWritePostcard?.();
          }}
        />
      </View>
      {notice && (
        <Text accessibilityLiveRegion="polite" style={styles.message}>
          Postcard sent!
        </Text>
      )}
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
      {/* tap a tag to show only postcards with that tag, tap again to show all */}
      {allTags.length > 0 && (
        <View style={styles.chips}>
          {allTags.map((tag) => (
            <Pressable
              key={tag}
              accessibilityRole="button"
              accessibilityState={{ selected: tagFilter === tag }}
              onPress={() => setTagFilter(tagFilter === tag ? '' : tag)}
              style={[styles.chip, tagFilter === tag && styles.chipOn]}
            >
              <Text style={[styles.chipText, tagFilter === tag && styles.chipTextOn]}>{tag}</Text>
            </Pressable>
          ))}
        </View>
      )}
      {/* swipe sideways through the postcards */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        {shown.map((recommendation) => (
          <View key={recommendation.id} style={styles.card}>
            {/* top: place name and a little stamp, like the back of a postcard */}
            <View style={styles.cardTop}>
              <View style={styles.names}>
                <Text style={styles.place}>{recommendation.place.name}</Text>
                {recommendation.place.city ? (
                  <Text style={styles.city}>{recommendation.place.city}</Text>
                ) : null}
              </View>
              <View style={styles.stamp}>
                <Text style={styles.stampText}>
                  {(recommendation.place.city ?? 'Roami').slice(0, 3).toUpperCase()}
                </Text>
              </View>
            </View>
            <View style={styles.ruledLine} />

            {/* your note, written like handwriting */}
            <Text style={styles.description} numberOfLines={4}>
              {recommendation.description}
            </Text>

            {recommendation.tags.length > 0 && (
              <Text style={styles.tags}>
                {recommendation.tags.map((tag) => `#${tag}`).join('  ')}
              </Text>
            )}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Delete postcard: ${recommendation.place.name}`}
              accessibilityState={{ disabled: deletingId === recommendation.id }}
              disabled={Boolean(deletingId)}
              onPress={() => confirmDelete(recommendation)}
              style={styles.deleteButton}
            >
              <Text style={styles.deleteText}>
                {deletingId === recommendation.id ? 'Deleting…' : 'Delete'}
              </Text>
            </Pressable>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heading: { ...type.heading, color: palette.primary },
  message: { ...type.body, color: palette.ink },
  error: { ...type.caption, color: palette.red },
  row: { gap: 10 },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    ...buttonOutline,
    minHeight: 36,
    paddingHorizontal: 12,
    justifyContent: 'center',
    borderRadius: 18,
  },
  chipOn: {
    backgroundColor: palette.primary,
  },
  chipText: {
    ...type.caption,
    color: palette.primary,
  },
  chipTextOn: {
    color: palette.card,
  },
  card: {
    width: 260,
    backgroundColor: palette.card,
    borderWidth: 1,
    borderBottomWidth: 3,
    borderColor: palette.line,
    padding: 14,
    gap: 8,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  names: {
    flex: 1,
  },
  place: {
    fontFamily: fonts.serif,
    fontSize: 17,
    color: palette.primary,
  },
  city: {
    ...type.caption,
    color: palette.muted,
  },
  stamp: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: palette.red,
    paddingHorizontal: 6,
    paddingVertical: 4,
    transform: [{ rotate: '4deg' }],
  },
  stampText: {
    fontFamily: fonts.serif,
    fontSize: 10,
    color: palette.red,
  },
  ruledLine: {
    height: 1,
    backgroundColor: palette.line,
  },
  description: {
    fontFamily: fonts.serif,
    fontStyle: 'italic',
    fontSize: 15,
    lineHeight: 24,
    color: palette.primary,
  },
  tags: {
    ...type.caption,
    color: palette.red,
  },
  deleteButton: {
    minHeight: 44,
    justifyContent: 'center',
    alignSelf: 'flex-end',
  },
  deleteText: {
    ...type.caption,
    color: palette.muted,
  },
  actionButton: {
    ...buttonOutline,
    minHeight: 40,
    paddingHorizontal: 12,
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  action: { ...type.action, color: palette.primary },
});
