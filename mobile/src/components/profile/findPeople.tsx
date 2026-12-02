import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { PublicUser } from '@roami/shared';
import { callApi } from '../../api';
import { buttonOutline } from '../buttonStyles';
import { fonts, palette, type } from '../../design/tokens';
import { ProfileCard } from './profileCard';

// search for other travelers by username and follow them
export function FindPeople() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PublicUser[]>([]);
  const [myId, setMyId] = useState('');
  const [followingIds, setFollowingIds] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  const [openId, setOpenId] = useState('');

  // load who you already follow (get following)
  useEffect(() => {
    async function load() {
      try {
        const { userId, userIds } = await callApi('getFollowing', {});
        setMyId(userId);
        setFollowingIds(userIds);
      } catch {
        setMessage('Could not load who you follow.');
      }
    }
    load();
  }, []);

  // search for users by username
  async function search() {
    if (query.trim() === '') {
      setResults([]);
      return;
    }
    try {
      const { users } = await callApi('searchUsers', { query: query });
      // don't show yourself
      const others = users.filter((user) => user.id !== myId);
      setResults(others);
      setMessage(others.length === 0 ? 'No one found with that username.' : '');
    } catch {
      setMessage('Could not search. Try again.');
    }
  }

  // follow or unfollow a user
  async function toggleFollow(user: PublicUser) {
    try {
      if (followingIds.includes(user.id)) {
        await callApi('unfollowUser', { userId: user.id });
        setFollowingIds(followingIds.filter((id) => id !== user.id));
      } else {
        await callApi('followUser', { userId: user.id });
        setFollowingIds([...followingIds, user.id]);
      }
    } catch {
      setMessage(`Could not update ${user.name}. Try again.`);
    }
  }

  return (
    <View style={styles.box}>
      <Text style={styles.label}>Search for Fellow Travelers</Text>
      <View style={styles.row}>
        <TextInput
          accessibilityLabel="Search usernames"
          placeholder="Search by username"
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={search}
          autoCapitalize="none"
          style={styles.input}
        />
        <Pressable onPress={search} style={styles.button}>
          <Text style={styles.buttonText}>Search</Text>
        </Pressable>
      </View>

      <Text style={styles.message}>{message}</Text>

      {results.map((user) => (
        <View key={user.id}>
          <View style={styles.person}>
            {/* tap a person to see their profile, tap again to hide it */}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`View ${user.name}'s profile`}
              onPress={() => setOpenId(openId === user.id ? '' : user.id)}
              style={styles.personText}
            >
              <Text style={styles.name}>{user.name}</Text>
              <Text style={styles.message}>@{user.username}</Text>
            </Pressable>
            <Pressable onPress={() => toggleFollow(user)} style={styles.button}>
              <Text style={styles.buttonText}>
                {followingIds.includes(user.id) ? 'Following' : 'Follow'}
              </Text>
            </Pressable>
          </View>
          {openId === user.id && <ProfileCard profile={user} />}
        </View>
      ))}
    </View>
  );
}

// styles for the find people page

const styles = StyleSheet.create({
  box: { gap: 10 },
  label: { fontFamily: fonts.serif, fontSize: 18, color: palette.primary },
  row: { flexDirection: 'row', gap: 8 },
  input: {
    ...type.body,
    flex: 1,
    backgroundColor: palette.card,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 8,
    padding: 10,
  },
  button: {
    ...buttonOutline,
    minHeight: 44,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  buttonText: { ...type.action, color: palette.primary },
  message: { ...type.caption, color: palette.ink },
  person: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.card,
    borderWidth: 1,
    borderColor: palette.line,
    padding: 10,
  },
  personText: { flex: 1 },
  name: { ...type.body, color: palette.ink, fontWeight: '700' },
});
