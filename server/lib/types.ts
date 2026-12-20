export interface LatLng {
  lat: number;
  lng: number;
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

export interface WeatherAnalysis {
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

export interface RouteLegEstimate {
  mode: 'walk' | 'auto' | 'uber' | 'ola' | 'metro' | 'train' | 'bus' | 'car' | 'two_wheeler';
  label: string;
  from: string;
  to: string;
  durationMin: number;
  distanceKm: number;
  fareInr: number;
  note?: string;
  dataSource: 'live' | 'estimate';
}

export interface GoogleRouteSummary {
  travelMode: 'DRIVE' | 'TRANSIT' | 'WALK' | 'TWO_WHEELER';
  distanceMeters: number;
  durationSeconds: number;
  staticDurationSeconds: number;
  encodedPolyline: string | null;
  tollInr: number | null;
  dataSource: 'live' | 'unavailable';
  error?: string;
}

export interface AgentPlanRequest {
  originName: string;
  destinationName: string;
  originCoords: LatLng;
  destinationCoords: LatLng;
  journeyDate: string;
  requiredArrivalTime: string;
  timezone: string;
  priority: 'balanced' | 'cheapest' | 'fastest' | 'reliable' | 'comfortable';
  maxBudgetInr: number;
  preferredModes: string[];
  routesSummary: Array<{
    id: string;
    name: string;
    modeSummary: string;
    departureTime: string;
    arrivalTime: string;
    totalDurationMin: number;
    fareInr: number;
    reliabilityPct: number;
    transfers: number;
    trafficCondition: string;
    weatherImpact: string;
  }>;
  weatherSummary: string;
  historicalAdjustmentMin: number;
  disruptionNote?: string;
}

export interface AgentPlanResponse {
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
