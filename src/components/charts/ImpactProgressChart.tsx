import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

export interface DailyImpactDatum {
  dayLabel: string;
  co2AvoidedKg: number;
}

export function ImpactProgressChart({ data }: { data: DailyImpactDatum[] }) {
  const [showTable, setShowTable] = useState(false);

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setShowTable((prev) => !prev)}
          aria-expanded={showTable}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
        >
          {showTable ? 'Hide Data Table' : 'View Accessible Data Table'}
        </button>
      </div>

      <div className="h-56 w-full" role="img" aria-label="7-day estimated CO2e avoided bar chart">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 10, right: 12, left: -12, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
            <XAxis dataKey="dayLabel" tick={{ fontSize: 11, fill: '#334155' }} tickLine={false} />
            <YAxis tick={{ fontSize: 11, fill: '#334155' }} tickLine={false} axisLine={false} />
            <Tooltip formatter={(value: unknown) => [`${value} kg CO₂e`, 'Estimated Avoided']} />
            <Bar dataKey="co2AvoidedKg" fill="#0f766e" radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {showTable && (
        <table className="w-full rounded-lg border border-slate-200 text-left text-xs">
          <caption className="sr-only">7-day estimated CO2e avoided</caption>
          <thead className="bg-slate-100 text-slate-800">
            <tr>
              <th scope="col" className="px-3 py-2">
                Day
              </th>
              <th scope="col" className="px-3 py-2">
                Estimated CO₂e Avoided (kg)
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 bg-white">
            {data.map((d) => (
              <tr key={d.dayLabel}>
                <td className="px-3 py-1.5 font-medium text-slate-900">{d.dayLabel}</td>
                <td className="tabular-nums px-3 py-1.5 text-slate-800">{d.co2AvoidedKg}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
