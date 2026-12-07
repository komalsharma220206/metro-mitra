-- Metro Reminder (Delhi NCR) Relational Schema
-- Compatible with SQLite (node:sqlite) and designed to mirror PostgreSQL DDL.

CREATE TABLE IF NOT EXISTS networks (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  short_name TEXT NOT NULL,
  operator TEXT NOT NULL,
  region TEXT NOT NULL,
  website TEXT
);

CREATE TABLE IF NOT EXISTS lines (
  id TEXT PRIMARY KEY,
  network_id TEXT NOT NULL REFERENCES networks(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  color_name TEXT NOT NULL,
  color_hex TEXT NOT NULL,
  text_color_hex TEXT NOT NULL DEFAULT '#FFFFFF',
  avg_speed_kmh REAL NOT NULL DEFAULT 32.0,
  is_express INTEGER NOT NULL DEFAULT 0,
  notes TEXT
);

CREATE TABLE IF NOT EXISTS stations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  normalized_name TEXT NOT NULL,
  aliases_json TEXT NOT NULL DEFAULT '[]',
  latitude REAL,
  longitude REAL,
  is_underground INTEGER NOT NULL DEFAULT 0,
  city TEXT NOT NULL DEFAULT 'Delhi'
);

CREATE TABLE IF NOT EXISTS station_lines (
  station_id TEXT NOT NULL REFERENCES stations(id) ON DELETE CASCADE,
  line_id TEXT NOT NULL REFERENCES lines(id) ON DELETE CASCADE,
  station_code TEXT,
  is_underground INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (station_id, line_id)
);

CREATE TABLE IF NOT EXISTS line_sequences (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  line_id TEXT NOT NULL REFERENCES lines(id) ON DELETE CASCADE,
  branch_id TEXT NOT NULL DEFAULT 'main',
  branch_label TEXT NOT NULL DEFAULT 'Main Line',
  sequence_order INTEGER NOT NULL,
  station_id TEXT NOT NULL REFERENCES stations(id) ON DELETE CASCADE,
  segment_minutes_to_next REAL NOT NULL DEFAULT 2.2,
  segment_km_to_next REAL NOT NULL DEFAULT 1.15,
  is_loop INTEGER NOT NULL DEFAULT 0,
  UNIQUE (line_id, branch_id, sequence_order)
);

CREATE INDEX IF NOT EXISTS idx_line_sequences_station ON line_sequences(station_id);
CREATE INDEX IF NOT EXISTS idx_line_sequences_line_branch ON line_sequences(line_id, branch_id, sequence_order);

CREATE TABLE IF NOT EXISTS interchanges (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_station_id TEXT NOT NULL REFERENCES stations(id) ON DELETE CASCADE,
  from_line_id TEXT NOT NULL REFERENCES lines(id) ON DELETE CASCADE,
  to_station_id TEXT NOT NULL REFERENCES stations(id) ON DELETE CASCADE,
  to_line_id TEXT NOT NULL REFERENCES lines(id) ON DELETE CASCADE,
  walk_minutes REAL NOT NULL DEFAULT 4.0,
  transfer_type TEXT NOT NULL DEFAULT 'paid_concourse',
  instructions TEXT NOT NULL,
  UNIQUE (from_station_id, from_line_id, to_station_id, to_line_id)
);

CREATE TABLE IF NOT EXISTS user_preferences (
  id TEXT PRIMARY KEY DEFAULT 'default',
  default_mode TEXT NOT NULL DEFAULT 'normal',
  custom_lead_stops INTEGER NOT NULL DEFAULT 1,
  sound_enabled INTEGER NOT NULL DEFAULT 1,
  sound_tone TEXT NOT NULL DEFAULT 'chime',
  vibration_enabled INTEGER NOT NULL DEFAULT 1,
  repeat_unacknowledged INTEGER NOT NULL DEFAULT 1,
  repeat_interval_sec INTEGER NOT NULL DEFAULT 12,
  theme TEXT NOT NULL DEFAULT 'dark',
  gps_enabled INTEGER NOT NULL DEFAULT 1,
  motion_sensors_enabled INTEGER NOT NULL DEFAULT 1,
  onboarding_completed INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS journey_sessions (
  id TEXT PRIMARY KEY,
  boarding_station_id TEXT NOT NULL REFERENCES stations(id),
  destination_station_id TEXT NOT NULL REFERENCES stations(id),
  reminder_mode TEXT NOT NULL,
  lead_stops INTEGER NOT NULL,
  route_json TEXT NOT NULL,
  current_step_index INTEGER NOT NULL DEFAULT 0,
  last_confirmed_step_index INTEGER NOT NULL DEFAULT 0,
  confidence_score REAL NOT NULL DEFAULT 0.7,
  confidence_level TEXT NOT NULL DEFAULT 'medium',
  tracking_source TEXT NOT NULL DEFAULT 'sequence_timer',
  observations_json TEXT NOT NULL DEFAULT '[]',
  last_location_json TEXT,
  crossed_stations_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'active',
  started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completed_at TEXT,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_journey_sessions_status ON journey_sessions(status);

CREATE TABLE IF NOT EXISTS notification_history (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES journey_sessions(id) ON DELETE CASCADE,
  station_id TEXT NOT NULL REFERENCES stations(id),
  trigger_type TEXT NOT NULL,
  lead_stops INTEGER NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  sent_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  acknowledged_at TEXT,
  dismissed_at TEXT,
  UNIQUE (session_id, station_id, trigger_type, lead_stops)
);

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id TEXT PRIMARY KEY,
  endpoint TEXT NOT NULL UNIQUE,
  subscription_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
