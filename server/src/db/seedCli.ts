import { createDatabase } from './database.js';
import { seedDatabase } from './seed.js';

const db = createDatabase();
const stats = seedDatabase(db);
console.log('Seeded Metro Reminder database:', stats);
db.close();
