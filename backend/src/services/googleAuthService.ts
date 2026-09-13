import { OAuth2Client } from "google-auth-library";
import { googleAuthConfig } from "../config/auth";

export interface GoogleUser {
  id: string;
  name: string;
  email: string;
  avatar: string;
}

const googleClient = new OAuth2Client(
  googleAuthConfig.clientId
);

export async function verifyGoogleToken(
  credential: string
): Promise<GoogleUser> {
  if (!credential) {
    throw new Error("Google credential is required.");
  }

  if (!googleAuthConfig.clientId) {
    throw new Error("GOOGLE_CLIENT_ID is not configured.");
  }

  const ticket = await googleClient.verifyIdToken({
    idToken: credential,
    audience: googleAuthConfig.clientId,
  });

  const payload = ticket.getPayload();

  if (!payload) {
    throw new Error("Unable to read Google account information.");
  }

  if (!payload.sub || !payload.email) {
    throw new Error("Google account information is incomplete.");
  }

  return {
    id: payload.sub,
    name: payload.name || "ReachInbox User",
    email: payload.email,
    avatar: payload.picture || "",
  };
}