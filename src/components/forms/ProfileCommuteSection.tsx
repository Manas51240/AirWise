import type { AqiScale, CommuteMethod, WorkArrangement } from '../../types/airwise';

interface ProfileCommuteSectionProps {
  commuteMethod: CommuteMethod;
  onChangeCommuteMethod: (v: CommuteMethod) => void;
  commuteDistanceKm: string;
  onChangeCommuteDistanceKm: (v: string) => void;
  workArrangement: WorkArrangement;
  onChangeWorkArrangement: (v: WorkArrangement) => void;
  scale: AqiScale;
  onChangeScale: (v: AqiScale) => void;
}

export function ProfileCommuteSection(props: ProfileCommuteSectionProps) {
  return (
    <div className="grid gap-4 sm:grid-cols-4">
      <div>
        <label htmlFor="prof-commute" className="block text-xs font-semibold text-slate-700">
          Primary Commute Mode
        </label>
        <select
          id="prof-commute"
          value={props.commuteMethod}
          onChange={(e) => props.onChangeCommuteMethod(e.target.value as CommuteMethod)}
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="public_transit">Public Transit</option>
          <option value="carpool">Carpool</option>
          <option value="private_vehicle">Private Vehicle</option>
          <option value="cycling">Cycling</option>
          <option value="walking">Walking</option>
          <option value="remote">Work / Study From Home</option>
        </select>
      </div>

      <div>
        <label htmlFor="prof-dist" className="block text-xs font-semibold text-slate-700">
          One-Way Distance (km)
        </label>
        <input
          id="prof-dist"
          type="number"
          min={0}
          max={250}
          step={0.5}
          disabled={props.commuteMethod === 'remote'}
          value={props.commuteMethod === 'remote' ? '0' : props.commuteDistanceKm}
          onChange={(e) => props.onChangeCommuteDistanceKm(e.target.value)}
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
        />
      </div>

      <div>
        <label htmlFor="prof-work" className="block text-xs font-semibold text-slate-700">
          Work Arrangement
        </label>
        <select
          id="prof-work"
          value={props.workArrangement}
          onChange={(e) => props.onChangeWorkArrangement(e.target.value as WorkArrangement)}
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="on_site">On-site</option>
          <option value="hybrid">Hybrid</option>
          <option value="remote">Remote</option>
        </select>
      </div>

      <div>
        <label htmlFor="prof-scale" className="block text-xs font-semibold text-slate-700">
          Preferred AQI Scale
        </label>
        <select
          id="prof-scale"
          value={props.scale}
          onChange={(e) => props.onChangeScale(e.target.value as AqiScale)}
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="us_aqi">US EPA AQI (0–500)</option>
          <option value="european_aqi">European AQI (0–100+)</option>
        </select>
      </div>
    </div>
  );
}
