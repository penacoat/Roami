import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { callApi } from '../api';
import { buttonOutline } from '../components/buttonStyles';
import { RoamiLoading } from '../design/RoamingRibbon';
import { palette, type } from '../design/tokens';
import { signOut } from './AuthService';
import { clearProfileSetupFailed, useProfileSignupPending } from './profileSetup';

type GateState = 'loading' | 'choose' | 'ready' | 'error';

export function UsernameGate({ children }: { children: React.ReactNode }) {
  const signupPending = useProfileSignupPending();
  const [state, setState] = useState<GateState>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    if (signupPending) {
      setState('loading');
      return () => {
        active = false;
      };
    }
    setState('loading');
    callApi('ensureProfile', {}).then(
      ({ profile }) => {
        if (!active) return;
        clearProfileSetupFailed();
        setState(profile.username ? 'ready' : 'choose');
      },
      (error: unknown) => {
        if (!active) return;
        // eslint-disable-next-line no-console
        console.warn('[profile] Could not load or create the profile.', error);
        setState('error');
      },
    );
    return () => {
      active = false;
    };
  }, [signupPending, attempt]);

  if (signupPending) return <RoamiLoading />;
  if (state === 'ready') return <>{children}</>;
  return (
    <ChooseUsernameScreen
      profileLoading={state === 'loading'}
      profileError={state === 'error'}
      onRetry={() => setAttempt((value) => value + 1)}
      onComplete={() => setState('ready')}
    />
  );
}

export function ChooseUsernameScreen({
  onComplete,
  profileLoading = false,
  profileError = false,
  onRetry,
}: {
  onComplete: () => void;
  profileLoading?: boolean;
  profileError?: boolean;
  onRetry?: () => void;
}) {
  const [username, setUsername] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const savingRef = useRef(false);
  const signingOutRef = useRef(false);

  async function submit() {
    if (savingRef.current || signingOutRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setError('');
    try {
      const { profile } = await callApi('setUsername', { username });
      if (!profile.username) throw new Error('Could not save your username. Try again.');
      if (!signingOutRef.current) onComplete();
    } catch (problem) {
      if (!signingOutRef.current) {
        setError(
          problem instanceof Error ? problem.message : 'Could not save your username. Try again.',
        );
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  async function leave() {
    if (signingOutRef.current) return;
    signingOutRef.current = true;
    setSigningOut(true);
    setError('');
    try {
      await signOut();
    } catch {
      setError('Could not sign out. Try again.');
    } finally {
      signingOutRef.current = false;
      setSigningOut(false);
    }
  }

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.form}>
        <Text style={styles.title}>
          {profileLoading ? 'Loading your profile…' : 'Choose a username'}
        </Text>
        {profileLoading ? null : profileError ? (
          <>
            <Text accessibilityRole="alert" style={styles.error}>
              Could not load your profile. Check your connection and try again.
            </Text>
            <Pressable
              accessibilityRole="button"
              disabled={signingOut}
              onPress={onRetry}
              style={styles.button}
            >
              <Text style={styles.buttonText}>Try again</Text>
            </Pressable>
          </>
        ) : (
          <>
            <Text style={styles.label}>Username</Text>
            <TextInput
              accessibilityLabel="Username"
              value={username}
              onChangeText={(value) => {
                setUsername(value);
                setError('');
              }}
              editable={!saving && !signingOut}
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.input}
            />
            {error !== '' && (
              <Text accessibilityRole="alert" style={styles.error}>
                {error}
              </Text>
            )}
            <Pressable
              accessibilityRole="button"
              disabled={saving || signingOut}
              accessibilityState={{ disabled: saving || signingOut, busy: saving }}
              onPress={() => void submit()}
              style={styles.button}
            >
              <Text style={styles.buttonText}>{saving ? 'Saving…' : 'Continue'}</Text>
            </Pressable>
          </>
        )}
        {(profileError || profileLoading) && error !== '' && (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        )}
        <Pressable
          accessibilityRole="button"
          disabled={signingOut}
          accessibilityState={{ disabled: signingOut, busy: signingOut }}
          onPress={() => void leave()}
          style={styles.signOut}
        >
          <Text style={styles.signOutText}>Sign out</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.navy, justifyContent: 'center', padding: 32 },
  form: { width: '100%', maxWidth: 400, alignSelf: 'center', gap: 12 },
  title: { ...type.body, fontSize: 24, color: palette.card, marginBottom: 12 },
  label: { ...type.action, color: palette.card, fontWeight: '400' },
  input: {
    borderWidth: 1,
    borderColor: '#8691A0',
    borderRadius: 3,
    padding: 12,
    minHeight: 48,
    color: palette.card,
    fontSize: 16,
  },
  error: { ...type.caption, color: '#E6A897' },
  button: {
    ...buttonOutline,
    borderColor: palette.card,
    backgroundColor: palette.card,
    minHeight: 48,
    padding: 14,
    alignItems: 'center',
  },
  buttonText: { ...type.action, color: palette.navy },
  signOut: { minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  signOutText: { ...type.action, color: palette.card, textDecorationLine: 'underline' },
});
