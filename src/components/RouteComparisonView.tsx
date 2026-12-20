import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Sparkles,
} from 'lucide-react';
import type {
  DisruptionType,
  GeminiReasoningResult,
  JourneyRequest,
  ProviderHandoff,
  RouteOption,
} from '../types/commute';
import { formatDisplayTime12h } from '../utils/commuteMath';

interface RouteComparisonViewProps {
  journey: JourneyRequest;
  routes: RouteOption[];
  selectedRouteId: string;
  disruption: DisruptionType;
  geminiResult: GeminiReasoningResult | null;
  geminiLoading: boolean;
  onSelectActiveRoute: (routeId: string) => void;
  onRunGeminiAnalysis: () => void;
  onSimulateDisruption: (d: DisruptionType) => void;
  onOpenBookingHandoff: (route: RouteOption, handoff: ProviderHandoff) => void;
}

const DISRUPTION_BTNS: Array<{ id: DisruptionType; label: string }> = [
  { id: 'none', label: 'Normal conditions' },
  { id: 'heavy_rain', label: 'Simulate heavy rain' },
  { id: 'traffic_surge', label: 'Simulate traffic surge' },
  { id: 'metro_delay', label: 'Simulate metro delay' },
];

export const RouteComparisonView: React.FC<RouteComparisonViewProps> = ({
  journey,
  routes,
  selectedRouteId,
  disruption,
  geminiResult,
  geminiLoading,
  onSelectActiveRoute,
  onRunGeminiAnalysis,
  onSimulateDisruption,
  onOpenBookingHandoff,
}) => {
  const [expandedLegsId, setExpandedLegsId] = useState<string | null>(routes[0]?.id ?? null);
  const topRoutes = routes.slice(0, 4);
  const winner = routes.find((r) => r.isRecommended) ?? routes[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Route comparison</h1>
          <p className="mt-1 text-sm text-slate-600">
            {journey.origin.label} → {journey.destination.label} · Arrive by{' '}
            <span className="font-mono tabular-nums font-medium text-slate-900">
              {formatDisplayTime12h(journey.requiredArrivalTime)}
            </span>{' '}
            · Budget ₹{journey.maxBudgetInr} · Priority: {journey.priority}
          </p>
        </div>
        <button
          type="button"
          onClick={onRunGeminiAnalysis}
          disabled={geminiLoading}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0F766E] rounded-lg hover:bg-[#115E59] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5" />
          {geminiLoading ? 'Analyzing with Gemini…' : 'Run AI agent reasoning'}
        </button>
      </div>

      {/* Dynamic Monitoring & Disruption Simulator Bar */}
      <section className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span className="font-medium text-slate-800">Dynamic replanning test:</span>
        </div>
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {DISRUPTION_BTNS.map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => onSimulateDisruption(btn.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                disruption === btn.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>
      </section>

      {/* AI Reasoning Summary */}
      <section className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
          <h2 className="text-sm font-semibold text-slate-900">
            Recommended: {winner?.name}
          </h2>
          <span className="text-[11px] text-slate-500">
            {geminiResult?.status === 'ok'
              ? `Gemini reasoning (${geminiResult.modelUsed})${geminiResult.toolCallsUsed.length ? ` · Tools: ${geminiResult.toolCallsUsed.join(', ')}` : ''}`
              : 'Deterministic ranking engine'}
          </span>
        </div>
        <p className="mt-3 text-sm text-slate-700 leading-relaxed">
          {geminiResult?.status === 'ok'
            ? geminiResult.reasoning
            : winner?.recommendationReason}
        </p>
        {geminiResult?.status === 'ok' && geminiResult.proactiveTips.length > 0 && (
          <ul className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-slate-600">
            {geminiResult.proactiveTips.map((tip, i) => (
              <li key={i} className="leading-relaxed">
                <span className="font-mono text-slate-400 mr-1.5">0{i + 1}.</span>
                {tip}
              </li>
            ))}
          </ul>
        )}
        {geminiResult?.status === 'unavailable' && (
          <p className="mt-2 text-xs text-amber-700">
            Note: {geminiResult.error || 'Gemini reasoning unavailable right now.'}
          </p>
        )}
      </section>

      {/* Side-by-Side Comparison Matrix */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto thin-scroll">
          <table className="w-full text-left border-collapse min-w-[720px]">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70">
                <th className="py-3.5 px-4 text-xs font-semibold text-slate-600 w-44">Parameter</th>
                {topRoutes.map((r) => (
                  <th
                    key={r.id}
                    className={`py-3.5 px-4 text-xs font-semibold align-top ${
                      r.isRecommended ? 'bg-teal-50/50 text-[#0F766E]' : 'text-slate-900'
                    }`}
                  >
                    <div className="flex flex-col gap-0.5">
                      <span className="text-sm font-semibold text-slate-900">{r.shortLabel}</span>
                      <span className="text-[11px] font-normal text-slate-500">
                        {r.isRecommended ? 'Best match' : r.id === selectedRouteId ? 'Selected override' : r.dataSourceLabel}
                      </span>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              <tr>
                <td className="py-3 px-4 font-medium text-slate-600">Transport mode</td>
                {topRoutes.map((r) => (
                  <td key={r.id} className={`py-3 px-4 text-slate-800 ${r.isRecommended ? 'bg-teal-50/25' : ''}`}>
                    {r.modeSummary}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 px-4 font-medium text-slate-600">Recommended departure</td>
                {topRoutes.map((r) => (
                  <td key={r.id} className={`py-3 px-4 font-mono tabular-nums font-semibold text-slate-900 ${r.isRecommended ? 'bg-teal-50/25' : ''}`}>
                    {formatDisplayTime12h(r.breakdown.recommendedDepartureHHMM)}
                    {r.breakdown.departsPreviousDay ? ' (prev)' : ''}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 px-4 font-medium text-slate-600">Expected arrival</td>
                {topRoutes.map((r) => (
                  <td key={r.id} className={`py-3 px-4 font-mono tabular-nums text-slate-800 ${r.isRecommended ? 'bg-teal-50/25' : ''}`}>
                    {formatDisplayTime12h(r.breakdown.expectedArrivalHHMM)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 px-4 font-medium text-slate-600">Total duration (w/ buffers)</td>
                {topRoutes.map((r) => (
                  <td key={r.id} className={`py-3 px-4 font-mono tabular-nums text-slate-800 ${r.isRecommended ? 'bg-teal-50/25' : ''}`}>
                    {r.breakdown.totalWindowMin} min
                    <span className="block text-[11px] font-sans text-slate-500">
                      +{r.breakdown.totalBufferMin} min buffer
                    </span>
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 px-4 font-medium text-slate-600">Estimated fare</td>
                {topRoutes.map((r) => (
                  <td key={r.id} className={`py-3 px-4 font-mono tabular-nums ${r.isRecommended ? 'bg-teal-50/25' : ''}`}>
                    <span className={`font-semibold ${r.fareInr > journey.maxBudgetInr ? 'text-red-700' : 'text-slate-900'}`}>
                      ₹{r.fareInr}
                    </span>
                    <span className="block text-[11px] font-sans text-slate-500">
                      {r.fareRangeLabel}{r.surgeMultiplier > 1.05 ? ` · ${r.surgeMultiplier.toFixed(2)}× surge` : ''}
                    </span>
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 px-4 font-medium text-slate-600">Traffic conditions</td>
                {topRoutes.map((r) => (
                  <td key={r.id} className={`py-3 px-4 font-medium ${
                    r.trafficCondition === 'Severe'
                      ? 'text-red-700'
                      : r.trafficCondition === 'Heavy'
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                  } ${r.isRecommended ? 'bg-teal-50/25' : ''}`}>
                    {r.trafficCondition}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 px-4 font-medium text-slate-600">Weather impact</td>
                {topRoutes.map((r) => (
                  <td key={r.id} className={`py-3 px-4 ${
                    r.weatherImpact === 'High'
                      ? 'text-red-700 font-medium'
                      : r.weatherImpact === 'Moderate'
                        ? 'text-amber-700 font-medium'
                        : 'text-slate-700'
                  } ${r.isRecommended ? 'bg-teal-50/25' : ''}`}>
                    {r.weatherImpact}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 px-4 font-medium text-slate-600">Reliability</td>
                {topRoutes.map((r) => (
                  <td key={r.id} className={`py-3 px-4 font-mono tabular-nums font-medium text-slate-900 ${r.isRecommended ? 'bg-teal-50/25' : ''}`}>
                    {r.reliabilityPct}%
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 px-4 font-medium text-slate-600">Transfers</td>
                {topRoutes.map((r) => (
                  <td key={r.id} className={`py-3 px-4 font-mono tabular-nums text-slate-800 ${r.isRecommended ? 'bg-teal-50/25' : ''}`}>
                    {r.transfers}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3.5 px-4 font-medium text-slate-600">Action</td>
                {topRoutes.map((r) => {
                  const isActive = r.id === selectedRouteId;
                  return (
                    <td key={r.id} className={`py-3.5 px-4 ${r.isRecommended ? 'bg-teal-50/25' : ''}`}>
                      <button
                        type="button"
                        onClick={() => onSelectActiveRoute(r.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                          isActive
                            ? 'bg-slate-900 text-white'
                            : 'bg-white border border-slate-200 text-slate-800 hover:bg-slate-50'
                        }`}
                      >
                        {isActive && <Check className="w-3.5 h-3.5" />}
                        {isActive ? 'Active plan' : 'Set as active'}
                      </button>
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Leg-by-Leg Details & Handoff Triggers */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">Leg-by-leg breakdown &amp; booking handoffs</h2>
        <div className="space-y-2.5">
          {routes.map((route) => {
            const expanded = expandedLegsId === route.id;
            return (
              <div key={route.id} className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setExpandedLegsId(expanded ? null : route.id)}
                  className="w-full px-5 py-3.5 flex items-center justify-between gap-4 text-left hover:bg-slate-50/70 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">
                      {route.name}
                      {route.isRecommended && (
                        <span className="ml-2 text-xs font-medium text-[#0F766E]">· Recommended</span>
                      )}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                      Depart {formatDisplayTime12h(route.breakdown.recommendedDepartureHHMM)} · {route.breakdown.totalWindowMin} min · ₹{route.fareInr} · {route.legs.length} leg{route.legs.length > 1 ? 's' : ''}
                    </p>
                  </div>
                  {expanded ? (
                    <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                </button>

                {expanded && (
                  <div className="px-5 pb-5 pt-2 border-t border-slate-100 space-y-4">
                    <div className="divide-y divide-slate-100">
                      {route.legs.map((leg, idx) => (
                        <div key={idx} className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                          <div>
                            <p className="font-semibold text-slate-900">
                              {idx + 1}. {leg.label}
                              <span className="ml-2 font-normal text-slate-500">
                                {leg.from} → {leg.to}
                              </span>
                            </p>
                            <p className="text-slate-500 mt-0.5">
                              {leg.stationOrPickupNote || 'Standard segment'}
                              {leg.crowdLevel ? ` · Crowd: ${leg.crowdLevel}` : ''}
                              {' · '}Source: {leg.dataSource === 'live' ? 'Live Google Routes' : 'Estimated'}
                            </p>
                          </div>
                          <div className="font-mono tabular-nums text-right text-slate-800 shrink-0">
                            <span>{leg.durationMin} min</span>
                            <span className="mx-1.5 text-slate-300">·</span>
                            <span>{leg.distanceKm} km</span>
                            <span className="mx-1.5 text-slate-300">·</span>
                            <span className="font-semibold">₹{leg.fareInr}</span>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                      {route.providerHandoffs.map((h) => (
                        <button
                          key={`${route.id}-${h.provider}`}
                          type="button"
                          onClick={() => onOpenBookingHandoff(route, h)}
                          className="px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-lg hover:border-[#0F766E] hover:text-[#0F766E] transition-colors whitespace-nowrap cursor-pointer"
                        >
                          Prepare {h.provider} handoff (₹{h.estimatedFareInr})
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
