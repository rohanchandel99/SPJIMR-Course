import React from 'react';
import { ExternalLink, ShieldCheck, X } from 'lucide-react';
import type { JourneyRequest, ProviderHandoff, RouteOption } from '../types/commute';
import { formatDisplayTime12h } from '../utils/commuteMath';

interface BookingConfirmModalProps {
  journey: JourneyRequest;
  route: RouteOption;
  handoff: ProviderHandoff;
  duplicateWarning: boolean;
  onClose: () => void;
  onConfirmHandoff: () => void;
}

export const BookingConfirmModal: React.FC<BookingConfirmModalProps> = ({
  journey,
  route,
  handoff,
  duplicateWarning,
  onClose,
  onConfirmHandoff,
}) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-modal-title"
    >
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <h2 id="booking-modal-title" className="text-base font-semibold text-slate-900">
            Confirm booking handoff
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close booking confirmation"
            className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <dl className="space-y-2">
            <div className="flex justify-between">
              <dt className="text-slate-500">Provider &amp; category</dt>
              <dd className="font-semibold text-slate-900">{handoff.provider} · {handoff.category}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Corridor</dt>
              <dd className="font-medium text-slate-900 text-right">{journey.origin.label} → {journey.destination.label}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Recommended departure</dt>
              <dd className="font-mono tabular-nums font-semibold text-slate-900">
                {formatDisplayTime12h(route.breakdown.recommendedDepartureHHMM)} ({journey.journeyDate})
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Estimated fare</dt>
              <dd className="font-mono tabular-nums font-semibold text-slate-900">₹{handoff.estimatedFareInr}</dd>
            </div>
          </dl>

          <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-slate-600 leading-relaxed flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-[#0F766E] shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-slate-900">No automatic charge</p>
              <p className="mt-0.5">
                {handoff.cancellationPolicy} Confirming creates a handoff record in Pathwise; final booking happens directly inside {handoff.provider}.
              </p>
            </div>
          </div>

          {duplicateWarning && (
            <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-amber-900 font-medium">
              Duplicate guard: You already have an active {handoff.provider} handoff for this corridor and date.
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/60 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={duplicateWarning}
            onClick={onConfirmHandoff}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F766E] rounded-lg hover:bg-[#115E59] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            Save handoff record
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
