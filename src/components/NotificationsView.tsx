import React, { useState } from 'react';
import { Bell, Check, Send } from 'lucide-react';
import type {
  CommuteNotification,
  JourneyRequest,
  NotificationSettings,
  RouteOption,
} from '../types/commute';
import { formatDisplayTime12h } from '../utils/commuteMath';

interface NotificationsViewProps {
  journey: JourneyRequest;
  activeRoute: RouteOption;
  notifications: CommuteNotification[];
  settings: NotificationSettings;
  onUpdateSettings: (next: NotificationSettings) => void;
  onRequestPermission: () => Promise<void>;
  onSendTestNotification: () => Promise<boolean>;
  onMarkAllRead: () => void;
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  journey,
  activeRoute,
  notifications,
  settings,
  onUpdateSettings,
  onRequestPermission,
  onSendTestNotification,
  onMarkAllRead,
}) => {
  const [testFeedback, setTestFeedback] = useState<string | null>(null);
  const b = activeRoute.breakdown;

  const handleTest = async () => {
    const ok = await onSendTestNotification();
    setTestFeedback(
      ok
        ? 'Browser notification sent.'
        : 'Enable browser notification permission above to receive native desktop/Android alerts.'
    );
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Notifications &amp; 3-hour alerts</h1>
          <p className="mt-1 text-sm text-slate-600">
            Receive an advance commute plan 3 hours before departure, a 30-minute reminder, and urgent disruption alerts.
          </p>
        </div>
        <button
          type="button"
          onClick={handleTest}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0F766E] rounded-lg hover:bg-[#115E59] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" />
          Send test notification
        </button>
      </div>

      {testFeedback && (
        <div className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-700">
          {testFeedback}
        </div>
      )}

      {/* Next Scheduled Milestones */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-px bg-slate-200 border border-slate-200 rounded-xl overflow-hidden">
        <div className="bg-white p-5">
          <p className="text-xs text-slate-500">3-hour advance alert</p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-[#0F766E]">
            {formatDisplayTime12h(b.advanceNotificationHHMM)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {b.advanceNotificationPreviousDay ? 'Previous day · ' : ''}{journey.destination.label}
          </p>
        </div>
        <div className="bg-white p-5">
          <p className="text-xs text-slate-500">30-min departure reminder</p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
            {formatDisplayTime12h(b.preDepartureReminderHHMM)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {b.preDeparturePreviousDay ? 'Previous day · ' : ''}Leave-by countdown
          </p>
        </div>
        <div className="bg-white p-5">
          <p className="text-xs text-slate-500">Recommended departure</p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
            {formatDisplayTime12h(b.recommendedDepartureHHMM)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Arrive {formatDisplayTime12h(journey.requiredArrivalTime)}
          </p>
        </div>
      </section>

      {/* Permission & Preferences */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-slate-100">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Push delivery &amp; permissions</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Browser permission: <span className="font-semibold text-slate-800 capitalize">{settings.browserPermission}</span>
            </p>
          </div>
          {settings.browserPermission !== 'granted' && settings.browserPermission !== 'unsupported' && (
            <button
              type="button"
              onClick={onRequestPermission}
              className="px-3.5 py-2 text-xs font-medium text-slate-900 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              Enable desktop / Android notifications
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <label className="flex items-center justify-between p-3 rounded-lg border border-slate-200 cursor-pointer">
            <span className="font-medium text-slate-800">All commute notifications</span>
            <input
              type="checkbox"
              checked={settings.enabled}
              onChange={(e) => onUpdateSettings({ ...settings, enabled: e.target.checked })}
              className="rounded border-slate-300 text-[#0F766E] focus:ring-[#0F766E]"
            />
          </label>
          <label className="flex items-center justify-between p-3 rounded-lg border border-slate-200 cursor-pointer">
            <span className="font-medium text-slate-800">3-hour advance summary</span>
            <input
              type="checkbox"
              checked={settings.advance3HourEnabled}
              onChange={(e) => onUpdateSettings({ ...settings, advance3HourEnabled: e.target.checked })}
              className="rounded border-slate-300 text-[#0F766E] focus:ring-[#0F766E]"
            />
          </label>
          <label className="flex items-center justify-between p-3 rounded-lg border border-slate-200 cursor-pointer">
            <span className="font-medium text-slate-800">30-minute departure reminder</span>
            <input
              type="checkbox"
              checked={settings.reminder30MinEnabled}
              onChange={(e) => onUpdateSettings({ ...settings, reminder30MinEnabled: e.target.checked })}
              className="rounded border-slate-300 text-[#0F766E] focus:ring-[#0F766E]"
            />
          </label>
          <label className="flex items-center justify-between p-3 rounded-lg border border-slate-200 cursor-pointer">
            <span className="font-medium text-slate-800">Urgent disruption recalculation</span>
            <input
              type="checkbox"
              checked={settings.disruptionAlertsEnabled}
              onChange={(e) => onUpdateSettings({ ...settings, disruptionAlertsEnabled: e.target.checked })}
              className="rounded border-slate-300 text-[#0F766E] focus:ring-[#0F766E]"
            />
          </label>
        </div>

        <p className="text-[11px] text-slate-500 leading-relaxed">
          Background push note: While Pathwise is open or installed as a PWA, scheduled timers deliver native browser notifications when permitted. Always-on background pushes when the browser is fully closed require Firebase Cloud Messaging + a scheduled cloud job (e.g., Vercel Cron or Cloud Scheduler).
        </p>
      </section>

      {/* Alert Queue */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Scheduled &amp; recent alerts</h2>
          <button
            type="button"
            onClick={onMarkAllRead}
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            Mark all read
          </button>
        </div>
        <div className="divide-y divide-slate-100">
          {notifications.map((n) => (
            <div key={n.id} className={`px-5 py-4 ${!n.read ? 'bg-slate-50/60' : 'bg-white'}`}>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className={`font-semibold inline-flex items-center gap-1.5 ${
                  n.kind === 'disruption_urgent' ? 'text-red-700' : 'text-[#0F766E]'
                }`}>
                  <Bell className="w-3.5 h-3.5" />
                  {n.title}
                </span>
                <span className="font-mono tabular-nums text-slate-500">
                  Fire: {n.scheduledForLabel} · {n.journeyDate}
                </span>
              </div>
              <p className="mt-2 text-xs text-slate-700 leading-relaxed">{n.body}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
