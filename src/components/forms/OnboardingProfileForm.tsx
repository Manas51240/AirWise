import { useState, type FormEvent } from 'react';
import { CheckCircle2, Save } from 'lucide-react';
import { INDOOR_FACILITY_OPTIONS, OUTDOOR_PREFERENCE_OPTIONS } from '../../data/profileOptions';
import type {
  AqiScale,
  BudgetTier,
  CommuteMethod,
  HeatingCookingFuel,
  IndoorFacility,
  OutdoorPreference,
  SelectedLocation,
  UserProfile,
  WorkArrangement,
} from '../../types/airwise';
import { CitySearchInput } from '../CitySearchInput';
import { ProfileCommuteSection } from './ProfileCommuteSection';
import { ProfileHouseholdSection } from './ProfileHouseholdSection';

interface OnboardingProfileFormProps {
  initialProfile: UserProfile | null;
  activeLocation: SelectedLocation;
  preferredScale: AqiScale;
  onSaveProfile: (profile: UserProfile) => void;
}

/**
 * Privacy-first household profile configurator persisted strictly in localStorage.
 */
export function OnboardingProfileForm({
  initialProfile,
  activeLocation,
  preferredScale,
  onSaveProfile,
}: OnboardingProfileFormProps) {
  const [location, setLocation] = useState<SelectedLocation>(
    initialProfile?.location ?? activeLocation
  );
  const [householdSize, setHouseholdSize] = useState(String(initialProfile?.householdSize ?? 3));
  const [hasChildren, setHasChildren] = useState(initialProfile?.hasChildren ?? false);
  const [hasOlderAdults, setHasOlderAdults] = useState(initialProfile?.hasOlderAdults ?? false);
  const [hasRespiratorySensitivity, setHasRespiratorySensitivity] = useState(
    initialProfile?.hasRespiratorySensitivity ?? false
  );
  const [budgetPreference, setBudgetPreference] = useState<BudgetTier>(
    initialProfile?.budgetPreference ?? 'zero_cost_first'
  );
  const [heatingCookingFuel, setHeatingCookingFuel] = useState<HeatingCookingFuel>(
    initialProfile?.heatingCookingFuel ?? 'lpg_piped_gas'
  );
  const [commuteMethod, setCommuteMethod] = useState<CommuteMethod>(
    initialProfile?.commuteMethod ?? 'public_transit'
  );
  const [commuteDistanceKm, setCommuteDistanceKm] = useState(
    String(initialProfile?.commuteDistanceKm ?? 8)
  );
  const [workArrangement, setWorkArrangement] = useState<WorkArrangement>(
    initialProfile?.workArrangement ?? 'on_site'
  );
  const [outdoorPreferences, setOutdoorPreferences] = useState<OutdoorPreference[]>(
    initialProfile?.outdoorPreferences ?? ['walking']
  );
  const [indoorFacilities, setIndoorFacilities] = useState<IndoorFacility[]>(
    initialProfile?.indoorFacilities ?? ['kitchen_exhaust']
  );
  const [scale, setScale] = useState<AqiScale>(initialProfile?.preferredAqiScale ?? preferredScale);
  const [errors, setErrors] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);

  const toggleItem = <T extends string>(list: T[], val: T, setter: (next: T[]) => void) => {
    setter(list.includes(val) ? list.filter((i) => i !== val) : [...list, val]);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const errs: string[] = [];
    const parsedSize = Number(householdSize);
    const parsedDist = Number(commuteDistanceKm);

    if (!Number.isInteger(parsedSize) || parsedSize < 1 || parsedSize > 20) {
      errs.push('Household size must be a whole number between 1 and 20.');
    }
    if (!Number.isFinite(parsedDist) || parsedDist < 0 || parsedDist > 250) {
      errs.push('Commute distance must be between 0 and 250 km.');
    } else if (commuteMethod !== 'remote' && parsedDist <= 0) {
      errs.push('Non-remote commute distance must be greater than 0 km.');
    }

    if (errs.length > 0) {
      setErrors(errs);
      setSaved(false);
      return;
    }

    setErrors([]);
    setSaved(true);
    onSaveProfile({
      location,
      householdSize: parsedSize,
      hasChildren,
      hasOlderAdults,
      hasRespiratorySensitivity,
      budgetPreference,
      heatingCookingFuel,
      commuteMethod,
      commuteDistanceKm: commuteMethod === 'remote' ? 0 : Math.round(parsedDist * 10) / 10,
      workArrangement,
      outdoorPreferences,
      indoorFacilities,
      preferredAqiScale: scale,
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
      noValidate
    >
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-teal-800">
          Privacy-First Local Household Setup
        </p>
        <h2 className="mt-1 text-xl font-bold text-slate-900">
          Tailor Routines to Your Home &amp; Lifestyle
        </h2>
        <p className="mt-1 text-xs text-slate-600">
          Stored strictly in your browser&apos;s localStorage—no names, emails, or street addresses
          collected.
        </p>
      </div>

      {errors.length > 0 && (
        <div
          role="alert"
          className="rounded-xl border border-rose-300 bg-rose-50 p-3.5 text-xs text-rose-950"
        >
          <ul className="list-disc space-y-1 pl-4">
            {errors.map((err) => (
              <li key={err}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      {saved && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-xs font-semibold text-emerald-950"
        >
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          <span>Household profile saved and daily plan updated.</span>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <CitySearchInput selectedLocation={location} onSelectLocation={setLocation} />
      </div>

      <ProfileHouseholdSection
        householdSize={householdSize}
        onChangeHouseholdSize={setHouseholdSize}
        budgetPreference={budgetPreference}
        onChangeBudget={setBudgetPreference}
        heatingCookingFuel={heatingCookingFuel}
        onChangeFuel={setHeatingCookingFuel}
        hasChildren={hasChildren}
        onChangeHasChildren={setHasChildren}
        hasOlderAdults={hasOlderAdults}
        onChangeHasOlderAdults={setHasOlderAdults}
        hasRespiratorySensitivity={hasRespiratorySensitivity}
        onChangeHasRespiratorySensitivity={setHasRespiratorySensitivity}
      />

      <ProfileCommuteSection
        commuteMethod={commuteMethod}
        onChangeCommuteMethod={setCommuteMethod}
        commuteDistanceKm={commuteDistanceKm}
        onChangeCommuteDistanceKm={setCommuteDistanceKm}
        workArrangement={workArrangement}
        onChangeWorkArrangement={setWorkArrangement}
        scale={scale}
        onChangeScale={setScale}
      />

      <fieldset className="space-y-2">
        <legend className="text-xs font-semibold text-slate-700">
          Available Indoor Air Facilities
        </legend>
        <div className="flex flex-wrap gap-2">
          {INDOOR_FACILITY_OPTIONS.map(({ id, label }) => (
            <label
              key={id}
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800"
            >
              <input
                type="checkbox"
                checked={indoorFacilities.includes(id)}
                onChange={() => toggleItem(indoorFacilities, id, setIndoorFacilities)}
                className="h-4 w-4 accent-teal-700"
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-xs font-semibold text-slate-700">Typical Outdoor Activities</legend>
        <div className="flex flex-wrap gap-2">
          {OUTDOOR_PREFERENCE_OPTIONS.map(({ id, label }) => (
            <label
              key={id}
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800"
            >
              <input
                type="checkbox"
                checked={outdoorPreferences.includes(id)}
                onChange={() => toggleItem(outdoorPreferences, id, setOutdoorPreferences)}
                className="h-4 w-4 accent-teal-700"
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <button
        type="submit"
        className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
      >
        <Save className="h-4 w-4" aria-hidden="true" />
        <span>Save Profile &amp; Generate Daily Plan</span>
      </button>
    </form>
  );
}
