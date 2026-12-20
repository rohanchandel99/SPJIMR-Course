import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBackwardDeparture,
  computeHistoricalAdjustmentMin,
  formatMinutesToHHMM,
  generateRouteOptions,
  isDuplicateBooking,
} from './commuteMath';
import { SEED_HISTORY, SEED_JOURNEY } from './seedData';
import type { BookingRecord } from '../types/commute';

test('backward departure calculator subtracts travel, wait, walk, pickup, and all buffers accurately', () => {
  const result = calculateBackwardDeparture({
    requiredArrivalHHMM: '09:00',
    travelDurationMin: 45,
    trafficBufferMin: 10,
    weatherBufferMin: 10,
    waitAndInterchangeMin: 7,
    walkingMin: 8,
    pickupMin: 5,
    historicalAdjustmentMin: 0,
    contingencyBufferMin: 5,
  });

  // Total window = 45 + 7 + 8 + 5 + (10 + 10 + 0 + 5) = 90 min
  assert.equal(result.totalWindowMin, 90);
  assert.equal(result.totalBufferMin, 25);
  assert.equal(result.recommendedDepartureHHMM, '07:30');
  assert.equal(result.advanceNotificationHHMM, '04:30');
  assert.equal(result.preDepartureReminderHHMM, '07:00');
  assert.equal(result.departsPreviousDay, false);
});

test('midnight wrap-around marks previous day correctly for early arrivals', () => {
  const result = calculateBackwardDeparture({
    requiredArrivalHHMM: '01:00',
    travelDurationMin: 60,
    trafficBufferMin: 15,
    weatherBufferMin: 0,
    waitAndInterchangeMin: 0,
    walkingMin: 5,
    pickupMin: 10,
    historicalAdjustmentMin: 0,
    contingencyBufferMin: 0,
  });

  assert.equal(result.recommendedDepartureHHMM, '23:30');
  assert.equal(result.departsPreviousDay, true);
  assert.equal(result.advanceNotificationHHMM, '20:30');
  assert.equal(result.advanceNotificationPreviousDay, true);
});

test('formatMinutesToHHMM handles negative offsets and multi-hour values', () => {
  assert.deepEqual(formatMinutesToHHMM(-30), { hhmm: '23:30', dayOffset: -1 });
  assert.deepEqual(formatMinutesToHHMM(540), { hhmm: '09:00', dayOffset: 0 });
});

test('historical adjustment computes positive learned weekday delay buffer', () => {
  const monAdj = computeHistoricalAdjustmentMin(
    SEED_HISTORY,
    'indiranagar home__manyata tech park',
    'Mon'
  );
  assert.ok(monAdj >= 5, `expected positive Monday learned buffer, got ${monAdj}`);
});

test('generateRouteOptions returns at least 3 options and shifts departure earlier during heavy rain disruption', () => {
  const clearOptions = generateRouteOptions(SEED_JOURNEY, null, null, SEED_HISTORY, 'none');
  const rainOptions = generateRouteOptions(SEED_JOURNEY, null, null, SEED_HISTORY, 'heavy_rain');

  assert.ok(clearOptions.length >= 3);
  assert.equal(clearOptions.filter((o) => o.isRecommended).length, 1);

  const cabClear = clearOptions.find((o) => o.id === 'route-cab-direct')!;
  const cabRain = rainOptions.find((o) => o.id === 'route-cab-direct')!;
  assert.ok(
    cabRain.breakdown.totalWindowMin > cabClear.breakdown.totalWindowMin,
    'Heavy rain should increase total commute window'
  );
  assert.ok(cabRain.fareInr > cabClear.fareInr, 'Heavy rain should raise estimated cab surge fare');
});

test('isDuplicateBooking blocks duplicate active handoff for same corridor/date/provider', () => {
  const existing: BookingRecord[] = [
    {
      id: 'b-1',
      journeyId: 'j-1',
      routeId: 'route-cab-direct',
      routeName: 'Direct Ride-Hailing',
      provider: 'Uber',
      category: 'Uber Go',
      originName: 'Indiranagar Home',
      destinationName: 'Manyata Tech Park',
      journeyDate: '2026-12-20',
      departureTime: '07:45',
      arrivalTime: '09:00',
      estimatedFareInr: 320,
      estimatedPickupMin: 6,
      status: 'handoff_ready',
      referenceCode: 'PW-1001',
      cancellationPolicy: 'Free within 2 min',
      handoffUrl: 'https://m.uber.com',
      createdAtIso: new Date().toISOString(),
      note: '',
    },
  ];

  assert.equal(
    isDuplicateBooking(existing, '2026-12-20', 'Indiranagar Home', 'Manyata Tech Park', 'Uber'),
    true
  );
  assert.equal(
    isDuplicateBooking(existing, '2026-12-20', 'Indiranagar Home', 'Manyata Tech Park', 'Ola'),
    false
  );
});
