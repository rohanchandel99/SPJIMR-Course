import type { GoogleRouteSummary, LatLng } from './types.ts';

function parseDurationSeconds(val: unknown): number {
  if (typeof val !== 'string') return 0;
  const m = val.match(/^(\d+(?:\.\d+)?)s$/);
  return m ? Math.round(parseFloat(m[1])) : 0;
}

export async function computeGoogleRoute(
  origin: LatLng,
  destination: LatLng,
  travelMode: 'DRIVE' | 'TRANSIT' | 'WALK' | 'TWO_WHEELER',
  departureIso?: string
): Promise<GoogleRouteSummary> {
  const apiKey = process.env.GOOGLE_MAPS_SERVER_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY;
  if (!apiKey) {
    return {
      travelMode,
      distanceMeters: 0,
      durationSeconds: 0,
      staticDurationSeconds: 0,
      encodedPolyline: null,
      tollInr: null,
      dataSource: 'unavailable',
      error: 'Routes API key not configured on server',
    };
  }

  const body: Record<string, unknown> = {
    origin: {
      location: { latLng: { latitude: origin.lat, longitude: origin.lng } },
    },
    destination: {
      location: { latLng: { latitude: destination.lat, longitude: destination.lng } },
    },
    travelMode,
    computeAlternativeRoutes: false,
    languageCode: 'en-IN',
    units: 'METRIC',
  };

  if (travelMode === 'DRIVE' || travelMode === 'TWO_WHEELER') {
    body.routingPreference = 'TRAFFIC_AWARE';
    if (travelMode === 'DRIVE') {
      body.extraComputations = ['TOLLS'];
    }
  }
  if (departureIso) {
    const dt = new Date(departureIso);
    if (!Number.isNaN(dt.getTime()) && dt.getTime() > Date.now() + 60_000) {
      body.departureTime = dt.toISOString();
    }
  }

  const fieldMask = travelMode === 'DRIVE'
    ? 'routes.distanceMeters,routes.duration,routes.staticDuration,routes.polyline.encodedPolyline,routes.travelAdvisory.tollInfo'
    : 'routes.distanceMeters,routes.duration,routes.staticDuration,routes.polyline.encodedPolyline';

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const res = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': fieldMask,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!res.ok) {
      // Never auto-retry 429/403/400 per Routes API safety guardrail
      const errText = await res.text().catch(() => '');
      return {
        travelMode,
        distanceMeters: 0,
        durationSeconds: 0,
        staticDurationSeconds: 0,
        encodedPolyline: null,
        tollInr: null,
        dataSource: 'unavailable',
        error: `Routes API returned HTTP ${res.status}${res.status === 429 ? ' (quota reached)' : ''}${errText ? '' : ''}`,
      };
    }

    const payload = await res.json() as {
      routes?: Array<{
        distanceMeters?: number;
        duration?: string;
        staticDuration?: string;
        polyline?: { encodedPolyline?: string };
        travelAdvisory?: {
          tollInfo?: {
            estimatedPrice?: Array<{ currencyCode?: string; units?: string; nanos?: number }>;
          };
        };
      }>;
    };

    const first = payload.routes?.[0];
    if (!first) {
      return {
        travelMode,
        distanceMeters: 0,
        durationSeconds: 0,
        staticDurationSeconds: 0,
        encodedPolyline: null,
        tollInr: null,
        dataSource: 'unavailable',
        error: 'No route returned for this mode',
      };
    }

    const price = first.travelAdvisory?.tollInfo?.estimatedPrice?.[0];
    const tollInr = price?.currencyCode === 'INR'
      ? Math.round(Number(price.units ?? 0) + (price.nanos ?? 0) / 1e9)
      : null;

    return {
      travelMode,
      distanceMeters: first.distanceMeters ?? 0,
      durationSeconds: parseDurationSeconds(first.duration),
      staticDurationSeconds: parseDurationSeconds(first.staticDuration),
      encodedPolyline: first.polyline?.encodedPolyline ?? null,
      tollInr,
      dataSource: 'live',
    };
  } catch (err) {
    return {
      travelMode,
      distanceMeters: 0,
      durationSeconds: 0,
      staticDurationSeconds: 0,
      encodedPolyline: null,
      tollInr: null,
      dataSource: 'unavailable',
      error: err instanceof Error ? err.message : 'Network error calling Routes API',
    };
  }
}

export async function reverseGeocodeServer(lat: number, lng: number): Promise<{ address: string | null; source: 'live' | 'unavailable' }> {
  const apiKey = process.env.GOOGLE_MAPS_SERVER_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY;
  if (!apiKey) return { address: null, source: 'unavailable' };
  try {
    const res = await fetch(
      `https://maps.googleapis.com/maps/api/geocode/json?latlng=${encodeURIComponent(`${lat},${lng}`)}&key=${encodeURIComponent(apiKey)}`
    );
    if (!res.ok) return { address: null, source: 'unavailable' };
    const data = await res.json() as { status?: string; results?: Array<{ formatted_address?: string }> };
    if (data.status === 'OK' && data.results?.[0]?.formatted_address) {
      return { address: data.results[0].formatted_address, source: 'live' };
    }
    return { address: null, source: 'unavailable' };
  } catch {
    return { address: null, source: 'unavailable' };
  }
}
