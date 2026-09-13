import dotenv from "dotenv";

dotenv.config();

export const googleAuthConfig = {
  clientId: process.env.GOOGLE_CLIENT_ID || "",
};

export function validateGoogleAuthConfig(): void {
  if (!googleAuthConfig.clientId) {
    throw new Error("GOOGLE_CLIENT_ID is not configured.");
  }
}