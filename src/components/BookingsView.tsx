import React from 'react';
import { ExternalLink, Info, Trash2 } from 'lucide-react';
import type {
  BookingRecord,
  ProviderHandoff,
  RouteOption,
} from '../types/commute';
import { formatDisplayTime12h } from '../utils/commuteMath';

interface BookingsViewProps {
  routes: RouteOption[];
  activeRoute: RouteOption;
  bookings: BookingRecord[];
  onOpenHandoffModal: (route: RouteOption, handoff: ProviderHandoff) => void;
  onMarkExternalOpened: (bookingId: string) => void;
  onCancelBooking: (bookingId: string) => void;
}

export const BookingsView: React.FC<BookingsViewProps> = ({
  routes,
  activeRoute,
  bookings,
  onOpenHandoffModal,
  onMarkExternalOpened,
  onCancelBooking,
}) => {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Bookings &amp; official handoffs</h1>
        <p className="mt-1 text-sm text-slate-600">
          Compare ride-hailing and transit options and prepare confirmed handoffs to official provider apps.
        </p>
      </div>

      {/* Honest integration disclosure */}
      <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 flex items-start gap-3 text-xs text-slate-600 leading-relaxed">
        <Info className="w-4 h-4 text-[#0F766E] mt-0.5 shrink-0" />
        <p>
          <span className="font-semibold text-slate-900">Direct API booking status: </span>
          Uber, Ola, Rapido, and Indian metro operators require approved partner API credentials to confirm rides or tickets programmatically. Pathwise prepares verified pre-filled handoffs and never claims a booking is confirmed unless the provider issues a real confirmation.
        </p>
      </div>

      {/* Available Options for Active Route */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">
            Options for active route: {activeRoute.name}
          </h2>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            Depart {formatDisplayTime12h(activeRoute.breakdown.recommendedDepartureHHMM)}
          </span>
        </div>

        <div className="divide-y divide-slate-100">
          {routes
            .flatMap((r) => r.providerHandoffs.map((h) => ({ route: r, handoff: h })))
            .slice(0, 6)
            .map(({ route, handoff }, idx) => (
              <div
                key={`${route.id}-${handoff.provider}-${idx}`}
                className="px-5 py-4 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50/50 transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900">
                    {handoff.provider}
                    <span className="ml-2 text-xs font-normal text-slate-500">
                      {handoff.category} · {route.shortLabel}
                    </span>
                  </p>
                  <p className="text-xs text-slate-500 mt-1 max-w-xl">
                    {handoff.cancellationPolicy}
                  </p>
                </div>

                <div className="flex items-center gap-5 shrink-0">
                  <div className="text-right font-mono tabular-nums">
                    <p className="text-sm font-semibold text-slate-900">₹{handoff.estimatedFareInr}</p>
                    <p className="text-[11px] text-slate-500">
                      {handoff.estimatedPickupMin > 0
                        ? `~${handoff.estimatedPickupMin} min pickup`
                        : 'Instant QR / Nav'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenHandoffModal(route, handoff)}
                    className="px-3.5 py-2 text-xs font-medium text-white bg-[#0F766E] rounded-lg hover:bg-[#115E59] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Proceed to handoff
                  </button>
                </div>
              </div>
            ))}
        </div>
      </section>

      {/* Saved Handoffs & Booking Tracker */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h2 className="text-sm font-semibold text-slate-900">Prepared handoffs &amp; reservations</h2>
        </div>

        {bookings.length === 0 ? (
          <div className="px-5 py-10 text-center">
            <p className="text-sm font-medium text-slate-700">No bookings or handoffs prepared yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Select an option above to review fare estimates, cancellation terms, and generate an official provider handoff link.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {bookings.map((b) => (
              <div key={b.id} className="px-5 py-4 flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900">
                      {b.provider} · {b.category}
                    </span>
                    <span className="text-xs font-mono text-slate-500">{b.referenceCode}</span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1">
                    {b.originName} → {b.destinationName} · {b.journeyDate} · Depart{' '}
                    <span className="font-mono tabular-nums">{formatDisplayTime12h(b.departureTime)}</span>
                  </p>
                  <p className={`text-xs font-medium mt-1 ${
                    b.status === 'user_cancelled'
                      ? 'text-slate-500 line-through'
                      : b.status === 'external_opened'
                        ? 'text-[#0F766E]'
                        : 'text-amber-700'
                  }`}>
                    {b.status === 'handoff_ready' && 'Handoff ready — confirm inside provider app (not yet booked)'}
                    {b.status === 'external_opened' && 'Provider link opened — verify confirmation inside provider app'}
                    {b.status === 'user_cancelled' && 'Cancelled by user'}
                  </p>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <span className="text-sm font-semibold font-mono tabular-nums text-slate-900 mr-1">
                    ₹{b.estimatedFareInr}
                  </span>
                  {b.status !== 'user_cancelled' && (
                    <>
                      <a
                        href={b.handoffUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => onMarkExternalOpened(b.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                      >
                        Open {b.provider}
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => onCancelBooking(b.id)}
                        aria-label={`Cancel ${b.provider} handoff ${b.referenceCode}`}
                        className="p-1.5 text-slate-400 hover:text-red-700 rounded-md hover:bg-red-50 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
