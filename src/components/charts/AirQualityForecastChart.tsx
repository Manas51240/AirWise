import { useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AqiScale, HourlyAirQualityPoint } from '../../types/airwise';

interface AirQualityForecastChartProps {
  hourly: HourlyAirQualityPoint[];
  scale: AqiScale;
  metricMode: 'aqi' | 'pm25';
  timezone: string;
}

export function AirQualityForecastChart({
  hourly,
  scale,
  metricMode,
  timezone,
}: AirQualityForecastChartProps) {
  const [showTable, setShowTable] = useState(false);

  const chartData = hourly.map((item) => ({
    label: item.localTimeLabel,
    date: item.localDateLabel,
    aqi: scale === 'european_aqi' ? item.europeanAqi : item.usAqi,
    pm25: item.pm25,
  }));

  const hasValidPoints = chartData.some((pt) =>
    metricMode === 'aqi' ? pt.aqi !== null : pt.pm25 !== null
  );

  if (!hasValidPoints) {
    return (
      <div className="flex h-56 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-600">
        24-hour {metricMode === 'aqi' ? 'AQI' : 'PM2.5'} forecast is currently unavailable for this
        location.
      </div>
    );
  }

  const dataKey = metricMode === 'aqi' ? 'aqi' : 'pm25';
  const threshold = metricMode === 'pm25' ? 35.5 : scale === 'european_aqi' ? 40 : 100;
  const thresholdLabel =
    metricMode === 'pm25'
      ? '35.5 µg/m³ Sensitive'
      : scale === 'european_aqi'
        ? '40 EU AQI Moderate+'
        : '100 US AQI Sensitive';

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-600">
          Showing local forecast times in <strong>{timezone}</strong>
        </p>
        <button
          type="button"
          onClick={() => setShowTable((prev) => !prev)}
          aria-expanded={showTable}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
        >
          {showTable ? 'Hide Accessible Data Table' : 'View Accessible Data Table'}
        </button>
      </div>

      <div
        className="h-64 w-full"
        role="img"
        aria-label={`24-hour ${metricMode === 'aqi' ? 'AQI' : 'PM2.5'} forecast chart in local timezone ${timezone}`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 12, right: 16, left: -10, bottom: 4 }}>
            <defs>
              <linearGradient id="awForecastFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#0f766e" stopOpacity={0.3} />
                <stop offset="95%" stopColor="#0f766e" stopOpacity={0.03} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 11, fill: '#334155' }}
              tickLine={false}
              interval={3}
            />
            <YAxis
              tick={{ fontSize: 11, fill: '#334155' }}
              tickLine={false}
              axisLine={false}
              width={44}
            />
            <Tooltip
              formatter={(value: unknown) => {
                if (value === null || value === undefined) return ['Unavailable', ''];
                return metricMode === 'pm25'
                  ? [`${value} µg/m³`, 'PM2.5']
                  : [`${value}`, scale === 'european_aqi' ? 'EU AQI' : 'US EPA AQI'];
              }}
              labelFormatter={(label) => `Local Time: ${label} (${timezone})`}
            />
            <ReferenceLine
              y={threshold}
              stroke="#be123c"
              strokeDasharray="4 4"
              label={{
                value: thresholdLabel,
                position: 'insideTopRight',
                fill: '#be123c',
                fontSize: 11,
              }}
            />
            <Area
              type="monotone"
              dataKey={dataKey}
              stroke="#0f766e"
              strokeWidth={2.5}
              fill="url(#awForecastFill)"
              connectNulls
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {showTable && (
        <div className="max-h-56 overflow-y-auto rounded-lg border border-slate-200">
          <table className="w-full text-left text-xs">
            <caption className="sr-only">24-hour local air quality forecast</caption>
            <thead className="bg-slate-100 text-slate-800">
              <tr>
                <th scope="col" className="px-3 py-2">
                  Date
                </th>
                <th scope="col" className="px-3 py-2">
                  Local Time ({timezone})
                </th>
                <th scope="col" className="px-3 py-2">
                  {scale === 'european_aqi' ? 'EU AQI' : 'US AQI'}
                </th>
                <th scope="col" className="px-3 py-2">
                  PM2.5 (µg/m³)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {chartData.map((row, idx) => (
                <tr key={`${row.date}-${row.label}-${idx}`}>
                  <td className="px-3 py-1.5 text-slate-700">{row.date}</td>
                  <td className="px-3 py-1.5 font-medium text-slate-900">{row.label}</td>
                  <td className="tabular-nums px-3 py-1.5 text-slate-800">{row.aqi ?? '—'}</td>
                  <td className="tabular-nums px-3 py-1.5 text-slate-800">{row.pm25 ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
