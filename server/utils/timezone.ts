import { isValidTimezone } from './validation.js';

/**
 * Formats an ISO-8601 timestamp (typically UTC from Open-Meteo) into the selected
 * city's local IANA timezone so families see actionable local clock windows.
 */
export function formatLocalTimeLabel(
  isoTimestamp: string,
  timezone: string
): { localTimeLabel: string; localDateLabel: string; tzUsed: string } {
  const tzUsed = isValidTimezone(timezone) ? timezone : 'UTC';
  const normalizedIso =
    isoTimestamp.endsWith('Z') || /[+-]\d{2}:\d{2}$/.test(isoTimestamp)
      ? isoTimestamp
      : `${isoTimestamp}:00Z`.replace(':00:00Z', ':00Z');

  const parsed = new Date(normalizedIso);
  if (!Number.isFinite(parsed.getTime())) {
    return {
      localTimeLabel: isoTimestamp,
      localDateLabel: '',
      tzUsed,
    };
  }

  const timeFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: tzUsed,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });

  const dateFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: tzUsed,
    month: 'short',
    day: 'numeric',
  });

  return {
    localTimeLabel: timeFormatter.format(parsed),
    localDateLabel: dateFormatter.format(parsed),
    tzUsed,
  };
}
