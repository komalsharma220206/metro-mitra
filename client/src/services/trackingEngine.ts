export interface LiveSensorTelemetry {
  gpsStatus: 'locked' | 'weak_underground' | 'unavailable' | 'disabled';
  lastAccuracyMeters: number | null;
  motionCadence: 'cruising' | 'decelerating_dwell' | 'stationary' | 'unavailable';
  gyroYawDeltaDeg: number;
  lastAccelMagnitude: number;
  liveCoords: {
    latitude: number;
    longitude: number;
    accuracyMeters: number;
    speedKmh: number | null;
    headingDeg: number | null;
    updatedAt: string;
  } | null;
}

export type ObservationCallback = (obs: {
  kind: 'gps' | 'motion_stop' | 'gyro_turn' | 'timer_advance';
  summary: string;
  latitude?: number;
  longitude?: number;
  accuracyMeters?: number;
  speedKmh?: number | null;
  headingDeg?: number | null;
  advanceBySteps?: number;
}) => void;

export class HybridJourneyTracker {
  private geoWatchId: number | null = null;
  private timerId: number | null = null;
  private motionHandler: ((e: DeviceMotionEvent) => void) | null = null;
  private orientHandler: ((e: DeviceOrientationEvent) => void) | null = null;
  private lastAlpha: number | null = null;
  private lastStationChangeMs = Date.now();
  private lastStopPulseMs = 0;
  private lastGpsSentMs = 0;
  private accelSamples: number[] = [];

  public telemetry: LiveSensorTelemetry = {
    gpsStatus: 'unavailable',
    lastAccuracyMeters: null,
    motionCadence: 'unavailable',
    gyroYawDeltaDeg: 0,
    lastAccelMagnitude: 0,
    liveCoords: null,
  };

  constructor(
    private readonly options: {
      gpsEnabled: boolean;
      motionEnabled: boolean;
      expectedSegmentMinutes: number;
      onObservation: ObservationCallback;
      onTelemetryUpdate: (t: LiveSensorTelemetry) => void;
    },
  ) {}

  start(): void {
    this.lastStationChangeMs = Date.now();

    if (this.options.gpsEnabled && typeof navigator !== 'undefined' && 'geolocation' in navigator) {
      this.geoWatchId = navigator.geolocation.watchPosition(
        (pos) => {
          const acc = Math.round(pos.coords.accuracy);
          const speedKmh =
            pos.coords.speed != null && !Number.isNaN(pos.coords.speed)
              ? Number((pos.coords.speed * 3.6).toFixed(1))
              : null;
          const headingDeg =
            pos.coords.heading != null && !Number.isNaN(pos.coords.heading)
              ? Math.round(pos.coords.heading)
              : null;

          this.telemetry.lastAccuracyMeters = acc;
          this.telemetry.gpsStatus = acc <= 120 ? 'locked' : 'weak_underground';
          this.telemetry.liveCoords = {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracyMeters: acc,
            speedKmh,
            headingDeg,
            updatedAt: new Date().toISOString(),
          };
          this.options.onTelemetryUpdate({ ...this.telemetry });

          const now = Date.now();
          if (now - this.lastGpsSentMs >= 3000) {
            this.lastGpsSentMs = now;
            this.options.onObservation({
              kind: 'gps',
              summary:
                acc <= 120
                  ? `Live GPS fix (±${acc}m${speedKmh != null ? `, ${speedKmh} km/h` : ''})`
                  : `Weak GPS signal (±${acc}m — likely underground/tunnel)`,
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
              accuracyMeters: acc,
              speedKmh,
              headingDeg,
            });
          }
        },
        () => {
          this.telemetry.gpsStatus = 'unavailable';
          this.options.onTelemetryUpdate({ ...this.telemetry });
        },
        { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 },
      );
    } else {
      this.telemetry.gpsStatus = this.options.gpsEnabled ? 'unavailable' : 'disabled';
    }

    if (this.options.motionEnabled && typeof window !== 'undefined') {
      if ('DeviceMotionEvent' in window) {
        this.motionHandler = (ev: DeviceMotionEvent) => {
          const acc = ev.acceleration ?? ev.accelerationIncludingGravity;
          if (!acc) return;
          const mag = Math.sqrt((acc.x ?? 0) ** 2 + (acc.y ?? 0) ** 2 + (acc.z ?? 0) ** 2);
          this.telemetry.lastAccelMagnitude = Number(mag.toFixed(2));
          this.accelSamples.push(mag);
          if (this.accelSamples.length > 20) this.accelSamples.shift();

          if (this.accelSamples.length >= 10) {
            const mean = this.accelSamples.reduce((a, b) => a + b, 0) / this.accelSamples.length;
            const variance =
              this.accelSamples.reduce((s, v) => s + (v - mean) ** 2, 0) / this.accelSamples.length;

            if (variance > 1.8) {
              this.telemetry.motionCadence = 'cruising';
            } else if (variance > 0.25) {
              this.telemetry.motionCadence = 'decelerating_dwell';
              const now = Date.now();
              if (now - this.lastStopPulseMs > 75000 && now - this.lastStationChangeMs > 75000) {
                this.lastStopPulseMs = now;
                this.lastStationChangeMs = now;
                this.options.onObservation({
                  kind: 'motion_stop',
                  summary: 'Accelerometer detected deceleration / station dwell cadence',
                  advanceBySteps: 1,
                });
              }
            } else {
              this.telemetry.motionCadence = 'stationary';
            }
            this.options.onTelemetryUpdate({ ...this.telemetry });
          }
        };
        window.addEventListener('devicemotion', this.motionHandler);
      }

      if ('DeviceOrientationEvent' in window) {
        this.orientHandler = (ev: DeviceOrientationEvent) => {
          if (ev.alpha == null) return;
          if (this.lastAlpha != null) {
            const diff = Math.abs(ev.alpha - this.lastAlpha);
            const wrapped = diff > 180 ? 360 - diff : diff;
            this.telemetry.gyroYawDeltaDeg = Number(wrapped.toFixed(1));
          }
          this.lastAlpha = ev.alpha;
        };
        window.addEventListener('deviceorientation', this.orientHandler);
      }
    }

    const intervalMs = Math.max(45000, this.options.expectedSegmentMinutes * 60 * 1000);
    this.timerId = window.setInterval(() => {
      const elapsed = Date.now() - this.lastStationChangeMs;
      if (elapsed >= intervalMs * 0.92) {
        this.lastStationChangeMs = Date.now();
        this.options.onObservation({
          kind: 'timer_advance',
          summary: `Estimated station advance (~${this.options.expectedSegmentMinutes} min schedule cadence)`,
          advanceBySteps: 1,
        });
      }
    }, 15000);
  }

  markManualProgress(): void {
    this.lastStationChangeMs = Date.now();
  }

  stop(): void {
    if (this.geoWatchId != null && typeof navigator !== 'undefined' && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(this.geoWatchId);
      this.geoWatchId = null;
    }
    if (this.motionHandler && typeof window !== 'undefined') {
      window.removeEventListener('devicemotion', this.motionHandler);
      this.motionHandler = null;
    }
    if (this.orientHandler && typeof window !== 'undefined') {
      window.removeEventListener('deviceorientation', this.orientHandler);
      this.orientHandler = null;
    }
    if (this.timerId != null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
  }
}
