import React from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from 'recharts';

export const VitalsChart = ({ vitalsHistory }) => {
  if (!vitalsHistory || vitalsHistory.length === 0) {
    return (
      <div className="p-8 text-center text-slate-400 text-sm">
        No vitals history recorded yet.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Chart 1: Blood Pressure & Heart Rate */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between mb-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
            Hemodynamic Trend (BP & Heart Rate)
          </h4>
          <span className="text-[11px] text-slate-400">Target MAP &gt; 65 mmHg</span>
        </div>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={vitalsHistory} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
              <XAxis dataKey="time" stroke="#64748b" fontSize={11} />
              <YAxis domain={[40, 200]} stroke="#64748b" fontSize={11} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f172a',
                  borderColor: '#334155',
                  borderRadius: '12px',
                  color: '#fff',
                  fontSize: '12px'
                }}
              />
              <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
              <Line
                type="monotone"
                dataKey="bpSys"
                name="Systolic BP"
                stroke="#dc2626"
                strokeWidth={2.5}
                dot={{ r: 4, fill: '#dc2626' }}
              />
              <Line
                type="monotone"
                dataKey="bpDia"
                name="Diastolic BP"
                stroke="#ea580c"
                strokeWidth={2}
                dot={{ r: 3, fill: '#ea580c' }}
              />
              <Line
                type="monotone"
                dataKey="pulse"
                name="Heart Rate (bpm)"
                stroke="#1b8ea8"
                strokeWidth={2.5}
                dot={{ r: 4, fill: '#1b8ea8' }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Chart 2: SpO2 Oxygen Saturation & Respiratory Rate */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between mb-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
            Respiratory Trend (SpO2 % & RR)
          </h4>
          <span className="text-[11px] text-slate-400">Critical below 90%</span>
        </div>
        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={vitalsHistory} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
              <XAxis dataKey="time" stroke="#64748b" fontSize={11} />
              <YAxis domain={[60, 100]} stroke="#64748b" fontSize={11} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f172a',
                  borderColor: '#334155',
                  borderRadius: '12px',
                  color: '#fff',
                  fontSize: '12px'
                }}
              />
              <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
              <Line
                type="monotone"
                dataKey="spo2"
                name="SpO2 (%)"
                stroke="#16a34a"
                strokeWidth={2.5}
                dot={{ r: 4, fill: '#16a34a' }}
              />
              <Line
                type="monotone"
                dataKey="rr"
                name="Resp. Rate (/min)"
                stroke="#8b5cf6"
                strokeWidth={2}
                dot={{ r: 3, fill: '#8b5cf6' }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};

