export type ReminderMode = 'normal' | 'sleep' | 'hyper' | 'custom';
export type ConfidenceLevel = 'high' | 'medium' | 'low' | 'uncertain';
export type JourneyStatus = 'active' | 'completed' | 'stopped';

export interface NetworkRecord {
  id: string;
  name: string;
  shortName: string;
  operator: string;
  region: string;
  website?: string;
}

export interface LineRecord {
  id: string;
  networkId: string;
  code: string;
  name: string;
  colorName: string;
  colorHex: string;
  textColorHex: string;
  avgSpeedKmh: number;
  isExpress: boolean;
  notes?: string;
}

export interface StationRecord {
  id: string;
  name: string;
  aliases: string[];
  latitude: number | null;
  longitude: number | null;
  isUnderground: boolean;
  city: string;
}

export interface StationSummary extends StationRecord {
  lines: Array<{
    id: string;
    code: string;
    name: string;
    colorHex: string;
    textColorHex: string;
    networkId: string;
    networkShortName: string;
    isUnderground: boolean;
  }>;
}

export interface LineSequenceEntry {
  lineId: string;
  branchId: string;
  branchLabel: string;
  sequenceOrder: number;
  stationId: string;
  segmentMinutesToNext: number;
  segmentKmToNext: number;
  isLoop: boolean;
}

export interface InterchangeRecord {
  fromStationId: string;
  fromLineId: string;
  toStationId: string;
  toLineId: string;
  walkMinutes: number;
  transferType: 'same_station' | 'paid_concourse' | 'skywalk_paid_exit' | 'cross_network_walk';
  instructions: string;
}

export interface MetroDataset {
  version: string;
  lastVerified: string;
  notes: string;
  networks: NetworkRecord[];
  lines: LineRecord[];
  stations: StationRecord[];
  sequences: LineSequenceEntry[];
  interchanges: InterchangeRecord[];
}

export interface RouteStep {
  stepIndex: number;
  stationId: string;
  stationName: string;
  lineId: string;
  lineName: string;
  lineColorHex: string;
  lineTextColorHex: string;
  networkId: string;
  networkShortName: string;
  directionTerminus: string;
  isUnderground: boolean;
  latitude: number | null;
  longitude: number | null;
  minutesFromStart: number;
  isInterchangeFromPrevious: boolean;
  interchangeInstructions?: string;
  walkMinutes?: number;
}

export interface RouteLegSummary {
  lineId: string;
  lineName: string;
  lineColorHex: string;
  lineTextColorHex: string;
  networkShortName: string;
  directionLabel: string;
  fromStationId: string;
  fromStationName: string;
  toStationId: string;
  toStationName: string;
  stopCount: number;
  estimatedMinutes: number;
  interchangeAfter?: {
    atStationName: string;
    toStationName: string;
    toLineName: string;
    walkMinutes: number;
    transferType: string;
    instructions: string;
  };
}

export interface PlannedRoute {
  id: string;
  kind: 'recommended' | 'fewest_interchanges' | 'alternative';
  label: string;
  boardingStationId: string;
  boardingStationName: string;
  destinationStationId: string;
  destinationStationName: string;
  totalStops: number;
  totalMinutes: number;
  interchangeCount: number;
  networksInvolved: string[];
  linesInvolved: Array<{
    id: string;
    name: string;
    colorHex: string;
    textColorHex: string;
  }>;
  legs: RouteLegSummary[];
  steps: RouteStep[];
}

export interface UserPreferences {
  id: string;
  defaultMode: ReminderMode;
  customLeadStops: number;
  soundEnabled: boolean;
  soundTone: 'chime' | 'bell' | 'urgent';
  vibrationEnabled: boolean;
  repeatUnacknowledged: boolean;
  repeatIntervalSec: number;
  theme: 'dark' | 'light';
  gpsEnabled: boolean;
  motionSensorsEnabled: boolean;
  onboardingCompleted: boolean;
  updatedAt: string;
}

export interface SensorObservation {
  timestamp: string;
  kind: 'gps' | 'motion_stop' | 'motion_accel' | 'gyro_turn' | 'manual_confirm' | 'timer_advance';
  summary: string;
  confidenceDelta: number;
  latitude?: number;
  longitude?: number;
  accuracyMeters?: number;
  speedKmh?: number | null;
  headingDeg?: number | null;
  matchedStationId?: string;
}

export interface LiveLocationSnapshot {
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  speedKmh: number | null;
  headingDeg: number | null;
  nearestStationId: string | null;
  nearestStationName: string | null;
  nearestDistanceMeters: number | null;
  distanceToNextMeters: number | null;
  updatedAt: string;
}

export interface CrossedStationEvent {
  stationId: string;
  stationName: string;
  stepIndex: number;
  crossedAt: string;
  source: 'gps_geofence' | 'manual_confirm' | 'motion_cadence' | 'schedule_fallback';
  latitude?: number;
  longitude?: number;
  accuracyMeters?: number;
}

export interface JourneySession {
  id: string;
  boardingStationId: string;
  destinationStationId: string;
  reminderMode: ReminderMode;
  leadStops: number;
  route: PlannedRoute;
  currentStepIndex: number;
  lastConfirmedStepIndex: number;
  confidenceScore: number;
  confidenceLevel: ConfidenceLevel;
  trackingSource: string;
  observations: SensorObservation[];
  lastLocation: LiveLocationSnapshot | null;
  crossedStations: CrossedStationEvent[];
  status: JourneyStatus;
  startedAt: string;
  completedAt: string | null;
  updatedAt: string;
}

export interface NotificationHistoryEntry {
  id: string;
  sessionId: string;
  stationId: string;
  triggerType: 'approaching' | 'interchange' | 'destination_arrived';
  leadStops: number;
  title: string;
  body: string;
  sentAt: string;
  acknowledgedAt: string | null;
  dismissedAt: string | null;
}
