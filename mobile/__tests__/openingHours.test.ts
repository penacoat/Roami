import { describe, expect, it } from '@jest/globals';
import {
  checkOpeningHours,
  parseOpeningHours,
  tripDayDate,
  weekdayIndex,
} from '../src/logic/openingHours';

// 2026-12-07 is a Monday.
const MON = '2026-12-07';
const TUE = '2026-12-08';
const SAT = '2026-12-12';
const SUN = '2026-12-13';

describe('weekdayIndex and tripDayDate', () => {
  it('maps dates to weekdays, Monday first', () => {
    expect(weekdayIndex(MON)).toBe(0);
    expect(weekdayIndex(SUN)).toBe(6);
    expect(weekdayIndex('not a date')).toBeNull();
  });

  it('finds the date of a trip day, across month and year ends', () => {
    expect(tripDayDate('2026-12-07', 1)).toBe('2026-12-07');
    expect(tripDayDate('2026-12-30', 3)).toBe('2027-01-01');
    expect(tripDayDate('2026-12-07', 0)).toBeNull();
    expect(tripDayDate('bad', 1)).toBeNull();
  });
});

describe('parseOpeningHours', () => {
  it('reads the common OpenStreetMap patterns', () => {
    expect(parseOpeningHours('09:00-18:00')?.[0]).toEqual([{ start: 540, end: 1080 }]);
    const week = parseOpeningHours('Mo-Fr 09:00-17:00; Sa 10:00-14:00; Su off');
    expect(week?.[4]).toEqual([{ start: 540, end: 1020 }]);
    expect(week?.[5]).toEqual([{ start: 600, end: 840 }]);
    expect(week?.[6]).toEqual([]);
    expect(parseOpeningHours('Tu,Th 10:00-12:00, 13:00-17:00')?.[3]).toHaveLength(2);
    expect(parseOpeningHours('24/7')?.[2]).toEqual([{ start: 0, end: 1440 }]);
  });

  it('lets a later rule replace an earlier one for the days it names', () => {
    const week = parseOpeningHours('Mo-Su 09:00-17:00; We closed');
    expect(week?.[1]).toEqual([{ start: 540, end: 1020 }]);
    expect(week?.[2]).toEqual([]);
  });

  it('wraps day ranges across the weekend', () => {
    const week = parseOpeningHours('Sa-Mo 10:00-16:00');
    expect(week?.[5]).toHaveLength(1);
    expect(week?.[0]).toHaveLength(1);
    expect(week?.[2]).toEqual([]);
  });

  it('skips holiday-only rules but knows nothing from them alone', () => {
    expect(parseOpeningHours('Mo-Fr 09:00-17:00; PH off')?.[0]).toHaveLength(1);
    expect(parseOpeningHours('PH off')).toBeNull();
  });

  it('gives up on anything it does not understand', () => {
    for (const text of [
      '',
      'Mo-Fr',
      'sunrise-sunset',
      'Mo-Fr 18:00+',
      'Jan-Mar Mo-Fr 09:00-17:00',
      'Mo-Fr,PH 09:00-17:00',
      'Mo 09:00-17:00 "by appointment"',
      'Wed, Fri–Sun 10 am–5 pm\nThu 10 am–8 pm · Mon–Tue closed',
      'Tue–Sun; some Mondays',
      'Mo 25:00-26:00',
    ]) {
      expect(parseOpeningHours(text)).toBeNull();
    }
  });
});

describe('checkOpeningHours', () => {
  const museum = 'Tu-Su 10:00-17:00; Mo off';

  it('is open when the whole visit fits', () => {
    expect(checkOpeningHours(museum, TUE, '10:00', 120)).toEqual({ status: 'open' });
    expect(checkOpeningHours(museum, TUE, '15:00', 120)).toEqual({ status: 'open' });
  });

  it('names the closed day', () => {
    expect(checkOpeningHours(museum, MON, '11:00', 60)).toEqual({
      status: 'closed',
      reason: 'Closed on Mondays',
    });
  });

  it('says when it closes if the visit runs late', () => {
    expect(checkOpeningHours(museum, TUE, '16:30', 60)).toEqual({
      status: 'closed',
      reason: 'Closes at 5:00 PM',
    });
  });

  it('says when it opens if the visit starts early', () => {
    expect(checkOpeningHours(museum, TUE, '09:30', 60)).toEqual({
      status: 'closed',
      reason: 'Opens at 10:00 AM',
    });
  });

  it('lists the hours when the visit is entirely outside them', () => {
    expect(checkOpeningHours(museum, TUE, '19:00', 60)).toEqual({
      status: 'closed',
      reason: 'Open 10:00 AM–5:00 PM that day',
    });
  });

  it('handles bars open past midnight, including into the next day', () => {
    const bar = 'Fr-Sa 18:00-02:00';
    expect(checkOpeningHours(bar, SAT, '23:00', 120)).toEqual({ status: 'open' });
    expect(checkOpeningHours(bar, SUN, '01:00', 30)).toEqual({ status: 'open' });
    expect(checkOpeningHours(bar, SUN, '01:30', 60)).toEqual({
      status: 'closed',
      reason: 'Closes at 2:00 AM',
    });
  });

  it('handles a break in the middle of the day', () => {
    const shop = 'Mo-Fr 09:00-12:00,13:00-17:00';
    expect(checkOpeningHours(shop, MON, '11:30', 60)).toEqual({
      status: 'closed',
      reason: 'Closes at 12:00 PM',
    });
    expect(checkOpeningHours(shop, MON, '13:00', 60)).toEqual({ status: 'open' });
  });

  it('is unknown, never closed, when anything is missing or unreadable', () => {
    expect(checkOpeningHours(null, TUE, '10:00', 60)).toEqual({ status: 'unknown' });
    expect(checkOpeningHours(museum, null, '10:00', 60)).toEqual({ status: 'unknown' });
    expect(checkOpeningHours(museum, TUE, null, 60)).toEqual({ status: 'unknown' });
    expect(checkOpeningHours('Wed–Sun 10 am–5 pm', MON, '10:00', 60)).toEqual({
      status: 'unknown',
    });
  });
});
