import type {
  BookingRecord,
  CommuteNotification,
  CommutePriority,
  DepartureBreakdown,
  DisruptionType,
  GoogleRoutesPayload,
  HistoryRecord,
  JourneyRequest,
  LatLng,
  ProviderHandoff,
  RouteOption,
  TransportModeId,
  WeatherData,
} from '../types/commute';

export function haversineDistanceKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
  return Math.max(0.5, Math.round(R * c * 10) / 10);
}

export function parseHHMM(hhmm: string): number {
  const parts = hhmm.split(':');
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 9 * 60;
  return ((h % 24) + 24) % 24 * 60 + Math.max(0, Math.min(59, Math.round(m)));
}

export function formatMinutesToHHMM(totalMinutes: number): { hhmm: string; dayOffset: number } {
  const dayOffset = Math.floor(totalMinutes / 1440);
  const wrapped = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = Math.round(wrapped % 60);
  const hh = String(h === 24 ? 0 : h).padStart(2, '0');
  const mm = String(m === 60 ? 0 : m).padStart(2, '0');
  return { hhmm: `${hh}:${mm}`, dayOffset };
}

export function formatDisplayTime12h(hhmm: string): string {
  const mins = parseHHMM(hhmm);
  const h24 = Math.floor(mins / 60) % 24;
  const m = mins % 60;
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function getWeekdayShort(dateIso: string): string {
  const dt = new Date(`${dateIso}T12:00:00`);
  if (Number.isNaN(dt.getTime())) return 'Mon';
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][dt.getDay()];
}

export function buildCorridorKey(originLabel: string, destLabel: string): string {
  return `${originLabel.trim().toLowerCase()}__${destLabel.trim().toLowerCase()}`;
}

export function computeHistoricalAdjustmentMin(
  history: HistoryRecord[],
  corridorKey: string,
  weekday: string
): number {
  const exact = history.filter(
    (h) => h.corridorKey === corridorKey && h.weekday === weekday
  );
  const pool = exact.length >= 2
    ? exact
    : history.filter((h) => h.weekday === weekday);
  if (pool.length === 0) return 0;

  const avgDelta =
    pool.reduce((sum, h) => sum + (h.actualDurationMin - h.estimatedDurationMin), 0) /
    pool.length;
  // Positive delay delta becomes learned safety buffer, capped cleanly at 25 min
  return Math.max(0, Math.min(25, Math.round(avgDelta)));
}

export interface DepartureCalcInput {
  requiredArrivalHHMM: string;
  travelDurationMin: number;
  trafficBufferMin: number;
  weatherBufferMin: number;
  waitAndInterchangeMin: number;
  walkingMin: number;
  pickupMin: number;
  historicalAdjustmentMin: number;
  contingencyBufferMin: number;
}

export function calculateBackwardDeparture(input: DepartureCalcInput): DepartureBreakdown {
  const arrivalTotal = parseHHMM(input.requiredArrivalHHMM);
  const totalBufferMin =
    input.trafficBufferMin +
    input.weatherBufferMin +
    input.historicalAdjustmentMin +
    input.contingencyBufferMin;
  const totalWindowMin =
    input.travelDurationMin +
    input.waitAndInterchangeMin +
    input.walkingMin +
    input.pickupMin +
    totalBufferMin;

  const departureRaw = arrivalTotal - totalWindowMin;
  const dep = formatMinutesToHHMM(departureRaw);
  const adv = formatMinutesToHHMM(departureRaw - 180); // 3 hours prior
  const rem = formatMinutesToHHMM(departureRaw - 30); // 30 mins prior

  return {
    travelDurationMin: Math.round(input.travelDurationMin),
    trafficBufferMin: Math.round(input.trafficBufferMin),
    weatherBufferMin: Math.round(input.weatherBufferMin),
    waitAndInterchangeMin: Math.round(input.waitAndInterchangeMin),
    walkingMin: Math.round(input.walkingMin),
    pickupMin: Math.round(input.pickupMin),
    historicalAdjustmentMin: Math.round(input.historicalAdjustmentMin),
    contingencyBufferMin: Math.round(input.contingencyBufferMin),
    totalBufferMin: Math.round(totalBufferMin),
    totalWindowMin: Math.round(totalWindowMin),
    recommendedDepartureHHMM: dep.hhmm,
    expectedArrivalHHMM: input.requiredArrivalHHMM,
    departsPreviousDay: dep.dayOffset < 0,
    advanceNotificationHHMM: adv.hhmm,
    advanceNotificationPreviousDay: adv.dayOffset < 0,
    preDepartureReminderHHMM: rem.hhmm,
    preDeparturePreviousDay: rem.dayOffset < 0,
  };
}

export function buildProviderLinks(
  origin: LatLng,
  destination: LatLng,
  originLabel: string,
  destLabel: string
) {
  const encO = encodeURIComponent(originLabel);
  const encD = encodeURIComponent(destLabel);
  return {
    uber: `https://m.uber.com/ul/?action=setPickup&pickup[latitude]=${origin.lat}&pickup[longitude]=${origin.lng}&pickup[nickname]=${encO}&dropoff[latitude]=${destination.lat}&dropoff[longitude]=${destination.lng}&dropoff[nickname]=${encD}`,
    ola: `https://book.olacabs.com/?lat=${origin.lat}&lng=${origin.lng}&drop_lat=${destination.lat}&drop_lng=${destination.lng}&pickup_name=${encO}&drop_name=${encD}`,
    rapido: `https://www.rapido.bike/`,
    metro: `https://www.google.com/maps/dir/?api=1&origin=${origin.lat},${origin.lng}&destination=${destination.lat},${destination.lng}&travelmode=transit`,
    irctc: `https://www.irctc.co.in/nget/train-search`,
    googleMapsDrive: `https://www.google.com/maps/dir/?api=1&origin=${origin.lat},${origin.lng}&destination=${destination.lat},${destination.lng}&travelmode=driving`,
    googleMapsWalk: `https://www.google.com/maps/dir/?api=1&origin=${origin.lat},${origin.lng}&destination=${destination.lat},${destination.lng}&travelmode=walking`,
  };
}

export function isPeakCommuteHour(hhmm: string): boolean {
  const mins = parseHHMM(hhmm);
  return (mins >= 8 * 60 && mins <= 11 * 60) || (mins >= 17 * 60 && mins <= 21 * 60);
}

export function generateRouteOptions(
  journey: JourneyRequest,
  weather: WeatherData | null,
  liveRoutes: GoogleRoutesPayload | null,
  history: HistoryRecord[],
  disruption: DisruptionType = 'none'
): RouteOption[] {
  const straightKm = haversineDistanceKm(journey.origin.coords, journey.destination.coords);
  const roadDistKm =
    liveRoutes?.routes.drive.dataSource === 'live' && liveRoutes.routes.drive.distanceMeters > 0
      ? Math.round((liveRoutes.routes.drive.distanceMeters / 1000) * 10) / 10
      : Math.round(straightKm * 1.28 * 10) / 10;

  const weekday = getWeekdayShort(journey.journeyDate);
  const corridorKey = buildCorridorKey(journey.origin.label, journey.destination.label);
  const historicalAdj = computeHistoricalAdjustmentMin(history, corridorKey, weekday);
  const peak = isPeakCommuteHour(journey.requiredArrivalTime);

  const weatherBufBase = weather?.recommendedDelayBufferMin ?? 0;
  const rainPenalty = disruption === 'heavy_rain' ? 18 : 0;
  const trafficPenalty = disruption === 'traffic_surge' ? 22 : 0;
  const metroPenalty = disruption === 'metro_delay' ? 19 : 0;

  const totalWeatherBufRoad = weatherBufBase + rainPenalty;
  const totalWeatherBufRail = Math.max(0, Math.round(totalWeatherBufRoad * 0.35));

  const driveLiveMin =
    liveRoutes?.routes.drive.dataSource === 'live' && liveRoutes.routes.drive.durationSeconds > 0
      ? Math.round(liveRoutes.routes.drive.durationSeconds / 60)
      : null;
  const transitLiveMin =
    liveRoutes?.routes.transit.dataSource === 'live' && liveRoutes.routes.transit.durationSeconds > 0
      ? Math.round(liveRoutes.routes.transit.durationSeconds / 60)
      : null;
  const twoWheelerLiveMin =
    liveRoutes?.routes.twoWheeler.dataSource === 'live' && liveRoutes.routes.twoWheeler.durationSeconds > 0
      ? Math.round(liveRoutes.routes.twoWheeler.durationSeconds / 60)
      : null;

  const driveStaticMin =
    liveRoutes?.routes.drive.dataSource === 'live' && liveRoutes.routes.drive.staticDurationSeconds > 0
      ? Math.round(liveRoutes.routes.drive.staticDurationSeconds / 60)
      : null;

  const tollInr = liveRoutes?.routes.drive.tollInr ?? (roadDistKm > 14 ? 45 : 0);

  const baseDriveMin = driveLiveMin ?? Math.round(roadDistKm * (peak ? 3.9 : 2.7));
  const roadTrafficBuf =
    driveLiveMin && driveStaticMin && driveLiveMin > driveStaticMin
      ? Math.max(5, Math.min(25, Math.round((driveLiveMin - driveStaticMin) * 0.4))) + trafficPenalty
      : (peak ? Math.round(roadDistKm * 0.75) : 4) + trafficPenalty;

  const surgeMultiplier =
    disruption === 'heavy_rain'
      ? 1.45
      : disruption === 'traffic_surge'
        ? 1.35
        : peak && (weather?.advisoryLevel === 'warning' || weather?.advisoryLevel === 'severe')
          ? 1.3
          : peak
            ? 1.15
            : 1.0;

  const links = buildProviderLinks(
    journey.origin.coords,
    journey.destination.coords,
    journey.origin.label,
    journey.destination.label
  );

  // Route 1: Multi-modal (Auto/Uber + Metro + Walk)
  const firstMileKm = Math.max(1.2, Math.round(roadDistKm * 0.19 * 10) / 10);
  const metroKm = Math.max(1.5, Math.round(roadDistKm * 0.71 * 10) / 10);
  const lastMileKm = Math.max(0.4, Math.round((roadDistKm - firstMileKm - metroKm) * 10) / 10);
  const firstMileMin = Math.round(firstMileKm * 3.1);
  const metroMin = Math.round(metroKm * 2.0) + metroPenalty;
  const lastMileWalkMin = Math.max(5, Math.round(lastMileKm * 12));
  const firstMileFare = Math.round((35 + firstMileKm * 16) * (surgeMultiplier > 1.2 ? 1.15 : 1));
  const metroFare = Math.max(15, Math.min(60, Math.round(12 + metroKm * 3.1)));
  const multimodalFare = firstMileFare + metroFare;

  const multimodalBreakdown = calculateBackwardDeparture({
    requiredArrivalHHMM: journey.requiredArrivalTime,
    travelDurationMin: firstMileMin + metroMin,
    trafficBufferMin: Math.round(roadTrafficBuf * 0.25),
    weatherBufferMin: totalWeatherBufRail + Math.round(totalWeatherBufRoad * 0.2),
    waitAndInterchangeMin: 7 + (disruption === 'metro_delay' ? 6 : 0),
    walkingMin: lastMileWalkMin + 3,
    pickupMin: 5,
    historicalAdjustmentMin: Math.round(historicalAdj * 0.5),
    contingencyBufferMin: 5,
  });

  // Route 2: Ride-hailing direct (Uber Go / Ola Mini)
  const cabFareBase = Math.round((55 + roadDistKm * 19.5 + baseDriveMin * 1.4) * surgeMultiplier);
  const olaFareEst = Math.round(cabFareBase * 0.94);
  const cabBreakdown = calculateBackwardDeparture({
    requiredArrivalHHMM: journey.requiredArrivalTime,
    travelDurationMin: baseDriveMin,
    trafficBufferMin: roadTrafficBuf,
    weatherBufferMin: totalWeatherBufRoad,
    waitAndInterchangeMin: 0,
    walkingMin: 2,
    pickupMin: disruption === 'heavy_rain' ? 11 : 6,
    historicalAdjustmentMin: historicalAdj,
    contingencyBufferMin: 5,
  });

  // Route 3: Public Transit (Metro / Local Train + Feeder Bus)
  const busKm = Math.round(roadDistKm * 0.22 * 10) / 10;
  const transitDuration = transitLiveMin ?? Math.round(roadDistKm * 2.5 + 10) + metroPenalty;
  const busFare = 15;
  const transitFare = busFare + metroFare;
  const transitBreakdown = calculateBackwardDeparture({
    requiredArrivalHHMM: journey.requiredArrivalTime,
    travelDurationMin: transitDuration,
    trafficBufferMin: 3,
    weatherBufferMin: totalWeatherBufRail + 3,
    waitAndInterchangeMin: 11 + (disruption === 'metro_delay' ? 7 : 0),
    walkingMin: 9,
    pickupMin: 0,
    historicalAdjustmentMin: Math.round(historicalAdj * 0.35),
    contingencyBufferMin: 6,
  });

  // Route 4: Personal Two-Wheeler
  const bikeMin = twoWheelerLiveMin ?? Math.round(baseDriveMin * 0.72);
  const bikeFuelFare = Math.round(roadDistKm * 2.8 + 15); // fuel + parking estimate
  const bikeBreakdown = calculateBackwardDeparture({
    requiredArrivalHHMM: journey.requiredArrivalTime,
    travelDurationMin: bikeMin,
    trafficBufferMin: Math.round(roadTrafficBuf * 0.55),
    weatherBufferMin: totalWeatherBufRoad + (disruption === 'heavy_rain' ? 12 : 0),
    waitAndInterchangeMin: 0,
    walkingMin: 3,
    pickupMin: 0,
    historicalAdjustmentMin: Math.round(historicalAdj * 0.6),
    contingencyBufferMin: 5,
  });

  // Route 5: Personal Car (Fuel + Toll + Parking)
  const carFuelTollFare = Math.round(roadDistKm * 9.5 + tollInr + 40);
  const carBreakdown = calculateBackwardDeparture({
    requiredArrivalHHMM: journey.requiredArrivalTime,
    travelDurationMin: baseDriveMin,
    trafficBufferMin: roadTrafficBuf,
    weatherBufferMin: totalWeatherBufRoad,
    waitAndInterchangeMin: 0,
    walkingMin: 4,
    pickupMin: 0,
    historicalAdjustmentMin: historicalAdj,
    contingencyBufferMin: 6,
  });

  const roadTrafficLabel: RouteOption['trafficCondition'] =
    disruption === 'traffic_surge' || roadTrafficBuf >= 20
      ? 'Severe'
      : peak || roadTrafficBuf >= 12
        ? 'Heavy'
        : roadTrafficBuf >= 7
          ? 'Moderate'
          : 'Light';

  const roadWeatherImpact: RouteOption['weatherImpact'] =
    totalWeatherBufRoad >= 15 ? 'High' : totalWeatherBufRoad >= 6 ? 'Moderate' : 'Low';
  const railWeatherImpact: RouteOption['weatherImpact'] =
    totalWeatherBufRail >= 8 ? 'Moderate' : 'Low';

  const cabHandoffs: ProviderHandoff[] = [
    {
      provider: 'Uber',
      category: 'Uber Go / Premier',
      estimatedFareInr: cabFareBase,
      estimatedPickupMin: cabBreakdown.pickupMin,
      bookingType: 'official_handoff',
      cancellationPolicy: 'Free within 2 min of driver match; standard cancellation fee applies thereafter (verify in Uber app).',
      url: links.uber,
    },
    {
      provider: 'Ola',
      category: 'Ola Mini / Prime',
      estimatedFareInr: olaFareEst,
      estimatedPickupMin: cabBreakdown.pickupMin + 1,
      bookingType: 'official_handoff',
      cancellationPolicy: 'Cancellation fee varies by city and elapsed driver wait time (verify in Ola app).',
      url: links.ola,
    },
  ];

  const multimodalHandoffs: ProviderHandoff[] = [
    {
      provider: 'Uber',
      category: 'First-mile Auto / Cab',
      estimatedFareInr: firstMileFare,
      estimatedPickupMin: 5,
      bookingType: 'official_handoff',
      cancellationPolicy: 'Confirm pickup window inside provider app before departing.',
      url: links.uber,
    },
    {
      provider: 'Rapido',
      category: 'Bike / Auto Feeder',
      estimatedFareInr: Math.max(25, Math.round(firstMileFare * 0.78)),
      estimatedPickupMin: 4,
      bookingType: 'official_handoff',
      cancellationPolicy: 'Low or zero fee if cancelled before captain arrives.',
      url: links.rapido,
    },
    {
      provider: 'Metro Ticket Portal',
      category: 'Single Journey QR Ticket',
      estimatedFareInr: metroFare,
      estimatedPickupMin: 0,
      bookingType: 'official_handoff',
      cancellationPolicy: 'QR tickets usually valid for same-day entry within validity window.',
      url: links.metro,
    },
  ];

  const allCandidates: RouteOption[] = [
    {
      id: 'route-multimodal',
      name: 'Auto / Uber + Metro + Walk',
      shortLabel: 'Metro + Auto',
      modeFamily: 'multimodal',
      modeSummary: 'Multi-modal (Auto + Metro + Walk)',
      distanceKm: roadDistKm,
      fareInr: multimodalFare,
      fareRangeLabel: `₹${Math.round(multimodalFare * 0.9)}–₹${Math.round(multimodalFare * 1.15)}`,
      surgeMultiplier: surgeMultiplier > 1.2 ? 1.15 : 1.0,
      reliabilityPct: disruption === 'metro_delay' ? 76 : 94,
      comfortLevel: 'Moderate',
      transfers: 2,
      trafficCondition: roadTrafficLabel === 'Severe' ? 'Moderate' : 'Light',
      weatherImpact: railWeatherImpact,
      dataSourceLabel: driveLiveMin ? 'Live Routes + Estimate' : 'Estimate',
      encodedPolyline: liveRoutes?.routes.transit.encodedPolyline || liveRoutes?.routes.drive.encodedPolyline || null,
      providerHandoffs: multimodalHandoffs,
      legs: [
        {
          mode: 'auto',
          label: 'Auto / Cab feeder',
          from: journey.origin.label,
          to: 'Nearest Metro Station',
          durationMin: firstMileMin,
          distanceKm: firstMileKm,
          fareInr: firstMileFare,
          stationOrPickupNote: '5 min estimated pickup',
          dataSource: 'estimate',
        },
        {
          mode: 'metro',
          label: 'Metro Rapid Line',
          from: 'Origin Metro Gate',
          to: 'Destination Interchange',
          durationMin: metroMin,
          distanceKm: metroKm,
          fareInr: metroFare,
          stationOrPickupNote: disruption === 'metro_delay' ? 'Signal delay reported (~19 min)' : 'Peak headway ~4–6 min',
          crowdLevel: peak ? 'High' : 'Moderate',
          dataSource: 'estimate',
        },
        {
          mode: 'walk',
          label: 'Final walk',
          from: 'Exit Gate B',
          to: journey.destination.label,
          durationMin: lastMileWalkMin,
          distanceKm: lastMileKm,
          fareInr: 0,
          stationOrPickupNote: 'Footpath access',
          dataSource: 'estimate',
        },
      ],
      breakdown: multimodalBreakdown,
      score: 0,
      isRecommended: false,
      recommendationReason: '',
    },
    {
      id: 'route-cab-direct',
      name: 'Direct Ride-Hailing (Uber / Ola)',
      shortLabel: 'Uber / Ola',
      modeFamily: 'uber_ola',
      modeSummary: 'Door-to-door Cab',
      distanceKm: roadDistKm,
      fareInr: cabFareBase,
      fareRangeLabel: `₹${olaFareEst}–₹${Math.round(cabFareBase * 1.12)}`,
      surgeMultiplier,
      reliabilityPct: disruption === 'traffic_surge' ? 68 : disruption === 'heavy_rain' ? 72 : 81,
      comfortLevel: 'High',
      transfers: 0,
      trafficCondition: roadTrafficLabel,
      weatherImpact: roadWeatherImpact,
      dataSourceLabel: driveLiveMin ? 'Live Routes + Estimate' : 'Estimate',
      encodedPolyline: liveRoutes?.routes.drive.encodedPolyline || null,
      providerHandoffs: cabHandoffs,
      legs: [
        {
          mode: 'uber',
          label: 'Uber Go / Ola Mini',
          from: journey.origin.label,
          to: journey.destination.label,
          durationMin: baseDriveMin,
          distanceKm: roadDistKm,
          fareInr: cabFareBase,
          stationOrPickupNote: surgeMultiplier > 1.1 ? `${surgeMultiplier.toFixed(2)}× surge estimate` : 'Standard demand estimate',
          dataSource: driveLiveMin ? 'live' : 'estimate',
        },
      ],
      breakdown: cabBreakdown,
      score: 0,
      isRecommended: false,
      recommendationReason: '',
    },
    {
      id: 'route-transit-budget',
      name: 'Feeder Bus + Metro / Local Rail',
      shortLabel: 'Bus + Metro',
      modeFamily: 'metro',
      modeSummary: 'Public Transit',
      distanceKm: roadDistKm,
      fareInr: transitFare,
      fareRangeLabel: `₹${Math.max(20, transitFare - 10)}–₹${transitFare + 10}`,
      surgeMultiplier: 1.0,
      reliabilityPct: disruption === 'metro_delay' ? 70 : 87,
      comfortLevel: 'Basic',
      transfers: 2,
      trafficCondition: 'Moderate',
      weatherImpact: railWeatherImpact,
      dataSourceLabel: transitLiveMin ? 'Live Routes + Estimate' : 'Estimate',
      encodedPolyline: liveRoutes?.routes.transit.encodedPolyline || null,
      providerHandoffs: [
        {
          provider: 'Metro Ticket Portal',
          category: 'Metro + Feeder Pass',
          estimatedFareInr: transitFare,
          estimatedPickupMin: 0,
          bookingType: 'official_handoff',
          cancellationPolicy: 'Non-refundable once tapped in; verify operator rules.',
          url: links.metro,
        },
        {
          provider: 'IRCTC',
          category: 'Suburban / Regional Rail (if applicable)',
          estimatedFareInr: transitFare,
          estimatedPickupMin: 0,
          bookingType: 'official_handoff',
          cancellationPolicy: 'Standard railway cancellation windows apply.',
          url: links.irctc,
        },
      ],
      legs: [
        {
          mode: 'bus',
          label: 'City Feeder Bus',
          from: journey.origin.label,
          to: 'Transit Hub',
          durationMin: Math.round(transitDuration * 0.28),
          distanceKm: busKm,
          fareInr: busFare,
          crowdLevel: peak ? 'High' : 'Moderate',
          dataSource: transitLiveMin ? 'live' : 'estimate',
        },
        {
          mode: 'metro',
          label: 'Metro / Local Train',
          from: 'Transit Hub',
          to: 'Destination Station',
          durationMin: Math.round(transitDuration * 0.72),
          distanceKm: Math.max(1.5, Math.round((roadDistKm - busKm) * 10) / 10),
          fareInr: metroFare,
          crowdLevel: peak ? 'High' : 'Moderate',
          dataSource: transitLiveMin ? 'live' : 'estimate',
        },
      ],
      breakdown: transitBreakdown,
      score: 0,
      isRecommended: false,
      recommendationReason: '',
    },
    {
      id: 'route-two-wheeler',
      name: 'Personal Two-Wheeler',
      shortLabel: 'Two-Wheeler',
      modeFamily: 'two_wheeler',
      modeSummary: 'Direct Bike / Scooter',
      distanceKm: roadDistKm,
      fareInr: bikeFuelFare,
      fareRangeLabel: `₹${Math.max(15, bikeFuelFare - 10)}–₹${bikeFuelFare + 15}`,
      surgeMultiplier: 1.0,
      reliabilityPct: disruption === 'heavy_rain' ? 58 : 85,
      comfortLevel: disruption === 'heavy_rain' ? 'Basic' : 'Moderate',
      transfers: 0,
      trafficCondition: roadTrafficLabel === 'Severe' ? 'Heavy' : roadTrafficLabel === 'Heavy' ? 'Moderate' : 'Light',
      weatherImpact: disruption === 'heavy_rain' || (weather?.maxPrecipProbPct ?? 0) >= 60 ? 'High' : 'Low',
      dataSourceLabel: twoWheelerLiveMin ? 'Live Routes + Estimate' : 'Estimate',
      encodedPolyline: liveRoutes?.routes.twoWheeler.encodedPolyline || liveRoutes?.routes.drive.encodedPolyline || null,
      providerHandoffs: [
        {
          provider: 'Google Maps',
          category: 'Turn-by-turn navigation',
          estimatedFareInr: bikeFuelFare,
          estimatedPickupMin: 0,
          bookingType: 'official_handoff',
          cancellationPolicy: 'No reservation required.',
          url: links.googleMapsDrive,
        },
      ],
      legs: [
        {
          mode: 'two_wheeler',
          label: 'Bike / Scooter ride',
          from: journey.origin.label,
          to: journey.destination.label,
          durationMin: bikeMin,
          distanceKm: roadDistKm,
          fareInr: bikeFuelFare,
          stationOrPickupNote: 'Includes estimated fuel + ₹15 parking',
          dataSource: twoWheelerLiveMin ? 'live' : 'estimate',
        },
      ],
      breakdown: bikeBreakdown,
      score: 0,
      isRecommended: false,
      recommendationReason: '',
    },
    {
      id: 'route-car',
      name: 'Personal Car',
      shortLabel: 'Personal Car',
      modeFamily: 'car',
      modeSummary: 'Self-drive (Fuel + Toll)',
      distanceKm: roadDistKm,
      fareInr: carFuelTollFare,
      fareRangeLabel: `₹${Math.round(carFuelTollFare * 0.9)}–₹${Math.round(carFuelTollFare * 1.15)}`,
      surgeMultiplier: 1.0,
      reliabilityPct: disruption === 'traffic_surge' ? 66 : 80,
      comfortLevel: 'High',
      transfers: 0,
      trafficCondition: roadTrafficLabel,
      weatherImpact: roadWeatherImpact,
      dataSourceLabel: driveLiveMin ? 'Live Routes + Estimate' : 'Estimate',
      encodedPolyline: liveRoutes?.routes.drive.encodedPolyline || null,
      providerHandoffs: [
        {
          provider: 'Google Maps',
          category: 'Live traffic navigation',
          estimatedFareInr: carFuelTollFare,
          estimatedPickupMin: 0,
          bookingType: 'official_handoff',
          cancellationPolicy: 'No reservation required.',
          url: links.googleMapsDrive,
        },
      ],
      legs: [
        {
          mode: 'car',
          label: 'Self-drive',
          from: journey.origin.label,
          to: journey.destination.label,
          durationMin: baseDriveMin,
          distanceKm: roadDistKm,
          fareInr: carFuelTollFare,
          stationOrPickupNote: tollInr > 0 ? `Includes est. ₹${tollInr} toll + ₹40 parking` : 'Includes est. fuel + ₹40 parking',
          dataSource: driveLiveMin ? 'live' : 'estimate',
        },
      ],
      breakdown: carBreakdown,
      score: 0,
      isRecommended: false,
      recommendationReason: '',
    },
  ];

  // Respect user's preferred modes while guaranteeing >= 3 options when available
  const allowedFamilies = new Set<TransportModeId>(journey.preferredModes);
  const filtered = allCandidates.filter((c) => {
    if (allowedFamilies.has('multimodal') && c.modeFamily === 'multimodal') return true;
    if (allowedFamilies.has(c.modeFamily)) return true;
    if (c.modeFamily === 'metro' && (allowedFamilies.has('bus') || allowedFamilies.has('local_train'))) return true;
    if (c.modeFamily === 'uber_ola' && allowedFamilies.has('auto')) return true;
    return false;
  });

  const workingSet = filtered.length >= 3 ? filtered : allCandidates;

  // Score options based on selected priority & max budget
  const scored = scoreRouteOptions(workingSet, journey.priority, journey.maxBudgetInr);

  // Pick top winner and write crisp grounded explanation
  const best = scored[0];
  const runnerUp = scored[1];
  const fareDiff = runnerUp ? runnerUp.fareInr - best.fareInr : 0;
  const durDiff = runnerUp ? runnerUp.breakdown.totalWindowMin - best.breakdown.totalWindowMin : 0;

  let reason = '';
  if (journey.priority === 'cheapest') {
    reason = `Lowest total cost at ₹${best.fareInr} with ${best.reliabilityPct}% reliability` +
      (fareDiff > 0 ? `, saving ₹${fareDiff} vs ${runnerUp.shortLabel}.` : '.');
  } else if (journey.priority === 'fastest') {
    reason = `Shortest door-to-door window (${best.breakdown.totalWindowMin} min) with departure at ${formatDisplayTime12h(best.breakdown.recommendedDepartureHHMM)}` +
      (durDiff > 0 ? `, ${durDiff} min faster than ${runnerUp.shortLabel}.` : '.');
  } else if (journey.priority === 'reliable') {
    reason = `Highest on-time reliability (${best.reliabilityPct}%) under ${best.weatherImpact.toLowerCase()} weather impact, keeping buffer predictable.`;
  } else if (journey.priority === 'comfortable') {
    reason = `Best ride comfort (${best.transfers === 0 ? 'zero transfers' : `${best.transfers} transfers`}) within your commute preferences.`;
  } else {
    reason = `Best balance of time (${best.breakdown.totalWindowMin} min), cost (₹${best.fareInr}), and on-time reliability (${best.reliabilityPct}%)` +
      (best.fareInr > journey.maxBudgetInr ? ' — note: exceeds target budget.' : ' inside your budget.');
  }

  return scored.map((opt, idx) => ({
    ...opt,
    isRecommended: idx === 0,
    recommendationReason: idx === 0 ? reason : `Alternative (${opt.modeSummary}) — ₹${opt.fareInr}, ${opt.breakdown.totalWindowMin} min total window.`,
  }));
}

export function scoreRouteOptions(
  options: RouteOption[],
  priority: CommutePriority,
  maxBudgetInr: number
): RouteOption[] {
  const scored = options.map((opt) => {
    const budgetPenalty = opt.fareInr > maxBudgetInr ? 24 : 0;
    const totalMin = opt.breakdown.totalWindowMin;
    let score = 0;

    switch (priority) {
      case 'cheapest':
        score = 120 - opt.fareInr * 0.22 + opt.reliabilityPct * 0.25 - totalMin * 0.2;
        break;
      case 'fastest':
        score = 130 - totalMin * 1.05 + opt.reliabilityPct * 0.3 - opt.fareInr * 0.03;
        break;
      case 'reliable':
        score = opt.reliabilityPct * 1.25 - opt.transfers * 5 - totalMin * 0.22 - (opt.weatherImpact === 'High' ? 14 : 0);
        break;
      case 'comfortable':
        score =
          (opt.comfortLevel === 'High' ? 40 : opt.comfortLevel === 'Moderate' ? 20 : 0) +
          opt.reliabilityPct * 0.35 -
          opt.transfers * 16 -
          totalMin * 0.25;
        break;
      default:
        score =
          opt.reliabilityPct * 0.65 -
          totalMin * 0.55 -
          opt.fareInr * 0.08 -
          opt.transfers * 3.5 +
          (opt.weatherImpact === 'Low' ? 6 : 0);
    }

    return {
      ...opt,
      score: Math.round((score - budgetPenalty) * 10) / 10,
    };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored;
}

export function buildScheduledNotifications(
  journey: JourneyRequest,
  route: RouteOption,
  weather: WeatherData | null,
  disruption: DisruptionType = 'none'
): CommuteNotification[] {
  const nowIso = new Date().toISOString();
  const weatherLine =
    disruption === 'heavy_rain'
      ? 'Heavy rain alert active. An extra 18-minute road buffer is included.'
      : weather && weather.recommendedDelayBufferMin > 0
        ? `${weather.condition} expected (${weather.maxPrecipProbPct}% rain chance). A +${weather.recommendedDelayBufferMin} min weather buffer is included.`
        : 'Weather conditions look clear along your route.';

  const bookingLine = route.providerHandoffs.some((h) => h.provider === 'Uber' || h.provider === 'Ola' || h.provider === 'Metro Ticket Portal')
    ? 'Your commute plan is ready. Review and confirm your ride/ticket handoff.'
    : 'No third-party booking required for this mode.';

  const list: CommuteNotification[] = [
    {
      id: `notif-3h-${journey.journeyDate}-${route.id}`,
      kind: 'advance_3h',
      title: `3-Hour Advance Plan: ${journey.destination.label}`,
      body: `You need to reach by ${formatDisplayTime12h(journey.requiredArrivalTime)}. Recommended departure: ${formatDisplayTime12h(route.breakdown.recommendedDepartureHHMM)}${route.breakdown.departsPreviousDay ? ' (previous day)' : ''}. Route: ${route.shortLabel}. Estimated window: ${route.breakdown.totalWindowMin} min. Estimated fare: ₹${route.fareInr}. ${weatherLine} ${bookingLine}`,
      scheduledForLabel: `${formatDisplayTime12h(route.breakdown.advanceNotificationHHMM)}${route.breakdown.advanceNotificationPreviousDay ? ' (prev day)' : ''}`,
      journeyDate: journey.journeyDate,
      destinationName: journey.destination.label,
      read: false,
      sentViaBrowser: false,
      createdAtIso: nowIso,
    },
    {
      id: `notif-30m-${journey.journeyDate}-${route.id}`,
      kind: 'departure_30m',
      title: `Departure Reminder: Leave in 30 minutes`,
      body: `Target departure at ${formatDisplayTime12h(route.breakdown.recommendedDepartureHHMM)} via ${route.shortLabel} to arrive on time by ${formatDisplayTime12h(journey.requiredArrivalTime)}. ${route.breakdown.pickupMin > 0 ? `Book pickup ~${route.breakdown.pickupMin + 4} min before leaving.` : 'Recheck live traffic before stepping out.'}`,
      scheduledForLabel: `${formatDisplayTime12h(route.breakdown.preDepartureReminderHHMM)}${route.breakdown.preDeparturePreviousDay ? ' (prev day)' : ''}`,
      journeyDate: journey.journeyDate,
      destinationName: journey.destination.label,
      read: false,
      sentViaBrowser: false,
      createdAtIso: nowIso,
    },
  ];

  if (disruption !== 'none') {
    const labelMap: Record<DisruptionType, string> = {
      none: '',
      heavy_rain: 'Urgent Alert: Heavy Rain Disruption',
      traffic_surge: 'Urgent Alert: Major Traffic Congestion',
      metro_delay: 'Urgent Alert: Metro Service Delay',
    };
    const detailMap: Record<DisruptionType, string> = {
      none: '',
      heavy_rain: `Heavy rainfall detected on corridor. Departure moved earlier to ${formatDisplayTime12h(route.breakdown.recommendedDepartureHHMM)} with +18 min rain buffer. Consider switching to Metro-heavy routing to avoid waterlogging.`,
      traffic_surge: `Unexpected congestion added +22 min to road routes. Departure recalculated to ${formatDisplayTime12h(route.breakdown.recommendedDepartureHHMM)}. Review rail alternatives before booking a cab.`,
      metro_delay: `Signal delay adding ~19 min to metro legs. Recalculated departure is ${formatDisplayTime12h(route.breakdown.recommendedDepartureHHMM)}. Compare two-wheeler or cab options if arrival is strict.`,
    };
    list.unshift({
      id: `notif-disrupt-${disruption}-${Date.now()}`,
      kind: 'disruption_urgent',
      title: labelMap[disruption],
      body: detailMap[disruption],
      scheduledForLabel: 'Immediate',
      journeyDate: journey.journeyDate,
      destinationName: journey.destination.label,
      read: false,
      sentViaBrowser: false,
      createdAtIso: nowIso,
    });
  }

  return list;
}

export function isDuplicateBooking(
  existing: BookingRecord[],
  journeyDate: string,
  originName: string,
  destinationName: string,
  provider: string
): boolean {
  return existing.some(
    (b) =>
      b.status !== 'user_cancelled' &&
      b.journeyDate === journeyDate &&
      b.originName === originName &&
      b.destinationName === destinationName &&
      b.provider === provider
  );
}
