import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import type {
  ConfidenceLevel,
  CrossedStationEvent,
  JourneySession,
  LiveLocationSnapshot,
  NotificationHistoryEntry,
  PlannedRoute,
  ReminderMode,
  SensorObservation,
} from '../types/metro.js';

export function resolveLeadStops(mode: ReminderMode, customLeadStops?: number): number {
  switch (mode) {
    case 'normal':
      return 1;
    case 'sleep':
      return 2;
    case 'hyper':
      return 3;
    case 'custom':
      return Math.max(1, Math.min(6, Math.round(customLeadStops ?? 1)));
  }
}

export function classifyConfidence(score: number): ConfidenceLevel {
  if (score >= 0.8) return 'high';
  if (score >= 0.55) return 'medium';
  if (score >= 0.35) return 'low';
  return 'uncertain';
}

export function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export class JourneyService {
  constructor(private readonly db: DatabaseSync) {}

  private mapSession(row: Record<string, unknown>): JourneySession {
    return {
      id: String(row.id),
      boardingStationId: String(row.boarding_station_id),
      destinationStationId: String(row.destination_station_id),
      reminderMode: row.reminder_mode as ReminderMode,
      leadStops: Number(row.lead_stops),
      route: JSON.parse(String(row.route_json)) as PlannedRoute,
      currentStepIndex: Number(row.current_step_index),
      lastConfirmedStepIndex: Number(row.last_confirmed_step_index),
      confidenceScore: Number(row.confidence_score),
      confidenceLevel: row.confidence_level as ConfidenceLevel,
      trackingSource: String(row.tracking_source),
      observations: JSON.parse(String(row.observations_json)) as SensorObservation[],
      lastLocation: row.last_location_json
        ? (JSON.parse(String(row.last_location_json)) as LiveLocationSnapshot)
        : null,
      crossedStations: row.crossed_stations_json
        ? (JSON.parse(String(row.crossed_stations_json)) as CrossedStationEvent[])
        : [],
      status: row.status as JourneySession['status'],
      startedAt: String(row.started_at),
      completedAt: row.completed_at ? String(row.completed_at) : null,
      updatedAt: String(row.updated_at),
    };
  }

  private mapNotification(row: Record<string, unknown>): NotificationHistoryEntry {
    return {
      id: String(row.id),
      sessionId: String(row.session_id),
      stationId: String(row.station_id),
      triggerType: row.trigger_type as NotificationHistoryEntry['triggerType'],
      leadStops: Number(row.lead_stops),
      title: String(row.title),
      body: String(row.body),
      sentAt: String(row.sent_at),
      acknowledgedAt: row.acknowledged_at ? String(row.acknowledged_at) : null,
      dismissedAt: row.dismissed_at ? String(row.dismissed_at) : null,
    };
  }

  startJourney(input: {
    route: PlannedRoute;
    reminderMode: ReminderMode;
    customLeadStops?: number;
  }): { session: JourneySession; triggeredNotifications: NotificationHistoryEntry[] } {
    // Stop any lingering active journey cleanly
    this.db
      .prepare(`UPDATE journey_sessions SET status = 'stopped', updated_at = CURRENT_TIMESTAMP WHERE status = 'active'`)
      .run();

    const id = crypto.randomUUID();
    const leadStops = resolveLeadStops(input.reminderMode, input.customLeadStops);
    const initialObservation: SensorObservation = {
      timestamp: new Date().toISOString(),
      kind: 'manual_confirm',
      summary: `Boarded at ${input.route.boardingStationName} (${input.route.legs[0]?.lineName ?? ''})`,
      confidenceDelta: 0,
      matchedStationId: input.route.boardingStationId,
    };

    const initialScore = 0.85;
    this.db
      .prepare(`
        INSERT INTO journey_sessions (
          id, boarding_station_id, destination_station_id, reminder_mode, lead_stops,
          route_json, current_step_index, last_confirmed_step_index,
          confidence_score, confidence_level, tracking_source, observations_json, status
        ) VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?, ?, 'manual_boarding', ?, 'active')
      `)
      .run(
        id,
        input.route.boardingStationId,
        input.route.destinationStationId,
        input.reminderMode,
        leadStops,
        JSON.stringify(input.route),
        initialScore,
        classifyConfidence(initialScore),
        JSON.stringify([initialObservation]),
      );

    const session = this.getSession(id)!;
    // Evaluate immediate alert in case total stops <= leadStops (e.g. 1-stop journey in Normal/Sleep/Hyper mode)
    const triggeredNotifications = this.evaluateReminders(session);
    return { session, triggeredNotifications };
  }

  getActiveJourney(): { session: JourneySession; notifications: NotificationHistoryEntry[] } | null {
    const row = this.db
      .prepare(`SELECT * FROM journey_sessions WHERE status = 'active' ORDER BY started_at DESC LIMIT 1`)
      .get() as Record<string, unknown> | undefined;
    if (!row) return null;
    const session = this.mapSession(row);
    return {
      session,
      notifications: this.getNotificationsForSession(session.id),
    };
  }

  getRecentJourneys(limit = 8): JourneySession[] {
    const rows = this.db
      .prepare(`SELECT * FROM journey_sessions ORDER BY started_at DESC LIMIT ?`)
      .all(limit) as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapSession(r));
  }

  getSession(id: string): JourneySession | null {
    const row = this.db
      .prepare(`SELECT * FROM journey_sessions WHERE id = ?`)
      .get(id) as Record<string, unknown> | undefined;
    return row ? this.mapSession(row) : null;
  }

  getNotificationsForSession(sessionId: string): NotificationHistoryEntry[] {
    const rows = this.db
      .prepare(`SELECT * FROM notification_history WHERE session_id = ? ORDER BY sent_at DESC`)
      .all(sessionId) as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapNotification(r));
  }

  private persistSessionState(session: JourneySession): JourneySession {
    this.db
      .prepare(`
        UPDATE journey_sessions SET
          boarding_station_id = ?,
          destination_station_id = ?,
          reminder_mode = ?,
          lead_stops = ?,
          route_json = ?,
          current_step_index = ?,
          last_confirmed_step_index = ?,
          confidence_score = ?,
          confidence_level = ?,
          tracking_source = ?,
          observations_json = ?,
          last_location_json = ?,
          crossed_stations_json = ?,
          status = ?,
          completed_at = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `)
      .run(
        session.boardingStationId,
        session.destinationStationId,
        session.reminderMode,
        session.leadStops,
        JSON.stringify(session.route),
        session.currentStepIndex,
        session.lastConfirmedStepIndex,
        session.confidenceScore,
        session.confidenceLevel,
        session.trackingSource,
        JSON.stringify(session.observations.slice(-40)),
        session.lastLocation ? JSON.stringify(session.lastLocation) : null,
        JSON.stringify(session.crossedStations),
        session.status,
        session.completedAt,
        session.id,
      );

    return this.getSession(session.id)!;
  }

  /**
   * Evaluates whether any destination or interchange alerts should fire at the current step.
   * Guarantees:
   *  1) Never fires alerts for stations already passed (stepIndex < currentStepIndex).
   *  2) Strictly deduplicates via UNIQUE constraint on (session_id, station_id, trigger_type, lead_stops).
   */
  evaluateReminders(session: JourneySession): NotificationHistoryEntry[] {
    if (session.status !== 'active') return [];

    const steps = session.route.steps;
    const lastIdx = steps.length - 1;
    const currIdx = session.currentStepIndex;
    const triggered: NotificationHistoryEntry[] = [];

    const insertNotification = (
      stationId: string,
      triggerType: NotificationHistoryEntry['triggerType'],
      leadStops: number,
      title: string,
      body: string,
    ) => {
      const id = crypto.randomUUID();
      const info = this.db
        .prepare(`
          INSERT OR IGNORE INTO notification_history (
            id, session_id, station_id, trigger_type, lead_stops, title, body
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
        `)
        .run(id, session.id, stationId, triggerType, leadStops, title, body);

      if (info.changes > 0) {
        const row = this.db
          .prepare(`SELECT * FROM notification_history WHERE id = ?`)
          .get(id) as Record<string, unknown>;
        triggered.push(this.mapNotification(row));
      }
    };

    // Count remaining ride stops (excluding same-station interchange transfer steps) to destination
    let rideStopsRemaining = 0;
    for (let i = currIdx + 1; i <= lastIdx; i++) {
      if (!steps[i].isInterchangeFromPrevious) {
        rideStopsRemaining++;
      }
    }

    const destStep = steps[lastIdx];
    const currStep = steps[currIdx];

    // Destination arrived
    if (currIdx >= lastIdx) {
      insertNotification(
        destStep.stationId,
        'destination_arrived',
        0,
        `Arrived at ${destStep.stationName}!`,
        `You have reached your destination (${destStep.lineName}). Please prepare to exit the train.`,
      );
      return triggered;
    }

    // Destination approaching within configured leadStops (and never for already passed stations)
    if (rideStopsRemaining <= session.leadStops && rideStopsRemaining >= 1) {
      const modeTag =
        session.reminderMode === 'sleep'
          ? 'WAKE UP (Sleep Mode)'
          : session.reminderMode === 'hyper'
            ? 'EARLY ALERT (Hyper Mode)'
            : 'Approaching Destination';

      const stopLabel = rideStopsRemaining === 1 ? '1 station away' : `${rideStopsRemaining} stations away`;
      insertNotification(
        destStep.stationId,
        'approaching',
        rideStopsRemaining,
        `${modeTag}: ${destStep.stationName} is ${stopLabel}`,
        `Currently near ${currStep.stationName}. Get ready to alight at ${destStep.stationName}.`,
      );
    }

    // Check upcoming interchange station (if next 1 stop before transfer)
    let nextInterchangeIdx = -1;
    for (let i = currIdx + 1; i < lastIdx; i++) {
      if (steps[i].isInterchangeFromPrevious) {
        // The station BEFORE steps[i] is the station where you get off to change trains
        nextInterchangeIdx = i - 1;
        break;
      }
    }

    if (nextInterchangeIdx >= currIdx && nextInterchangeIdx - currIdx <= 1) {
      const alightStep = steps[nextInterchangeIdx];
      const boardStep = steps[nextInterchangeIdx + 1];
      if (alightStep && boardStep && nextInterchangeIdx >= currIdx) {
        const stopsToTransfer = nextInterchangeIdx - currIdx;
        const whenText = stopsToTransfer === 0 ? 'at this station' : 'next station';
        insertNotification(
          alightStep.stationId,
          'interchange',
          stopsToTransfer,
          `Interchange ${whenText}: ${alightStep.stationName}`,
          boardStep.interchangeInstructions ??
            `Alight at ${alightStep.stationName} to transfer to ${boardStep.lineName}.`,
        );
      }
    }

    return triggered;
  }

  recordObservation(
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
      confidenceDelta?: number;
    },
  ): {
    session: JourneySession;
    triggeredNotifications: NotificationHistoryEntry[];
    newlyCrossed: CrossedStationEvent[];
  } {
    const session = this.getSession(sessionId);
    if (!session) throw new Error(`Session ${sessionId} not found`);
    if (session.status !== 'active') {
      return { session, triggeredNotifications: [], newlyCrossed: [] };
    }

    const steps = session.route.steps;
    const lastIdx = steps.length - 1;
    const prevIdx = session.currentStepIndex;
    let nextIdx = session.currentStepIndex;
    let nextConfirmed = session.lastConfirmedStepIndex;
    let nextScore = session.confidenceScore;
    let trackingSource = session.trackingSource;
    let matchedStationId: string | undefined;
    let crossingSource: CrossedStationEvent['source'] = 'schedule_fallback';

    if (obs.kind === 'manual_confirm' && obs.confirmedStepIndex !== undefined) {
      const clamped = Math.max(0, Math.min(lastIdx, obs.confirmedStepIndex));
      nextIdx = clamped;
      nextConfirmed = clamped;
      nextScore = 0.96;
      trackingSource = 'manual_confirmation';
      matchedStationId = steps[clamped].stationId;
      crossingSource = 'manual_confirm';
    } else if (obs.kind === 'gps' && obs.latitude != null && obs.longitude != null) {
      const acc = obs.accuracyMeters ?? 999;

      // Always compute nearest route station & distance to next station from live GPS coordinates
      let nearestIdx = prevIdx;
      let nearestDist = Infinity;
      for (let i = 0; i < steps.length; i++) {
        const st = steps[i];
        if (st.latitude == null || st.longitude == null) continue;
        const d = haversineMeters(obs.latitude, obs.longitude, st.latitude, st.longitude);
        if (d < nearestDist) {
          nearestDist = d;
          nearestIdx = i;
        }
      }

      // Only advance station progress when GPS accuracy <= 120m
      if (acc <= 120) {
        let bestMatchIdx = -1;
        let bestDist = Infinity;
        for (let i = session.currentStepIndex; i < steps.length; i++) {
          const st = steps[i];
          if (st.latitude == null || st.longitude == null) continue;
          const dist = haversineMeters(obs.latitude, obs.longitude, st.latitude, st.longitude);
          // Elevated stations match within 280m; underground stations require tighter surface portal lock (<140m)
          const threshold = st.isUnderground ? 140 : 280;
          if (dist <= threshold && dist < bestDist) {
            bestDist = dist;
            bestMatchIdx = i;
          }
        }
        if (bestMatchIdx >= 0) {
          nextIdx = bestMatchIdx;
          nextConfirmed = Math.max(nextConfirmed, bestMatchIdx);
          nextScore = Math.min(0.98, 0.85 + (1 - bestDist / 320) * 0.13);
          trackingSource = 'gps_locked';
          matchedStationId = steps[bestMatchIdx].stationId;
          crossingSource = 'gps_geofence';
        } else {
          nextScore = Math.max(0.25, nextScore + (obs.confidenceDelta ?? -0.05));
        }
      } else {
        // Poor GPS signal (common underground) — lower confidence rather than falsely jumping stations
        nextScore = Math.max(0.28, nextScore - 0.08);
      }

      const nextStation = steps[Math.min(lastIdx, nextIdx + 1)];
      const distToNext =
        nextStation?.latitude != null && nextStation?.longitude != null
          ? Math.round(haversineMeters(obs.latitude, obs.longitude, nextStation.latitude, nextStation.longitude))
          : null;

      session.lastLocation = {
        latitude: obs.latitude,
        longitude: obs.longitude,
        accuracyMeters: Math.round(acc),
        speedKmh: obs.speedKmh ?? null,
        headingDeg: obs.headingDeg ?? null,
        nearestStationId: steps[nearestIdx]?.stationId ?? null,
        nearestStationName: steps[nearestIdx]?.stationName ?? null,
        nearestDistanceMeters: Number.isFinite(nearestDist) ? Math.round(nearestDist) : null,
        distanceToNextMeters: distToNext,
        updatedAt: new Date().toISOString(),
      };
    } else {
      const delta = obs.advanceBySteps ?? 0;
      if (delta > 0) {
        nextIdx = Math.min(lastIdx, session.currentStepIndex + delta);
      }
      if (obs.kind === 'motion_stop') {
        nextScore = Math.min(0.84, Math.max(0.45, nextScore + 0.06));
        trackingSource = 'motion_cadence_fusion';
        crossingSource = 'motion_cadence';
      } else if (obs.kind === 'timer_advance') {
        // Schedule-only estimate without sensor/GPS confirm decays confidence gradually into uncertainty
        nextScore = Math.max(0.3, nextScore - 0.07);
        trackingSource = 'schedule_fallback';
        crossingSource = 'schedule_fallback';
      }
      if (obs.confidenceDelta !== undefined) {
        nextScore = Math.max(0.2, Math.min(0.98, nextScore + obs.confidenceDelta));
      }
    }

    // Record newly crossed stations whenever the passenger progresses past stops
    const newlyCrossed: CrossedStationEvent[] = [];
    if (nextIdx > prevIdx) {
      const alreadyCrossedSteps = new Set(session.crossedStations.map((c) => c.stepIndex));
      const nowIso = new Date().toISOString();
      for (let idx = prevIdx + 1; idx <= nextIdx; idx++) {
        if (alreadyCrossedSteps.has(idx)) continue;
        const step = steps[idx];
        const ev: CrossedStationEvent = {
          stationId: step.stationId,
          stationName: step.stationName,
          stepIndex: idx,
          crossedAt: nowIso,
          source: crossingSource,
          latitude: obs.latitude ?? step.latitude ?? undefined,
          longitude: obs.longitude ?? step.longitude ?? undefined,
          accuracyMeters: obs.accuracyMeters,
        };
        session.crossedStations.push(ev);
        newlyCrossed.push(ev);
      }
    }

    const entry: SensorObservation = {
      timestamp: new Date().toISOString(),
      kind: obs.kind,
      summary: obs.summary,
      confidenceDelta: Number((nextScore - session.confidenceScore).toFixed(2)),
      latitude: obs.latitude,
      longitude: obs.longitude,
      accuracyMeters: obs.accuracyMeters,
      speedKmh: obs.speedKmh ?? null,
      headingDeg: obs.headingDeg ?? null,
      matchedStationId,
    };

    session.currentStepIndex = nextIdx;
    session.lastConfirmedStepIndex = nextConfirmed;
    session.confidenceScore = Number(nextScore.toFixed(2));
    session.confidenceLevel = classifyConfidence(nextScore);
    session.trackingSource = trackingSource;
    session.observations.push(entry);

    if (nextIdx >= lastIdx) {
      session.status = 'completed';
      session.completedAt = new Date().toISOString();
    }

    const updated = this.persistSessionState(session);
    const triggeredNotifications =
      updated.status === 'completed'
        ? this.evaluateArrivalOnCompletion(updated)
        : this.evaluateReminders(updated);

    return { session: updated, triggeredNotifications, newlyCrossed };
  }

  private evaluateArrivalOnCompletion(session: JourneySession): NotificationHistoryEntry[] {
    const destStep = session.route.steps[session.route.steps.length - 1];
    const id = crypto.randomUUID();
    const info = this.db
      .prepare(`
        INSERT OR IGNORE INTO notification_history (
          id, session_id, station_id, trigger_type, lead_stops, title, body
        ) VALUES (?, ?, ?, 'destination_arrived', 0, ?, ?)
      `)
      .run(
        id,
        session.id,
        destStep.stationId,
        `Arrived at ${destStep.stationName}!`,
        `You have reached your destination (${destStep.lineName}). Please alight carefully.`,
      );
    if (info.changes > 0) {
      const row = this.db.prepare(`SELECT * FROM notification_history WHERE id = ?`).get(id) as Record<string, unknown>;
      return [this.mapNotification(row)];
    }
    return [];
  }

  updateReminderSettings(
    sessionId: string,
    reminderMode: ReminderMode,
    customLeadStops?: number,
  ): { session: JourneySession; triggeredNotifications: NotificationHistoryEntry[] } {
    const session = this.getSession(sessionId);
    if (!session) throw new Error(`Session ${sessionId} not found`);
    session.reminderMode = reminderMode;
    session.leadStops = resolveLeadStops(reminderMode, customLeadStops);
    const updated = this.persistSessionState(session);
    const triggeredNotifications = this.evaluateReminders(updated);
    return { session: updated, triggeredNotifications };
  }

  updateRouteDestination(
    sessionId: string,
    newRoute: PlannedRoute,
  ): { session: JourneySession; triggeredNotifications: NotificationHistoryEntry[] } {
    const session = this.getSession(sessionId);
    if (!session) throw new Error(`Session ${sessionId} not found`);

    const currentStationId = session.route.steps[session.currentStepIndex]?.stationId;
    const matchInNew = newRoute.steps.findIndex((s) => s.stationId === currentStationId);

    session.route = newRoute;
    session.boardingStationId = newRoute.boardingStationId;
    session.destinationStationId = newRoute.destinationStationId;
    session.currentStepIndex = matchInNew >= 0 ? matchInNew : 0;
    session.lastConfirmedStepIndex = session.currentStepIndex;
    session.observations.push({
      timestamp: new Date().toISOString(),
      kind: 'manual_confirm',
      summary: `Destination updated to ${newRoute.destinationStationName}`,
      confidenceDelta: 0,
    });

    const updated = this.persistSessionState(session);
    const triggeredNotifications = this.evaluateReminders(updated);
    return { session: updated, triggeredNotifications };
  }

  stopJourney(sessionId: string, markCompleted = false): JourneySession {
    const session = this.getSession(sessionId);
    if (!session) throw new Error(`Session ${sessionId} not found`);
    session.status = markCompleted ? 'completed' : 'stopped';
    session.completedAt = markCompleted ? new Date().toISOString() : null;
    return this.persistSessionState(session);
  }

  acknowledgeNotification(notificationId: string): NotificationHistoryEntry | null {
    this.db
      .prepare(`UPDATE notification_history SET acknowledged_at = CURRENT_TIMESTAMP WHERE id = ?`)
      .run(notificationId);
    const row = this.db
      .prepare(`SELECT * FROM notification_history WHERE id = ?`)
      .get(notificationId) as Record<string, unknown> | undefined;
    return row ? this.mapNotification(row) : null;
  }

  dismissNotification(notificationId: string): NotificationHistoryEntry | null {
    this.db
      .prepare(`UPDATE notification_history SET dismissed_at = CURRENT_TIMESTAMP WHERE id = ?`)
      .run(notificationId);
    const row = this.db
      .prepare(`SELECT * FROM notification_history WHERE id = ?`)
      .get(notificationId) as Record<string, unknown> | undefined;
    return row ? this.mapNotification(row) : null;
  }
}
