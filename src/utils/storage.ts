import type {
  BookingRecord,
  CommuteNotification,
  HistoryRecord,
  JourneyRequest,
  SavedLocation,
  UserPreferences,
} from '../types/commute';
import {
  DEFAULT_PREFERENCES,
  SEED_HISTORY,
  SEED_JOURNEY,
  SEED_LOCATIONS,
  SEED_SAVED_JOURNEYS,
} from './seedData';

const STORAGE_KEY = 'pathwise_commute_state_v1';

export interface PersistedState {
  activeJourney: JourneyRequest;
  savedJourneys: JourneyRequest[];
  savedLocations: SavedLocation[];
  selectedRouteId: string;
  bookings: BookingRecord[];
  notifications: CommuteNotification[];
  history: HistoryRecord[];
  preferences: UserPreferences;
}

export function getDefaultState(): PersistedState {
  return {
    activeJourney: SEED_JOURNEY,
    savedJourneys: SEED_SAVED_JOURNEYS,
    savedLocations: SEED_LOCATIONS,
    selectedRouteId: 'route-multimodal',
    bookings: [],
    notifications: [],
    history: SEED_HISTORY,
    preferences: DEFAULT_PREFERENCES,
  };
}

export function loadPersistedState(): PersistedState {
  if (typeof window === 'undefined') return getDefaultState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultState();
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    const defaults = getDefaultState();
    return {
      activeJourney: parsed.activeJourney ?? defaults.activeJourney,
      savedJourneys: Array.isArray(parsed.savedJourneys) && parsed.savedJourneys.length > 0
        ? parsed.savedJourneys
        : defaults.savedJourneys,
      savedLocations: Array.isArray(parsed.savedLocations) && parsed.savedLocations.length > 0
        ? parsed.savedLocations
        : defaults.savedLocations,
      selectedRouteId: typeof parsed.selectedRouteId === 'string'
        ? parsed.selectedRouteId
        : defaults.selectedRouteId,
      bookings: Array.isArray(parsed.bookings) ? parsed.bookings : [],
      notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
      history: Array.isArray(parsed.history) ? parsed.history : defaults.history,
      preferences: parsed.preferences
        ? {
            ...defaults.preferences,
            ...parsed.preferences,
            notifications: {
              ...defaults.preferences.notifications,
              ...(parsed.preferences.notifications ?? {}),
            },
          }
        : defaults.preferences,
    };
  } catch {
    return getDefaultState();
  }
}

export function savePersistedState(state: PersistedState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function clearPersistedState(): PersistedState {
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(STORAGE_KEY);
  }
  return getDefaultState();
}
