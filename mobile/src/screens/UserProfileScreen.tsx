import type { PublicUser, RecommendationView } from '@roami/shared';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { callApi } from '../api';
import { buttonOutline } from '../components/buttonStyles';
import { PostcardRecommendation } from '../components/recommendations/postcardRecommendation';
import { fonts, palette, type } from '../design/tokens';
import { buildPostcardTags, filterPostcards } from '../logic/postcardTags';

export function UserProfileScreen({
  userId,
  onBack,
  onOpenPlace,
}: {
  userId: string;
  onBack: () => void;
  onOpenPlace: (placeId: string, recommendationId: string) => void;
}) {
  const [profile, setProfile] = useState<PublicUser | null>(null);
  const [postcards, setPostcards] = useState<RecommendationView[]>([]);
  const [tag, setTag] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const generation = useRef(0);

  const load = useCallback(async () => {
    const request = ++generation.current;
    setLoading(true);
    setError(false);
    try {
      const [profileResult, postcardResult] = await Promise.all([
        callApi('getProfile', { userId }),
        callApi('listRecommendationsByAuthor', { userId }),
      ]);
      if (request !== generation.current) return;
      setProfile(profileResult.profile);
      setPostcards(postcardResult.recommendations);
    } catch {
      if (request === generation.current) setError(true);
    } finally {
      if (request === generation.current) setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    setProfile(null);
    setPostcards([]);
    setTag(null);
    void load();
    return () => {
      generation.current += 1;
    };
  }, [load]);

  const tags = buildPostcardTags(postcards);
  const shown = filterPostcards(postcards, tag);

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <FlatList
        testID="user-profile-postcards"
        data={error ? [] : shown}
        keyExtractor={(item) => item.id}
        refreshing={loading}
        onRefresh={() => void load()}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <View style={styles.header}>
            <Pressable accessibilityRole="button" onPress={onBack} style={styles.back}>
              <Text style={styles.action}>‹ Back</Text>
            </Pressable>
            <Text accessibilityRole="header" style={styles.title}>
              User profile
            </Text>
            {!error && profile && (
              <>
                <Text style={styles.name}>{profile.name}</Text>
                {profile.username && <Text style={styles.muted}>@{profile.username}</Text>}
                {profile.bio !== '' && <Text style={styles.bio}>{profile.bio}</Text>}
                <Text style={styles.heading}>Postcards</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chips}
                >
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: tag === null }}
                    onPress={() => setTag(null)}
                    style={[styles.chip, tag === null && styles.selected]}
                  >
                    <Text style={[styles.chipText, tag === null && styles.selectedText]}>
                      All ({postcards.length})
                    </Text>
                  </Pressable>
                  {tags.map((item) => (
                    <Pressable
                      key={item.tag}
                      accessibilityRole="button"
                      accessibilityState={{ selected: tag === item.tag }}
                      onPress={() => setTag(tag === item.tag ? null : item.tag)}
                      style={[styles.chip, tag === item.tag && styles.selected]}
                    >
                      <Text style={[styles.chipText, tag === item.tag && styles.selectedText]}>
                        {item.tag} ({item.count})
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </>
            )}
          </View>
        }
        ListEmptyComponent={
          error ? (
            <View style={styles.message}>
              <Text accessibilityRole="alert" style={styles.error}>
                Could not load this profile.
              </Text>
              <Pressable accessibilityRole="button" onPress={() => void load()} style={styles.back}>
                <Text style={styles.action}>Try again</Text>
              </Pressable>
            </View>
          ) : !loading && profile ? (
            <Text style={styles.message}>
              {tag === null ? 'No postcards yet.' : 'No postcards with this tag'}
            </Text>
          ) : undefined
        }
        renderItem={({ item }) => (
          <View>
            <PostcardRecommendation recommendation={item} onOpenPlace={onOpenPlace} />
            {item.tags.length > 0 && (
              <Text style={styles.tags}>{item.tags.map((value) => `#${value}`).join('  ')}</Text>
            )}
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.paper },
  content: { paddingBottom: 40 },
  header: { paddingHorizontal: 20, paddingTop: 8, gap: 8 },
  back: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  action: { ...type.action, color: palette.primary },
  title: { ...type.heading, color: palette.primary },
  name: { fontFamily: fonts.serif, fontSize: 22, color: palette.primary },
  muted: { ...type.caption, color: palette.muted },
  bio: { ...type.body, color: palette.ink },
  heading: { ...type.heading, color: palette.primary, marginTop: 10 },
  chips: { gap: 8, paddingVertical: 8 },
  chip: {
    ...buttonOutline,
    minHeight: 36,
    paddingHorizontal: 12,
    justifyContent: 'center',
    borderRadius: 18,
  },
  selected: { backgroundColor: palette.primary },
  chipText: { ...type.caption, color: palette.primary },
  selectedText: { color: palette.card },
  message: { ...type.body, color: palette.ink, paddingHorizontal: 20, paddingVertical: 12 },
  error: { ...type.caption, color: palette.red },
  tags: { ...type.caption, color: palette.red, paddingHorizontal: 20, paddingBottom: 12 },
});
