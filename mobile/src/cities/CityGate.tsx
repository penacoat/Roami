import type { CityLocation } from '@roami/shared';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getApiMode } from '../api';
import { palette, type } from '../design/tokens';
import { CityPicker } from './CityPicker';
import { CityProvider } from './CityProvider';
import { currentCity } from './currentCity';
import { resolvePlaceCity } from './resolvePlaceCity';

/** Select a real city before mounting screens that load its places. */
export function CityGate({ children }: React.PropsWithChildren) {
  const preview = getApiMode() === 'fixtures';
  const [initialCity, setInitialCity] = useState<CityLocation>();
  const [choosing, setChoosing] = useState(Platform.OS === 'web');
  const [locating, setLocating] = useState(!preview && Platform.OS !== 'web');
  const [error, setError] = useState('');
  const request = useRef(0);

  useEffect(() => {
    if (preview || Platform.OS === 'web') return;
    let active = true;
    const version = ++request.current;
    async function locate() {
      try {
        const detected = await currentCity();
        if (!active || version !== request.current) return;
        const resolved = await resolvePlaceCity(detected);
        if (active && version === request.current) setInitialCity(resolved);
      } catch (cause) {
        if (active && version === request.current)
          setError(
            cause instanceof Error
              ? cause.message
              : 'Could not find your location. Search for a city.',
          );
      } finally {
        if (active && version === request.current) setLocating(false);
      }
    }
    void locate();
    return () => {
      active = false;
    };
  }, [preview]);

  function chooseManually() {
    request.current += 1;
    setLocating(false);
    setChoosing(true);
  }

  if (preview || initialCity)
    return <CityProvider initialCity={initialCity}>{children}</CityProvider>;

  return (
    <SafeAreaView style={styles.screen}>
      <Text accessibilityRole="header" style={styles.title}>
        Explore your city
      </Text>
      {locating ? (
        <>
          <ActivityIndicator accessibilityLabel="Finding your city" color={palette.primary} />
          <Text style={styles.message}>Finding places near you…</Text>
        </>
      ) : (
        <Text style={styles.message}>Choose a city to start exploring.</Text>
      )}
      {!!error && (
        <Text accessibilityRole="alert" style={styles.message}>
          {error}
        </Text>
      )}
      <Pressable accessibilityRole="button" onPress={chooseManually} style={styles.button}>
        <Text style={styles.action}>Choose a city</Text>
      </Pressable>
      {choosing && <CityPicker onSelect={setInitialCity} onClose={() => setChoosing(false)} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    gap: 16,
    backgroundColor: palette.paper,
  },
  title: { ...type.heading, color: palette.ink },
  message: { ...type.body, color: palette.muted, textAlign: 'center' },
  button: { minHeight: 44, padding: 12, justifyContent: 'center' },
  action: { ...type.action, color: palette.primary },
});
