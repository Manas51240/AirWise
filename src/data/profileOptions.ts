import type { IndoorFacility, OutdoorPreference } from '../types/airwise';

export const INDOOR_FACILITY_OPTIONS: ReadonlyArray<{ id: IndoorFacility; label: string }> = [
  { id: 'kitchen_exhaust', label: 'Kitchen Exhaust Fan' },
  { id: 'cross_ventilation', label: 'Cross-Ventilation Windows' },
  { id: 'diy_box_fan', label: 'DIY Box-Fan Filter' },
  { id: 'hepa_purifier', label: 'True HEPA Purifier' },
  { id: 'ac_recirculation', label: 'AC Recirculation Mode' },
];

export const OUTDOOR_PREFERENCE_OPTIONS: ReadonlyArray<{
  id: OutdoorPreference;
  label: string;
}> = [
  { id: 'walking', label: 'Daily Walks' },
  { id: 'running_exercise', label: 'Outdoor Exercise' },
  { id: 'school_commute', label: 'School Drop-Off / Walk' },
  { id: 'playgrounds_parks', label: 'Parks & Playgrounds' },
];
