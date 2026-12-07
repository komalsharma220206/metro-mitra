import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { createDatabase } from '../db/database.js';
import { seedDatabase } from '../db/seed.js';
import { JourneyService } from '../services/journeyService.js';
import { RoutingEngine, RoutingError } from '../services/routingEngine.js';
import { StationService } from '../services/stationService.js';

describe('Metro Reminder — Delhi NCR Engine & API', () => {
  let db: ReturnType<typeof createDatabase>;
  let stationService: StationService;
  let routing: RoutingEngine;
  let journeys: JourneyService;

  beforeEach(() => {
    db = createDatabase(':memory:');
    seedDatabase(db);
    stationService = new StationService(db);
    routing = new RoutingEngine(db);
    journeys = new JourneyService(db);
  });

  afterEach(() => {
    db.close();
  });

  it('searches stations by canonical name, former alias, and line filter', () => {
    const cp = stationService.searchStations('Connaught Place');
    expect(cp[0]?.id).toBe('rajiv-chowk');
    expect(cp[0]?.lines.map((l) => l.id).sort()).toEqual(['blue', 'yellow']);

    const huda = stationService.searchStations('HUDA City Centre');
    expect(huda[0]?.id).toBe('millennium-city-centre-gurugram');

    const pitampura = stationService.searchStations('Pitampura');
    expect(pitampura.some((s) => s.id === 'madhuban-chowk')).toBe(true);

    const redOnly = stationService.searchStations('Kashmere Gate', 'red');
    expect(redOnly.length).toBe(1);
    expect(redOnly[0].id).toBe('kashmere-gate');
  });

  it('calculates forward and reverse single-line journeys with exact station order', () => {
    const forward = routing.planRoutes('samaypur-badli', 'rajiv-chowk')[0];
    expect(forward.interchangeCount).toBe(0);
    expect(forward.steps[0].stationId).toBe('samaypur-badli');
    expect(forward.steps[forward.steps.length - 1].stationId).toBe('rajiv-chowk');
    expect(forward.steps[0].directionTerminus).toBe('Millennium City Centre Gurugram');

    const reverse = routing.planRoutes('rajiv-chowk', 'samaypur-badli')[0];
    expect(reverse.interchangeCount).toBe(0);
    expect(reverse.steps[0].directionTerminus).toBe('Samaypur Badli');
    expect(reverse.steps.length).toBe(forward.steps.length);
  });

  it('handles branch lines (Blue Vaishali branch & Green Kirti Nagar branch)', () => {
    const vaishaliTrip = routing.planRoutes('rajiv-chowk', 'vaishali')[0];
    const ids = vaishaliTrip.steps.map((s) => s.stationId);
    expect(ids).toContain('yamuna-bank');
    expect(ids).toContain('anand-vihar');
    expect(ids[ids.length - 1]).toBe('vaishali');
    expect(vaishaliTrip.interchangeCount).toBe(0);

    const bahadurgarhTrip = routing.planRoutes('kirti-nagar', 'mundka')[0];
    const gIds = bahadurgarhTrip.steps.map((s) => s.stationId);
    expect(gIds).toContain('satguru-ram-singh-marg');
    expect(gIds).toContain('ashok-park-main');
    expect(gIds).toContain('punjabi-bagh-west');
    expect(gIds[gIds.length - 1]).toBe('mundka');
  });

  it('respects unidirectional Cyber City loop on Rapid Metro Gurugram', () => {
    // Cyber City -> Belvedere Towers must loop forward through Moulsari Ave -> Phase 3 -> Sikanderpur -> Phase 2 -> Belvedere
    const loopTrip = routing.planRoutes('cyber-city', 'belvedere-towers')[0];
    const ids = loopTrip.steps.map((s) => s.stationId);
    expect(ids).toEqual([
      'cyber-city',
      'moulsari-avenue',
      'phase-3',
      'sikanderpur',
      'phase-2',
      'belvedere-towers',
    ]);
  });

  it('plans multi-network journeys across DMRC Blue <-> NMRC Aqua and DMRC Yellow <-> Rapid Metro', () => {
    const aquaRoute = routing.planRoutes('rajiv-chowk', 'pari-chowk')[0];
    expect(aquaRoute.networksInvolved).toContain('Delhi Metro');
    expect(aquaRoute.networksInvolved).toContain('Noida Metro');
    expect(aquaRoute.steps.some((s) => s.stationId === 'noida-sector-52')).toBe(true);
    expect(aquaRoute.steps.some((s) => s.stationId === 'noida-sector-51' && s.isInterchangeFromPrevious)).toBe(true);

    const rapidRoute = routing.planRoutes('hauz-khas', 'cyber-city')[0];
    expect(rapidRoute.networksInvolved).toContain('Delhi Metro');
    expect(rapidRoute.networksInvolved).toContain('Rapid Metro');
    expect(rapidRoute.steps.some((s) => s.stationId === 'sikanderpur' && s.isInterchangeFromPrevious)).toBe(true);
  });

  it('returns multiple alternative routes when multiple interchange hubs exist', () => {
    const routes = routing.planRoutes('kashmere-gate', 'botanical-garden');
    expect(routes.length).toBeGreaterThanOrEqual(2);
  });

  it('rejects same-station and unknown-station routes cleanly', () => {
    expect(() => routing.planRoutes('rajiv-chowk', 'rajiv-chowk')).toThrowError(RoutingError);
    expect(() => routing.planRoutes('does-not-exist', 'rajiv-chowk')).toThrowError(RoutingError);
  });

  it('triggers Normal (1-stop), Sleep (2-stop), and Hyper (3-stop) alerts at exact distances without duplicates', () => {
    // Route: Chandni Chowk -> Chawri Bazar -> New Delhi -> Rajiv Chowk -> Patel Chowk -> Central Secretariat (5 stops)
    const route = routing.planRoutes('chandni-chowk', 'central-secretariat')[0];
    expect(route.steps.length).toBe(6);

    // NORMAL MODE (1 station before: at Patel Chowk, index 4)
    const normal = journeys.startJourney({ route, reminderMode: 'normal' });
    expect(normal.triggeredNotifications).toHaveLength(0);
    const step3 = journeys.recordObservation(normal.session.id, {
      kind: 'manual_confirm',
      confirmedStepIndex: 3,
      summary: 'At Rajiv Chowk',
    });
    expect(step3.triggeredNotifications).toHaveLength(0);
    const step4 = journeys.recordObservation(normal.session.id, {
      kind: 'manual_confirm',
      confirmedStepIndex: 4,
      summary: 'At Patel Chowk',
    });
    expect(step4.triggeredNotifications).toHaveLength(1);
    expect(step4.triggeredNotifications[0].leadStops).toBe(1);

    // Duplicate GPS ping at Patel Chowk MUST NOT produce duplicate notification
    const dup = journeys.recordObservation(normal.session.id, {
      kind: 'manual_confirm',
      confirmedStepIndex: 4,
      summary: 'Duplicate confirm at Patel Chowk',
    });
    expect(dup.triggeredNotifications).toHaveLength(0);

    // SLEEP MODE (2 stations before: at Rajiv Chowk, index 3)
    const sleep = journeys.startJourney({ route, reminderMode: 'sleep' });
    const sleepAt3 = journeys.recordObservation(sleep.session.id, {
      kind: 'manual_confirm',
      confirmedStepIndex: 3,
      summary: 'At Rajiv Chowk',
    });
    expect(sleepAt3.triggeredNotifications).toHaveLength(1);
    expect(sleepAt3.triggeredNotifications[0].title).toContain('Sleep Mode');
    expect(sleepAt3.triggeredNotifications[0].leadStops).toBe(2);

    // HYPER MODE (3 stations before: at New Delhi, index 2)
    const hyper = journeys.startJourney({ route, reminderMode: 'hyper' });
    const hyperAt2 = journeys.recordObservation(hyper.session.id, {
      kind: 'manual_confirm',
      confirmedStepIndex: 2,
      summary: 'At New Delhi',
    });
    expect(hyperAt2.triggeredNotifications).toHaveLength(1);
    expect(hyperAt2.triggeredNotifications[0].title).toContain('Hyper Mode');
    expect(hyperAt2.triggeredNotifications[0].leadStops).toBe(3);
  });

  it('degrades tracking confidence on poor GPS / schedule-only drift and completes journey cleanly', () => {
    const route = routing.planRoutes('chandni-chowk', 'rajiv-chowk')[0]; // 3 stops
    const started = journeys.startJourney({ route, reminderMode: 'normal' });

    // Poor accuracy underground GPS reading must NOT advance station or claim high confidence
    const poorGps = journeys.recordObservation(started.session.id, {
      kind: 'gps',
      latitude: 28.6328,
      longitude: 77.2197,
      accuracyMeters: 250,
      summary: 'Weak underground GPS',
    });
    expect(poorGps.session.currentStepIndex).toBe(0);
    expect(poorGps.session.confidenceScore).toBeLessThan(0.85);

    // Advance via schedule fallback -> confidence lowers
    const timer1 = journeys.recordObservation(started.session.id, {
      kind: 'timer_advance',
      advanceBySteps: 2,
      summary: 'Schedule elapsed 2 stops',
    });
    expect(timer1.session.currentStepIndex).toBe(2);
    expect(timer1.triggeredNotifications.some((n) => n.triggerType === 'approaching')).toBe(true);

    // Arrive at Rajiv Chowk -> journey marks completed
    const arrived = journeys.recordObservation(started.session.id, {
      kind: 'manual_confirm',
      confirmedStepIndex: 3,
      summary: 'Reached Rajiv Chowk',
    });
    expect(arrived.session.status).toBe('completed');
    expect(arrived.triggeredNotifications.some((n) => n.triggerType === 'destination_arrived')).toBe(true);
  });

  it('tracks live GPS coordinates and logs station crossings when entering station geofences', () => {
    const route = routing.planRoutes('dilshad-garden', 'shahdara')[0]; // Elevated Red Line: Dilshad Garden -> Jhilmil -> Mansarovar Park -> Shahdara
    const started = journeys.startJourney({ route, reminderMode: 'normal' });
    const jhilmil = route.steps[1];
    expect(jhilmil.latitude).not.toBeNull();
    expect(jhilmil.longitude).not.toBeNull();

    const cross1 = journeys.recordObservation(started.session.id, {
      kind: 'gps',
      latitude: jhilmil.latitude!,
      longitude: jhilmil.longitude!,
      accuracyMeters: 25,
      speedKmh: 42,
      summary: 'GPS lock at Jhilmil',
    });

    expect(cross1.session.currentStepIndex).toBe(1);
    expect(cross1.newlyCrossed).toHaveLength(1);
    expect(cross1.newlyCrossed[0].stationId).toBe('jhilmil');
    expect(cross1.newlyCrossed[0].source).toBe('gps_geofence');
    expect(cross1.session.lastLocation?.speedKmh).toBe(42);
    expect(cross1.session.lastLocation?.distanceToNextMeters).toBeGreaterThan(0);
  });

  it('exposes working HTTP API endpoints including acknowledgement and error handling', async () => {
    const app = createApp(db);

    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.body.stations).toBeGreaterThan(250);

    const sameErr = await request(app)
      .post('/api/routes/plan')
      .send({ boardingStationId: 'rajiv-chowk', destinationStationId: 'rajiv-chowk' });
    expect(sameErr.status).toBe(400);
    expect(sameErr.body.code).toBe('SAME_STATION');

    const startRes = await request(app)
      .post('/api/journeys')
      .send({
        boardingStationId: 'chandni-chowk',
        destinationStationId: 'new-delhi',
        reminderMode: 'sleep',
      });
    expect(startRes.status).toBe(201);
    expect(startRes.body.triggeredNotifications.length).toBe(1);

    const notifId = startRes.body.triggeredNotifications[0].id;
    const ackRes = await request(app).post(`/api/notifications/${notifId}/acknowledge`).send({});
    expect(ackRes.status).toBe(200);
    expect(ackRes.body.notification.acknowledgedAt).toBeTruthy();
  });
});
