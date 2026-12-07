import type { CityLocation, ResolveCityResponse } from '@roami/shared';
import React, { useEffect } from 'react';
import { Text } from 'react-native';
import { beforeEach, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { callApi, getApiMode } from '../src/api';
import { CityGate } from '../src/cities/CityGate';
import { useCity } from '../src/cities/CityProvider';
import { currentCity } from '../src/cities/currentCity';

jest.mock('../src/api', () => ({ callApi: jest.fn(), getApiMode: jest.fn() }));
jest.mock('../src/cities/currentCity', () => ({ currentCity: jest.fn() }));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { SafeAreaView: View };
});

const detected: CityLocation = {
  id: 'local:Paris',
  name: 'Paris',
  region: 'Ile-de-France',
  country: 'France',
  latitude: 48.8566,
  longitude: 2.3522,
};
const manual: CityLocation = {
  id: 'geonames:2996944',
  name: 'Lyon',
  region: 'Auvergne-Rhone-Alpes',
  country: 'France',
  latitude: 45.764,
  longitude: 4.8357,
};

function boundary(city: CityLocation, cityId: string): ResolveCityResponse {
  return {
    matches: [
      {
        cityId,
        name: city.name,
        label: `${city.name}, France`,
        latitude: city.latitude,
        longitude: city.longitude,
      },
    ],
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((yes) => {
    resolve = yes;
  });
  return { promise, resolve };
}

function CityConsumer() {
  const { city } = useCity();
  useEffect(() => {
    void callApi('listPlaces', {
      city: city.name,
      ...(city.cityId && { cityId: city.cityId }),
    });
  }, [city]);
  return <Text testID="selected-city">{city.name}</Text>;
}

async function openGate() {
  return render(
    <CityGate>
      <CityConsumer />
    </CityGate>,
  );
}

async function chooseManualCity() {
  await fireEvent.press(screen.getByRole('button', { name: 'Choose a city' }));
  await fireEvent.changeText(screen.getByLabelText('City name'), 'Lyon');
  await fireEvent.press(await screen.findByRole('button', { name: /^Select city: Lyon/ }));
  await screen.findByText('Lyon');
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getApiMode).mockReset().mockReturnValue('live');
  jest.mocked(currentCity).mockReset().mockResolvedValue(detected);
  jest
    .mocked(callApi)
    .mockReset()
    .mockImplementation(async (name, request) => {
      if (name === 'searchCities') return { cities: [manual] };
      if (name === 'resolveCity' && 'query' in request) {
        return request.query.startsWith('Lyon')
          ? boundary(manual, 'osm-relation-200')
          : boundary(detected, 'osm-relation-100');
      }
      if (name === 'listPlaces') return { places: [] };
      throw new Error(`Unexpected API call: ${name}`);
    });
});

it('waits for the detected city boundary before mounting city consumers or loading places', async () => {
  const position = deferred<CityLocation>();
  const resolution = deferred<ResolveCityResponse>();
  jest.mocked(currentCity).mockReturnValue(position.promise);
  const normal = jest.mocked(callApi).getMockImplementation()!;
  jest
    .mocked(callApi)
    .mockImplementation((...args) =>
      args[0] === 'resolveCity' ? resolution.promise : normal(...args),
    );
  const view = await openGate();
  expect(screen.getByLabelText('Finding your city')).toBeTruthy();
  expect(screen.queryByTestId('selected-city')).toBeNull();
  expect(callApi).not.toHaveBeenCalled();

  await act(() => position.resolve(detected));
  expect(callApi).toHaveBeenCalledWith('resolveCity', {
    query: 'Paris, Ile-de-France, France',
  });
  expect(screen.queryByTestId('selected-city')).toBeNull();
  expect(jest.mocked(callApi).mock.calls.some(([name]) => name === 'listPlaces')).toBe(false);

  await act(() => resolution.resolve(boundary(detected, 'osm-relation-100')));
  expect(await screen.findByText('Paris')).toBeTruthy();
  expect(callApi).toHaveBeenCalledWith('listPlaces', {
    city: 'Paris',
    cityId: 'osm-relation-100',
  });
  await view.rerender(
    <CityGate>
      <CityConsumer />
    </CityGate>,
  );
  expect(currentCity).toHaveBeenCalledTimes(1);
});

it('lets the user choose a city when location permission is denied', async () => {
  jest.mocked(currentCity).mockRejectedValueOnce(new Error('Location access is off.'));
  await openGate();
  await screen.findByText('Location access is off.');
  expect(screen.queryByTestId('selected-city')).toBeNull();
  expect(jest.mocked(callApi).mock.calls.some(([name]) => name === 'listPlaces')).toBe(false);

  await chooseManualCity();
  expect(callApi).toHaveBeenCalledWith('searchCities', { query: 'Lyon' });
  expect(callApi).toHaveBeenCalledWith('listPlaces', {
    city: 'Lyon',
    cityId: 'osm-relation-200',
  });
});

it('keeps the manual city when an earlier GPS request finishes later', async () => {
  const position = deferred<CityLocation>();
  jest.mocked(currentCity).mockReturnValue(position.promise);
  await openGate();
  await chooseManualCity();

  await act(() => position.resolve(detected));
  expect(screen.getByTestId('selected-city')).toHaveTextContent('Lyon');
  expect(callApi).not.toHaveBeenCalledWith('resolveCity', {
    query: 'Paris, Ile-de-France, France',
  });
});

it('keeps the manual city when an earlier boundary lookup finishes later', async () => {
  const resolution = deferred<ResolveCityResponse>();
  const normal = jest.mocked(callApi).getMockImplementation()!;
  jest
    .mocked(callApi)
    .mockImplementation((...args) =>
      args[0] === 'resolveCity' &&
      'query' in args[1] &&
      typeof args[1].query === 'string' &&
      args[1].query.startsWith('Paris')
        ? resolution.promise
        : normal(...args),
    );
  await openGate();
  await waitFor(() =>
    expect(callApi).toHaveBeenCalledWith('resolveCity', {
      query: 'Paris, Ile-de-France, France',
    }),
  );
  await chooseManualCity();

  await act(() => resolution.resolve(boundary(detected, 'osm-relation-100')));
  expect(screen.getByTestId('selected-city')).toHaveTextContent('Lyon');
  expect(callApi).not.toHaveBeenCalledWith('listPlaces', {
    city: 'Paris',
    cityId: 'osm-relation-100',
  });
});
