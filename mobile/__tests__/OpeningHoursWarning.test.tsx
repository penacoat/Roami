import React from 'react';
import { describe, expect, it } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';
import { OpeningHoursWarning } from '../src/trips/StopInsights';

const museum = { name: 'Seattle Art Museum', openingHours: 'Tu-Su 10:00-17:00; Mo off' };
// The trip starts on Monday 2026-12-07, so day 2 is a Tuesday.
const START = '2026-12-07';

describe('OpeningHoursWarning', () => {
  it('warns with the reason and the listed hours when the place is closed', async () => {
    await render(
      <OpeningHoursWarning
        stop={{ day: 1, startTime: '11:00', visitMinutes: 60 }}
        place={museum}
        startDate={START}
      />,
    );
    expect(
      screen.getByText(
        'Seattle Art Museum may be closed then: closed on Mondays. Listed hours · Tu-Su 10:00-17:00; Mo off',
      ),
    ).toBeTruthy();
  });

  it('warns when the visit runs past closing time', async () => {
    await render(
      <OpeningHoursWarning
        stop={{ day: 2, startTime: '16:30', visitMinutes: 60 }}
        place={museum}
        startDate={START}
      />,
    );
    expect(screen.getByText(/may be closed then: closes at 5:00 PM/)).toBeTruthy();
  });

  it('shows nothing when the visit fits, the time is unset, or the hours are unknown', async () => {
    const cases = [
      { stop: { day: 2, startTime: '11:00', visitMinutes: 60 }, place: museum },
      { stop: { day: 1, startTime: null, visitMinutes: 60 }, place: museum },
      {
        stop: { day: 1, startTime: '11:00', visitMinutes: 60 },
        place: { name: 'Gallery', openingHours: null },
      },
      {
        stop: { day: 1, startTime: '11:00', visitMinutes: 60 },
        place: { name: 'Gallery', openingHours: 'Wed–Sun 10 am–5 pm' },
      },
      { stop: { day: 1, startTime: '11:00', visitMinutes: 60 }, place: null },
    ];
    for (const { stop, place } of cases) {
      await render(<OpeningHoursWarning stop={stop} place={place} startDate={START} />);
      expect(screen.queryByText(/may be closed then/)).toBeNull();
    }
  });
});
