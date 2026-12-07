import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import webpush from 'web-push';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface VapidKeys {
  publicKey: string;
  privateKey: string;
}

export class PushService {
  private keys: VapidKeys;
  private configured = false;

  constructor(private readonly db: DatabaseSync, keyFilePath?: string) {
    const resolvedKeyPath =
      keyFilePath ??
      process.env.METRO_VAPID_PATH ??
      path.resolve(__dirname, '../../../data/vapid-keys.json');

    if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
      this.keys = {
        publicKey: process.env.VAPID_PUBLIC_KEY,
        privateKey: process.env.VAPID_PRIVATE_KEY,
      };
    } else if (fs.existsSync(resolvedKeyPath)) {
      this.keys = JSON.parse(fs.readFileSync(resolvedKeyPath, 'utf-8')) as VapidKeys;
    } else {
      this.keys = webpush.generateVAPIDKeys();
      try {
        fs.mkdirSync(path.dirname(resolvedKeyPath), { recursive: true });
        fs.writeFileSync(resolvedKeyPath, JSON.stringify(this.keys, null, 2));
      } catch {
        // Ephemeral keys in test/read-only environments
      }
    }

    try {
      webpush.setVapidDetails(
        'mailto:alerts@metroreminder.local',
        this.keys.publicKey,
        this.keys.privateKey,
      );
      this.configured = true;
    } catch {
      this.configured = false;
    }
  }

  getPublicKey(): string {
    return this.keys.publicKey;
  }

  saveSubscription(subscription: webpush.PushSubscription): { id: string } {
    const id = crypto.randomUUID();
    this.db
      .prepare(`
        INSERT INTO push_subscriptions (id, endpoint, subscription_json)
        VALUES (?, ?, ?)
        ON CONFLICT(endpoint) DO UPDATE SET subscription_json = excluded.subscription_json
      `)
      .run(id, subscription.endpoint, JSON.stringify(subscription));
    return { id };
  }

  async broadcastNotification(payload: {
    title: string;
    body: string;
    sessionId: string;
    notificationId: string;
    tag: string;
    requireInteraction?: boolean;
  }): Promise<{ attempted: number; delivered: number }> {
    if (!this.configured) return { attempted: 0, delivered: 0 };

    const rows = this.db
      .prepare(`SELECT id, endpoint, subscription_json FROM push_subscriptions`)
      .all() as Array<{ id: string; endpoint: string; subscription_json: string }>;

    let delivered = 0;
    for (const row of rows) {
      try {
        const sub = JSON.parse(row.subscription_json) as webpush.PushSubscription;
        await webpush.sendNotification(sub, JSON.stringify(payload));
        delivered++;
      } catch (err: unknown) {
        const statusCode = (err as { statusCode?: number })?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          this.db.prepare(`DELETE FROM push_subscriptions WHERE id = ?`).run(row.id);
        }
      }
    }
    return { attempted: rows.length, delivered };
  }
}
