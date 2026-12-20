import React, { useState } from 'react';
import { ArrowLeftRight, Calendar, Clock, Sparkles } from 'lucide-react';
import type {
  CommutePriority,
  JourneyRequest,
  SavedLocation,
  TransportModeId,
} from '../types/commute';
import { TIMEZONE_OPTIONS } from '../utils/seedData';
import { PlaceAutocompleteInput } from './PlaceAutocompleteInput';

const MODE_OPTIONS: Array<{ id: TransportModeId; label: string }> = [
  { id: 'multimodal', label: 'Multi-modal (Uber + Metro + Walk)' },
  { id: 'metro', label: 'Metro' },
  { id: 'local_train', label: 'Local train' },
  { id: 'uber_ola', label: 'Uber / Ola / Ride-hailing' },
  { id: 'auto', label: 'Auto-rickshaw' },
  { id: 'bus', label: 'Bus' },
  { id: 'two_wheeler', label: 'Two-wheeler' },
  { id: 'car', label: 'Personal car' },
  { id: 'walking', label: 'Walking' },
];

const PRIORITY_OPTIONS: Array<{ id: CommutePriority; label: string; desc: string }> = [
  { id: 'balanced', label: 'Balanced', desc: 'Time, cost & reliability' },
  { id: 'cheapest', label: 'Cheapest', desc: 'Lowest fare first' },
  { id: 'fastest', label: 'Fastest', desc: 'Shortest door-to-door' },
  { id: 'reliable', label: 'Most reliable', desc: 'Strict arrival buffer' },
  { id: 'comfortable', label: 'Comfortable', desc: 'Fewest transfers' },
];

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

interface PlanJourneyViewProps {
  journey: JourneyRequest;
  savedLocations: SavedLocation[];
  hasMapsKey: boolean;
  onAnalyze: (updated: JourneyRequest, saveToList: boolean) => void;
}

export const PlanJourneyView: React.FC<PlanJourneyViewProps> = ({
  journey,
  savedLocations,
  hasMapsKey,
  onAnalyze,
}) => {
  const [draft, setDraft] = useState<JourneyRequest>(journey);
  const [saveAsRecurringProfile, setSaveAsRecurringProfile] = useState(true);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const toggleMode = (mode: TransportModeId) => {
    setDraft((prev) => {
      const exists = prev.preferredModes.includes(mode);
      const next = exists
        ? prev.preferredModes.filter((m) => m !== mode)
        : [...prev.preferredModes, mode];
      return { ...prev, preferredModes: next.length > 0 ? next : [mode] };
    });
  };

  const toggleDay = (day: string) => {
    setDraft((prev) => ({
      ...prev,
      recurringDays: prev.recurringDays.includes(day)
        ? prev.recurringDays.filter((d) => d !== day)
        : [...prev.recurringDays, day],
    }));
  };

  const handleSwap = () => {
    setDraft((prev) => ({
      ...prev,
      origin: prev.destination,
      destination: prev.origin,
    }));
  };

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setFormError('Geolocation is not supported in this browser.');
      return;
    }
    setGpsLoading(true);
    setFormError(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Math.round(pos.coords.latitude * 10000) / 10000;
        const lng = Math.round(pos.coords.longitude * 10000) / 10000;
        let resolvedAddress = `${lat}, ${lng}`;
        try {
          const res = await fetch(`/api/geocode?lat=${lat}&lng=${lng}`);
          if (res.ok) {
            const data = await res.json() as { address?: string | null };
            if (data.address) resolvedAddress = data.address;
          }
        } catch {
          // Keep raw coordinates cleanly
        }
        setDraft((prev) => ({
          ...prev,
          origin: {
            id: `gps-${Date.now()}`,
            label: 'Current GPS Location',
            category: 'custom',
            address: resolvedAddress,
            city: 'GPS',
            coords: { lat, lng },
          },
        }));
        setGpsLoading(false);
      },
      (err) => {
        setFormError(
          err.code === err.PERMISSION_DENIED
            ? 'Location permission denied. Allow GPS access or pick a saved origin.'
            : 'Unable to determine current location.'
        );
        setGpsLoading(false);
      },
      { timeout: 8000 }
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.origin.label.trim() || !draft.destination.label.trim()) {
      setFormError('Select both an origin and a destination.');
      return;
    }
    if (draft.origin.label.trim().toLowerCase() === draft.destination.label.trim().toLowerCase()) {
      setFormError('Origin and destination must be different locations.');
      return;
    }
    if (!draft.requiredArrivalTime) {
      setFormError('Enter your required destination arrival time.');
      return;
    }
    setFormError(null);
    onAnalyze(
      {
        ...draft,
        id: saveAsRecurringProfile ? (draft.id || `journey-${Date.now()}`) : draft.id,
        label: draft.label.trim() || `${draft.origin.label} to ${draft.destination.label}`,
      },
      saveAsRecurringProfile
    );
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6 max-w-5xl">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Plan a journey</h1>
          <p className="mt-1 text-sm text-slate-600">
            Work backwards from your required arrival time with real weather, traffic-aware routing, and mode preferences.
          </p>
        </div>
      </div>

      {formError && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {formError}
        </div>
      )}

      {/* Section A: Journey Details */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <h2 className="text-sm font-semibold text-slate-900 pb-3 border-b border-slate-100">
          01. Journey details
        </h2>

        <div>
          <label htmlFor="journey-label" className="block text-xs font-medium text-slate-700 mb-1.5">
            Commute name
          </label>
          <input
            id="journey-label"
            type="text"
            value={draft.label}
            onChange={(e) => setDraft((prev) => ({ ...prev, label: e.target.value }))}
            placeholder="e.g., Morning Office Commute"
            className="w-full max-w-md h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
          />
        </div>

        {/* Saved Location Quick Picks */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-500">Quick destinations:</span>
          {savedLocations.slice(0, 5).map((loc) => (
            <button
              key={loc.id}
              type="button"
              onClick={() => setDraft((prev) => ({ ...prev, destination: loc }))}
              className={`px-2.5 py-1 rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                draft.destination.id === loc.id
                  ? 'border-[#0F766E] bg-teal-50 text-[#0F766E] font-medium'
                  : 'border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {loc.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-4 items-start">
          <PlaceAutocompleteInput
            id="origin-input"
            label="Origin location"
            value={draft.origin}
            savedLocations={savedLocations}
            onSelect={(loc) => setDraft((prev) => ({ ...prev, origin: loc }))}
            showGpsButton
            onUseGps={handleUseGps}
            gpsLoading={gpsLoading}
            hasMapsKey={hasMapsKey}
          />

          <button
            type="button"
            onClick={handleSwap}
            aria-label="Swap origin and destination"
            className="md:mt-6 h-10 w-10 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>

          <PlaceAutocompleteInput
            id="destination-input"
            label="Destination location"
            value={draft.destination}
            savedLocations={savedLocations}
            onSelect={(loc) => setDraft((prev) => ({ ...prev, destination: loc }))}
            hasMapsKey={hasMapsKey}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
          <div>
            <label htmlFor="journey-date" className="text-xs font-medium text-slate-700 mb-1.5 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              Journey date
            </label>
            <input
              id="journey-date"
              type="date"
              value={draft.journeyDate}
              onChange={(e) => setDraft((prev) => ({ ...prev, journeyDate: e.target.value }))}
              className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
            />
          </div>

          <div>
            <label htmlFor="arrival-time" className="text-xs font-medium text-slate-700 mb-1.5 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              Required arrival time
            </label>
            <input
              id="arrival-time"
              type="time"
              value={draft.requiredArrivalTime}
              onChange={(e) => setDraft((prev) => ({ ...prev, requiredArrivalTime: e.target.value }))}
              className="w-full h-10 px-3 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
            />
          </div>

          <div>
            <label htmlFor="timezone-select" className="block text-xs font-medium text-slate-700 mb-1.5">
              Time zone
            </label>
            <select
              id="timezone-select"
              value={draft.timezone}
              onChange={(e) => setDraft((prev) => ({ ...prev, timezone: e.target.value }))}
              className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
            >
              {TIMEZONE_OPTIONS.map((tz) => (
                <option key={tz.value} value={tz.value}>{tz.label}</option>
              ))}
            </select>
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700 mb-1.5">Trip type</span>
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg h-10">
              {(['one-way', 'return'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setDraft((prev) => ({ ...prev, tripType: t }))}
                  className={`text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    draft.tripType === t
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t === 'one-way' ? 'One-way' : 'Return'}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="pt-2 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.isRecurring}
                onChange={(e) => setDraft((prev) => ({ ...prev, isRecurring: e.target.checked }))}
                className="rounded border-slate-300 text-[#0F766E] focus:ring-[#0F766E]"
              />
              Recurring schedule
            </label>
            {draft.isRecurring && (
              <div className="flex items-center gap-1">
                {WEEKDAYS.map((day) => {
                  const active = draft.recurringDays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleDay(day)}
                      className={`px-2 py-1 text-[11px] font-medium rounded border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#0F766E] border-[#0F766E] text-white'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {draft.tripType === 'return' && (
            <div className="flex items-center gap-2">
              <label htmlFor="return-time" className="text-xs text-slate-600">Return depart:</label>
              <input
                id="return-time"
                type="time"
                value={draft.returnDepartureTime || '18:30'}
                onChange={(e) => setDraft((prev) => ({ ...prev, returnDepartureTime: e.target.value }))}
                className="h-8 px-2 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md"
              />
            </div>
          )}
        </div>
      </section>

      {/* Section B: Commute Preferences */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <h2 className="text-sm font-semibold text-slate-900 pb-3 border-b border-slate-100">
          02. Optimization &amp; transport preferences
        </h2>

        <div>
          <span className="block text-xs font-medium text-slate-700 mb-2">Optimization priority</span>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {PRIORITY_OPTIONS.map((opt) => {
              const active = draft.priority === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDraft((prev) => ({ ...prev, priority: opt.id }))}
                  className={`text-left px-3 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                    active
                      ? 'border-[#0F766E] bg-teal-50/70 text-[#0F766E]'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <p className="text-xs font-semibold whitespace-nowrap">{opt.label}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5 truncate">{opt.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="max-w-md">
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="budget-range" className="text-xs font-medium text-slate-700">
              Maximum commute budget
            </label>
            <span className="text-sm font-semibold font-mono tabular-nums text-slate-900">
              ₹{draft.maxBudgetInr}
            </span>
          </div>
          <input
            id="budget-range"
            type="range"
            min={30}
            max={1200}
            step={10}
            value={draft.maxBudgetInr}
            onChange={(e) => setDraft((prev) => ({ ...prev, maxBudgetInr: Number(e.target.value) }))}
            className="w-full accent-[#0F766E]"
          />
          <div className="flex justify-between text-[11px] font-mono text-slate-400 mt-1">
            <span>₹30</span>
            <span>₹500</span>
            <span>₹1,200</span>
          </div>
        </div>

        <div>
          <span className="block text-xs font-medium text-slate-700 mb-2">Preferred transportation modes</span>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {MODE_OPTIONS.map((mode) => {
              const checked = draft.preferredModes.includes(mode.id);
              return (
                <label
                  key={mode.id}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                    checked
                      ? 'border-[#0F766E]/60 bg-teal-50/40 text-slate-900 font-medium'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleMode(mode.id)}
                    className="rounded border-slate-300 text-[#0F766E] focus:ring-[#0F766E]"
                  />
                  <span>{mode.label}</span>
                </label>
              );
            })}
          </div>
        </div>
      </section>

      {/* Submit Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
          <input
            type="checkbox"
            checked={saveAsRecurringProfile}
            onChange={(e) => setSaveAsRecurringProfile(e.target.checked)}
            className="rounded border-slate-300 text-[#0F766E] focus:ring-[#0F766E]"
          />
          Save to my commute profiles
        </label>

        <button
          type="submit"
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#0F766E] rounded-lg hover:bg-[#115E59] transition-colors whitespace-nowrap cursor-pointer"
        >
          <Sparkles className="w-4 h-4" />
          Analyze &amp; compare routes
        </button>
      </div>
    </form>
  );
};
