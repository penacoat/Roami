import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { PublicUser } from '@roami/shared';
import { callApi } from '../../api';
import { buttonOutline } from '../buttonStyles';
import { fonts, palette, type } from '../../design/tokens';
import { ProfileCard } from './profileCard';
import { getProfilePhoto, pickProfilePhoto } from './profilePhotos';

// interests people can pick from for their profile
export const INTEREST_CHOICES = [
  'coffee',
  'tea',
  'food',
  'dessert',
  'museums',
  'art',
  'architecture',
  'parks',
  'gardens',
  'beaches',
  'outdoors',
  'walking',
  'views',
  'music',
  'nightlife',
  'theater',
  'books',
  'study',
  'shopping',
  'date spot',
  'free',
];

// editing the name, username, bio, and interests
export function ProfileForm() {
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [savedUsername, setSavedUsername] = useState('');
  const [bio, setBio] = useState('');
  const [interests, setInterests] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [profile, setProfile] = useState<PublicUser | null>(null);
  const [editing, setEditing] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);

  // load the profile when the screen opens
  useEffect(() => {
    async function load() {
      try {
        const { profile } = await callApi('getProfile', {});
        setProfile(profile);
        setPhoto(getProfilePhoto(profile.id));
        setName(profile.name);
        setUsername(profile.username ?? '');
        setSavedUsername(profile.username ?? '');
        setBio(profile.bio);
        setInterests(profile.interests);
      } catch {
        setMessage('Could not load your profile.');
      }
    }
    load();
  }, []);

  // can tap on an interest to add it, then tap again to remove it
  function toggleInterest(interest: string) {
    if (interests.includes(interest)) {
      setInterests(interests.filter((item) => item !== interest));
    } else {
      setInterests([...interests, interest]);
    }
  }

  // save and update the profile
  async function save() {
    if (name.trim() === '') {
      setMessage('Please enter a name.');
      return;
    }
    setSaving(true);
    try {
      await callApi('updateProfile', { name: name, bio: bio, interests: interests });
      // only change the username if it's new
      let newUsername = savedUsername;
      if (username.trim() !== '' && username !== savedUsername) {
        const { profile } = await callApi('setUsername', { username: username });
        newUsername = profile.username ?? '';
        setUsername(newUsername);
        setSavedUsername(newUsername);
      }
      // show the updated profile and close the form
      setProfile({
        id: profile?.id ?? '',
        name: name,
        bio: bio,
        interests: interests,
        username: newUsername,
      });
      setEditing(false);
      setMessage('Saved!');
    } catch (error) {
      // the backend explains what went wrong, like "@maya is taken"
      setMessage(error instanceof Error ? error.message : 'Could not save. Try again.');
    }
    setSaving(false);
  }

  // lets you pick a new profile photo
  async function changePhoto() {
    if (!profile) return;
    try {
      const picked = await pickProfilePhoto(profile.id);
      if (picked) setPhoto(picked);
    } catch {
      setMessage('Could not change your photo. Try again.');
    }
  }

  // not editing: show the profile and an Edit button
  if (!editing) {
    return (
      <View style={styles.box}>
        {profile && <ProfileCard profile={profile} photo={photo} />}
        <Text style={styles.message}>{message}</Text>
        <View style={styles.row}>
          <Pressable
            onPress={() => {
              setEditing(true);
              setMessage('');
            }}
            style={styles.editButton}
          >
            <Text style={styles.editText}>Edit profile</Text>
          </Pressable>
          <Pressable onPress={changePhoto} style={styles.editButton}>
            <Text style={styles.editText}>{photo ? 'Change photo' : 'Add photo'}</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  // editing: the form
  return (
    <View style={styles.box}>
      <Text style={styles.label}>Name</Text>
      <TextInput
        accessibilityLabel="Name"
        value={name}
        onChangeText={setName}
        style={styles.input}
      />

      <Text style={styles.label}>Username</Text>
      <TextInput
        accessibilityLabel="Username"
        placeholder="e.g. banara_travels"
        value={username}
        onChangeText={setUsername}
        autoCapitalize="none"
        style={styles.input}
      />

      <Text style={styles.label}>Bio</Text>
      <TextInput
        accessibilityLabel="Bio"
        placeholder="A little about you and how you like to travel"
        value={bio}
        onChangeText={setBio}
        multiline
        style={[styles.input, styles.bioInput]}
      />

      <Text style={styles.label}>Interests</Text>
      <View style={styles.chips}>
        {INTEREST_CHOICES.map((interest) => (
          <Pressable
            key={interest}
            accessibilityRole="button"
            accessibilityState={{ selected: interests.includes(interest) }}
            onPress={() => toggleInterest(interest)}
            style={[styles.chip, interests.includes(interest) && styles.chipOn]}
          >
            <Text style={[styles.chipText, interests.includes(interest) && styles.chipTextOn]}>
              {interest}
            </Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.message}>{message}</Text>
      <View style={styles.row}>
        <Pressable onPress={save} disabled={saving} style={styles.saveButton}>
          <Text style={styles.saveText}>{saving ? 'Saving…' : 'Save profile'}</Text>
        </Pressable>
        <Pressable onPress={() => setEditing(false)} style={styles.editButton}>
          <Text style={styles.editText}>Cancel</Text>
        </Pressable>
      </View>
    </View>
  );
}

// styles for the profile form
const styles = StyleSheet.create({
  box: { gap: 10 },
  label: { fontFamily: fonts.serif, fontSize: 18, color: palette.primary },
  input: {
    ...type.body,
    backgroundColor: palette.card,
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 8,
    padding: 10,
  },
  bioInput: { minHeight: 80 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    ...buttonOutline,
    minHeight: 36,
    paddingHorizontal: 12,
    justifyContent: 'center',
    borderRadius: 18,
  },
  chipOn: { backgroundColor: palette.primary },
  chipText: { ...type.caption, color: palette.primary },
  chipTextOn: { color: palette.card },
  message: { ...type.caption, color: palette.ink },
  saveButton: {
    ...buttonOutline,
    minHeight: 44,
    paddingHorizontal: 16,
    justifyContent: 'center',
    alignSelf: 'flex-start',
    backgroundColor: palette.primary,
  },
  saveText: { ...type.action, color: palette.card },
  row: { flexDirection: 'row', gap: 8 },
  editButton: {
    ...buttonOutline,
    minHeight: 44,
    paddingHorizontal: 16,
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  editText: { ...type.action, color: palette.primary },
});
