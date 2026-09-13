import {
  Worker,
  DelayedError,
} from "bullmq";

import { redisConnection } from "../config/redis";
import { database } from "../config/database";
import { sendEmail } from "../services/emailService";
import { reserveSendSlot } from "../services/rateLimitService";
import { notifySlackRateLimit } from "../controllers/slackController";

const emailWorker = new Worker(
  "reachinbox-email-scheduler",

  async (job) => {
    const {
      emailId,
      userId,
      sender,
      recipient,
      subject,
      body,
      hourlyLimit,
    } = job.data;

    /*
     * Prevent duplicate sending.
     * If the database already says this email was sent,
     * do not send it again.
     */
    const existingEmail = await database.query(
      `
        SELECT status
        FROM emails
        WHERE id = $1
      `,
      [emailId]
    );

    if (
      existingEmail.rows.length === 0 ||
      existingEmail.rows[0].status === "sent"
    ) {
      console.log(
        `Skipping job ${job.id}: email already processed.`
      );

      return {
        success: true,
        skipped: true,
      };
    }

    /*
     * Check the Redis-based hourly rate limit.
     */
    const rateLimit = await reserveSendSlot(
      sender,
      Number(hourlyLimit)
    );

    /*
     * Hourly limit reached.
     *
     * Move the current job to BullMQ's DELAYED state
     * instead of throwing a normal failed error.
     */
    if (!rateLimit.allowed) {
      const retryAt = rateLimit.nextWindowStart + 1000;

      console.log(
        `Hourly limit reached for ${sender}.`
      );

      console.log(
        `Moving job ${job.id} to delayed until ${new Date(
          retryAt
        ).toISOString()}`
      );

      if (userId) {
        await notifySlackRateLimit(
          userId,
          sender,
          Number(hourlyLimit)
        );
      }

      await job.moveToDelayed(
        retryAt,
        job.token
      );

      throw new DelayedError();
    }

    /*
     * Respect the minimum delay between emails.
     */
    const waitTime = Math.max(
      0,
      rateLimit.nextAllowedSendAt - Date.now()
    );

    if (waitTime > 0) {
      await new Promise<void>((resolve) => {
        setTimeout(resolve, waitTime);
      });
    }

    /*
     * Check one more time before sending.
     * This protects against duplicate sends if the job
     * was processed again after a restart.
     */
    const latestEmail = await database.query(
      `
        SELECT status
        FROM emails
        WHERE id = $1
      `,
      [emailId]
    );

    if (
      latestEmail.rows.length === 0 ||
      latestEmail.rows[0].status === "sent"
    ) {
      console.log(
        `Skipping job ${job.id}: email was already sent.`
      );

      return {
        success: true,
        skipped: true,
      };
    }

    console.log(
      `Processing email job: ${job.id}`
    );

    try {
      const previewUrl = await sendEmail(
        sender,
        recipient,
        subject,
        body
      );

      await database.query(
        `
          UPDATE emails
          SET
            status = 'sent',
            sent_at = CURRENT_TIMESTAMP,
            message_id = $1,
            error_message = NULL
          WHERE id = $2
            AND status <> 'sent'
        `,
        [previewUrl, emailId]
      );

      console.log(
        `Email sent successfully for job ${job.id}`
      );

      return {
        success: true,
        previewUrl,
      };
    } catch (error) {
      const errorMessage =
        error instanceof Error
          ? error.message
          : "Unknown email error";

      await database.query(
        `
          UPDATE emails
          SET
            status = 'failed',
            error_message = $1
          WHERE id = $2
        `,
        [errorMessage, emailId]
      );

      console.error(
        `Email job ${job.id} failed: ${errorMessage}`
      );

      throw error;
    }
  },

  {
    connection: redisConnection,

    concurrency:
      Number(process.env.WORKER_CONCURRENCY) || 5,
  }
);

emailWorker.on("completed", (job) => {
  console.log(
    `Job ${job.id} completed.`
  );
});

emailWorker.on("failed", (job, error) => {
  console.error(
    `Job ${job?.id ?? "unknown"} failed: ${error.message}`
  );
});

console.log(
  "ReachInbox email worker is running."
);