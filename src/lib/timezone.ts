export interface TimeZoneOption {
  value: string;
  label: string;
}

const CURATED_TIMEZONES: TimeZoneOption[] = [
  { value: 'UTC', label: 'UTC (Coordinated Universal Time)' },
  { value: 'Asia/Kolkata', label: 'India (IST · Asia/Kolkata)' },
  { value: 'Asia/Dubai', label: 'Dubai / Gulf (GST · Asia/Dubai)' },
  { value: 'Europe/London', label: 'UK (GMT/BST · Europe/London)' },
  { value: 'Europe/Berlin', label: 'Central Europe (CET/CEST · Europe/Berlin)' },
  { value: 'America/New_York', label: 'US Eastern (ET · America/New_York)' },
  { value: 'America/Chicago', label: 'US Central (CT · America/Chicago)' },
  { value: 'America/Denver', label: 'US Mountain (MT · America/Denver)' },
  { value: 'America/Los_Angeles', label: 'US Pacific (PT · America/Los_Angeles)' },
  { value: 'Asia/Singapore', label: 'Singapore (SGT · Asia/Singapore)' },
  { value: 'Asia/Tokyo', label: 'Japan (JST · Asia/Tokyo)' },
  { value: 'Australia/Sydney', label: 'Australia East (AEST/AEDT · Australia/Sydney)' },
];

export function getLocalTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function getTimeZoneOptions(selectedTz?: string): TimeZoneOption[] {
  const localTz = getLocalTimeZone();
  const options: TimeZoneOption[] = [];
  const seen = new Set<string>();

  const pushUnique = (value: string, label: string) => {
    if (!value || seen.has(value)) return;
    seen.add(value);
    options.push({ value, label });
  };

  pushUnique(localTz, `Your Local Time (${localTz})`);
  if (selectedTz && selectedTz !== localTz) {
    pushUnique(selectedTz, selectedTz);
  }
  for (const tz of CURATED_TIMEZONES) {
    pushUnique(tz.value, tz.label);
  }
  return options;
}

function getZoneParts(date: Date, timeZone: string): Record<string, number> {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const parts = formatter.formatToParts(date);
  const out: Record<string, number> = {};
  for (const p of parts) {
    if (p.type !== 'literal') {
      out[p.type] = Number.parseInt(p.value, 10);
    }
  }
  if (out.hour === 24) out.hour = 0;
  return out;
}

export function getTimeZoneOffsetMinutes(timeZone: string, date = new Date()): number {
  try {
    const p = getZoneParts(date, timeZone);
    const asUtc = Date.UTC(
      p.year,
      (p.month || 1) - 1,
      p.day || 1,
      p.hour || 0,
      p.minute || 0,
      p.second || 0
    );
    return Math.round((asUtc - date.getTime()) / 60000);
  } catch {
    return 0;
  }
}

export function getTimeZoneOffsetLabel(timeZone: string, date = new Date()): string {
  const offsetMin = getTimeZoneOffsetMinutes(timeZone, date);
  const sign = offsetMin >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMin);
  const hh = String(Math.floor(abs / 60)).padStart(2, '0');
  const mm = String(abs % 60).padStart(2, '0');
  return `UTC${sign}${hh}:${mm}`;
}

export function getTimeZoneShortName(timeZone: string, date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'short',
    }).formatToParts(date);
    return parts.find((p) => p.type === 'timeZoneName')?.value || timeZone;
  } catch {
    return timeZone;
  }
}

/**
 * Converts a datetime-local value ("YYYY-MM-DDTHH:mm") interpreted in the
 * given IANA timezone into a true UTC ISO-8601 timestamp.
 */
export function zonedDateTimeToIso(
  localValue: string,
  timeZone: string
): string | null {
  if (!localValue) return null;
  const match = localValue
    .trim()
    .match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!match) {
    const fallback = new Date(localValue);
    return Number.isNaN(fallback.getTime()) ? null : fallback.toISOString();
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6] || '0');

  const guessUtcMs = Date.UTC(year, month - 1, day, hour, minute, second);
  // Two-pass offset lookup handles DST boundaries accurately
  const firstOffsetMin = getTimeZoneOffsetMinutes(timeZone, new Date(guessUtcMs));
  const candidateMs = guessUtcMs - firstOffsetMin * 60000;
  const refinedOffsetMin = getTimeZoneOffsetMinutes(timeZone, new Date(candidateMs));
  const finalMs = guessUtcMs - refinedOffsetMin * 60000;

  const finalDate = new Date(finalMs);
  return Number.isNaN(finalDate.getTime()) ? null : finalDate.toISOString();
}

export function formatInTimeZone(isoString: string, timeZone: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone,
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZoneName: 'short',
    }).format(date);
  } catch {
    return date.toUTCString();
  }
}

export function toLocalDateTimeInput(date: Date, timeZone: string): string {
  const p = getZoneParts(date, timeZone);
  const yyyy = String(p.year).padStart(4, '0');
  const mm = String(p.month).padStart(2, '0');
  const dd = String(p.day).padStart(2, '0');
  const hh = String(p.hour).padStart(2, '0');
  const min = String(p.minute).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
}

export function buildPresetDateTime(
  preset: 'plus2h' | 'tomorrow_18' | 'next_sat_11',
  timeZone: string
): string {
  const now = new Date();
  if (preset === 'plus2h') {
    const target = new Date(now.getTime() + 2 * 3600 * 1000);
    // Round up to nearest 15 minutes for cleaner scheduling
    const remainder = target.getUTCMinutes() % 15;
    if (remainder !== 0) {
      target.setUTCMinutes(target.getUTCMinutes() + (15 - remainder), 0, 0);
    } else {
      target.setUTCSeconds(0, 0);
    }
    return toLocalDateTimeInput(target, timeZone);
  }

  const parts = getZoneParts(now, timeZone);
  const baseDate = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));

  if (preset === 'tomorrow_18') {
    baseDate.setUTCDate(baseDate.getUTCDate() + 1);
    const yyyy = String(baseDate.getUTCFullYear()).padStart(4, '0');
    const mm = String(baseDate.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(baseDate.getUTCDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}T18:00`;
  }

  // Next Saturday at 11:00 in chosen timezone
  const currentDay = baseDate.getUTCDay(); // 0 = Sun, 6 = Sat
  let daysUntilSat = (6 - currentDay + 7) % 7;
  if (daysUntilSat === 0) daysUntilSat = 7;
  baseDate.setUTCDate(baseDate.getUTCDate() + daysUntilSat);
  const yyyy = String(baseDate.getUTCFullYear()).padStart(4, '0');
  const mm = String(baseDate.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(baseDate.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T11:00`;
}

export function formatRelativeTimeFromNow(isoString: string): string {
  const targetMs = new Date(isoString).getTime();
  if (Number.isNaN(targetMs)) return '';
  const diffMin = Math.round((targetMs - Date.now()) / 60000);
  if (diffMin < 0) {
    const absMin = Math.abs(diffMin);
    if (absMin < 60) return `${absMin}m ago (past)`;
    const absHrs = Math.round(absMin / 60);
    if (absHrs < 48) return `${absHrs}h ago (past)`;
    return `${Math.round(absHrs / 24)}d ago (past)`;
  }
  if (diffMin < 60) return `in ${diffMin}m`;
  const hrs = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  if (hrs < 48) return mins > 0 ? `in ${hrs}h ${mins}m` : `in ${hrs}h`;
  return `in ${Math.round(hrs / 24)}d`;
}
