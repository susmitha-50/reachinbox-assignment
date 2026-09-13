import axios from "axios";

type SlackOAuthResponse = {
  ok: boolean;
  access_token?: string;
  team?: {
    id?: string;
    name?: string;
  };
  incoming_webhook?: {
    url?: string;
    channel?: string;
    channel_id?: string;
  };
  error?: string;
};

export async function exchangeSlackCode(
  code: string
): Promise<SlackOAuthResponse> {
  const clientId = process.env.SLACK_CLIENT_ID;
  const clientSecret = process.env.SLACK_CLIENT_SECRET;
  const redirectUri = process.env.SLACK_REDIRECT_URI;

  if (!clientId || !clientSecret || !redirectUri) {
    throw new Error("Slack OAuth configuration is missing.");
  }

  const response = await axios.post<SlackOAuthResponse>(
    "https://slack.com/api/oauth.v2.access",
    null,
    {
      params: {
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: redirectUri,
      },
    }
  );

  if (!response.data.ok || !response.data.access_token) {
    throw new Error(
      response.data.error || "Slack OAuth authorization failed."
    );
  }

  return response.data;
}

export async function sendSlackNotification(
  webhookUrl: string,
  message: string
): Promise<void> {
  await axios.post(webhookUrl, {
    text: message,
  });
}