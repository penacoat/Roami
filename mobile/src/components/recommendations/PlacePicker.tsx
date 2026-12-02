import type { CityLocation, PlaceSummary, SearchResult } from '@roami/shared';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { callApi } from '../../api';
import { CITY_IMPORT_TIMEOUT_MS } from '../../api/ApiClient';
import { nearCity, useCity } from '../../cities/CityProvider';
import { CitySelector } from '../../cities/CitySelector';
import { palette, type } from '../../design/tokens';
import { filterExplorePlaces } from '../../logic/exploreSearch';
import { buttonOutline } from '../buttonStyles';

export function PlacePicker({
  onSelect,
  onCancel,
  initialCity,
}: {
  onSelect: (place: PlaceSummary, city: CityLocation) => void;
  onCancel: () => void;
  initialCity?: CityLocation;
}) {
  const { city: currentCity } = useCity();
  const [city, setCity] = useState(initialCity ?? currentCity);
  const [query, setQuery] = useState('');
  const [text, setText] = useState('');
  const [places, setPlaces] = useState<PlaceSummary[]>([]);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [retry, setRetry] = useState(0);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');
  const [searchError, setSearchError] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setText(query.trim()), 250);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const request = { city: city.name, ...(city.cityId && { cityId: city.cityId }) };
    const options = city.cityId ? { timeoutMs: CITY_IMPORT_TIMEOUT_MS } : undefined;
    (options ? callApi('listPlaces', request, options) : callApi('listPlaces', request))
      .then(({ places: catalog }) => {
        if (active)
          setPlaces(
            catalog.filter(
              (place) =>
                !Number.isFinite(place.latitude) ||
                !Number.isFinite(place.longitude) ||
                (city.cityId && place.cityId === city.cityId) ||
                nearCity(place, city),
            ),
          );
      })
      .catch(() => {
        if (active) setError('Could not load places. Try again.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [city, retry]);

  useEffect(() => {
    let active = true;
    setResults([]);
    setSearchError('');
    if (!text) {
      setSearching(false);
      return () => {
        active = false;
      };
    }
    setSearching(true);
    callApi('searchRecommendations', {
      text,
      interests: [],
      city: city.name,
      ...(city.cityId && { cityId: city.cityId }),
      limit: 50,
    })
      .then(({ results: matches }) => {
        if (active) setResults(matches);
      })
      .catch(() => {
        if (active) setSearchError('Could not search places. Try again.');
      })
      .finally(() => {
        if (active) setSearching(false);
      });
    return () => {
      active = false;
    };
  }, [text, city, retry]);

  const visible = useMemo(
    () => filterExplorePlaces(places, text, results),
    [places, text, results],
  );
  const waiting = loading || searching || query.trim() !== text;
  const failure = error || searchError;

  return (
    <View style={styles.container}>
      <Text accessibilityRole="header" style={styles.heading}>
        Choose a location
      </Text>
      <CitySelector city={city} onSelect={setCity} />
      <TextInput
        accessibilityLabel="Search places"
        placeholder="Search places"
        value={query}
        onChangeText={setQuery}
        style={styles.input}
      />
      {waiting ? (
        <ActivityIndicator accessibilityLabel="Loading places" />
      ) : failure ? (
        <View>
          <Text accessibilityRole="alert" style={styles.error}>
            {failure}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => setRetry((value) => value + 1)}
            style={styles.button}
          >
            <Text style={styles.action}>Retry</Text>
          </Pressable>
        </View>
      ) : visible.length === 0 ? (
        <Text style={styles.body}>No places found.</Text>
      ) : (
        <ScrollView keyboardShouldPersistTaps="handled">
          {visible.map((place) => (
            <Pressable
              key={place.id}
              accessibilityRole="button"
              accessibilityLabel={`${place.name}, ${place.category}`}
              onPress={() => onSelect(place, city)}
              style={styles.place}
            >
              <Text style={styles.name}>{place.name}</Text>
              <Text style={styles.body}>{place.category}</Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
      <Pressable accessibilityRole="button" onPress={onCancel} style={styles.button}>
        <Text style={styles.action}>Cancel</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, gap: 10 },
  heading: { ...type.heading, color: palette.primary },
  input: {
    ...type.body,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 8,
    padding: 10,
  },
  place: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: palette.line },
  name: { ...type.body, color: palette.primary },
  body: { ...type.caption, color: palette.muted },
  error: { ...type.caption, color: palette.red },
  button: {
    ...buttonOutline,
    minHeight: 44,
    paddingHorizontal: 14,
    alignSelf: 'flex-start',
    justifyContent: 'center',
  },
  action: { ...type.action, color: palette.primary },
});
