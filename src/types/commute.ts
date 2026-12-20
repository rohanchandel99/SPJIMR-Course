export type TransportModeId =
  | 'uber_ola'
  | 'car'
  | 'two_wheeler'
  | 'metro'
  | 'local_train'
  | 'bus'
  | 'auto'
  | 'walking'
  | 'multimodal';

export type CommutePriority =
  | 'balanced'
  | 'cheapest'
  | 'fastest'
  | 'reliable'
  | 'comfortable';

export type DisruptionType =
  | 'none'
  | 'heavy_rain'
  | 'traffic_surge'
  | 'metro_delay';

export interface LatLng {
  lat: number;
  lng: number;
}

export interface SavedLocation {
  id: string;
  label: string;
  category: 'home' | 'office' | 'gym' | 'custom';
  address: string;
  city: string;
  coords: LatLng;
}

export interface HourlyForecastPoint {
  timeIso: string;
  label: string;
  tempC: number;
  precipMm: number;
  precipProbPct: number;
  windKph: number;
  condition: string;
  weatherCode: number;
}

export interface WeatherData {
  source: 'Live · Google Weather' | 'Live · Open-Meteo' | 'Unavailable';
  fetchedAtIso: string;
  currentTempC: number | null;
  feelsLikeC: number | null;
  condition: string;
  humidityPct: number | null;
  windKph: number | null;
  visibilityKm: number | null;
  precipMmNow: number;
  maxPrecipProbPct: number;
  advisoryLevel: 'none' | 'advisory' | 'warning' | 'severe';
  advisoryText: string;
  waterloggingRisk: 'low' | 'moderate' | 'high';
  recommendedDelayBufferMin: number;
  hourly: HourlyForecastPoint[];
  error?: string;
}

export interface RouteLeg {
  mode: 'walk' | 'auto' | 'uber' | 'ola' | 'metro' | 'train' | 'bus' | 'car' | 'two_wheeler';
  label: string;
  from: string;
  to: string;
  durationMin: number;
  distanceKm: number;
  fareInr: number;
  stationOrPickupNote?: string;
  crowdLevel?: 'Low' | 'Moderate' | 'High';
  dataSource: 'live' | 'estimate';
}

export interface DepartureBreakdown {
  travelDurationMin: number;
  trafficBufferMin: number;
  weatherBufferMin: number;
  waitAndInterchangeMin: number;
  walkingMin: number;
  pickupMin: number;
  historicalAdjustmentMin: number;
  contingencyBufferMin: number;
  totalBufferMin: number;
  totalWindowMin: number;
  recommendedDepartureHHMM: string;
  expectedArrivalHHMM: string;
  departsPreviousDay: boolean;
  advanceNotificationHHMM: string;
  advanceNotificationPreviousDay: boolean;
  preDepartureReminderHHMM: string;
  preDeparturePreviousDay: boolean;
}

export interface RouteOption {
  id: string;
  name: string;
  shortLabel: string;
  modeFamily: TransportModeId;
  modeSummary: string;
  distanceKm: number;
  fareInr: number;
  fareRangeLabel: string;
  surgeMultiplier: number;
  reliabilityPct: number;
  comfortLevel: 'High' | 'Moderate' | 'Basic';
  transfers: number;
  trafficCondition: 'Light' | 'Moderate' | 'Heavy' | 'Severe';
  weatherImpact: 'Low' | 'Moderate' | 'High';
  dataSourceLabel: 'Live Routes + Estimate' | 'Estimate';
  encodedPolyline?: string | null;
  providerHandoffs: ProviderHandoff[];
  legs: RouteLeg[];
  breakdown: DepartureBreakdown;
  score: number;
  isRecommended: boolean;
  recommendationReason: string;
}

export interface ProviderHandoff {
  provider: 'Uber' | 'Ola' | 'Rapido' | 'Metro Ticket Portal' | 'IRCTC' | 'Google Maps';
  category: string;
  estimatedFareInr: number;
  estimatedPickupMin: number;
  bookingType: 'official_handoff';
  cancellationPolicy: string;
  url: string;
}

export interface JourneyRequest {
  id: string;
  label: string;
  origin: SavedLocation;
  destination: SavedLocation;
  journeyDate: string; // YYYY-MM-DD
  requiredArrivalTime: string; // HH:MM (24h)
  timezone: string;
  tripType: 'one-way' | 'return';
  returnDepartureTime?: string;
  isRecurring: boolean;
  recurringDays: string[]; // ['Mon', 'Tue', ...]
  priority: CommutePriority;
  maxBudgetInr: number;
  preferredModes: TransportModeId[];
}

export interface BookingRecord {
  id: string;
  journeyId: string;
  routeId: string;
  routeName: string;
  provider: string;
  category: string;
  originName: string;
  destinationName: string;
  journeyDate: string;
  departureTime: string;
  arrivalTime: string;
  estimatedFareInr: number;
  estimatedPickupMin: number;
  status: 'handoff_ready' | 'external_opened' | 'user_cancelled';
  referenceCode: string;
  cancellationPolicy: string;
  handoffUrl: string;
  createdAtIso: string;
  note: string;
}

export interface CommuteNotification {
  id: string;
  kind: 'advance_3h' | 'departure_30m' | 'disruption_urgent' | 'weather_alert';
  title: string;
  body: string;
  scheduledForLabel: string;
  journeyDate: string;
  destinationName: string;
  read: boolean;
  sentViaBrowser: boolean;
  createdAtIso: string;
}

export interface HistoryRecord {
  id: string;
  date: string; // YYYY-MM-DD
  weekday: string; // Mon, Tue...
  originName: string;
  destinationName: string;
  corridorKey: string;
  modeUsed: string;
  estimatedDurationMin: number;
  actualDurationMin: number;
  estimatedFareInr: number;
  actualFareInr: number;
  baselineSoloCabFareInr: number;
  arrivedOnTime: boolean;
  weatherNote: string;
}

export interface NotificationSettings {
  enabled: boolean;
  advance3HourEnabled: boolean;
  reminder30MinEnabled: boolean;
  disruptionAlertsEnabled: boolean;
  browserPermission: 'default' | 'granted' | 'denied' | 'unsupported';
}

export interface UserPreferences {
  defaultTimezone: string;
  maxBudgetInr: number;
  defaultPriority: CommutePriority;
  preferredModes: TransportModeId[];
  preferredRideProvider: 'Uber' | 'Ola' | 'Rapido' | 'Auto-select best fare';
  notifications: NotificationSettings;
}

export interface GeminiReasoningResult {
  recommendedRouteId: string | null;
  headline: string;
  reasoning: string;
  proactiveTips: string[];
  toolCallsUsed: string[];
  modelUsed: string;
  generatedAtIso: string;
  status: 'ok' | 'unavailable';
  error?: string;
}

export interface GoogleRoutesPayload {
  fetchedAtIso: string;
  routes: {
    drive: { distanceMeters: number; durationSeconds: number; staticDurationSeconds: number; encodedPolyline: string | null; tollInr: number | null; dataSource: 'live' | 'unavailable'; error?: string };
    transit: { distanceMeters: number; durationSeconds: number; staticDurationSeconds: number; encodedPolyline: string | null; tollInr: number | null; dataSource: 'live' | 'unavailable'; error?: string };
    walk: { distanceMeters: number; durationSeconds: number; staticDurationSeconds: number; encodedPolyline: string | null; tollInr: number | null; dataSource: 'live' | 'unavailable'; error?: string };
    twoWheeler: { distanceMeters: number; durationSeconds: number; staticDurationSeconds: number; encodedPolyline: string | null; tollInr: number | null; dataSource: 'live' | 'unavailable'; error?: string };
  };
}

export type AppView =
  | 'home'
  | 'plan'
  | 'compare'
  | 'bookings'
  | 'notifications'
  | 'history'
  | 'settings';
