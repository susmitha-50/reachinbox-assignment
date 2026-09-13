import { Request, Response } from "express";
import { extractEmailAddresses } from "../utils/emailParser";

export function parseRecipients(
  request: Request,
  response: Response
): void {
  try {
    let inputText = "";

    if (request.file) {
      inputText = request.file.buffer.toString("utf-8");
    } else if (typeof request.body.content === "string") {
      inputText = request.body.content;
    }

    if (!inputText.trim()) {
      response.status(400).json({
        success: false,
        message: "Please provide a CSV file or recipient content.",
      });
      return;
    }

    const recipients = extractEmailAddresses(inputText);

    if (recipients.length === 0) {
      response.status(400).json({
        success: false,
        message: "No valid email addresses were found.",
      });
      return;
    }

    response.status(200).json({
      success: true,
      count: recipients.length,
      recipients,
    });
  } catch (error) {
    console.error("Recipient upload failed:", error);

    response.status(500).json({
      success: false,
      message: "Unable to process the recipient file.",
    });
  }
}