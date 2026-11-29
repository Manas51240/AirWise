import type { BudgetTier, HeatingCookingFuel } from '../../types/airwise';

interface ProfileHouseholdSectionProps {
  householdSize: string;
  onChangeHouseholdSize: (v: string) => void;
  budgetPreference: BudgetTier;
  onChangeBudget: (v: BudgetTier) => void;
  heatingCookingFuel: HeatingCookingFuel;
  onChangeFuel: (v: HeatingCookingFuel) => void;
  hasChildren: boolean;
  onChangeHasChildren: (v: boolean) => void;
  hasOlderAdults: boolean;
  onChangeHasOlderAdults: (v: boolean) => void;
  hasRespiratorySensitivity: boolean;
  onChangeHasRespiratorySensitivity: (v: boolean) => void;
}

export function ProfileHouseholdSection(props: ProfileHouseholdSectionProps) {
  const vulnerabilityFlags = [
    ['Children at home', props.hasChildren, props.onChangeHasChildren],
    ['Older adults (65+)', props.hasOlderAdults, props.onChangeHasOlderAdults],
    [
      'Asthma / respiratory sensitivity',
      props.hasRespiratorySensitivity,
      props.onChangeHasRespiratorySensitivity,
    ],
  ] as const;

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="prof-size" className="block text-xs font-semibold text-slate-700">
            Household Size (1–20)
          </label>
          <input
            id="prof-size"
            type="number"
            min={1}
            max={20}
            value={props.householdSize}
            onChange={(e) => props.onChangeHouseholdSize(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label htmlFor="prof-budget" className="block text-xs font-semibold text-slate-700">
            Recommendation Cost Priority
          </label>
          <select
            id="prof-budget"
            value={props.budgetPreference}
            onChange={(e) => props.onChangeBudget(e.target.value as BudgetTier)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="zero_cost_first">Zero-Cost Habits First</option>
            <option value="low_cost_diy">Low-Cost DIY Filters First</option>
            <option value="all_options">Include HEPA Equipment Upgrades</option>
          </select>
        </div>

        <div>
          <label htmlFor="prof-fuel" className="block text-xs font-semibold text-slate-700">
            Primary Cooking / Heating Fuel
          </label>
          <select
            id="prof-fuel"
            value={props.heatingCookingFuel}
            onChange={(e) => props.onChangeFuel(e.target.value as HeatingCookingFuel)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="electric_induction">Electric / Induction</option>
            <option value="lpg_piped_gas">LPG / Piped Natural Gas</option>
            <option value="mixed_solid_fuel">Mixed / Wood / Coal / Biomass</option>
          </select>
        </div>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-xs font-semibold text-slate-700">
          Household Respiratory Vulnerability
        </legend>
        <div className="flex flex-wrap gap-3">
          {vulnerabilityFlags.map(([label, checked, setter]) => (
            <label
              key={label}
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800"
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => setter(e.target.checked)}
                className="h-4 w-4 accent-teal-700"
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </>
  );
}
