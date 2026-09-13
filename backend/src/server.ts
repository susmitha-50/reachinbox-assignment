import express from "express";
import cors from "cors";
import dotenv from "dotenv";

import { createBullBoard } from "@bull-board/api";
import { BullMQAdapter } from "@bull-board/api/bullMQAdapter";
import { ExpressAdapter } from "@bull-board/express";

import emailRoutes from "./routes/emailRoutes";
import uploadRoutes from "./routes/uploadRoutes";
import authRoutes from "./routes/authRoutes";
import slackRoutes from "./routes/slackRoutes";

import { emailQueue } from "./queues/emailQueue";

import "./workers/emailWorker";

import { database } from "./config/database";

import {
  checkElasticsearch,
  ensureEmailIndex,
  indexExistingEmails,
} from "./services/elasticsearchService";

dotenv.config();

const app = express();

const PORT = Number(process.env.PORT) || 5000;

app.use(
  cors({
    origin: [
      "http://localhost:5173",
      "http://localhost:5174",
    ],
    credentials: true,
  })
);

app.use(express.json());

/* API routes */
app.use("/api/emails", emailRoutes);
app.use("/api/uploads", uploadRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/slack", slackRoutes);

/* BullMQ Dashboard */
const serverAdapter = new ExpressAdapter();

serverAdapter.setBasePath("/admin/queues");

createBullBoard({
  queues: [
    new BullMQAdapter(emailQueue),
  ],
  serverAdapter,
});

app.use("/admin/queues", serverAdapter.getRouter());

/* Health check */
app.get("/api/health", (_request, response) => {
  response.status(200).json({
    success: true,
    message: "ReachInbox backend is running.",
  });
});

/* Start server */
async function startServer(): Promise<void> {
  try {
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
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        sender VARCHAR(320)
      );
    `);

    console.log("Email table is ready.");

    await database.query(`
      CREATE TABLE IF NOT EXISTS slack_connections (
        user_id VARCHAR(255) PRIMARY KEY,
        team_id VARCHAR(255),
        team_name VARCHAR(255),
        access_token TEXT NOT NULL,
        webhook_url TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    console.log("Slack connections table is ready.");

    await checkElasticsearch();
    await ensureEmailIndex();
    await indexExistingEmails();

    app.listen(PORT, () => {
      console.log(`Server started on http://localhost:${PORT}`);
      console.log(
        `BullMQ Dashboard: http://localhost:${PORT}/admin/queues`
      );
    });
  } catch (error) {
    console.error("Unable to start server:", error);
    process.exit(1);
  }
}

startServer();