import React from 'react';
import {
  ArrowRight,
  Bell,
  CloudRain,
  Navigation,
  RefreshCw,
  Sun,
  Wind,
} from 'lucide-react';
import type {
  AppView,
  CommuteNotification,
  DisruptionType,
  JourneyRequest,
  RouteOption,
  WeatherData,
} from '../types/commute';
import { formatDisplayTime12h } from '../utils/commuteMath';
import { CommuteMap } from './CommuteMap';

interface HomeDashboardViewProps {
  journey: JourneyRequest;
  activeRoute: RouteOption;
  savedJourneys: JourneyRequest[];
  weather: WeatherData | null;
  weatherLoading: boolean;
  notifications: CommuteNotification[];
  disruption: DisruptionType;
  hasMapsKey: boolean;
  quotaExceeded: boolean;
  lastUpdatedIso: string | null;
  onRefreshLive: () => void;
  onNavigate: (view: AppView) => void;
  onSelectSavedJourney: (journey: JourneyRequest) => void;
  onClearDisruption: () => void;
}

export const HomeDashboardView: React.FC<HomeDashboardViewProps> = ({
  journey,
  activeRoute,
  savedJourneys,
  weather,
  weatherLoading,
  notifications,
  disruption,
  hasMapsKey,
  quotaExceeded,
  lastUpdatedIso,
  onRefreshLive,
  onNavigate,
  onSelectSavedJourney,
  onClearDisruption,
}) => {
  const b = activeRoute.breakdown;
  const lastUpdatedText = lastUpdatedIso
    ? new Date(lastUpdatedIso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
    : 'Just now';

  const isRainy =
    disruption === 'heavy_rain' ||
    weather?.advisoryLevel === 'warning' ||
    weather?.advisoryLevel === 'severe';

  return (
    <div className="space-y-6">
      {/* Disruption banner if active */}
      {disruption !== 'none' && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm text-amber-950">
            <span className="font-semibold">Dynamic replanning active: </span>
            {disruption === 'heavy_rain' && 'Heavy rainfall alert — extra road buffer applied and departure shifted earlier.'}
            {disruption === 'traffic_surge' && 'Major traffic congestion reported — road ETAs recalculated.'}
            {disruption === 'metro_delay' && 'Metro signal delay — rail timings adjusted automatically.'}
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('compare')}
              className="text-xs font-semibold text-amber-950 underline hover:text-amber-800 whitespace-nowrap cursor-pointer"
            >
              Review alternatives
            </button>
            <button
              type="button"
              onClick={onClearDisruption}
              className="text-xs font-medium text-amber-800 hover:text-amber-950 whitespace-nowrap cursor-pointer"
            >
              Clear simulation
            </button>
          </div>
        </div>
      )}

      {/* Hero Split: Left departure command, Right interactive Google Map */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-slate-500">
              <span className="truncate">{journey.label} · {journey.journeyDate}</span>
              <span className="font-mono tabular-nums whitespace-nowrap shrink-0">Updated {lastUpdatedText}</span>
            </div>

            <h1 className="mt-3 text-2xl sm:text-[28px] font-semibold tracking-tight text-slate-900 leading-tight [text-wrap:balance]">
              Depart by{' '}
              <span className="font-mono tabular-nums tracking-tight text-[#0F766E]">
                {formatDisplayTime12h(b.recommendedDepartureHHMM)}
              </span>
              {b.departsPreviousDay && (
                <span className="text-sm font-normal text-slate-500 ml-1.5">(prev day)</span>
              )}
            </h1>

            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Via <span className="font-semibold text-slate-900">{activeRoute.name}</span> to reach{' '}
              <span className="font-medium text-slate-900">{journey.destination.label}</span> by{' '}
              <span className="font-mono tabular-nums font-medium text-slate-900">
                {formatDisplayTime12h(journey.requiredArrivalTime)}
              </span>
              .
            </p>

            {/* Backward Calculation Ledger */}
            <dl className="mt-5 pt-4 border-t border-slate-100 space-y-2 text-xs">
              <div className="flex items-center justify-between text-slate-600">
                <dt>Base travel time</dt>
                <dd className="font-mono tabular-nums text-slate-900">{b.travelDurationMin} min</dd>
              </div>
              <div className="flex items-center justify-between text-slate-600">
                <dt>Wait, interchange &amp; walk</dt>
                <dd className="font-mono tabular-nums text-slate-900">
                  {b.waitAndInterchangeMin + b.walkingMin + b.pickupMin} min
                </dd>
              </div>
              <div className="flex items-center justify-between text-slate-600">
                <dt>Traffic &amp; weather buffer</dt>
                <dd className="font-mono tabular-nums text-slate-900">
                  +{b.trafficBufferMin + b.weatherBufferMin} min
                </dd>
              </div>
              <div className="flex items-center justify-between text-slate-600">
                <dt>Learned weekday + contingency</dt>
                <dd className="font-mono tabular-nums text-slate-900">
                  +{b.historicalAdjustmentMin + b.contingencyBufferMin} min
                </dd>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-slate-100 font-semibold text-slate-900">
                <dt>3-hour advance alert</dt>
                <dd className="font-mono tabular-nums text-[#0F766E]">
                  {formatDisplayTime12h(b.advanceNotificationHHMM)}
                  {b.advanceNotificationPreviousDay ? ' (prev day)' : ''}
                </dd>
              </div>
            </dl>
          </div>

          <div className="mt-6 flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => onNavigate('compare')}
              className="inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2.5 text-xs sm:text-sm font-medium text-white bg-[#0F766E] rounded-lg hover:bg-[#115E59] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Compare routes
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('plan')}
              className="inline-flex items-center justify-center px-3 sm:px-4 py-2.5 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Edit journey
            </button>
            <button
              type="button"
              onClick={onRefreshLive}
              disabled={weatherLoading}
              aria-label="Refresh live weather and routes"
              className="inline-flex items-center justify-center p-2.5 text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors disabled:opacity-50 shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${weatherLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        <div className="lg:col-span-7 flex flex-col">
          <CommuteMap
            origin={journey.origin.coords}
            destination={journey.destination.coords}
            originLabel={journey.origin.label}
            destinationLabel={journey.destination.label}
            activeRoute={activeRoute}
            hasMapsKey={hasMapsKey}
            quotaExceeded={quotaExceeded}
          />
        </div>
      </section>

      {/* 4-Column Metric Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-slate-200 border border-slate-200 rounded-xl overflow-hidden">
        <div className="bg-white px-5 py-4">
          <p className="text-xs text-slate-500">Required arrival</p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
            {formatDisplayTime12h(journey.requiredArrivalTime)}
          </p>
          <p className="mt-1 text-xs text-slate-500 truncate">{journey.timezone}</p>
        </div>
        <div className="bg-white px-5 py-4">
          <p className="text-xs text-slate-500">Total journey window</p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
            {b.totalWindowMin} min
          </p>
          <p className="mt-1 text-xs text-slate-500">Includes +{b.totalBufferMin} min buffer</p>
        </div>
        <div className="bg-white px-5 py-4">
          <p className="text-xs text-slate-500">Estimated total fare</p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
            ₹{activeRoute.fareInr}
          </p>
          <p className="mt-1 text-xs text-slate-500 truncate">{activeRoute.dataSourceLabel}</p>
        </div>
        <div className="bg-white px-5 py-4">
          <p className="text-xs text-slate-500">On-time reliability</p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
            {activeRoute.reliabilityPct}%
          </p>
          <p className={`mt-1 text-xs font-medium ${
            activeRoute.trafficCondition === 'Severe' || activeRoute.trafficCondition === 'Heavy'
              ? 'text-amber-700'
              : 'text-emerald-700'
          }`}>
            Traffic: {activeRoute.trafficCondition}
          </p>
        </div>
      </section>

      {/* Secondary Row: Weather + Saved Routes + Upcoming Notifications */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Live Weather Panel */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <h2 className="text-sm font-semibold text-slate-900">Weather impact</h2>
            <span className="text-[11px] text-slate-500">
              {weather ? weather.source : 'Loading…'}
            </span>
          </div>

          {weather ? (
            <div className="mt-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                    isRainy ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-700'
                  }`}>
                    {isRainy ? <CloudRain className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
                  </div>
                  <div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-lg font-semibold font-mono tabular-nums text-slate-900">
                        {weather.currentTempC !== null ? `${weather.currentTempC}°C` : '—'}
                      </span>
                      <span className="text-sm font-normal text-slate-600">
                        {weather.condition}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                      <span>Rain prob: {weather.maxPrecipProbPct}%</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <Wind className="w-3 h-3" /> {weather.windKph ?? '—'} km/h
                      </span>
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-[11px] text-slate-500">Waterlogging risk</p>
                  <p className={`text-xs font-semibold capitalize ${
                    weather.waterloggingRisk === 'high'
                      ? 'text-red-700'
                      : weather.waterloggingRisk === 'moderate'
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                  }`}>
                    {disruption === 'heavy_rain' ? 'High (Simulated)' : weather.waterloggingRisk}
                  </p>
                </div>
              </div>

              <p className="mt-3 text-xs text-slate-600 leading-relaxed">
                {weather.advisoryText}
              </p>

              {weather.hourly.length > 0 && (
                <div className="mt-4 pt-3 border-t border-slate-100 grid grid-cols-4 gap-2">
                  {weather.hourly.slice(0, 4).map((h) => (
                    <div key={h.timeIso} className="text-left">
                      <p className="text-[11px] text-slate-500 font-mono tabular-nums">{h.label}</p>
                      <p className="text-xs font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                        {h.tempC}°C
                      </p>
                      <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                        {h.precipProbPct}% rain
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="mt-4 space-y-2 animate-pulse">
              <div className="h-5 bg-slate-100 rounded w-1/2" />
              <div className="h-4 bg-slate-100 rounded w-full" />
              <div className="h-12 bg-slate-100 rounded w-full mt-3" />
            </div>
          )}
        </div>

        {/* Saved Routes */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h2 className="text-sm font-semibold text-slate-900">Saved commutes</h2>
            <button
              type="button"
              onClick={() => onNavigate('plan')}
              className="text-xs font-medium text-[#0F766E] hover:underline whitespace-nowrap cursor-pointer"
            >
              Plan new
            </button>
          </div>
          <div className="mt-2 divide-y divide-slate-100">
            {savedJourneys.slice(0, 4).map((sj) => {
              const isActive = sj.id === journey.id;
              return (
                <button
                  key={sj.id}
                  type="button"
                  onClick={() => onSelectSavedJourney(sj)}
                  className="w-full text-left py-3 flex items-start justify-between gap-3 hover:bg-slate-50/70 transition-colors rounded-md px-1 -mx-1 cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate flex items-center gap-1.5">
                      <Navigation className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-[#0F766E]' : 'text-slate-400'}`} />
                      {sj.label}
                    </p>
                    <p className="text-xs text-slate-500 truncate mt-0.5">
                      {sj.origin.label} → {sj.destination.label}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs font-mono tabular-nums font-medium text-slate-900">
                      {formatDisplayTime12h(sj.requiredArrivalTime)}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {isActive ? 'Active' : sj.isRecurring ? 'Recurring' : 'Saved'}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Upcoming Notifications */}
        <div className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h2 className="text-sm font-semibold text-slate-900">Alerts queue</h2>
            <button
              type="button"
              onClick={() => onNavigate('notifications')}
              className="text-xs font-medium text-[#0F766E] hover:underline whitespace-nowrap cursor-pointer"
            >
              Manage
            </button>
          </div>
          <div className="mt-2 divide-y divide-slate-100">
            {notifications.slice(0, 3).map((n) => (
              <div key={n.id} className="py-3">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className={`font-medium inline-flex items-center gap-1 ${
                    n.kind === 'disruption_urgent' ? 'text-red-700' : 'text-[#0F766E]'
                  }`}>
                    <Bell className="w-3 h-3" />
                    {n.scheduledForLabel}
                  </span>
                </div>
                <p className="text-xs font-semibold text-slate-900 mt-1 line-clamp-1">
                  {n.title}
                </p>
                <p className="text-xs text-slate-500 mt-0.5 line-clamp-2 leading-relaxed">
                  {n.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
