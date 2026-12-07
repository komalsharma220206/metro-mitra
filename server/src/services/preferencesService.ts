import { DatabaseSync } from 'node:sqlite';
import type { ReminderMode, UserPreferences } from '../types/metro.js';

export class PreferencesService {
  constructor(private readonly db: DatabaseSync) {}

  getPreferences(): UserPreferences {
    const row = this.db
      .prepare(`SELECT * FROM user_preferences WHERE id = 'default'`)
      .get() as Record<string, unknown> | undefined;

    if (!row) {
      this.db.prepare(`INSERT OR IGNORE INTO user_preferences (id) VALUES ('default')`).run();
      return this.getPreferences();
    }

    return {
      id: String(row.id),
      defaultMode: row.default_mode as ReminderMode,
      customLeadStops: Number(row.custom_lead_stops),
      soundEnabled: Boolean(row.sound_enabled),
      soundTone: (row.sound_tone as UserPreferences['soundTone']) || 'chime',
      vibrationEnabled: Boolean(row.vibration_enabled),
      repeatUnacknowledged: Boolean(row.repeat_unacknowledged),
      repeatIntervalSec: Number(row.repeat_interval_sec),
      theme: (row.theme as 'dark' | 'light') || 'dark',
      gpsEnabled: Boolean(row.gps_enabled),
      motionSensorsEnabled: Boolean(row.motion_sensors_enabled),
      onboardingCompleted: Boolean(row.onboarding_completed),
      updatedAt: String(row.updated_at),
    };
  }

  updatePreferences(patch: Partial<UserPreferences>): UserPreferences {
    const current = this.getPreferences();
    const next: UserPreferences = {
      ...current,
      ...patch,
      customLeadStops: Math.max(1, Math.min(6, Number(patch.customLeadStops ?? current.customLeadStops))),
      repeatIntervalSec: Math.max(5, Math.min(60, Number(patch.repeatIntervalSec ?? current.repeatIntervalSec))),
    };

    this.db
      .prepare(`
        UPDATE user_preferences SET
          default_mode = ?,
          custom_lead_stops = ?,
          sound_enabled = ?,
          sound_tone = ?,
          vibration_enabled = ?,
          repeat_unacknowledged = ?,
          repeat_interval_sec = ?,
          theme = ?,
          gps_enabled = ?,
          motion_sensors_enabled = ?,
          onboarding_completed = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = 'default'
      `)
      .run(
        next.defaultMode,
        next.customLeadStops,
        next.soundEnabled ? 1 : 0,
        next.soundTone,
        next.vibrationEnabled ? 1 : 0,
        next.repeatUnacknowledged ? 1 : 0,
        next.repeatIntervalSec,
        next.theme,
        next.gpsEnabled ? 1 : 0,
        next.motionSensorsEnabled ? 1 : 0,
        next.onboardingCompleted ? 1 : 0,
      );

    return this.getPreferences();
  }
}
