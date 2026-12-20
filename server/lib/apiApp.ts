import express from 'express';
import { fetchLiveWeather } from './weatherService.ts';
import { computeGoogleRoute, reverseGeocodeServer } from './routesService.ts';
import { runCommuteAgent } from './geminiAgent.ts';
import type { AgentPlanRequest } from './types.ts';

export function createApiApp(): express.Express {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      timestamp: new Date().toISOString(),
      capabilities: {
        geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
        googleMapsConfigured: Boolean(process.env.GOOGLE_MAPS_SERVER_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY),
        liveWeatherProvider: (process.env.GOOGLE_MAPS_SERVER_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY)
          ? 'google-weather-with-open-meteo-fallback'
          : 'open-meteo',
        directCabBooking: false,
        calendarOAuth: false,
      },
    });
  });

  app.get('/api/weather', async (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    const timezone = typeof req.query.timezone === 'string' ? req.query.timezone : 'Asia/Kolkata';

    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      res.status(400).json({ error: 'Valid lat and lng query parameters are required.' });
      return;
    }

    const weather = await fetchLiveWeather(lat, lng, timezone);
    res.json(weather);
  });

  app.post('/api/routes', async (req, res) => {
    const body = req.body as {
      origin?: { lat?: number; lng?: number };
      destination?: { lat?: number; lng?: number };
      departureIso?: string;
    };

    const oLat = Number(body.origin?.lat);
    const oLng = Number(body.origin?.lng);
    const dLat = Number(body.destination?.lat);
    const dLng = Number(body.destination?.lng);

    if (![oLat, oLng, dLat, dLng].every(Number.isFinite)) {
      res.status(400).json({ error: 'Valid origin and destination coordinates are required.' });
      return;
    }

    const origin = { lat: oLat, lng: oLng };
    const destination = { lat: dLat, lng: dLng };

    const [drive, transit, walk, twoWheeler] = await Promise.all([
      computeGoogleRoute(origin, destination, 'DRIVE', body.departureIso),
      computeGoogleRoute(origin, destination, 'TRANSIT', body.departureIso),
      computeGoogleRoute(origin, destination, 'WALK', body.departureIso),
      computeGoogleRoute(origin, destination, 'TWO_WHEELER', body.departureIso),
    ]);

    res.json({
      fetchedAtIso: new Date().toISOString(),
      routes: { drive, transit, walk, twoWheeler },
    });
  });

  app.get('/api/geocode', async (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      res.status(400).json({ error: 'Valid lat and lng query parameters are required.' });
      return;
    }
    const result = await reverseGeocodeServer(lat, lng);
    res.json(result);
  });

  app.post('/api/agent/analyze', async (req, res) => {
    const body = req.body as Partial<AgentPlanRequest>;
    if (!body.originName || !body.destinationName || !Array.isArray(body.routesSummary) || body.routesSummary.length === 0) {
      res.status(400).json({ error: 'originName, destinationName, and at least one route summary are required.' });
      return;
    }

    const response = await runCommuteAgent(body as AgentPlanRequest);
    res.status(response.status === 'ok' ? 200 : 200).json(response);
  });

  return app;
}
