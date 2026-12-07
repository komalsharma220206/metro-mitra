import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import type { MetroDataset } from '../types/metro.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function normalizeStationName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[–—-]/g, ' ')
    .replace(/[().']/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function loadDatasetFromFile(datasetPath?: string): MetroDataset {
  const resolved =
    datasetPath ??
    process.env.METRO_DATASET_PATH ??
    path.resolve(__dirname, '../../../data/delhi-ncr-metro.v1.json');
  const raw = fs.readFileSync(resolved, 'utf-8');
  return JSON.parse(raw) as MetroDataset;
}

export function seedDatabase(db: DatabaseSync, dataset?: MetroDataset): {
  networks: number;
  lines: number;
  stations: number;
  sequences: number;
  interchanges: number;
} {
  const data = dataset ?? loadDatasetFromFile();

  db.exec('BEGIN TRANSACTION;');
  try {
    db.exec(`
      DELETE FROM interchanges;
      DELETE FROM line_sequences;
      DELETE FROM station_lines;
      DELETE FROM stations;
      DELETE FROM lines;
      DELETE FROM networks;
    `);

    const insertNetwork = db.prepare(`
      INSERT INTO networks (id, name, short_name, operator, region, website)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    for (const net of data.networks) {
      insertNetwork.run(net.id, net.name, net.shortName, net.operator, net.region, net.website ?? null);
    }

    const insertLine = db.prepare(`
      INSERT INTO lines (id, network_id, code, name, color_name, color_hex, text_color_hex, avg_speed_kmh, is_express, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const line of data.lines) {
      insertLine.run(
        line.id,
        line.networkId,
        line.code,
        line.name,
        line.colorName,
        line.colorHex,
        line.textColorHex,
        line.avgSpeedKmh,
        line.isExpress ? 1 : 0,
        line.notes ?? null,
      );
    }

    const insertStation = db.prepare(`
      INSERT INTO stations (id, name, normalized_name, aliases_json, latitude, longitude, is_underground, city)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const st of data.stations) {
      insertStation.run(
        st.id,
        st.name,
        normalizeStationName(st.name),
        JSON.stringify(st.aliases ?? []),
        st.latitude,
        st.longitude,
        st.isUnderground ? 1 : 0,
        st.city,
      );
    }

    const stationMap = new Map(data.stations.map((s) => [s.id, s]));
    const insertStationLine = db.prepare(`
      INSERT OR IGNORE INTO station_lines (station_id, line_id, station_code, is_underground)
      VALUES (?, ?, ?, ?)
    `);
    const insertSeq = db.prepare(`
      INSERT INTO line_sequences (line_id, branch_id, branch_label, sequence_order, station_id, segment_minutes_to_next, segment_km_to_next, is_loop)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const seq of data.sequences) {
      const st = stationMap.get(seq.stationId);
      if (!st) {
        throw new Error(`Dataset error: sequence references missing stationId "${seq.stationId}"`);
      }
      insertStationLine.run(seq.stationId, seq.lineId, null, st.isUnderground ? 1 : 0);
      insertSeq.run(
        seq.lineId,
        seq.branchId,
        seq.branchLabel,
        seq.sequenceOrder,
        seq.stationId,
        seq.segmentMinutesToNext,
        seq.segmentKmToNext,
        seq.isLoop ? 1 : 0,
      );
    }

    const insertInterchange = db.prepare(`
      INSERT INTO interchanges (from_station_id, from_line_id, to_station_id, to_line_id, walk_minutes, transfer_type, instructions)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const ix of data.interchanges) {
      insertInterchange.run(
        ix.fromStationId,
        ix.fromLineId,
        ix.toStationId,
        ix.toLineId,
        ix.walkMinutes,
        ix.transferType,
        ix.instructions,
      );
    }

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  return {
    networks: data.networks.length,
    lines: data.lines.length,
    stations: data.stations.length,
    sequences: data.sequences.length,
    interchanges: data.interchanges.length,
  };
}
