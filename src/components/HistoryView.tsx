import React, { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Plus } from 'lucide-react';
import type { HistoryRecord, JourneyRequest } from '../types/commute';
import {
  buildCorridorKey,
  computeHistoricalAdjustmentMin,
  getWeekdayShort,
} from '../utils/commuteMath';

interface HistoryViewProps {
  history: HistoryRecord[];
  activeJourney: JourneyRequest;
  onLogCommute: (record: HistoryRecord) => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  history,
  activeJourney,
  onLogCommute,
}) => {
  const [weekdayFilter, setWeekdayFilter] = useState<string>('All');
  const [showLogForm, setShowLogForm] = useState(false);
  const [logDate, setLogDate] = useState(activeJourney.journeyDate);
  const [logMode, setLogMode] = useState('Metro + Auto');
  const [logEstMin, setLogEstMin] = useState(58);
  const [logActualMin, setLogActualMin] = useState(66);
  const [logFare, setLogFare] = useState(140);
  const [logOnTime, setLogOnTime] = useState(true);
  const [logNote, setLogNote] = useState('');

  const filtered = weekdayFilter === 'All'
    ? history
    : history.filter((h) => h.weekday === weekdayFilter);

  const totalSpend = history.reduce((s, h) => s + h.actualFareInr, 0);
  const totalBaseline = history.reduce((s, h) => s + h.baselineSoloCabFareInr, 0);
  const totalSavings = Math.max(0, totalBaseline - totalSpend);
  const onTimeCount = history.filter((h) => h.arrivedOnTime).length;
  const onTimePct = history.length > 0 ? Math.round((onTimeCount / history.length) * 100) : 0;

  const corridorKey = buildCorridorKey(activeJourney.origin.label, activeJourney.destination.label);
  const mondayAdj = computeHistoricalAdjustmentMin(history, corridorKey, 'Mon');
  const wednesdayAdj = computeHistoricalAdjustmentMin(history, corridorKey, 'Wed');

  const chartData = [...filtered].slice(0, 10).reverse().map((h) => ({
    label: `${h.weekday} ${h.date.slice(5)}`,
    Estimated: h.estimatedDurationMin,
    Actual: h.actualDurationMin,
  }));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const record: HistoryRecord = {
      id: `hist-${Date.now()}`,
      date: logDate,
      weekday: getWeekdayShort(logDate),
      originName: activeJourney.origin.label,
      destinationName: activeJourney.destination.label,
      corridorKey,
      modeUsed: logMode,
      estimatedDurationMin: Number(logEstMin),
      actualDurationMin: Number(logActualMin),
      estimatedFareInr: Number(logFare),
      actualFareInr: Number(logFare),
      baselineSoloCabFareInr: Math.max(Number(logFare) + 120, 320),
      arrivedOnTime: logOnTime,
      weatherNote: logNote.trim() || 'Logged manually',
    };
    onLogCommute(record);
    setShowLogForm(false);
    setLogNote('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Commute history &amp; learning</h1>
          <p className="mt-1 text-sm text-slate-600">
            Track actual vs estimated travel times, spend, savings, and weekday buffers learned from your trips.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowLogForm((v) => !v)}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0F766E] rounded-lg hover:bg-[#115E59] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Log completed commute
        </button>
      </div>

      {showLogForm && (
        <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">Record commute outcome</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div>
              <label htmlFor="log-date" className="block text-[11px] font-medium text-slate-600 mb-1">Date</label>
              <input id="log-date" type="date" value={logDate} onChange={(e) => setLogDate(e.target.value)} className="w-full h-9 px-2 text-xs font-mono border border-slate-200 rounded-md" />
            </div>
            <div>
              <label htmlFor="log-mode" className="block text-[11px] font-medium text-slate-600 mb-1">Mode</label>
              <select id="log-mode" value={logMode} onChange={(e) => setLogMode(e.target.value)} className="w-full h-9 px-2 text-xs border border-slate-200 rounded-md bg-white">
                <option>Metro + Auto</option>
                <option>Uber / Ola</option>
                <option>Bus + Metro</option>
                <option>Two-Wheeler</option>
                <option>Personal Car</option>
              </select>
            </div>
            <div>
              <label htmlFor="log-est" className="block text-[11px] font-medium text-slate-600 mb-1">Estimated (min)</label>
              <input id="log-est" type="number" min={5} max={240} value={logEstMin} onChange={(e) => setLogEstMin(Number(e.target.value))} className="w-full h-9 px-2 text-xs font-mono border border-slate-200 rounded-md" />
            </div>
            <div>
              <label htmlFor="log-act" className="block text-[11px] font-medium text-slate-600 mb-1">Actual (min)</label>
              <input id="log-act" type="number" min={5} max={240} value={logActualMin} onChange={(e) => setLogActualMin(Number(e.target.value))} className="w-full h-9 px-2 text-xs font-mono border border-slate-200 rounded-md" />
            </div>
            <div>
              <label htmlFor="log-fare" className="block text-[11px] font-medium text-slate-600 mb-1">Fare (₹)</label>
              <input id="log-fare" type="number" min={0} max={5000} value={logFare} onChange={(e) => setLogFare(Number(e.target.value))} className="w-full h-9 px-2 text-xs font-mono border border-slate-200 rounded-md" />
            </div>
            <div className="flex items-end pb-1.5">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input type="checkbox" checked={logOnTime} onChange={(e) => setLogOnTime(e.target.checked)} className="rounded border-slate-300 text-[#0F766E]" />
                Arrived on time
              </label>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              type="text"
              placeholder="Optional note (e.g., Silk Board congestion, light rain)"
              value={logNote}
              onChange={(e) => setLogNote(e.target.value)}
              className="flex-1 min-w-[220px] h-9 px-3 text-xs border border-slate-200 rounded-md"
            />
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setShowLogForm(false)} className="px-3 py-1.5 text-xs text-slate-600 border border-slate-200 rounded-md cursor-pointer">Cancel</button>
              <button type="submit" className="px-3.5 py-1.5 text-xs font-medium text-white bg-[#0F766E] rounded-md cursor-pointer">Save entry</button>
            </div>
          </div>
        </form>
      )}

      {/* KPI Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-slate-200 border border-slate-200 rounded-xl overflow-hidden">
        <div className="bg-white p-5">
          <p className="text-xs text-slate-500">On-time arrival rate</p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">{onTimePct}%</p>
          <p className="mt-1 text-xs text-slate-500">{onTimeCount} of {history.length} trips</p>
        </div>
        <div className="bg-white p-5">
          <p className="text-xs text-slate-500">Total spend</p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">₹{totalSpend.toLocaleString('en-IN')}</p>
          <p className="mt-1 text-xs text-slate-500">Logged journeys</p>
        </div>
        <div className="bg-white p-5">
          <p className="text-xs text-slate-500">Savings vs solo cab</p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-[#0F766E]">₹{totalSavings.toLocaleString('en-IN')}</p>
          <p className="mt-1 text-xs text-slate-500">Multi-modal optimization</p>
        </div>
        <div className="bg-white p-5">
          <p className="text-xs text-slate-500">Learned weekday buffers</p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
            Mon +{mondayAdj}m · Wed +{wednesdayAdj}m
          </p>
          <p className="mt-1 text-xs text-slate-500">Auto-applied to departure math</p>
        </div>
      </section>

      {/* Chart */}
      <section className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 className="text-sm font-semibold text-slate-900">Estimated vs actual duration (minutes)</h2>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {['All', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setWeekdayFilter(d)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  weekdayFilter === d ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {d}
              </button>
            ))}
          </div>
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  borderColor: '#E2E8F0',
                  borderRadius: '8px',
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar dataKey="Estimated" fill="#94A3B8" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Actual" fill="#0F766E" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* History Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto thin-scroll">
          <table className="w-full text-left border-collapse min-w-[680px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Route</th>
                <th className="py-3 px-4">Mode</th>
                <th className="py-3 px-4 text-right">Est / Actual</th>
                <th className="py-3 px-4 text-right">Fare</th>
                <th className="py-3 px-4">Outcome</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filtered.map((h) => {
                const delta = h.actualDurationMin - h.estimatedDurationMin;
                return (
                  <tr key={h.id} className="hover:bg-slate-50/50">
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {h.date} · {h.weekday}
                    </td>
                    <td className="py-3 px-4 text-slate-900">
                      {h.originName} → {h.destinationName}
                      <span className="block text-[11px] text-slate-500">{h.weatherNote}</span>
                    </td>
                    <td className="py-3 px-4 text-slate-700 whitespace-nowrap">{h.modeUsed}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                      <span className="text-slate-500">{h.estimatedDurationMin}m</span>
                      <span className="mx-1 text-slate-300">/</span>
                      <span className="font-semibold text-slate-900">{h.actualDurationMin}m</span>
                      <span className={`ml-1.5 ${delta > 5 ? 'text-amber-700' : 'text-emerald-700'}`}>
                        ({delta >= 0 ? `+${delta}` : delta}m)
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                      ₹{h.actualFareInr}
                    </td>
                    <td className={`py-3 px-4 font-medium whitespace-nowrap ${h.arrivedOnTime ? 'text-emerald-700' : 'text-red-700'}`}>
                      {h.arrivedOnTime ? 'On time' : 'Late'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
