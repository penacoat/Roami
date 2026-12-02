import type { TripSummary, TripView } from '@roami/shared';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { callApi } from '../api';
import { formatDate } from '../trips/tripDraft';
import { buttonOutline } from '../components/buttonStyles';
import { PageSignature } from '../design/PageSignature';
import { fonts, palette, type } from '../design/tokens';
import { WritePostcardButton } from '../components/recommendations/WritePostcardButton';
import { usePostcardChanges } from '../hooks/usePostcardChanges';

function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function chooseTrip(trips: TripSummary[], today: string): TripSummary | null {
  return (
    trips.find((trip) => trip.startDate <= today && trip.endDate >= today) ??
    trips.find((trip) => trip.startDate > today) ??
    null
  );
}

export function HomeScreen({
  onOpenTrip,
  onCreateTrip,
  onWritePostcard,
}: {
  onOpenTrip: (tripId: string) => void;
  onCreateTrip: () => void;
  onWritePostcard?: () => void;
}) {
  const { notice, clearNotice } = usePostcardChanges('home');
  const [trip, setTrip] = useState<TripView | null>(null);
  const [loadedKey, setLoadedKey] = useState('');
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const loading = loadedKey !== String(retry);

  useEffect(() => {
    let active = true;
    const today = localDateKey(new Date());
    callApi('listTrips', {})
      .then(({ trips }) => {
        const selected = chooseTrip(trips, today);
        if (!selected) {
          if (active) setTrip(null);
          return null;
        }
        return callApi('getTrip', { tripId: selected.id }).then(({ trip: result }) => {
          if (active) setTrip(result);
        });
      })
      .then(() => {
        if (active) setError('');
      })
      .catch((failure: unknown) => {
        if (active) {
          const code =
            typeof failure === 'object' && failure !== null && 'code' in failure
              ? String(failure.code)
              : '';
          setError(
            code === 'unauthenticated'
              ? 'Sign in to see your trips.'
              : 'Could not load your trip. Check your connection and try again.',
          );
        }
      })
      .finally(() => {
        if (active) setLoadedKey(String(retry));
      });
    return () => {
      active = false;
    };
  }, [retry]);

  const today = localDateKey(new Date());
  const currentDay = trip
    ? Math.floor(
        (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${trip.trip.startDate}T00:00:00Z`)) /
          86_400_000,
      ) + 1
    : 0;
  const todayStops =
    trip?.trip.startDate && trip.trip.endDate && currentDay > 0
      ? trip.stops.filter((stop) => stop.day === currentDay)
      : [];
  const upcomingStops =
    trip?.stops
      .filter((stop) => {
        if (trip.trip.startDate > today) return true;
        return stop.day > currentDay;
      })
      .slice(0, 3) ?? [];

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View style={styles.headerTitle}>
            <PageSignature title="Home" />
          </View>
          <WritePostcardButton
            onPress={() => {
              clearNotice();
              onWritePostcard?.();
            }}
          />
        </View>
        {notice && (
          <Text accessibilityLiveRegion="polite" style={styles.body}>
            Postcard sent!
          </Text>
        )}
        <Text style={styles.subtitle}>Your next adventure, at a glance.</Text>
        {loading ? (
          <ActivityIndicator accessibilityLabel="Loading your trip" />
        ) : error ? (
          <View style={styles.card}>
            <Text accessibilityRole="alert" style={styles.body}>
              {error}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => setRetry((value) => value + 1)}
              style={styles.button}
            >
              <Text style={styles.buttonText}>Retry</Text>
            </Pressable>
          </View>
        ) : !trip ? (
          <View style={styles.card}>
            <Text style={styles.heading}>No upcoming trips</Text>
            <Text style={styles.body}>Create an itinerary to see your plans here.</Text>
            <Pressable accessibilityRole="button" onPress={onCreateTrip} style={styles.button}>
              <Text style={styles.buttonText}>Plan a trip</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.card}>
            {/* top of the card: trip name and dates, with a stamp like a postcard */}
            <View style={styles.cardTop}>
              <View style={styles.names}>
                <Text style={styles.eyebrow}>
                  {trip.trip.startDate <= today ? 'YOUR TRIP TODAY' : 'UP NEXT'}
                </Text>
                <Text style={styles.heading}>{trip.trip.city}</Text>
                <Text style={styles.body}>
                  {formatDate(trip.trip.startDate)} – {formatDate(trip.trip.endDate)}
                </Text>
              </View>
              <View style={styles.stamp}>
                <Text style={styles.stampText}>{trip.trip.city.slice(0, 3).toUpperCase()}</Text>
              </View>
            </View>
            <View style={styles.ruledLine} />
            {trip.trip.startDate <= today && trip.trip.endDate >= today ? (
              <>
                <Text accessibilityRole="header" style={styles.section}>
                  Today’s itinerary
                </Text>
                {todayStops.length ? (
                  todayStops.map((stop) => (
                    <Text key={stop.id} style={styles.stop}>
                      {stop.startTime ? `${stop.startTime} · ` : ''}
                      {stop.place?.name ?? stop.title ?? 'Scheduled activity'}
                    </Text>
                  ))
                ) : (
                  <Text style={styles.body}>No activities scheduled for today.</Text>
                )}
              </>
            ) : null}
            {upcomingStops.length ? (
              <>
                <Text accessibilityRole="header" style={styles.section}>
                  Upcoming activities
                </Text>
                {upcomingStops.map((stop) => (
                  <Text key={stop.id} style={styles.stop}>
                    Day {stop.day}
                    {stop.startTime ? ` · ${stop.startTime}` : ''} ·{' '}
                    {stop.place?.name ?? stop.title ?? 'Scheduled activity'}
                  </Text>
                ))}
              </>
            ) : (
              <Text style={styles.body}>No upcoming activities are scheduled.</Text>
            )}
            <Pressable
              accessibilityRole="button"
              onPress={() => onOpenTrip(trip.trip.id)}
              style={styles.button}
            >
              <Text style={styles.buttonText}>Open itinerary</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.paper },
  content: { padding: 20, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'flex-start' },
  headerTitle: { flex: 1 },
  subtitle: { ...type.body, color: palette.muted, marginBottom: 8 },
  // the trip card looks like a postcard: cream paper, thin border, thicker bottom edge
  card: {
    backgroundColor: palette.card,
    borderWidth: 1,
    borderBottomWidth: 3,
    borderColor: palette.line,
    padding: 18,
    gap: 10,
  },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  names: { flex: 1, gap: 4 },
  stamp: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: palette.red,
    paddingHorizontal: 8,
    paddingVertical: 10,
    transform: [{ rotate: '4deg' }],
  },
  stampText: { fontFamily: fonts.serif, fontSize: 12, color: palette.red },
  ruledLine: { height: 1, backgroundColor: palette.line },
  eyebrow: { ...type.caption, color: palette.red, fontWeight: '700', letterSpacing: 1.8 },
  heading: { fontFamily: fonts.serif, fontSize: 26, color: palette.primary },
  section: { fontFamily: fonts.serif, fontSize: 18, color: palette.primary, marginTop: 8 },
  body: { ...type.body, color: palette.muted },
  stop: {
    fontFamily: fonts.serif,
    fontStyle: 'italic',
    fontSize: 15,
    lineHeight: 26,
    color: palette.ink,
    borderBottomWidth: 1,
    borderBottomColor: palette.line,
  },
  button: {
    ...buttonOutline,
    alignSelf: 'flex-start',
    minHeight: 44,
    justifyContent: 'center',
    backgroundColor: palette.primary,
    paddingHorizontal: 16,
    marginTop: 4,
  },
  buttonText: { ...type.action, color: palette.card },
});
