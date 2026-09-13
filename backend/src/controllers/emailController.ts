import { Request, Response } from "express";
import { database } from "../config/database";
import { emailQueue } from "../queues/emailQueue";

import {
  indexEmail,
  searchEmails,
} from "../services/elasticsearchService";

// Schedule emails
export async function scheduleEmail(
  request: Request,
  response: Response
): Promise<void> {
  try {
    const {
      userId,
      sender,
      recipient,
      recipients,
      subject,
      body,
      scheduledAt,
      startTime,
      delayBetweenEmails,
      hourlyLimit,
    } = request.body;

    if (!userId || !sender || !subject || !body) {
      response.status(400).json({
        success: false,
        message: "userId, sender, subject and body are required.",
      });
      return;
    }

    let recipientList: string[] = [];

    if (Array.isArray(recipients)) {
      recipientList = recipients;
    } else if (typeof recipient === "string") {
      recipientList = [recipient];
    }

    recipientList = [
      ...new Set(
        recipientList
          .filter(
            (email): email is string =>
              typeof email === "string" &&
              email.trim().length > 0
          )
          .map((email) => email.trim().toLowerCase())
      ),
    ];

    if (recipientList.length === 0) {
      response.status(400).json({
        success: false,
        message: "At least one recipient email is required.",
      });
      return;
    }

    const rawStartTime = startTime || scheduledAt;

    if (!rawStartTime) {
      response.status(400).json({
        success: false,
        message: "startTime is required.",
      });
      return;
    }

    const firstScheduleTime = new Date(rawStartTime);

    if (Number.isNaN(firstScheduleTime.getTime())) {
      response.status(400).json({
        success: false,
        message: "startTime must be a valid date and time.",
      });
      return;
    }

    if (firstScheduleTime.getTime() <= Date.now()) {
      response.status(400).json({
        success: false,
        message: "startTime must be in the future.",
      });
      return;
    }

    const sendDelay =
      delayBetweenEmails === undefined
        ? Number(process.env.MIN_EMAIL_DELAY_MS) || 2000
        : Number(delayBetweenEmails);

    if (!Number.isFinite(sendDelay) || sendDelay < 0) {
      response.status(400).json({
        success: false,
        message:
          "delayBetweenEmails must be a valid non-negative number.",
      });
      return;
    }

    const requestedHourlyLimit =
      hourlyLimit === undefined
        ? Number(process.env.MAX_EMAILS_PER_HOUR) || 100
        : Number(hourlyLimit);

    if (
      !Number.isFinite(requestedHourlyLimit) ||
      requestedHourlyLimit <= 0
    ) {
      response.status(400).json({
        success: false,
        message: "hourlyLimit must be a positive number.",
      });
      return;
    }

    const scheduledEmails = [];

    for (let index = 0; index < recipientList.length; index++) {
      const currentRecipient = recipientList[index];

      const scheduleTime = new Date(
        firstScheduleTime.getTime() + index * sendDelay
      );

      const insertResult = await database.query(
        `
          INSERT INTO emails (
            sender,
            recipient,
            subject,
            body,
            scheduled_at,
            status
          )
          VALUES ($1, $2, $3, $4, $5, $6)
          RETURNING
            id,
            sender,
            recipient,
            subject,
            body,
            scheduled_at,
            status,
            created_at
        `,
        [
          sender,
          currentRecipient,
          subject,
          body,
          scheduleTime,
          "scheduled",
        ]
      );

      const emailRecord = insertResult.rows[0];

      const delay = Math.max(
        0,
        scheduleTime.getTime() - Date.now()
      );

      const job = await emailQueue.add(
        "scheduled-email",
        {
          emailId: emailRecord.id,
          userId: userId,
          sender: sender,
          recipient: currentRecipient,
          subject: subject,
          body: body,
          hourlyLimit: requestedHourlyLimit,
          delayBetweenEmails: sendDelay,
        },
        {
          jobId: emailRecord.id,
          delay: delay,
        }
      );

      await database.query(
        `
          UPDATE emails
          SET job_id = $1
          WHERE id = $2
        `,
        [job.id, emailRecord.id]
      );

      try {
        await indexEmail({
          id: emailRecord.id,
          sender: emailRecord.sender,
          recipient: emailRecord.recipient,
          subject: emailRecord.subject,
          body: emailRecord.body,
          scheduled_at: new Date(
            emailRecord.scheduled_at
          ).toISOString(),
          sent_at: null,
          status: emailRecord.status,
          created_at: new Date(
            emailRecord.created_at
          ).toISOString(),
        });
      } catch (searchError) {
        console.error(
          "Elasticsearch indexing failed during scheduling:",
          searchError
        );
      }

      scheduledEmails.push({
        id: emailRecord.id,
        jobId: job.id,
        sender: emailRecord.sender,
        recipient: emailRecord.recipient,
        subject: emailRecord.subject,
        scheduledAt: emailRecord.scheduled_at,
        status: emailRecord.status,
      });
    }

    response.status(201).json({
      success: true,
      message:
        `${scheduledEmails.length} email(s) scheduled successfully.`,
      count: scheduledEmails.length,
      delayBetweenEmails: sendDelay,
      hourlyLimit: requestedHourlyLimit,
      emails: scheduledEmails,
    });
  } catch (error) {
    console.error("Email scheduling failed:", error);

    response.status(500).json({
      success: false,
      message: "Unable to schedule the email(s).",
    });
  }
}

// Get scheduled emails
export async function getScheduledEmails(
  _request: Request,
  response: Response
): Promise<void> {
  try {
    const result = await database.query(
      `
        SELECT
          id,
          recipient,
          subject,
          scheduled_at,
          status
        FROM emails
        WHERE status = 'scheduled'
        ORDER BY scheduled_at ASC
      `
    );

    response.status(200).json({
      success: true,
      count: result.rows.length,
      emails: result.rows,
    });
  } catch (error) {
    console.error("Failed to fetch scheduled emails:", error);

    response.status(500).json({
      success: false,
      message: "Unable to fetch scheduled emails.",
    });
  }
}

// Get sent and failed emails
export async function getSentEmails(
  _request: Request,
  response: Response
): Promise<void> {
  try {
    const result = await database.query(
      `
        SELECT
          id,
          recipient,
          subject,
          sent_at,
          status
        FROM emails
        WHERE status IN ('sent', 'failed')
        ORDER BY COALESCE(sent_at, created_at) DESC
      `
    );

    response.status(200).json({
      success: true,
      count: result.rows.length,
      emails: result.rows,
    });
  } catch (error) {
    console.error("Failed to fetch sent emails:", error);

    response.status(500).json({
      success: false,
      message: "Unable to fetch sent emails.",
    });
  }
}

// Search emails using Elasticsearch
export async function searchEmailController(
  request: Request,
  response: Response
): Promise<void> {
  try {
    const query =
      typeof request.query.q === "string"
        ? request.query.q
        : "";

    const status =
      typeof request.query.status === "string"
        ? request.query.status
        : undefined;

    const emails = await searchEmails(query, status);

    response.status(200).json({
      success: true,
      count: emails.length,
      emails,
    });
  } catch (error) {
    console.error("Elasticsearch search failed:", error);

    response.status(500).json({
      success: false,
      message: "Unable to search emails.",
    });
  }
}