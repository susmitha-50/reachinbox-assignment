import { Router } from "express";

import {
  scheduleEmail,
  getScheduledEmails,
  getSentEmails,
  searchEmailController,
} from "../controllers/emailController";

const emailRoutes = Router();

emailRoutes.post("/schedule", scheduleEmail);

emailRoutes.get("/scheduled", getScheduledEmails);

emailRoutes.get("/sent", getSentEmails);

emailRoutes.get("/search", searchEmailController);

export default emailRoutes;