import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import type { PublicUser } from '@roami/shared';
import { fonts, palette, type } from '../../design/tokens';

interface Props {
  profile: PublicUser;
  photo?: string | null;
}

// shows a person's profile: picture circle, name, username, bio, and interests
export function ProfileCard({ profile, photo }: Props) {
  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <View style={styles.avatar}>
          {photo ? (
            <Image source={{ uri: photo }} style={styles.photo} />
          ) : (
            <Text style={styles.avatarText}>{profile.name.charAt(0).toUpperCase()}</Text>
          )}
        </View>
        <View style={styles.names}>
          <Text style={styles.name}>{profile.name}</Text>
          {profile.username ? <Text style={styles.username}>@{profile.username}</Text> : null}
        </View>
      </View>

      <Text style={styles.bio}>{profile.bio || 'No bio yet.'}</Text>

      {profile.interests.length > 0 && (
        <View style={styles.chips}>
          {profile.interests.map((interest) => (
            <View key={interest} style={styles.chip}>
              <Text style={styles.chipText}>{interest}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 12,
    backgroundColor: palette.card,
    borderWidth: 1,
    borderColor: palette.line,
    padding: 16,
  },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: palette.red,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  photo: { width: 56, height: 56 },
  avatarText: { color: palette.card, fontSize: 24, fontWeight: '700' },
  names: { flex: 1 },
  name: { fontFamily: fonts.serif, fontSize: 22, color: palette.primary },
  username: { ...type.caption, color: palette.muted },
  bio: { ...type.body, color: palette.ink },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  chipText: { ...type.caption, color: palette.primary },
});
