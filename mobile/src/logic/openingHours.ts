/**
 * Checks a planned visit against a place's listed opening hours.
 *
 * Understands the common parts of OpenStreetMap's opening_hours format:
 *   "09:00-18:00"                       every day
 *   "Mo-Fr 09:00-17:00; Sa 10:00-14:00" day ranges, rules separated by ";"
 *   "Tu,Th 10:00-12:00,13:00-17:00"     day lists and several time ranges
 *   "Mo off" / "Mo closed"              closed days
 *   "Fr-Sa 18:00-02:00"                 times past midnight
 *   "24/7"
 * A later rule replaces earlier ones for the days it names, as in OSM.
 * Holiday-only rules ("PH off") are skipped, since holiday dates aren't known.
 *
 * Anything else (holidays mixed with weekdays, months, weeks, sunrise, comments, "+",
 * free text such as "Wed–Sun 10 am–5 pm") gives 'unknown'. Unknown is never
 * treated as closed, because a wrong "closed" warning is worse than none.
 */

const DAY_CODES = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'] as const;
const DAY_NAMES = [
  'Mondays',
  'Tuesdays',
  'Wednesdays',
  'Thursdays',
  'Fridays',
  'Saturdays',
  'Sundays',
];
const MINUTES_PER_DAY = 24 * 60;

/** Open from `start` to `end`, in minutes after midnight. `end` can pass 1440 for overnight hours. */
interface Interval {
  start: number;
  end: number;
}

/** Opening intervals for each weekday, Monday first. */
type WeekHours = Interval[][];

export type OpeningHoursCheck =
  { status: 'open' } | { status: 'closed'; reason: string } | { status: 'unknown' };

function parseTime(text: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(text);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 24 || minutes > 59 || (hours === 24 && minutes !== 0)) return null;
  return hours * 60 + minutes;
}

/** "09:00-17:00,18:00-02:00" → intervals, or null if any part isn't a plain time range. */
function parseTimes(text: string): Interval[] | null {
  const intervals: Interval[] = [];
  for (const part of text.split(',')) {
    const [from, to, extra] = part.trim().split('-');
    if (from === undefined || to === undefined || extra !== undefined) return null;
    const start = parseTime(from.trim());
    let end = parseTime(to.trim());
    if (start === null || end === null || start === MINUTES_PER_DAY) return null;
    if (end <= start) end += MINUTES_PER_DAY; // runs past midnight
    intervals.push({ start, end });
  }
  return intervals;
}

/** "Mo-Fr", "Tu,Th", "Sa-Mo" → weekday indexes (Monday = 0), or null if not plain day codes. */
function parseDays(text: string): number[] | null {
  const days = new Set<number>();
  for (const part of text.split(',')) {
    const [from, to, extra] = part.trim().split('-');
    const first = DAY_CODES.indexOf(from as (typeof DAY_CODES)[number]);
    if (first < 0 || extra !== undefined) return null;
    if (to === undefined) {
      days.add(first);
      continue;
    }
    const last = DAY_CODES.indexOf(to as (typeof DAY_CODES)[number]);
    if (last < 0) return null;
    for (let day = first; ; day = (day + 1) % 7) {
      days.add(day);
      if (day === last) break;
    }
  }
  return [...days];
}

/** The week's opening hours, or null if the text uses anything this parser doesn't understand. */
export function parseOpeningHours(text: string): WeekHours | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const week: WeekHours = DAY_CODES.map(() => []);
  if (trimmed === '24/7') return week.map(() => [{ start: 0, end: MINUTES_PER_DAY }]);

  const rules = trimmed
    .split(';')
    .map((rule) => rule.trim())
    .filter(Boolean);
  let applied = 0;
  for (const rule of rules) {
    const match = /^(?:([A-Za-z,\- ]+?)\s+)?(\S.*)$/.exec(rule);
    if (!match) return null;
    const [, dayText, rest] = match;
    // Holiday-only rules ("PH off", "SH 10:00-14:00") don't change ordinary days.
    // We don't know holiday dates, so we skip them rather than guess.
    if (dayText !== undefined && /^(PH|SH)$/.test(dayText.trim())) continue;
    // A rule that is only day codes ("Mo-Fr") and no times isn't one we can use.
    let days: number[] | null = [0, 1, 2, 3, 4, 5, 6];
    let timeText = rest!.trim();
    if (dayText !== undefined) {
      days = parseDays(dayText.replace(/\s+/g, ''));
    } else if (/^[A-Z][a-z]/.test(timeText)) {
      // "Mo-Fr" alone, or a word like "closed" without days.
      const onlyDays = parseDays(timeText.replace(/\s+/g, ''));
      if (onlyDays) return null;
    }
    if (days === null) return null;

    let intervals: Interval[] | null;
    if (/^(off|closed)$/i.test(timeText)) intervals = [];
    else if (timeText === '24/7') intervals = [{ start: 0, end: MINUTES_PER_DAY }];
    else {
      timeText = timeText.replace(/\s+/g, '');
      intervals = parseTimes(timeText);
    }
    if (intervals === null) return null;
    for (const day of days) week[day] = intervals;
    applied += 1;
  }
  // Only holiday rules, or nothing usable: we know nothing about ordinary days.
  return applied > 0 ? week : null;
}

/** Monday = 0 for a YYYY-MM-DD date, or null if the date isn't valid. */
export function weekdayIndex(date: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return null;
  const value = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (Number.isNaN(value.getTime())) return null;
  return (value.getUTCDay() + 6) % 7;
}

/** The date of trip day `day` (1 = the start date), as YYYY-MM-DD. */
export function tripDayDate(startDate: string, day: number): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(startDate);
  if (!match || !Number.isInteger(day) || day < 1) return null;
  const value = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + day - 1),
  );
  if (Number.isNaN(value.getTime())) return null;
  return value.toISOString().slice(0, 10);
}

/** "17:00" → "5:00 PM"; 1440 and later wrap to the next day. */
function clock(minutes: number): string {
  const inDay = minutes % MINUTES_PER_DAY;
  const hours = Math.floor(inDay / 60);
  const suffix = hours < 12 ? 'AM' : 'PM';
  return `${hours % 12 === 0 ? 12 : hours % 12}:${String(inDay % 60).padStart(2, '0')} ${suffix}`;
}

/** Intervals that cover this weekday, including overnight hours carried over from the day before. */
function intervalsFor(week: WeekHours, weekday: number): Interval[] {
  const previous = week[(weekday + 6) % 7]!.filter(
    (interval) => interval.end > MINUTES_PER_DAY,
  ).map((interval) => ({ start: 0, end: interval.end - MINUTES_PER_DAY }));
  return [...previous, ...week[weekday]!];
}

/**
 * Whether a visit starting at `startTime` (HH:mm) on `date` for `visitMinutes`
 * fits within the listed hours. 'unknown' whenever the hours, date or time
 * can't be read; never 'closed' for a guess.
 */
export function checkOpeningHours(
  openingHours: string | null | undefined,
  date: string | null,
  startTime: string | null,
  visitMinutes: number,
): OpeningHoursCheck {
  if (!openingHours || !date || !startTime) return { status: 'unknown' };
  const week = parseOpeningHours(openingHours);
  const weekday = weekdayIndex(date);
  const start = parseTime(startTime);
  if (!week || weekday === null || start === null || start >= MINUTES_PER_DAY) {
    return { status: 'unknown' };
  }
  const end = start + Math.max(visitMinutes, 0);
  const intervals = intervalsFor(week, weekday);
  if (intervals.some((interval) => interval.start <= start && end <= interval.end)) {
    return { status: 'open' };
  }
  if (intervals.length === 0) {
    return { status: 'closed', reason: `Closed on ${DAY_NAMES[weekday]}` };
  }
  const during = intervals.find((interval) => interval.start <= start && start < interval.end);
  if (during) return { status: 'closed', reason: `Closes at ${clock(during.end)}` };
  const later = intervals
    .filter((interval) => interval.start > start)
    .sort((a, b) => a.start - b.start)[0];
  if (later && later.start < end)
    return { status: 'closed', reason: `Opens at ${clock(later.start)}` };
  const opens = intervals.map((interval) => `${clock(interval.start)}–${clock(interval.end)}`);
  return { status: 'closed', reason: `Open ${opens.join(', ')} that day` };
}
