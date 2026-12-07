import { createApp } from './app.js';
import { getDb } from './db/database.js';

const PORT = Number(process.env.PORT ?? 4000);
const db = getDb();
const app = createApp(db);

app.listen(PORT, () => {
  console.log(`Metro Reminder API server listening on http://localhost:${PORT}`);
});
