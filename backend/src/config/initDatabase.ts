import { database } from "./database";

export async function initializeDatabase(): Promise<void> {
  await database.query(`
    CREATE EXTENSION IF NOT EXISTS pgcrypto;
  `);

  await database.query(`
    CREATE TABLE IF NOT EXISTS emails (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      recipient VARCHAR(320) NOT NULL,
      subject TEXT NOT NULL,
      body TEXT NOT NULL,
      scheduled_at TIMESTAMP NOT NULL,
      sent_at TIMESTAMP NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'scheduled',
      job_id VARCHAR(255),
      message_id VARCHAR(255),
      error_message TEXT,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  console.log("Email table is ready.");
}