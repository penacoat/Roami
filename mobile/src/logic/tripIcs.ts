import type { Trip, TripStopView } from '@roami/shared';

const DAY_MS = 24 * 60 * 60 * 1_000;
const MINUTE_MS = 60 * 1_000;

function parseDay(value: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new RangeError('Trip dates must use YYYY-MM-DD.');
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new RangeError('Trip dates must be valid calendar dates.');
  }
  return date;
}

function formatDateTime(date: Date): string {
  const pad = (value: number, length = 2) => String(value).padStart(length, '0');
  return (
    `${pad(date.getUTCFullYear(), 4)}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}`
  );
}

function formatUtcStamp(value: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) {
    throw new RangeError('Trip update time must be a valid timestamp.');
  }
  return `${formatDateTime(date)}Z`;
}

function escapeText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function utf8Length(value: string): number {
  const codePoint = value.codePointAt(0) ?? 0;
  if (codePoint <= 0x7f) return 1;
  if (codePoint <= 0x7ff) return 2;
  if (codePoint <= 0xffff) return 3;
  return 4;
}

function foldLine(line: string): string {
  const parts: string[] = [];
  let part = '';
  let bytes = 0;

  for (const character of line) {
    const characterBytes = utf8Length(character);
    if (part && bytes + characterBytes > 75) {
      parts.push(part);
      part = ' ';
      bytes = 1;
    }
    part += character;
    bytes += characterBytes;
  }

  parts.push(part);
  return parts.join('\r\n');
}

function eventDateTimes(trip: Trip, stop: TripStopView): [string, string] {
  const startDate = parseDay(trip.startDate);
  const endDate = parseDay(trip.endDate);
  const tripDays = (endDate.getTime() - startDate.getTime()) / DAY_MS + 1;
  if (!Number.isInteger(tripDays) || tripDays < 1) {
    throw new RangeError('Trip end date must not be before its start date.');
  }
  if (!Number.isInteger(stop.day) || stop.day < 1 || stop.day > tripDays) {
    throw new RangeError('Scheduled stops must fall within the trip dates.');
  }

  const time = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(stop.startTime ?? '');
  if (!time) throw new RangeError('Scheduled stops must use HH:mm start times.');
  if (!Number.isInteger(stop.visitMinutes) || stop.visitMinutes <= 0) {
    throw new RangeError('Scheduled stops must have a positive whole-minute duration.');
  }

  const start =
    startDate.getTime() +
    (stop.day - 1) * DAY_MS +
    (Number(time[1]) * 60 + Number(time[2])) * MINUTE_MS;
  const end = start + stop.visitMinutes * MINUTE_MS;
  return [formatDateTime(new Date(start)), formatDateTime(new Date(end))];
}

function stopLocation(stop: TripStopView): string | null {
  if (!stop.place) return null;
  const address = stop.place.address?.trim();
  if (address) return address;
  const city = stop.place.city?.trim();
  if (city) return city;
  if (Number.isFinite(stop.place.latitude) && Number.isFinite(stop.place.longitude)) {
    return `${stop.place.latitude}, ${stop.place.longitude}`;
  }
  return null;
}

export function buildTripIcs(trip: Trip, stops: TripStopView[]): string {
  const stamp = formatUtcStamp(trip.updatedAt);
  const events = stops.flatMap((stop) => {
    if (stop.startTime === null) return [];
    const summary = stop.place?.name ?? stop.title;
    if (!summary) throw new RangeError('Scheduled stops must have a place name or title.');

    const [start, end] = eventDateTimes(trip, stop);
    const location = stopLocation(stop);
    return [
      'BEGIN:VEVENT',
      `UID:${encodeURIComponent(stop.id)}@roami.app`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${start}`,
      `DTEND:${end}`,
      `SUMMARY:${escapeText(summary)}`,
      ...(location ? [`LOCATION:${escapeText(location)}`] : []),
      'END:VEVENT',
    ];
  });

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Roami//Trip itinerary//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    ...events,
    'END:VCALENDAR',
  ]
    .map(foldLine)
    .join('\r\n')
    .concat('\r\n');
}
