import { Request, Response } from "express";
import crypto from "crypto";
import { database } from "../config/database";
import {
  exchangeSlackCode,
  sendSlackNotification,
} from "../services/slackService";

function createState(userId: string): string {
  const secret = process.env.SESSION_SECRET;

  if (!secret) {
    throw new Error("SESSION_SECRET is missing.");
  }

  const encodedUserId = Buffer.from(userId, "utf8").toString("base64url");

  const signature = crypto
    .createHmac("sha256", secret)
    .update(encodedUserId)
    .digest("base64url");

  return `${encodedUserId}.${signature}`;
}

function verifyState(state: string): string {
  const secret = process.env.SESSION_SECRET;

  if (!secret) {
    throw new Error("SESSION_SECRET is missing.");
  }

  const parts = state.split(".");

  if (parts.length !== 2) {
    throw new Error("Invalid Slack OAuth state.");
  }

  const [encodedUserId, signature] = parts;

  const expectedSignature = crypto
    .createHmac("sha256", secret)
    .update(encodedUserId)
    .digest("base64url");

  if (
    !crypto.timingSafeEqual(
      Buffer.from(signature),
      Buffer.from(expectedSignature)
    )
  ) {
    throw new Error("Invalid Slack OAuth state.");
  }

  return Buffer.from(encodedUserId, "base64url").toString("utf8");
}

export function connectSlack(req: Request, res: Response): void {
  try {
    const userId = String(req.query.userId || "").trim();

    if (!userId) {
      res.status(400).send("Missing userId.");
      return;
    }

    const clientId = process.env.SLACK_CLIENT_ID;
    const redirectUri = process.env.SLACK_REDIRECT_URI;

    if (!clientId || !redirectUri) {
      res.status(500).send("Slack OAuth configuration is missing.");
      return;
    }

    const state = createState(userId);

    const params = new URLSearchParams({
      client_id: clientId,
      user_scope: "",
      scope: "chat:write,incoming-webhook",
      redirect_uri: redirectUri,
      state,
    });

    res.redirect(
      `https://slack.com/oauth/v2/authorize?${params.toString()}`
    );
  } catch (error) {
    console.error("Slack connect error:", error);
    res.status(500).send("Unable to start Slack connection.");
  }
}

export async function slackCallback(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const code = String(req.query.code || "").trim();
    const state = String(req.query.state || "").trim();

    if (!code || !state) {
      res.status(400).send("Missing Slack OAuth information.");
      return;
    }

    const userId = verifyState(state);
    const slack = await exchangeSlackCode(code);

    await database.query(
      `
        INSERT INTO slack_connections (
          user_id,
          team_id,
          team_name,
          access_token,
          webhook_url,
          updated_at
        )
        VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP)
        ON CONFLICT (user_id)
        DO UPDATE SET
          team_id = EXCLUDED.team_id,
          team_name = EXCLUDED.team_name,
          access_token = EXCLUDED.access_token,
          webhook_url = EXCLUDED.webhook_url,
          updated_at = CURRENT_TIMESTAMP
      `,
      [
        userId,
        slack.team?.id || null,
        slack.team?.name || null,
        slack.access_token,
        slack.incoming_webhook?.url || null,
      ]
    );

    res.send(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Slack Connected</title>
          <meta charset="UTF-8" />
        </head>
        <body style="font-family: Arial, sans-serif; text-align: center; padding: 60px;">
          <h1>Slack Connected Successfully ✅</h1>
          <p>You can close this window and return to ReachInbox.</p>
          <script>
            setTimeout(() => window.close(), 1500);
          </script>
        </body>
      </html>
    `);
  } catch (error) {
    console.error("Slack callback error:", error);

    res.status(500).send(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Slack Connection Failed</title>
        </head>
        <body style="font-family: Arial, sans-serif; text-align: center; padding: 60px;">
          <h1>Slack Connection Failed ❌</h1>
          <p>Please return to ReachInbox and try again.</p>
        </body>
      </html>
    `);
  }
}

export async function slackStatus(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const userId = String(req.query.userId || "").trim();

    if (!userId) {
      res.status(400).json({
        success: false,
        message: "Missing userId.",
      });
      return;
    }

    const result = await database.query(
      `
        SELECT
          team_id,
          team_name,
          webhook_url IS NOT NULL AS connected
        FROM slack_connections
        WHERE user_id = $1
      `,
      [userId]
    );

    if (result.rows.length === 0) {
      res.json({
        success: true,
        connected: false,
      });
      return;
    }

    res.json({
      success: true,
      connected: Boolean(result.rows[0].connected),
      teamId: result.rows[0].team_id,
      teamName: result.rows[0].team_name,
    });
  } catch (error) {
    console.error("Slack status error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to check Slack status.",
    });
  }
}

export async function disconnectSlack(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const userId = String(req.body?.userId || "").trim();

    if (!userId) {
      res.status(400).json({
        success: false,
        message: "Missing userId.",
      });
      return;
    }

    await database.query(
      `
        DELETE FROM slack_connections
        WHERE user_id = $1
      `,
      [userId]
    );

    res.json({
      success: true,
      message: "Slack disconnected.",
    });
  } catch (error) {
    console.error("Slack disconnect error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to disconnect Slack.",
    });
  }
}

export async function notifySlackRateLimit(
  userId: string,
  sender: string,
  limit: number
): Promise<void> {
  try {
    const result = await database.query(
      `
        SELECT webhook_url
        FROM slack_connections
        WHERE user_id = $1
          AND webhook_url IS NOT NULL
      `,
      [userId]
    );

    const webhookUrl = result.rows[0]?.webhook_url;

    if (!webhookUrl) {
      console.log(`Slack is not connected for user ${userId}.`);
      return;
    }

    await sendSlackNotification(
      webhookUrl,
      `⚠️ ReachInbox hourly email limit reached.\n\nSender: ${sender}\nHourly limit: ${limit}\nNew emails will be rescheduled for the next available window.`
    );

    console.log(`Slack rate-limit notification sent for ${sender}.`);
  } catch (error) {
    console.error("Slack notification failed:", error);
  }
}