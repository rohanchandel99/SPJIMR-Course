import type { HourlyForecastPoint, WeatherAnalysis } from './types.ts';

function wmoCodeToCondition(code: number): string {
  if (code === 0) return 'Clear';
  if (code === 1) return 'Mainly clear';
  if (code === 2) return 'Partly cloudy';
  if (code === 3) return 'Overcast';
  if (code === 45 || code === 48) return 'Fog';
  if (code >= 51 && code <= 55) return 'Light drizzle';
  if (code >= 56 && code <= 57) return 'Freezing drizzle';
  if (code === 61) return 'Light rain';
  if (code === 63) return 'Moderate rain';
  if (code === 65) return 'Heavy rain';
  if (code >= 66 && code <= 67) return 'Freezing rain';
  if (code >= 71 && code <= 77) return 'Snow';
  if (code === 80) return 'Light showers';
  if (code === 81) return 'Moderate showers';
  if (code === 82) return 'Violent showers';
  if (code >= 95 && code <= 99) return 'Thunderstorm';
  return 'Variable';
}

function deriveWeatherImpact(
  precipMm: number,
  maxProbPct: number,
  windKph: number,
  visibilityKm: number,
  tempC: number,
  condition: string
): Pick<WeatherAnalysis, 'advisoryLevel' | 'advisoryText' | 'waterloggingRisk' | 'recommendedDelayBufferMin'> {
  const lower = condition.toLowerCase();
  if (lower.includes('thunderstorm') || precipMm >= 10 || (maxProbPct >= 80 && precipMm >= 5)) {
    return {
      advisoryLevel: 'severe',
      advisoryText: 'Heavy rain or thunderstorm expected. Significant road congestion and possible waterlogging on low-lying corridors.',
      waterloggingRisk: 'high',
      recommendedDelayBufferMin: 20,
    };
  }
  if (precipMm >= 2 || maxProbPct >= 60 || lower.includes('rain') || lower.includes('shower')) {
    return {
      advisoryLevel: 'warning',
      advisoryText: 'Rain likely during commute window. Wet roads, slower traffic, and ride-hailing surge possible.',
      waterloggingRisk: precipMm >= 4 ? 'moderate' : 'low',
      recommendedDelayBufferMin: 12,
    };
  }
  if (lower.includes('fog') || visibilityKm < 2.5) {
    return {
      advisoryLevel: 'warning',
      advisoryText: 'Reduced visibility due to fog or haze. Allow extra margin for road and rail segments.',
      waterloggingRisk: 'low',
      recommendedDelayBufferMin: 10,
    };
  }
  if (tempC >= 39 || windKph >= 42) {
    return {
      advisoryLevel: 'advisory',
      advisoryText: tempC >= 39
        ? 'High heat forecast. Consider climate-controlled transit or metro over open two-wheelers.'
        : 'Strong winds forecast. Exercise caution on open roads and two-wheelers.',
      waterloggingRisk: 'low',
      recommendedDelayBufferMin: 5,
    };
  }
  return {
    advisoryLevel: 'none',
    advisoryText: 'Conditions look clear for commuting with no major weather-related delays expected.',
    waterloggingRisk: 'low',
    recommendedDelayBufferMin: 0,
  };
}

function formatHourLabel(iso: string, timezone: string): string {
  try {
    const dt = new Date(iso);
    return new Intl.DateTimeFormat('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
      timeZone: timezone || 'Asia/Kolkata',
    }).format(dt);
  } catch {
    return iso.slice(11, 16);
  }
}

export async function fetchLiveWeather(
  lat: number,
  lng: number,
  timezone = 'Asia/Kolkata'
): Promise<WeatherAnalysis> {
  const fetchedAtIso = new Date().toISOString();

  // Attempt 1: Google Maps Platform Weather API if a server key is configured
  const serverKey = process.env.GOOGLE_MAPS_SERVER_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY;
  if (serverKey) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      const url = `https://weather.googleapis.com/v1/currentConditions:lookup?key=${encodeURIComponent(serverKey)}&location.latitude=${lat}&location.longitude=${lng}`;
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeout);

      if (res.ok) {
        const current = await res.json() as {
          temperature?: { degrees?: number };
          feelsLikeTemperature?: { degrees?: number };
          relativeHumidity?: number;
          wind?: { speed?: { value?: number } };
          visibility?: { distance?: number };
          precipitation?: { qpf?: { quantity?: number }; probability?: { percent?: number } };
          weatherCondition?: { description?: { text?: string } };
        };
        const tempC = current.temperature?.degrees ?? null;
        const precipMm = current.precipitation?.qpf?.quantity ?? 0;
        const probPct = current.precipitation?.probability?.percent ?? 0;
        const windKph = current.wind?.speed?.value ?? 10;
        const visibilityKm = current.visibility?.distance ?? 10;
        const condition = current.weatherCondition?.description?.text || 'Clear';

        // Also pull hourly from Open-Meteo so timeline is always populated cleanly
        const hourlyResp = await fetchOpenMeteo(lat, lng, timezone).catch(() => null);
        const maxProb = Math.max(probPct, hourlyResp?.maxPrecipProbPct ?? 0);
        const impact = deriveWeatherImpact(precipMm, maxProb, windKph, visibilityKm, tempC ?? 26, condition);

        return {
          source: 'Live · Google Weather',
          fetchedAtIso,
          currentTempC: tempC !== null ? Math.round(tempC * 10) / 10 : null,
          feelsLikeC: current.feelsLikeTemperature?.degrees ?? tempC,
          condition,
          humidityPct: current.relativeHumidity ?? null,
          windKph: Math.round(windKph),
          visibilityKm: Math.round(visibilityKm * 10) / 10,
          precipMmNow: Math.round(precipMm * 10) / 10,
          maxPrecipProbPct: maxProb,
          ...impact,
          hourly: hourlyResp?.hourly ?? [],
        };
      }
    } catch {
      // Fall through silently to Open-Meteo live weather
    }
  }

  // Attempt 2: Open-Meteo live global weather API (no API key required)
  try {
    return await fetchOpenMeteo(lat, lng, timezone);
  } catch (err) {
    return {
      source: 'Unavailable',
      fetchedAtIso,
      currentTempC: null,
      feelsLikeC: null,
      condition: 'Weather feed unavailable',
      humidityPct: null,
      windKph: null,
      visibilityKm: null,
      precipMmNow: 0,
      maxPrecipProbPct: 0,
      advisoryLevel: 'none',
      advisoryText: 'Live weather data could not be reached. Add a manual buffer if rain or fog is expected.',
      waterloggingRisk: 'low',
      recommendedDelayBufferMin: 0,
      hourly: [],
      error: err instanceof Error ? err.message : 'Weather service request failed',
    };
  }
}

async function fetchOpenMeteo(lat: number, lng: number, timezone: string): Promise<WeatherAnalysis> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lng),
    current: 'temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m',
    hourly: 'temperature_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m,visibility',
    forecast_hours: '12',
    timezone: timezone || 'auto',
  });
  const url = `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
  const res = await fetch(url, { signal: controller.signal });
  clearTimeout(timeout);

  if (!res.ok) {
    throw new Error(`Open-Meteo returned HTTP ${res.status}`);
  }
  const data = await res.json() as {
    current?: {
      temperature_2m?: number;
      apparent_temperature?: number;
      relative_humidity_2m?: number;
      precipitation?: number;
      weather_code?: number;
      wind_speed_10m?: number;
    };
    hourly?: {
      time?: string[];
      temperature_2m?: number[];
      precipitation_probability?: number[];
      precipitation?: number[];
      weather_code?: number[];
      wind_speed_10m?: number[];
      visibility?: number[];
    };
  };

  const fetchedAtIso = new Date().toISOString();
  const times = data.hourly?.time ?? [];
  const hourly: HourlyForecastPoint[] = times.slice(0, 8).map((t, i) => ({
    timeIso: t,
    label: formatHourLabel(t, timezone),
    tempC: Math.round((data.hourly?.temperature_2m?.[i] ?? 0) * 10) / 10,
    precipMm: Math.round((data.hourly?.precipitation?.[i] ?? 0) * 10) / 10,
    precipProbPct: Math.round(data.hourly?.precipitation_probability?.[i] ?? 0),
    windKph: Math.round(data.hourly?.wind_speed_10m?.[i] ?? 0),
    weatherCode: data.hourly?.weather_code?.[i] ?? 0,
    condition: wmoCodeToCondition(data.hourly?.weather_code?.[i] ?? 0),
  }));

  const currentCode = data.current?.weather_code ?? 0;
  const currentTempC = data.current?.temperature_2m ?? null;
  const precipMmNow = data.current?.precipitation ?? 0;
  const windKph = data.current?.wind_speed_10m ?? 0;
  const maxPrecipProbPct = hourly.reduce((max, h) => Math.max(max, h.precipProbPct), 0);
  const peakPrecipMm = Math.max(precipMmNow, hourly.reduce((max, h) => Math.max(max, h.precipMm), 0));
  const minVisibilityMeters = data.hourly?.visibility?.slice(0, 4).reduce((min, v) => Math.min(min, v), 10000) ?? 10000;
  const visibilityKm = Math.round((minVisibilityMeters / 1000) * 10) / 10;
  const condition = wmoCodeToCondition(currentCode);

  const impact = deriveWeatherImpact(
    peakPrecipMm,
    maxPrecipProbPct,
    windKph,
    visibilityKm,
    currentTempC ?? 25,
    condition
  );

  return {
    source: 'Live · Open-Meteo',
    fetchedAtIso,
    currentTempC: currentTempC !== null ? Math.round(currentTempC * 10) / 10 : null,
    feelsLikeC: data.current?.apparent_temperature !== undefined
      ? Math.round(data.current.apparent_temperature * 10) / 10
      : currentTempC,
    condition,
    humidityPct: data.current?.relative_humidity_2m ?? null,
    windKph: Math.round(windKph),
    visibilityKm,
    precipMmNow: Math.round(precipMmNow * 10) / 10,
    maxPrecipProbPct,
    ...impact,
    hourly,
  };
}
