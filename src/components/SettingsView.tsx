import React, { useState } from 'react';
import { Download, Plus, RotateCcw, Trash2 } from 'lucide-react';
import type { SavedLocation, UserPreferences } from '../types/commute';
import { TIMEZONE_OPTIONS } from '../utils/seedData';
import { PWAInstallButton } from './PWAHelpers';

interface SettingsViewProps {
  savedLocations: SavedLocation[];
  preferences: UserPreferences;
  capabilities: {
    geminiConfigured: boolean;
    googleMapsConfigured: boolean;
    liveWeatherProvider: string;
    directCabBooking: boolean;
    calendarOAuth: boolean;
  } | null;
  onAddLocation: (loc: SavedLocation) => void;
  onDeleteLocation: (id: string) => void;
  onUpdatePreferences: (next: UserPreferences) => void;
  onExportData: () => void;
  onResetAllData: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  savedLocations,
  preferences,
  capabilities,
  onAddLocation,
  onDeleteLocation,
  onUpdatePreferences,
  onExportData,
  onResetAllData,
}) => {
  const [label, setLabel] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('Bengaluru');
  const [category, setCategory] = useState<SavedLocation['category']>('custom');
  const [lat, setLat] = useState('12.9716');
  const [lng, setLng] = useState('77.5946');
  const [locError, setLocError] = useState<string | null>(null);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const latNum = Number(lat);
    const lngNum = Number(lng);
    if (!label.trim() || !address.trim()) {
      setLocError('Provide both a short label and address.');
      return;
    }
    if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) {
      setLocError('Enter valid numeric latitude and longitude.');
      return;
    }
    setLocError(null);
    onAddLocation({
      id: `loc-${Date.now()}`,
      label: label.trim(),
      address: address.trim(),
      city: city.trim() || 'India',
      category,
      coords: { lat: latNum, lng: lngNum },
    });
    setLabel('');
    setAddress('');
  };

  const integrationRows = [
    {
      service: 'Backward Departure & Multi-Modal Engine',
      status: 'Operational',
      detail: 'Runs locally with timezone handling, learned weekday buffers, and 3-hour alert math.',
      tone: 'text-emerald-700',
    },
    {
      service: 'Live Weather & Hourly Forecast',
      status: 'Operational',
      detail: capabilities?.liveWeatherProvider === 'google-weather-with-open-meteo-fallback'
        ? 'Google Weather API attempted first, automatic fallback to live Open-Meteo.'
        : 'Powered by live Open-Meteo forecast API (no API key needed).',
      tone: 'text-emerald-700',
    },
    {
      service: 'Google Maps, Places & Routes API',
      status: capabilities?.googleMapsConfigured ? 'Configured' : 'Requires API key',
      detail: capabilities?.googleMapsConfigured
        ? 'Connected via VITE_GOOGLE_MAPS_API_KEY (interactive map + Places API New + server Routes proxy).'
        : 'Set VITE_GOOGLE_MAPS_API_KEY to activate map tiles, Places Autocomplete, and live traffic ETAs.',
      tone: capabilities?.googleMapsConfigured ? 'text-emerald-700' : 'text-amber-700',
    },
    {
      service: 'Gemini Commute Reasoning Agent',
      status: capabilities?.geminiConfigured ? 'Configured' : 'Requires API key',
      detail: capabilities?.geminiConfigured
        ? 'Server-side Interactions API (gemini-helium) with function calling enabled.'
        : 'Set GEMINI_API_KEY in server environment secrets (AI Studio or Vercel Project Settings).',
      tone: capabilities?.geminiConfigured ? 'text-emerald-700' : 'text-amber-700',
    },
    {
      service: 'Uber / Ola / Metro Direct Booking',
      status: 'Partner approval required',
      detail: 'Direct booking requires commercial provider API access. Official deep-link handoffs are active.',
      tone: 'text-amber-700',
    },
    {
      service: 'Google Calendar & Cloud Sync',
      status: 'Optional / Declined',
      detail: 'Local persistence is active (Firebase setup was declined). Calendar OAuth requires separate setup.',
      tone: 'text-slate-600',
    },
  ];

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Settings &amp; integrations</h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage saved locations, travel defaults, integration transparency, and local data.
          </p>
        </div>
        <PWAInstallButton />
      </div>

      {/* Saved Locations CRUD */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-semibold text-slate-900 pb-3 border-b border-slate-100">
          Saved locations
        </h2>
        <div className="divide-y divide-slate-100">
          {savedLocations.map((loc) => (
            <div key={loc.id} className="py-2.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-900">
                  {loc.label}
                  <span className="ml-2 text-[11px] text-slate-500 capitalize">
                    · {loc.category} · {loc.city}
                  </span>
                </p>
                <p className="text-xs text-slate-500 truncate">{loc.address}</p>
              </div>
              <button
                type="button"
                onClick={() => onDeleteLocation(loc.id)}
                aria-label={`Delete ${loc.label}`}
                className="p-1.5 text-slate-400 hover:text-red-700 rounded hover:bg-red-50 transition-colors cursor-pointer shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>

        <form onSubmit={handleAdd} className="pt-4 border-t border-slate-100 space-y-3">
          <p className="text-xs font-semibold text-slate-800">Add new location</p>
          {locError && <p className="text-xs text-red-700">{locError}</p>}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              type="text"
              placeholder="Label (e.g., Home)"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className="h-9 px-3 text-xs border border-slate-200 rounded-md"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as SavedLocation['category'])}
              className="h-9 px-2 text-xs border border-slate-200 rounded-md bg-white"
            >
              <option value="home">Home</option>
              <option value="office">Office</option>
              <option value="gym">Gym</option>
              <option value="custom">Custom</option>
            </select>
            <input
              type="text"
              placeholder="City"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="h-9 px-3 text-xs border border-slate-200 rounded-md"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="Lat"
                value={lat}
                onChange={(e) => setLat(e.target.value)}
                className="h-9 px-2 text-xs font-mono border border-slate-200 rounded-md"
              />
              <input
                type="text"
                placeholder="Lng"
                value={lng}
                onChange={(e) => setLng(e.target.value)}
                className="h-9 px-2 text-xs font-mono border border-slate-200 rounded-md"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="text"
              placeholder="Full street address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="flex-1 min-w-[220px] h-9 px-3 text-xs border border-slate-200 rounded-md"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0F766E] rounded-md hover:bg-[#115E59] whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Save location
            </button>
          </div>
        </form>
      </section>

      {/* Defaults */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <h2 className="text-sm font-semibold text-slate-900 pb-3 border-b border-slate-100">
          Commute defaults
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div>
            <label htmlFor="pref-tz" className="block font-medium text-slate-700 mb-1.5">Default time zone</label>
            <select
              id="pref-tz"
              value={preferences.defaultTimezone}
              onChange={(e) => onUpdatePreferences({ ...preferences, defaultTimezone: e.target.value })}
              className="w-full h-9 px-2.5 border border-slate-200 rounded-md bg-white"
            >
              {TIMEZONE_OPTIONS.map((tz) => (
                <option key={tz.value} value={tz.value}>{tz.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="pref-budget" className="block font-medium text-slate-700 mb-1.5">Default max budget (₹)</label>
            <input
              id="pref-budget"
              type="number"
              min={30}
              max={2000}
              value={preferences.maxBudgetInr}
              onChange={(e) => onUpdatePreferences({ ...preferences, maxBudgetInr: Number(e.target.value) })}
              className="w-full h-9 px-2.5 font-mono border border-slate-200 rounded-md"
            />
          </div>
          <div>
            <label htmlFor="pref-provider" className="block font-medium text-slate-700 mb-1.5">Preferred ride provider</label>
            <select
              id="pref-provider"
              value={preferences.preferredRideProvider}
              onChange={(e) =>
                onUpdatePreferences({
                  ...preferences,
                  preferredRideProvider: e.target.value as UserPreferences['preferredRideProvider'],
                })
              }
              className="w-full h-9 px-2.5 border border-slate-200 rounded-md bg-white"
            >
              <option>Auto-select best fare</option>
              <option>Uber</option>
              <option>Ola</option>
              <option>Rapido</option>
            </select>
          </div>
        </div>
      </section>

      {/* Integration Status Transparency Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h2 className="text-sm font-semibold text-slate-900">Service readiness &amp; Vercel deployment status</h2>
        </div>
        <div className="divide-y divide-slate-100">
          {integrationRows.map((row) => (
            <div key={row.service} className="px-5 py-3.5 flex flex-wrap items-start justify-between gap-3 text-xs">
              <div className="max-w-xl">
                <p className="font-semibold text-slate-900">{row.service}</p>
                <p className="text-slate-500 mt-0.5 leading-relaxed">{row.detail}</p>
              </div>
              <span className={`font-semibold whitespace-nowrap ${row.tone}`}>{row.status}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Privacy & Data Controls */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Local data &amp; privacy</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            All saved locations, preferences, bookings, and commute history are stored locally in your browser.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onExportData}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={onResetAllData}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 border border-red-200 rounded-lg hover:bg-red-50 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset data
          </button>
        </div>
      </section>
    </div>
  );
};
