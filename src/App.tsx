import { useCallback, useEffect, useMemo, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import {
  Bell,
  Clock,
  Compass,
  GitCompare,
  History,
  Home,
  Menu,
  Settings,
  Ticket,
  X,
} from 'lucide-react';
import type {
  AppView,
  BookingRecord,
  CommuteNotification,
  DisruptionType,
  GeminiReasoningResult,
  GoogleRoutesPayload,
  HistoryRecord,
  JourneyRequest,
  NotificationSettings,
  ProviderHandoff,
  RouteOption,
  SavedLocation,
  UserPreferences,
  WeatherData,
} from './types/commute';
import {
  buildCorridorKey,
  buildScheduledNotifications,
  computeHistoricalAdjustmentMin,
  generateRouteOptions,
  getWeekdayShort,
  isDuplicateBooking,
} from './utils/commuteMath';
import {
  clearPersistedState,
  loadPersistedState,
  savePersistedState,
  type PersistedState,
} from './utils/storage';
import {
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
  sendBrowserNotification,
} from './utils/notifications';
import { HomeDashboardView } from './components/HomeDashboardView';
import { PlanJourneyView } from './components/PlanJourneyView';
import { RouteComparisonView } from './components/RouteComparisonView';
import { BookingsView } from './components/BookingsView';
import { NotificationsView } from './components/NotificationsView';
import { HistoryView } from './components/HistoryView';
import { SettingsView } from './components/SettingsView';
import { BookingConfirmModal } from './components/BookingConfirmModal';
import { OfflineIndicator } from './components/PWAHelpers';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';
const HAS_MAPS_KEY = Boolean(MAPS_API_KEY && MAPS_API_KEY !== 'MY_GOOGLE_MAPS_API_KEY');

const NAV_ITEMS: Array<{ id: AppView; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Dashboard', icon: Home },
  { id: 'plan', label: 'Plan journey', icon: Compass },
  { id: 'compare', label: 'Compare routes', icon: GitCompare },
  { id: 'bookings', label: 'Bookings', icon: Ticket },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'history', label: 'History', icon: History },
  { id: 'settings', label: 'Settings', icon: Settings },
];

function AppShell() {
  const [state, setState] = useState<PersistedState>(() => {
    const initial = loadPersistedState();
    return {
      ...initial,
      preferences: {
        ...initial.preferences,
        notifications: {
          ...initial.preferences.notifications,
          browserPermission: getBrowserNotificationPermission(),
        },
      },
    };
  });

  const [view, setView] = useState<AppView>('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [liveRoutes, setLiveRoutes] = useState<GoogleRoutesPayload | null>(null);
  const [lastUpdatedIso, setLastUpdatedIso] = useState<string | null>(null);

  const [disruption, setDisruption] = useState<DisruptionType>('none');
  const [geminiResult, setGeminiResult] = useState<GeminiReasoningResult | null>(null);
  const [geminiLoading, setGeminiLoading] = useState(false);

  const [capabilities, setCapabilities] = useState<{
    geminiConfigured: boolean;
    googleMapsConfigured: boolean;
    liveWeatherProvider: string;
    directCabBooking: boolean;
    calendarOAuth: boolean;
  } | null>(null);

  const [handoffDraft, setHandoffDraft] = useState<{
    route: RouteOption;
    handoff: ProviderHandoff;
  } | null>(null);

  // Listen for Case A Google Maps demo key quota events
  useEffect(() => {
    const onQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  // Persist local state smoothly
  useEffect(() => {
    savePersistedState(state);
  }, [state]);

  // Check backend capabilities once
  useEffect(() => {
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.capabilities) setCapabilities(data.capabilities);
      })
      .catch(() => {});
  }, []);

  const originLat = state.activeJourney.origin.coords.lat;
  const originLng = state.activeJourney.origin.coords.lng;
  const destLat = state.activeJourney.destination.coords.lat;
  const destLng = state.activeJourney.destination.coords.lng;
  const journeyTimezone = state.activeJourney.timezone;

  const fetchLiveConditions = useCallback(async () => {
    setWeatherLoading(true);
    try {
      const [wRes, rRes] = await Promise.allSettled([
        fetch(`/api/weather?lat=${originLat}&lng=${originLng}&timezone=${encodeURIComponent(journeyTimezone)}`),
        fetch('/api/routes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            origin: { lat: originLat, lng: originLng },
            destination: { lat: destLat, lng: destLng },
          }),
        }),
      ]);

      if (wRes.status === 'fulfilled' && wRes.value.ok) {
        const wData = await wRes.value.json() as WeatherData;
        setWeather(wData);
      }
      if (rRes.status === 'fulfilled' && rRes.value.ok) {
        const rData = await rRes.value.json() as GoogleRoutesPayload;
        setLiveRoutes(rData);
      }
      setLastUpdatedIso(new Date().toISOString());
    } finally {
      setWeatherLoading(false);
    }
  }, [originLat, originLng, destLat, destLng, journeyTimezone]);

  useEffect(() => {
    void fetchLiveConditions();
  }, [fetchLiveConditions]);

  // Deterministic route computation reacting to journey, weather, live Google routes, history & disruption
  const routes = useMemo(() => {
    return generateRouteOptions(
      state.activeJourney,
      weather,
      liveRoutes,
      state.history,
      disruption
    );
  }, [state.activeJourney, weather, liveRoutes, state.history, disruption]);

  const activeRoute = useMemo(() => {
    return (
      routes.find((r) => r.id === state.selectedRouteId) ??
      routes.find((r) => r.isRecommended) ??
      routes[0]
    );
  }, [routes, state.selectedRouteId]);

  // Keep scheduled 3-hour advance + 30-min notifications synchronized with active route & disruption
  const generatedNotifications = useMemo(() => {
    return buildScheduledNotifications(state.activeJourney, activeRoute, weather, disruption);
  }, [state.activeJourney, activeRoute, weather, disruption]);

  const allNotifications = useMemo(() => {
    const manualIds = new Set(generatedNotifications.map((n) => n.id));
    const extras = state.notifications.filter((n) => !manualIds.has(n.id));
    return [...generatedNotifications, ...extras].slice(0, 12);
  }, [generatedNotifications, state.notifications]);

  const unreadCount = allNotifications.filter((n) => !n.read).length;

  const handleRunGeminiAnalysis = useCallback(async () => {
    setGeminiLoading(true);
    try {
      const weekday = getWeekdayShort(state.activeJourney.journeyDate);
      const corridorKey = buildCorridorKey(
        state.activeJourney.origin.label,
        state.activeJourney.destination.label
      );
      const histAdj = computeHistoricalAdjustmentMin(state.history, corridorKey, weekday);

      const res = await fetch('/api/agent/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          originName: state.activeJourney.origin.label,
          destinationName: state.activeJourney.destination.label,
          originCoords: state.activeJourney.origin.coords,
          destinationCoords: state.activeJourney.destination.coords,
          journeyDate: state.activeJourney.journeyDate,
          requiredArrivalTime: state.activeJourney.requiredArrivalTime,
          timezone: state.activeJourney.timezone,
          priority: state.activeJourney.priority,
          maxBudgetInr: state.activeJourney.maxBudgetInr,
          preferredModes: state.activeJourney.preferredModes,
          routesSummary: routes.map((r) => ({
            id: r.id,
            name: r.name,
            modeSummary: r.modeSummary,
            departureTime: r.breakdown.recommendedDepartureHHMM,
            arrivalTime: r.breakdown.expectedArrivalHHMM,
            totalDurationMin: r.breakdown.totalWindowMin,
            fareInr: r.fareInr,
            reliabilityPct: r.reliabilityPct,
            transfers: r.transfers,
            trafficCondition: r.trafficCondition,
            weatherImpact: r.weatherImpact,
          })),
          weatherSummary: weather
            ? `${weather.condition}, ${weather.currentTempC ?? '?'}°C, max rain chance ${weather.maxPrecipProbPct}%, source ${weather.source}`
            : 'Weather unavailable',
          historicalAdjustmentMin: histAdj,
          disruptionNote: disruption !== 'none' ? `Simulated disruption active: ${disruption}` : undefined,
        }),
      });
      const data = await res.json() as GeminiReasoningResult;
      setGeminiResult(data);
    } catch (err) {
      setGeminiResult({
        recommendedRouteId: null,
        headline: 'AI reasoning unavailable',
        reasoning: err instanceof Error ? err.message : 'Unable to reach /api/agent/analyze.',
        proactiveTips: [],
        toolCallsUsed: [],
        modelUsed: 'gemini-helium',
        generatedAtIso: new Date().toISOString(),
        status: 'unavailable',
        error: err instanceof Error ? err.message : 'Network error',
      });
    } finally {
      setGeminiLoading(false);
    }
  }, [state.activeJourney, state.history, routes, weather, disruption]);

  const handleAnalyzeJourney = (updated: JourneyRequest, saveToList: boolean) => {
    setGeminiResult(null);
    setState((prev) => {
      const exists = prev.savedJourneys.some((j) => j.id === updated.id);
      const nextSaved = saveToList
        ? exists
          ? prev.savedJourneys.map((j) => (j.id === updated.id ? updated : j))
          : [updated, ...prev.savedJourneys]
        : prev.savedJourneys;
      return {
        ...prev,
        activeJourney: updated,
        savedJourneys: nextSaved,
      };
    });
    setView('compare');
  };

  const handleSelectSavedJourney = (journey: JourneyRequest) => {
    setGeminiResult(null);
    setDisruption('none');
    setState((prev) => ({
      ...prev,
      activeJourney: journey,
    }));
  };

  const handleSelectActiveRoute = (routeId: string) => {
    setState((prev) => ({ ...prev, selectedRouteId: routeId }));
  };

  const handleSimulateDisruption = (next: DisruptionType) => {
    setDisruption(next);
    setGeminiResult(null);
    if (next !== 'none' && state.preferences.notifications.disruptionAlertsEnabled && state.preferences.notifications.enabled) {
      const label = next === 'heavy_rain' ? 'Heavy rain disruption' : next === 'traffic_surge' ? 'Traffic congestion surge' : 'Metro service delay';
      void sendBrowserNotification(
        `Pathwise Alert: ${label}`,
        'Your commute departure time has been recalculated. Open Route Comparison to review alternatives.'
      );
    }
  };

  const handleConfirmHandoff = () => {
    if (!handoffDraft) return;
    const { route, handoff } = handoffDraft;
    if (
      isDuplicateBooking(
        state.bookings,
        state.activeJourney.journeyDate,
        state.activeJourney.origin.label,
        state.activeJourney.destination.label,
        handoff.provider
      )
    ) {
      return;
    }
    const newRecord: BookingRecord = {
      id: `bk-${Date.now()}`,
      journeyId: state.activeJourney.id,
      routeId: route.id,
      routeName: route.name,
      provider: handoff.provider,
      category: handoff.category,
      originName: state.activeJourney.origin.label,
      destinationName: state.activeJourney.destination.label,
      journeyDate: state.activeJourney.journeyDate,
      departureTime: route.breakdown.recommendedDepartureHHMM,
      arrivalTime: route.breakdown.expectedArrivalHHMM,
      estimatedFareInr: handoff.estimatedFareInr,
      estimatedPickupMin: handoff.estimatedPickupMin,
      status: 'handoff_ready',
      referenceCode: `PW-${Math.floor(100000 + Math.random() * 900000)}`,
      cancellationPolicy: handoff.cancellationPolicy,
      handoffUrl: handoff.url,
      createdAtIso: new Date().toISOString(),
      note: 'User-confirmed handoff record. Complete final reservation on provider app.',
    };
    setState((prev) => ({ ...prev, bookings: [newRecord, ...prev.bookings] }));
    setHandoffDraft(null);
    setView('bookings');
  };

  const handleRequestNotificationPermission = async () => {
    const permission = await requestBrowserNotificationPermission();
    setState((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        notifications: {
          ...prev.preferences.notifications,
          browserPermission: permission,
        },
      },
    }));
  };

  const handleSendTestNotification = async (): Promise<boolean> => {
    const perm = getBrowserNotificationPermission();
    if (perm !== 'granted') {
      const nextPerm = await requestBrowserNotificationPermission();
      setState((prev) => ({
        ...prev,
        preferences: {
          ...prev.preferences,
          notifications: { ...prev.preferences.notifications, browserPermission: nextPerm },
        },
      }));
      if (nextPerm !== 'granted') return false;
    }
    const first = generatedNotifications[0];
    return sendBrowserNotification(first.title, first.body, `test-${Date.now()}`);
  };

  const handleUpdateNotificationSettings = (next: NotificationSettings) => {
    setState((prev) => ({
      ...prev,
      preferences: { ...prev.preferences, notifications: next },
    }));
  };

  const handleLogCommute = (record: HistoryRecord) => {
    setState((prev) => ({ ...prev, history: [record, ...prev.history] }));
  };

  const handleAddLocation = (loc: SavedLocation) => {
    setState((prev) => ({ ...prev, savedLocations: [...prev.savedLocations, loc] }));
  };

  const handleDeleteLocation = (id: string) => {
    setState((prev) => ({
      ...prev,
      savedLocations: prev.savedLocations.length > 2
        ? prev.savedLocations.filter((l) => l.id !== id)
        : prev.savedLocations,
    }));
  };

  const handleUpdatePreferences = (next: UserPreferences) => {
    setState((prev) => ({ ...prev, preferences: next }));
  };

  const handleExportData = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pathwise-commute-data-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleResetAllData = () => {
    const fresh = clearPersistedState();
    setState(fresh);
    setDisruption('none');
    setGeminiResult(null);
  };

  const duplicateInModal = handoffDraft
    ? isDuplicateBooking(
        state.bookings,
        state.activeJourney.journeyDate,
        state.activeJourney.origin.label,
        state.activeJourney.destination.label,
        handoffDraft.handoff.provider
      )
    : false;

  const activeNavMeta = NAV_ITEMS.find((n) => n.id === view) ?? NAV_ITEMS[0];

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#0F172A] flex flex-col">
      {/* Case A Auto-Provisioned Google Maps Demo Key Quota Banner */}
      {quotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <div className="flex flex-1 min-h-0">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex lg:flex-col lg:w-60 shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen">
          <div className="h-14 px-5 flex items-center border-b border-slate-100">
            <button
              type="button"
              onClick={() => setView('home')}
              className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Pathwise
            </button>
          </div>

          <nav aria-label="Primary navigation" className="flex-1 px-3 py-4 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setView(item.id)}
                  className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-teal-50 text-[#0F766E]'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4 shrink-0" />
                    {item.label}
                  </span>
                  {item.id === 'notifications' && unreadCount > 0 && (
                    <span className="text-[11px] font-mono tabular-nums text-[#0F766E]">
                      {unreadCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="p-4 border-t border-slate-100 text-xs text-slate-500 space-y-1">
            <p className="font-medium text-slate-800 truncate">{state.activeJourney.origin.city}</p>
            <p className="font-mono tabular-nums flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              {state.activeJourney.timezone}
            </p>
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div className="fixed inset-0 bg-slate-900/40" onClick={() => setMobileMenuOpen(false)} />
            <div className="relative w-64 max-w-[80vw] bg-white h-full border-r border-slate-200 flex flex-col">
              <div className="h-14 px-4 flex items-center justify-between border-b border-slate-100">
                <span className="text-lg font-bold tracking-tight text-slate-900">Pathwise</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="flex-1 p-3 space-y-1">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = view === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setView(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-sm font-medium rounded-lg whitespace-nowrap cursor-pointer ${
                        active ? 'bg-teal-50 text-[#0F766E]' : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      {item.label}
                    </button>
                  );
                })}
              </nav>
            </div>
          </div>
        )}

        {/* Main Workspace */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Top Header Bar */}
          <header className="h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden p-1.5 -ml-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <Menu className="w-5 h-5" />
              </button>
              <span className="lg:hidden text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
                Pathwise
              </span>
              <span className="hidden lg:inline text-sm text-slate-500 whitespace-nowrap">
                Commute / <span className="font-medium text-slate-900">{activeNavMeta.label}</span>
              </span>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setView('plan')}
                className="px-3.5 py-1.5 text-xs font-medium text-white bg-[#0F766E] rounded-lg hover:bg-[#115E59] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Plan journey
              </button>
            </div>
          </header>

          <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1280px] w-full mx-auto">
            {view === 'home' && (
              <HomeDashboardView
                journey={state.activeJourney}
                activeRoute={activeRoute}
                savedJourneys={state.savedJourneys}
                weather={weather}
                weatherLoading={weatherLoading}
                notifications={allNotifications}
                disruption={disruption}
                hasMapsKey={HAS_MAPS_KEY}
                quotaExceeded={quotaExceeded}
                lastUpdatedIso={lastUpdatedIso}
                onRefreshLive={fetchLiveConditions}
                onNavigate={setView}
                onSelectSavedJourney={handleSelectSavedJourney}
                onClearDisruption={() => setDisruption('none')}
              />
            )}

            {view === 'plan' && (
              <PlanJourneyView
                journey={state.activeJourney}
                savedLocations={state.savedLocations}
                hasMapsKey={HAS_MAPS_KEY}
                onAnalyze={handleAnalyzeJourney}
              />
            )}

            {view === 'compare' && (
              <RouteComparisonView
                journey={state.activeJourney}
                routes={routes}
                selectedRouteId={activeRoute.id}
                disruption={disruption}
                geminiResult={geminiResult}
                geminiLoading={geminiLoading}
                onSelectActiveRoute={handleSelectActiveRoute}
                onRunGeminiAnalysis={handleRunGeminiAnalysis}
                onSimulateDisruption={handleSimulateDisruption}
                onOpenBookingHandoff={(route, handoff) => setHandoffDraft({ route, handoff })}
              />
            )}

            {view === 'bookings' && (
              <BookingsView
                routes={routes}
                activeRoute={activeRoute}
                bookings={state.bookings}
                onOpenHandoffModal={(route, handoff) => setHandoffDraft({ route, handoff })}
                onMarkExternalOpened={(id) =>
                  setState((prev) => ({
                    ...prev,
                    bookings: prev.bookings.map((b) =>
                      b.id === id ? { ...b, status: 'external_opened' } : b
                    ),
                  }))
                }
                onCancelBooking={(id) =>
                  setState((prev) => ({
                    ...prev,
                    bookings: prev.bookings.map((b) =>
                      b.id === id ? { ...b, status: 'user_cancelled' } : b
                    ),
                  }))
                }
              />
            )}

            {view === 'notifications' && (
              <NotificationsView
                journey={state.activeJourney}
                activeRoute={activeRoute}
                notifications={allNotifications}
                settings={state.preferences.notifications}
                onUpdateSettings={handleUpdateNotificationSettings}
                onRequestPermission={handleRequestNotificationPermission}
                onSendTestNotification={handleSendTestNotification}
                onMarkAllRead={() =>
                  setState((prev) => ({
                    ...prev,
                    notifications: allNotifications.map((n) => ({ ...n, read: true })),
                  }))
                }
              />
            )}

            {view === 'history' && (
              <HistoryView
                history={state.history}
                activeJourney={state.activeJourney}
                onLogCommute={handleLogCommute}
              />
            )}

            {view === 'settings' && (
              <SettingsView
                savedLocations={state.savedLocations}
                preferences={state.preferences}
                capabilities={capabilities}
                onAddLocation={handleAddLocation}
                onDeleteLocation={handleDeleteLocation}
                onUpdatePreferences={handleUpdatePreferences}
                onExportData={handleExportData}
                onResetAllData={handleResetAllData}
              />
            )}
          </main>
        </div>
      </div>

      {handoffDraft && (
        <BookingConfirmModal
          journey={state.activeJourney}
          route={handoffDraft.route}
          handoff={handoffDraft.handoff}
          duplicateWarning={duplicateInModal}
          onClose={() => setHandoffDraft(null)}
          onConfirmHandoff={handleConfirmHandoff}
        />
      )}

      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  if (HAS_MAPS_KEY) {
    return (
      <APIProvider apiKey={MAPS_API_KEY} language="en" region="IN">
        <AppShell />
      </APIProvider>
    );
  }
  return <AppShell />;
}
