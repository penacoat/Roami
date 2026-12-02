import type { CityLocation, PlaceSummary } from '@roami/shared';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { callApi } from '../api';
import { PlacePicker } from '../components/recommendations/PlacePicker';
import { PostcardForm } from '../components/recommendations/PostcardForm';
import { PageSignature } from '../design/PageSignature';
import { palette, type } from '../design/tokens';

export function NewPostcardScreen({
  placeId,
  onBack,
  onCreated,
}: {
  placeId?: string;
  onBack: () => void;
  onCreated: (city?: CityLocation) => void;
}) {
  const [place, setPlace] = useState<PlaceSummary | null>(null);
  const [selectedCity, setSelectedCity] = useState<CityLocation>();
  const [picking, setPicking] = useState(false);
  const [retry, setRetry] = useState(0);
  const [preselectStatus, setPreselectStatus] = useState<'loading' | 'ready' | 'error'>(
    placeId ? 'loading' : 'ready',
  );

  useEffect(() => {
    if (!placeId) return;
    let active = true;
    setPreselectStatus('loading');
    callApi('getPlace', { placeId })
      .then(({ place: selected }) => {
        if (active) {
          setPlace(selected);
          setPreselectStatus('ready');
        }
      })
      .catch(() => {
        if (active) setPreselectStatus('error');
      });
    return () => {
      active = false;
    };
  }, [placeId, retry]);

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.content}>
        <PageSignature title="New postcard" />
        {preselectStatus === 'loading' ? (
          <ActivityIndicator accessibilityLabel="Loading location" />
        ) : preselectStatus === 'error' ? (
          <View>
            <Text accessibilityRole="alert" style={styles.error}>
              Could not load location. Try again.
            </Text>
            <Pressable accessibilityRole="button" onPress={() => setRetry((value) => value + 1)}>
              <Text style={styles.action}>Retry</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={onBack}>
              <Text style={styles.action}>Cancel</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <KeyboardAvoidingView
              style={[styles.formContainer, picking && styles.hidden]}
              behavior={Platform.OS === 'ios' ? 'padding' : undefined}
              accessibilityElementsHidden={picking}
              importantForAccessibility={picking ? 'no-hide-descendants' : 'auto'}
            >
              <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
                <PostcardForm
                  placeId={place?.id}
                  onCancel={onBack}
                  onSent={() => onCreated(selectedCity)}
                >
                  <Text style={styles.label}>Location (required)</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Choose location"
                    onPress={() => setPicking(true)}
                    style={styles.location}
                  >
                    <Text style={styles.action}>
                      {place ? `${place.name} · ${place.category}` : 'Choose a location'}
                    </Text>
                  </Pressable>
                </PostcardForm>
              </ScrollView>
            </KeyboardAvoidingView>
            {picking && (
              <PlacePicker
                initialCity={selectedCity}
                onCancel={() => setPicking(false)}
                onSelect={(selected, city) => {
                  setPlace(selected);
                  setSelectedCity(city);
                  setPicking(false);
                }}
              />
            )}
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.paper },
  content: { flex: 1, padding: 20 },
  formContainer: { flex: 1 },
  hidden: { display: 'none' },
  label: { ...type.caption, color: palette.muted },
  location: { minHeight: 44, justifyContent: 'center' },
  action: { ...type.action, color: palette.primary },
  error: { ...type.caption, color: palette.red },
});
