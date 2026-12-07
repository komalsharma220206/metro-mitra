import { useCallback, useEffect, useRef, useState } from 'react';
import { ActiveAlertModal } from './components/ActiveAlertModal';
import { ResponsiveShell } from './components/ResponsiveShell';
import { HomeScreen } from './screens/HomeScreen';
import { JourneyCompletedScreen } from './screens/JourneyCompletedScreen';
import { LiveJourneyScreen } from './screens/LiveJourneyScreen';
import { OnboardingScreen } from './screens/OnboardingScreen';
import { ReminderConfigScreen } from './screens/ReminderConfigScreen';
import { RouteSelectionScreen } from './screens/RouteSelectionScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { SplashScreen } from './screens/SplashScreen';
import { StationSearchScreen } from './screens/StationSearchScreen';
import {
  playAlertSound,
  showBrowserNotification,
  triggerAlertVibration,
} from './services/alertEngine';
import { apiClient, type NetworkMeta } from './services/apiClient';
import { HybridJourneyTracker, type LiveSensorTelemetry } from './services/trackingEngine';
import type {
  CrossedStationEvent,
  JourneySession,
  NotificationHistoryEntry,
  PlannedRoute,
  ReminderMode,
  StationSummary,
  UserPreferences,
} from './types/metro';

type ScreenName =
  | 'splash'
  | 'onboarding'
  | 'home'
  | 'search'
  | 'routes'
  | 'reminder'
  | 'live'
  | 'completed'
  | 'settings';

const DEFAULT_PREFS: UserPreferences = {
  id: 'default',
  defaultMode: 'normal',
  customLeadStops: 1,
  soundEnabled: true,
  soundTone: 'chime',
  vibrationEnabled: true,
  repeatUnacknowledged: true,
  repeatIntervalSec: 12,
  theme: 'dark',
  gpsEnabled: true,
  motionSensorsEnabled: true,
  onboardingCompleted: false,
  updatedAt: '',
};

export function App() {
  const [screen, setScreen] = useState<ScreenName>('splash');
  const [prevScreen, setPrevScreen] = useState<ScreenName>('home');
  const [stations, setStations] = useState<StationSummary[]>([]);
  const [networkMeta, setNetworkMeta] = useState<NetworkMeta>({ networks: [], lines: [] });
  const [preferences, setPreferences] = useState<UserPreferences>(DEFAULT_PREFS);
  const [recentJourneys, setRecentJourneys] = useState<JourneySession[]>([]);

  // Planner state
  const [searchTarget, setSearchTarget] = useState<'boarding' | 'destination'>('destination');
  const [boardingStation, setBoardingStation] = useState<StationSummary | null>(null);
  const [destinationStation, setDestinationStation] = useState<StationSummary | null>(null);
  const [selectedMode, setSelectedMode] = useState<ReminderMode>('normal');
  const [customLeadStops, setCustomLeadStops] = useState<number>(1);
  const [routes, setRoutes] = useState<PlannedRoute[]>([]);
  const [selectedRouteId, setSelectedRouteId] = useState<string>('');
  const [planningLoading, setPlanningLoading] = useState(false);
  const [planningError, setPlanningError] = useState<string | null>(null);
  const [startingJourney, setStartingJourney] = useState(false);
  const [detectingNearest, setDetectingNearest] = useState(false);

  // Live session & alert state
  const [activeSession, setActiveSession] = useState<JourneySession | null>(null);
  const [completedSession, setCompletedSession] = useState<JourneySession | null>(null);
  const [sessionNotifications, setSessionNotifications] = useState<NotificationHistoryEntry[]>([]);
  const [pendingAlert, setPendingAlert] = useState<NotificationHistoryEntry | null>(null);
  const [lastCrossed, setLastCrossed] = useState<CrossedStationEvent | null>(null);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [telemetry, setTelemetry] = useState<LiveSensorTelemetry>({
    gpsStatus: 'unavailable',
    lastAccuracyMeters: null,
    motionCadence: 'unavailable',
    gyroYawDeltaDeg: 0,
    lastAccelMagnitude: 0,
    liveCoords: null,
  });

  const trackerRef = useRef<HybridJourneyTracker | null>(null);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const seenNotificationIds = useRef<Set<string>>(new Set());

  // Sync light/dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (preferences.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [preferences.theme]);

  // Initial load
  useEffect(() => {
    let cancelled = false;
    async function boot() {
      try {
        const [net, stList, prefs, active, recent] = await Promise.all([
          apiClient.getNetwork(),
          apiClient.getStations(),
          apiClient.getPreferences(),
          apiClient.getActiveJourney(),
          apiClient.getRecentJourneys(),
        ]);
        if (cancelled) return;
        setNetworkMeta(net);
        setStations(stList);
        setPreferences(prefs);
        setSelectedMode(prefs.defaultMode);
        setCustomLeadStops(prefs.customLeadStops);
        setRecentJourneys(recent);

        if (active) {
          setActiveSession(active.session);
          setSessionNotifications(active.notifications);
          active.notifications.forEach((n) => seenNotificationIds.current.add(n.id));
        }
      } catch (err) {
        console.error('Bootstrap error:', err);
      }
    }
    boot();
    return () => {
      cancelled = true;
    };
  }, []);

  // Listen to Service Worker notification actions (Acknowledge / Dismiss)
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const handler = (event: MessageEvent) => {
      const msg = event.data;
      if (msg?.type === 'NOTIFICATION_ACTION' && msg.notificationId) {
        if (msg.action === 'ack') {
          apiClient.acknowledgeNotification(msg.notificationId).catch(() => undefined);
          setPendingAlert((curr) => (curr?.id === msg.notificationId ? null : curr));
        } else if (msg.action === 'dismiss') {
          apiClient.dismissNotification(msg.notificationId).catch(() => undefined);
          setPendingAlert((curr) => (curr?.id === msg.notificationId ? null : curr));
        }
      }
    };
    navigator.serviceWorker.addEventListener('message', handler);
    return () => navigator.serviceWorker.removeEventListener('message', handler);
  }, []);

  const triggerAlerts = useCallback(
    (entries: NotificationHistoryEntry[], mode: ReminderMode) => {
      for (const entry of entries) {
        if (seenNotificationIds.current.has(entry.id)) continue;
        seenNotificationIds.current.add(entry.id);
        setPendingAlert(entry);
        if (preferences.soundEnabled) playAlertSound(preferences.soundTone, mode);
        if (preferences.vibrationEnabled) triggerAlertVibration(mode);
        showBrowserNotification(entry);
      }
    },
    [preferences.soundEnabled, preferences.soundTone, preferences.vibrationEnabled],
  );

  // Repeat alert sound/vibration until acknowledged
  useEffect(() => {
    if (!pendingAlert || !preferences.repeatUnacknowledged || !activeSession) return;
    const id = window.setInterval(() => {
      if (preferences.soundEnabled) {
        playAlertSound(preferences.soundTone, activeSession.reminderMode);
      }
      if (preferences.vibrationEnabled) {
        triggerAlertVibration(activeSession.reminderMode);
      }
    }, Math.max(5, preferences.repeatIntervalSec) * 1000);

    return () => window.clearInterval(id);
  }, [
    pendingAlert,
    activeSession,
    preferences.repeatUnacknowledged,
    preferences.repeatIntervalSec,
    preferences.soundEnabled,
    preferences.soundTone,
    preferences.vibrationEnabled,
  ]);

  // Manage HybridJourneyTracker + Screen Wake Lock while an active session exists
  useEffect(() => {
    if (!activeSession || activeSession.status !== 'active') {
      trackerRef.current?.stop();
      trackerRef.current = null;
      wakeLockRef.current?.release().catch(() => undefined);
      wakeLockRef.current = null;
      setWakeLockActive(false);
      return;
    }

    const sessionId = activeSession.id;
    const mode = activeSession.reminderMode;

    // Request Screen Wake Lock for Sleep/Hyper mode when supported
    if (
      (mode === 'sleep' || mode === 'hyper') &&
      'wakeLock' in navigator &&
      !wakeLockRef.current
    ) {
      (navigator as unknown as { wakeLock: { request: (t: string) => Promise<{ release: () => Promise<void> }> } })
        .wakeLock.request('screen')
        .then((sentinel) => {
          wakeLockRef.current = sentinel;
          setWakeLockActive(true);
        })
        .catch(() => setWakeLockActive(false));
    }

    const tracker = new HybridJourneyTracker({
      gpsEnabled: preferences.gpsEnabled,
      motionEnabled: preferences.motionSensorsEnabled,
      expectedSegmentMinutes: 2.2,
      onTelemetryUpdate: setTelemetry,
      onObservation: async (obs) => {
        try {
          const res = await apiClient.sendObservation(sessionId, obs);
          setActiveSession(res.session);
          setSessionNotifications(res.notifications);
          if (res.newlyCrossed && res.newlyCrossed.length > 0) {
            setLastCrossed(res.newlyCrossed[res.newlyCrossed.length - 1]);
          }
          triggerAlerts(res.triggeredNotifications, res.session.reminderMode);
          if (res.session.status === 'completed') {
            setCompletedSession(res.session);
            setActiveSession(null);
            setScreen('completed');
            apiClient.getRecentJourneys().then(setRecentJourneys).catch(() => undefined);
          }
        } catch {
          // Ignore transient network errors; local UI remains responsive
        }
      },
    });
    tracker.start();
    trackerRef.current = tracker;

    return () => {
      tracker.stop();
      trackerRef.current = null;
    };
  }, [
    activeSession?.id,
    activeSession?.status,
    activeSession?.reminderMode,
    preferences.gpsEnabled,
    preferences.motionSensorsEnabled,
    triggerAlerts,
  ]);

  const handleSplashFinish = useCallback(() => {
    if (activeSession?.status === 'active') {
      setScreen('live');
    } else if (preferences.onboardingCompleted) {
      setScreen('home');
    } else {
      setScreen('onboarding');
    }
  }, [activeSession?.status, preferences.onboardingCompleted]);

  const handleOnboardingComplete = async () => {
    const updated = await apiClient
      .updatePreferences({ onboardingCompleted: true })
      .catch(() => ({ ...preferences, onboardingCompleted: true }));
    setPreferences(updated);
    setScreen('home');
  };

  const handleDetectNearest = () => {
    if (!('geolocation' in navigator) || stations.length === 0) return;
    setDetectingNearest(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        let best: StationSummary | null = null;
        let bestDist = Infinity;
        for (const s of stations) {
          if (s.latitude == null || s.longitude == null) continue;
          const dLat = s.latitude - pos.coords.latitude;
          const dLon = s.longitude - pos.coords.longitude;
          const dist = dLat * dLat + dLon * dLon;
          if (dist < bestDist) {
            bestDist = dist;
            best = s;
          }
        }
        if (best) setBoardingStation(best);
        setDetectingNearest(false);
      },
      () => setDetectingNearest(false),
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  const handleFindRoutes = async () => {
    if (!boardingStation || !destinationStation) return;
    setPlanningLoading(true);
    setPlanningError(null);
    setScreen('routes');
    try {
      const planned = await apiClient.planRoutes(boardingStation.id, destinationStation.id);
      setRoutes(planned);
      setSelectedRouteId(planned[0]?.id ?? '');
    } catch (err) {
      setPlanningError((err as Error).message);
      setRoutes([]);
    } finally {
      setPlanningLoading(false);
    }
  };

  const handleStartJourney = async () => {
    if (!boardingStation || !destinationStation) return;
    setStartingJourney(true);
    try {
      const res = await apiClient.startJourney({
        boardingStationId: boardingStation.id,
        destinationStationId: destinationStation.id,
        routeId: selectedRouteId,
        reminderMode: selectedMode,
        customLeadStops,
      });
      setActiveSession(res.session);
      setSessionNotifications(res.triggeredNotifications);
      triggerAlerts(res.triggeredNotifications, res.session.reminderMode);
      setScreen('live');
      apiClient.getRecentJourneys().then(setRecentJourneys).catch(() => undefined);
    } finally {
      setStartingJourney(false);
    }
  };

  const handleAdvanceStation = async () => {
    if (!activeSession) return;
    trackerRef.current?.markManualProgress();
    const res = await apiClient.sendObservation(activeSession.id, {
      kind: 'manual_confirm',
      confirmedStepIndex: Math.min(
        activeSession.route.steps.length - 1,
        activeSession.currentStepIndex + 1,
      ),
      summary: 'Passenger tapped Next Station Reached',
    });
    setActiveSession(res.session);
    setSessionNotifications(res.notifications);
    if (res.newlyCrossed && res.newlyCrossed.length > 0) {
      setLastCrossed(res.newlyCrossed[res.newlyCrossed.length - 1]);
    }
    triggerAlerts(res.triggeredNotifications, res.session.reminderMode);
    if (res.session.status === 'completed') {
      setCompletedSession(res.session);
      setActiveSession(null);
      setScreen('completed');
      apiClient.getRecentJourneys().then(setRecentJourneys).catch(() => undefined);
    }
  };

  const handleConfirmStation = async (stepIndex: number) => {
    if (!activeSession) return;
    trackerRef.current?.markManualProgress();
    const stName = activeSession.route.steps[stepIndex]?.stationName ?? 'Station';
    const res = await apiClient.sendObservation(activeSession.id, {
      kind: 'manual_confirm',
      confirmedStepIndex: stepIndex,
      summary: `Confirmed arrival at ${stName}`,
    });
    setActiveSession(res.session);
    setSessionNotifications(res.notifications);
    if (res.newlyCrossed && res.newlyCrossed.length > 0) {
      setLastCrossed(res.newlyCrossed[res.newlyCrossed.length - 1]);
    }
    triggerAlerts(res.triggeredNotifications, res.session.reminderMode);
    if (res.session.status === 'completed') {
      setCompletedSession(res.session);
      setActiveSession(null);
      setScreen('completed');
      apiClient.getRecentJourneys().then(setRecentJourneys).catch(() => undefined);
    }
  };

  const handleStopJourney = async (completed = false) => {
    if (!activeSession) return;
    const res = await apiClient.stopJourney(activeSession.id, completed);
    setPendingAlert(null);
    setActiveSession(null);
    apiClient.getRecentJourneys().then(setRecentJourneys).catch(() => undefined);
    if (completed) {
      setCompletedSession(res.session);
      setScreen('completed');
    } else {
      setScreen('home');
    }
  };

  const handleUpdatePreferences = async (patch: Partial<UserPreferences>) => {
    const updated = await apiClient.updatePreferences(patch);
    setPreferences(updated);
  };

  const selectedRoute = routes.find((r) => r.id === selectedRouteId) ?? routes[0];
  const shellTab: 'home' | 'search' | 'live' | 'settings' =
    screen === 'search'
      ? 'search'
      : screen === 'live'
        ? 'live'
        : screen === 'settings'
          ? 'settings'
          : 'home';

  const handleShellNavigate = (tab: 'home' | 'search' | 'live' | 'settings') => {
    if (tab === 'search') {
      setSearchTarget('destination');
      setScreen('search');
    } else if (tab === 'settings') {
      if (screen !== 'settings') setPrevScreen(screen);
      setScreen('settings');
    } else {
      setScreen(tab);
    }
  };

  return (
    <main className="min-h-dvh">
      {screen === 'splash' && <SplashScreen onFinish={handleSplashFinish} />}

      {screen === 'onboarding' && <OnboardingScreen onComplete={handleOnboardingComplete} />}

      {screen !== 'splash' && screen !== 'onboarding' && (
        <ResponsiveShell
          activeTab={shellTab}
          hasActiveJourney={Boolean(activeSession && activeSession.status === 'active')}
          theme={preferences.theme}
          onNavigate={handleShellNavigate}
          onToggleTheme={() =>
            handleUpdatePreferences({ theme: preferences.theme === 'dark' ? 'light' : 'dark' })
          }
        >
          {screen === 'home' && (
            <HomeScreen
              boardingStation={boardingStation}
              destinationStation={destinationStation}
              selectedMode={selectedMode}
              activeSession={activeSession}
              recentJourneys={recentJourneys}
              stationCount={stations.length}
              detectingNearest={detectingNearest}
              onDetectNearest={handleDetectNearest}
              onSwapStations={() => {
                setBoardingStation(destinationStation);
                setDestinationStation(boardingStation);
              }}
              onOpenSearch={(target) => {
                setSearchTarget(target);
                setScreen('search');
              }}
              onSelectMode={setSelectedMode}
              onFindRoutes={handleFindRoutes}
              onReplayJourney={(j) => {
                const b = stations.find((s) => s.id === j.boardingStationId) ?? null;
                const d = stations.find((s) => s.id === j.destinationStationId) ?? null;
                setBoardingStation(b);
                setDestinationStation(d);
                setSelectedMode(j.reminderMode);
              }}
              onResumeActive={() => setScreen('live')}
              onOpenSettings={() => {
                setPrevScreen('home');
                setScreen('settings');
              }}
            />
          )}

          {screen === 'search' && (
            <StationSearchScreen
              title={
                searchTarget === 'boarding'
                  ? 'Select Boarding Station'
                  : 'Select Destination Station'
              }
              stations={stations}
              lines={networkMeta.lines}
              onSelect={(station) => {
                if (searchTarget === 'boarding') {
                  setBoardingStation(station);
                } else {
                  setDestinationStation(station);
                }
                setScreen('home');
              }}
              onBack={() => setScreen('home')}
            />
          )}

          {screen === 'routes' && (
            <RouteSelectionScreen
              routes={routes}
              selectedRouteId={selectedRouteId}
              loading={planningLoading}
              error={planningError}
              onSelectRoute={(r) => setSelectedRouteId(r.id)}
              onContinue={() => setScreen('reminder')}
              onBack={() => setScreen('home')}
            />
          )}

          {screen === 'reminder' && selectedRoute && (
            <ReminderConfigScreen
              route={selectedRoute}
              mode={selectedMode}
              customLeadStops={customLeadStops}
              preferences={preferences}
              starting={startingJourney}
              onSelectMode={setSelectedMode}
              onChangeCustomLeadStops={setCustomLeadStops}
              onStartJourney={handleStartJourney}
              onBack={() => setScreen('routes')}
            />
          )}

          {screen === 'live' && activeSession && (
            <LiveJourneyScreen
              session={activeSession}
              notifications={sessionNotifications}
              telemetry={telemetry}
              lastCrossed={lastCrossed}
              wakeLockActive={wakeLockActive}
              allStations={stations}
              onAdvanceStation={handleAdvanceStation}
              onConfirmStation={handleConfirmStation}
              onChangeMode={async (m, custom) => {
                const res = await apiClient.updateReminder(activeSession.id, m, custom);
                setActiveSession(res.session);
                setSessionNotifications(res.notifications);
                triggerAlerts(res.triggeredNotifications, res.session.reminderMode);
              }}
              onChangeDestination={async (destId) => {
                const res = await apiClient.updateDestination(activeSession.id, destId);
                setActiveSession(res.session);
                setSessionNotifications(res.notifications);
                triggerAlerts(res.triggeredNotifications, res.session.reminderMode);
              }}
              onStopJourney={handleStopJourney}
              onOpenSettings={() => {
                setPrevScreen('live');
                setScreen('settings');
              }}
            />
          )}

          {screen === 'completed' && completedSession && (
            <JourneyCompletedScreen
              session={completedSession}
              notifications={sessionNotifications}
              onStartAnother={() => {
                setCompletedSession(null);
                setScreen('home');
              }}
            />
          )}

          {screen === 'settings' && (
            <SettingsScreen
              preferences={preferences}
              onUpdate={handleUpdatePreferences}
              onBack={() => setScreen(prevScreen)}
            />
          )}
        </ResponsiveShell>
      )}

      {pendingAlert && (
        <ActiveAlertModal
          notification={pendingAlert}
          mode={activeSession?.reminderMode ?? selectedMode}
          onAcknowledge={(id) => {
            apiClient.acknowledgeNotification(id).catch(() => undefined);
            setPendingAlert(null);
          }}
          onDismiss={(id) => {
            apiClient.dismissNotification(id).catch(() => undefined);
            setPendingAlert(null);
          }}
        />
      )}
    </main>
  );
}

export default App;
