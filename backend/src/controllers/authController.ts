import { Request, Response } from "express";
import { verifyGoogleToken } from "../services/googleAuthService";

export async function googleLogin(
  request: Request,
  response: Response
): Promise<void> {
  try {
    const { credential } = request.body;

    if (!credential) {
      response.status(400).json({
        success: false,
        message: "Google credential is required.",
      });
      return;
    }

    const user = await verifyGoogleToken(credential);

    response.status(200).json({
      success: true,
      message: "Google login successful.",
      user,
    });
  } catch (error) {
    console.error("Google login failed:", error);

    response.status(401).json({
      success: false,
      message: "Google authentication failed.",
    });
  }
}

export function getCurrentUser(
  _request: Request,
  response: Response
): void {
  response.status(200).json({
    success: false,
    authenticated: false,
    message: "Session-based user storage will be added next.",
  });
}

export function logout(
  _request: Request,
  response: Response
): void {
  response.status(200).json({
    success: true,
    message: "Logged out successfully.",
  });
}