import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createDatabase(dbPath?: string): DatabaseSync {
  const resolvedPath =
    dbPath ??
    process.env.METRO_DB_PATH ??
    path.resolve(__dirname, '../../../data/metro-reminder.db');

  if (resolvedPath !== ':memory:') {
    fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
  }

  const db = new DatabaseSync(resolvedPath);
  db.exec('PRAGMA foreign_keys = ON;');
  if (resolvedPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }

  const candidates = [
    path.join(__dirname, 'schema.sql'),
    path.resolve(__dirname, '../../src/db/schema.sql'),
  ];
  const schemaPath = candidates.find((p) => fs.existsSync(p));
  if (!schemaPath) {
    throw new Error('Could not locate schema.sql');
  }
  const schemaSql = fs.readFileSync(schemaPath, 'utf-8');
  db.exec(schemaSql);

  // Safe additive migrations for existing local SQLite databases
  const cols = db.prepare(`PRAGMA table_info(journey_sessions)`).all() as Array<{ name: string }>;
  const colNames = new Set(cols.map((c) => c.name));
  if (!colNames.has('last_location_json')) {
    db.exec(`ALTER TABLE journey_sessions ADD COLUMN last_location_json TEXT;`);
  }
  if (!colNames.has('crossed_stations_json')) {
    db.exec(`ALTER TABLE journey_sessions ADD COLUMN crossed_stations_json TEXT NOT NULL DEFAULT '[]';`);
  }

  // Ensure default user preferences row exists
  db.prepare(`
    INSERT OR IGNORE INTO user_preferences (id) VALUES ('default')
  `).run();

  return db;
}

let sharedDb: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (!sharedDb) {
    sharedDb = createDatabase();
  }
  return sharedDb;
}

export function setDbForTesting(db: DatabaseSync): void {
  sharedDb = db;
}
