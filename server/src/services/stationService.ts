import { DatabaseSync } from 'node:sqlite';
import { normalizeStationName } from '../db/seed.js';
import type { LineRecord, NetworkRecord, StationSummary } from '../types/metro.js';

interface StationRow {
  id: string;
  name: string;
  normalized_name: string;
  aliases_json: string;
  latitude: number | null;
  longitude: number | null;
  is_underground: number;
  city: string;
}

interface StationLineJoinRow {
  station_id: string;
  line_id: string;
  code: string;
  line_name: string;
  color_hex: string;
  text_color_hex: string;
  network_id: string;
  network_short_name: string;
  is_underground: number;
}

export class StationService {
  constructor(private readonly db: DatabaseSync) {}

  getNetworks(): NetworkRecord[] {
    const rows = this.db
      .prepare(`SELECT id, name, short_name, operator, region, website FROM networks ORDER BY id`)
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      shortName: String(r.short_name),
      operator: String(r.operator),
      region: String(r.region),
      website: r.website ? String(r.website) : undefined,
    }));
  }

  getLines(): LineRecord[] {
    const rows = this.db
      .prepare(`
        SELECT id, network_id, code, name, color_name, color_hex, text_color_hex, avg_speed_kmh, is_express, notes
        FROM lines
        ORDER BY network_id, code, name
      `)
      .all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      networkId: String(r.network_id),
      code: String(r.code),
      name: String(r.name),
      colorName: String(r.color_name),
      colorHex: String(r.color_hex),
      textColorHex: String(r.text_color_hex),
      avgSpeedKmh: Number(r.avg_speed_kmh),
      isExpress: Boolean(r.is_express),
      notes: r.notes ? String(r.notes) : undefined,
    }));
  }

  private hydrateStations(stationRows: StationRow[]): StationSummary[] {
    if (stationRows.length === 0) return [];

    const lineRows = this.db
      .prepare(`
        SELECT
          sl.station_id,
          l.id AS line_id,
          l.code,
          l.name AS line_name,
          l.color_hex,
          l.text_color_hex,
          l.network_id,
          n.short_name AS network_short_name,
          sl.is_underground
        FROM station_lines sl
        JOIN lines l ON l.id = sl.line_id
        JOIN networks n ON n.id = l.network_id
        ORDER BY l.network_id, l.code
      `)
      .all() as unknown as StationLineJoinRow[];

    const linesByStation = new Map<string, StationSummary['lines']>();
    for (const lr of lineRows) {
      const list = linesByStation.get(lr.station_id) ?? [];
      list.push({
        id: lr.line_id,
        code: lr.code,
        name: lr.line_name,
        colorHex: lr.color_hex,
        textColorHex: lr.text_color_hex,
        networkId: lr.network_id,
        networkShortName: lr.network_short_name,
        isUnderground: Boolean(lr.is_underground),
      });
      linesByStation.set(lr.station_id, list);
    }

    return stationRows.map((row) => ({
      id: row.id,
      name: row.name,
      aliases: JSON.parse(row.aliases_json) as string[],
      latitude: row.latitude,
      longitude: row.longitude,
      isUnderground: Boolean(row.is_underground),
      city: row.city,
      lines: linesByStation.get(row.id) ?? [],
    }));
  }

  listAllStations(): StationSummary[] {
    const rows = this.db
      .prepare(`SELECT id, name, normalized_name, aliases_json, latitude, longitude, is_underground, city FROM stations ORDER BY name`)
      .all() as unknown as StationRow[];
    return this.hydrateStations(rows);
  }

  getStationById(id: string): StationSummary | null {
    const rows = this.db
      .prepare(`SELECT id, name, normalized_name, aliases_json, latitude, longitude, is_underground, city FROM stations WHERE id = ?`)
      .all(id) as unknown as StationRow[];
    if (rows.length === 0) return null;
    return this.hydrateStations(rows)[0] ?? null;
  }

  searchStations(query: string, lineId?: string, limit = 25): StationSummary[] {
    const all = this.listAllStations();
    const filteredByLine = lineId
      ? all.filter((s) => s.lines.some((l) => l.id === lineId))
      : all;

    const q = normalizeStationName(query);
    if (!q) {
      return filteredByLine.slice(0, limit);
    }

    const tokens = q.split(' ').filter(Boolean);
    const scored: Array<{ station: StationSummary; score: number }> = [];

    for (const st of filteredByLine) {
      const normName = normalizeStationName(st.name);
      const normAliases = st.aliases.map((a) => normalizeStationName(a));
      const haystack = [normName, ...normAliases];

      let bestScore = 0;
      for (const target of haystack) {
        if (target === q) {
          bestScore = Math.max(bestScore, 100);
        } else if (target.startsWith(q)) {
          bestScore = Math.max(bestScore, 85);
        } else if (target.includes(q)) {
          bestScore = Math.max(bestScore, 70);
        } else if (tokens.every((t) => target.includes(t))) {
          bestScore = Math.max(bestScore, 55);
        }
      }

      if (bestScore > 0) {
        // Slight boost for interchange stations so major hubs rank higher on ambiguous queries
        const interchangeBoost = st.lines.length > 1 ? 2 : 0;
        scored.push({ station: st, score: bestScore + interchangeBoost });
      }
    }

    scored.sort((a, b) => b.score - a.score || a.station.name.localeCompare(b.station.name));
    return scored.slice(0, limit).map((item) => item.station);
  }

  getLineSequences(lineId?: string) {
    const sql = lineId
      ? `
        SELECT ls.line_id, ls.branch_id, ls.branch_label, ls.sequence_order, ls.station_id,
               s.name AS station_name, s.latitude, s.longitude, s.is_underground,
               ls.segment_minutes_to_next, ls.segment_km_to_next, ls.is_loop
        FROM line_sequences ls
        JOIN stations s ON s.id = ls.station_id
        WHERE ls.line_id = ?
        ORDER BY ls.branch_id, ls.sequence_order
      `
      : `
        SELECT ls.line_id, ls.branch_id, ls.branch_label, ls.sequence_order, ls.station_id,
               s.name AS station_name, s.latitude, s.longitude, s.is_underground,
               ls.segment_minutes_to_next, ls.segment_km_to_next, ls.is_loop
        FROM line_sequences ls
        JOIN stations s ON s.id = ls.station_id
        ORDER BY ls.line_id, ls.branch_id, ls.sequence_order
      `;
    const rows = (lineId ? this.db.prepare(sql).all(lineId) : this.db.prepare(sql).all()) as Array<Record<string, unknown>>;
    return rows;
  }
}
