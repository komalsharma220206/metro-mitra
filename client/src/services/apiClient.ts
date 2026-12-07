import type {
  CrossedStationEvent,
  JourneySession,
  NotificationHistoryEntry,
  PlannedRoute,
  ReminderMode,
  SensorObservation,
  StationSummary,
  UserPreferences,
} from '../types/metro';

const CACHE_STATIONS_KEY = 'metro_reminder_stations_v1';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export interface NetworkMeta {
  networks: Array<{ id: string; name: string; shortName: string; operator: string; region: string }>;
  lines: Array<{
    id: string;
    networkId: string;
    code: string;
    name: string;
    colorName: string;
    colorHex: string;
    textColorHex: string;
    isExpress: boolean;
    notes?: string;
  }>;
}

export const apiClient = {
  async getNetwork(): Promise<NetworkMeta> {
    return requestJson<NetworkMeta>('/api/network');
  },

  async getStations(q = '', lineId?: string): Promise<StationSummary[]> {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (lineId) params.set('lineId', lineId);
    const qs = params.toString();
    try {
      const data = await requestJson<{ stations: StationSummary[] }>(`/api/stations${qs ? `?${qs}` : ''}`);
      if (!q && !lineId && data.stations.length > 0) {
        localStorage.setItem(CACHE_STATIONS_KEY, JSON.stringify(data.stations));
      }
      return data.stations;
    } catch (err) {
      if (!q && !lineId) {
        const cached = localStorage.getItem(CACHE_STATIONS_KEY);
        if (cached) return JSON.parse(cached) as StationSummary[];
      }
      throw err;
    }
  },

  async planRoutes(boardingStationId: string, destinationStationId: string): Promise<PlannedRoute[]> {
    const data = await requestJson<{ routes: PlannedRoute[] }>('/api/routes/plan', {
      method: 'POST',
      body: JSON.stringify({ boardingStationId, destinationStationId }),
    });
    return data.routes;
  },

  async getPreferences(): Promise<UserPreferences> {
    const data = await requestJson<{ preferences: UserPreferences }>('/api/preferences');
    return data.preferences;
  },

  async updatePreferences(patch: Partial<UserPreferences>): Promise<UserPreferences> {
    const data = await requestJson<{ preferences: UserPreferences }>('/api/preferences', {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
    return data.preferences;
  },

  async getActiveJourney(): Promise<{ session: JourneySession; notifications: NotificationHistoryEntry[] } | null> {
    const data = await requestJson<{
      active: { session: JourneySession; notifications: NotificationHistoryEntry[] } | null;
    }>('/api/journeys/active');
    return data.active;
  },

  async getRecentJourneys(): Promise<JourneySession[]> {
    const data = await requestJson<{ journeys: JourneySession[] }>('/api/journeys/recent');
    return data.journeys;
  },

  async startJourney(payload: {
    boardingStationId: string;
    destinationStationId: string;
    routeId?: string;
    reminderMode: ReminderMode;
    customLeadStops?: number;
  }): Promise<{ session: JourneySession; triggeredNotifications: NotificationHistoryEntry[] }> {
    return requestJson('/api/journeys', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async sendObservation(
    sessionId: string,
    obs: {
      kind: SensorObservation['kind'];
      summary: string;
      latitude?: number;
      longitude?: number;
      accuracyMeters?: number;
      speedKmh?: number | null;
      headingDeg?: number | null;
      advanceBySteps?: number;
      confirmedStepIndex?: number;
    },
  ): Promise<{
    session: JourneySession;
    triggeredNotifications: NotificationHistoryEntry[];
    notifications: NotificationHistoryEntry[];
    newlyCrossed: CrossedStationEvent[];
  }> {
    return requestJson(`/api/journeys/${sessionId}/observations`, {
      method: 'POST',
      body: JSON.stringify(obs),
    });
  },

  async updateReminder(
    sessionId: string,
    reminderMode: ReminderMode,
    customLeadStops?: number,
  ): Promise<{
    session: JourneySession;
    triggeredNotifications: NotificationHistoryEntry[];
    notifications: NotificationHistoryEntry[];
  }> {
    return requestJson(`/api/journeys/${sessionId}/reminder`, {
      method: 'PATCH',
      body: JSON.stringify({ reminderMode, customLeadStops }),
    });
  },

  async updateDestination(
    sessionId: string,
    destinationStationId: string,
  ): Promise<{
    session: JourneySession;
    triggeredNotifications: NotificationHistoryEntry[];
    notifications: NotificationHistoryEntry[];
  }> {
    return requestJson(`/api/journeys/${sessionId}/destination`, {
      method: 'PATCH',
      body: JSON.stringify({ destinationStationId }),
    });
  },

  async stopJourney(sessionId: string, completed = false): Promise<{ session: JourneySession }> {
    return requestJson(`/api/journeys/${sessionId}/stop`, {
      method: 'POST',
      body: JSON.stringify({ completed }),
    });
  },

  async acknowledgeNotification(notificationId: string): Promise<void> {
    await requestJson(`/api/notifications/${notificationId}/acknowledge`, { method: 'POST', body: '{}' });
  },

  async dismissNotification(notificationId: string): Promise<void> {
    await requestJson(`/api/notifications/${notificationId}/dismiss`, { method: 'POST', body: '{}' });
  },

  async registerPushSubscription(sub: PushSubscription): Promise<void> {
    await requestJson('/api/push/subscribe', {
      method: 'POST',
      body: JSON.stringify(sub.toJSON()),
    });
  },

  async getVapidPublicKey(): Promise<string> {
    const data = await requestJson<{ publicKey: string }>('/api/push/vapid-public-key');
    return data.publicKey;
  },
};
