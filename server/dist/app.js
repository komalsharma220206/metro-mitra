import cors from 'cors';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { seedDatabase } from './db/seed.js';
import { JourneyService } from './services/journeyService.js';
import { PreferencesService } from './services/preferencesService.js';
import { PushService } from './services/pushService.js';
import { RoutingEngine, RoutingError } from './services/routingEngine.js';
import { StationService } from './services/stationService.js';
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export function ensureSeeded(db) {
    const row = db.prepare(`SELECT COUNT(*) AS cnt FROM stations`).get();
    if (row.cnt === 0) {
        seedDatabase(db);
    }
}
export function createApp(db) {
    ensureSeeded(db);
    const app = express();
    app.use(cors());
    app.use(express.json({ limit: '1mb' }));
    const stationService = new StationService(db);
    const routingEngine = new RoutingEngine(db);
    const preferencesService = new PreferencesService(db);
    const journeyService = new JourneyService(db);
    const pushService = new PushService(db);
    const dispatchPushIfAny = async (sessionId, notifications) => {
        for (const n of notifications) {
            await pushService.broadcastNotification({
                title: n.title,
                body: n.body,
                sessionId,
                notificationId: n.id,
                tag: `metro-${sessionId}-${n.triggerType}-${n.leadStops}`,
                requireInteraction: true,
            });
        }
    };
    app.get('/api/health', (_req, res) => {
        const counts = db.prepare(`SELECT COUNT(*) AS stations FROM stations`).get();
        res.json({ status: 'ok', stations: counts.stations, timestamp: new Date().toISOString() });
    });
    // Network & Station endpoints
    app.get('/api/network', (_req, res) => {
        res.json({
            networks: stationService.getNetworks(),
            lines: stationService.getLines(),
        });
    });
    app.get('/api/network/sequences', (req, res) => {
        const lineId = typeof req.query.lineId === 'string' ? req.query.lineId : undefined;
        res.json({ sequences: stationService.getLineSequences(lineId) });
    });
    app.get('/api/stations', (req, res) => {
        const q = typeof req.query.q === 'string' ? req.query.q : '';
        const lineId = typeof req.query.lineId === 'string' ? req.query.lineId : undefined;
        const limit = typeof req.query.limit === 'string' ? Math.min(300, Math.max(1, Number(req.query.limit) || 50)) : 300;
        const stations = q || lineId ? stationService.searchStations(q, lineId, limit) : stationService.listAllStations().slice(0, limit);
        res.json({ stations, total: stations.length });
    });
    app.get('/api/stations/:id', (req, res) => {
        const station = stationService.getStationById(String(req.params.id));
        if (!station) {
            res.status(404).json({ error: 'Station not found' });
            return;
        }
        res.json({ station });
    });
    // Route Planner
    app.post('/api/routes/plan', (req, res) => {
        try {
            const { boardingStationId, destinationStationId } = req.body ?? {};
            const routes = routingEngine.planRoutes(String(boardingStationId ?? ''), String(destinationStationId ?? ''));
            res.json({ routes });
        }
        catch (err) {
            if (err instanceof RoutingError) {
                res.status(err.statusCode).json({ error: err.message, code: err.code });
                return;
            }
            res.status(500).json({ error: 'Failed to plan route' });
        }
    });
    // User Preferences
    app.get('/api/preferences', (_req, res) => {
        res.json({ preferences: preferencesService.getPreferences() });
    });
    app.put('/api/preferences', (req, res) => {
        const preferences = preferencesService.updatePreferences(req.body ?? {});
        res.json({ preferences });
    });
    // Journey Sessions
    app.get('/api/journeys/active', (_req, res) => {
        const active = journeyService.getActiveJourney();
        res.json({ active });
    });
    app.get('/api/journeys/recent', (req, res) => {
        const limit = typeof req.query.limit === 'string' ? Math.min(25, Number(req.query.limit) || 8) : 8;
        res.json({ journeys: journeyService.getRecentJourneys(limit) });
    });
    app.post('/api/journeys', async (req, res) => {
        try {
            const { boardingStationId, destinationStationId, routeId, reminderMode, customLeadStops } = req.body ?? {};
            const routes = routingEngine.planRoutes(String(boardingStationId ?? ''), String(destinationStationId ?? ''));
            const chosenRoute = (routeId ? routes.find((r) => r.id === routeId) : undefined) ?? routes[0];
            const mode = reminderMode === 'sleep' || reminderMode === 'hyper' || reminderMode === 'custom' ? reminderMode : 'normal';
            const result = journeyService.startJourney({
                route: chosenRoute,
                reminderMode: mode,
                customLeadStops: typeof customLeadStops === 'number' ? customLeadStops : undefined,
            });
            await dispatchPushIfAny(result.session.id, result.triggeredNotifications);
            res.status(201).json(result);
        }
        catch (err) {
            if (err instanceof RoutingError) {
                res.status(err.statusCode).json({ error: err.message, code: err.code });
                return;
            }
            res.status(500).json({ error: 'Unable to start journey' });
        }
    });
    app.post('/api/journeys/:id/observations', async (req, res) => {
        try {
            const sessionId = String(req.params.id);
            const body = req.body ?? {};
            const kind = body.kind ?? 'timer_advance';
            const result = journeyService.recordObservation(sessionId, {
                kind,
                summary: String(body.summary ?? `Sensor observation (${kind})`),
                latitude: typeof body.latitude === 'number' ? body.latitude : undefined,
                longitude: typeof body.longitude === 'number' ? body.longitude : undefined,
                accuracyMeters: typeof body.accuracyMeters === 'number' ? body.accuracyMeters : undefined,
                speedKmh: typeof body.speedKmh === 'number' ? body.speedKmh : null,
                headingDeg: typeof body.headingDeg === 'number' ? body.headingDeg : null,
                advanceBySteps: typeof body.advanceBySteps === 'number' ? body.advanceBySteps : undefined,
                confirmedStepIndex: typeof body.confirmedStepIndex === 'number' ? body.confirmedStepIndex : undefined,
                confidenceDelta: typeof body.confidenceDelta === 'number' ? body.confidenceDelta : undefined,
            });
            await dispatchPushIfAny(sessionId, result.triggeredNotifications);
            res.json({
                ...result,
                notifications: journeyService.getNotificationsForSession(sessionId),
            });
        }
        catch (err) {
            res.status(404).json({ error: err.message });
        }
    });
    app.patch('/api/journeys/:id/reminder', async (req, res) => {
        try {
            const sessionId = String(req.params.id);
            const { reminderMode, customLeadStops } = req.body ?? {};
            const result = journeyService.updateReminderSettings(sessionId, reminderMode ?? 'normal', typeof customLeadStops === 'number' ? customLeadStops : undefined);
            await dispatchPushIfAny(sessionId, result.triggeredNotifications);
            res.json({
                ...result,
                notifications: journeyService.getNotificationsForSession(sessionId),
            });
        }
        catch (err) {
            res.status(404).json({ error: err.message });
        }
    });
    app.patch('/api/journeys/:id/destination', async (req, res) => {
        try {
            const sessionId = String(req.params.id);
            const existing = journeyService.getSession(sessionId);
            if (!existing) {
                res.status(404).json({ error: 'Journey not found' });
                return;
            }
            const currentStationId = existing.route.steps[existing.currentStepIndex]?.stationId ?? existing.boardingStationId;
            const { destinationStationId } = req.body ?? {};
            const routes = routingEngine.planRoutes(currentStationId, String(destinationStationId ?? ''));
            const result = journeyService.updateRouteDestination(sessionId, routes[0]);
            await dispatchPushIfAny(sessionId, result.triggeredNotifications);
            res.json({
                ...result,
                notifications: journeyService.getNotificationsForSession(sessionId),
            });
        }
        catch (err) {
            if (err instanceof RoutingError) {
                res.status(err.statusCode).json({ error: err.message, code: err.code });
                return;
            }
            res.status(400).json({ error: err.message });
        }
    });
    app.post('/api/journeys/:id/stop', (req, res) => {
        try {
            const markCompleted = Boolean(req.body?.completed);
            const session = journeyService.stopJourney(String(req.params.id), markCompleted);
            res.json({ session });
        }
        catch (err) {
            res.status(404).json({ error: err.message });
        }
    });
    app.post('/api/notifications/:id/acknowledge', (req, res) => {
        const notification = journeyService.acknowledgeNotification(String(req.params.id));
        if (!notification) {
            res.status(404).json({ error: 'Notification not found' });
            return;
        }
        res.json({ notification });
    });
    app.post('/api/notifications/:id/dismiss', (req, res) => {
        const notification = journeyService.dismissNotification(String(req.params.id));
        if (!notification) {
            res.status(404).json({ error: 'Notification not found' });
            return;
        }
        res.json({ notification });
    });
    // Web Push endpoints
    app.get('/api/push/vapid-public-key', (_req, res) => {
        res.json({ publicKey: pushService.getPublicKey() });
    });
    app.post('/api/push/subscribe', (req, res) => {
        const sub = req.body;
        if (!sub?.endpoint) {
            res.status(400).json({ error: 'Invalid PushSubscription payload' });
            return;
        }
        const saved = pushService.saveSubscription(sub);
        res.status(201).json(saved);
    });
    // Serve built frontend in production if present
    const clientDist = path.resolve(__dirname, '../../client/dist');
    if (fs.existsSync(clientDist)) {
        app.use(express.static(clientDist));
        app.get(/^(?!\/api).*/, (_req, res) => {
            res.sendFile(path.join(clientDist, 'index.html'));
        });
    }
    return app;
}
