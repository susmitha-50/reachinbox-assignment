import { Router } from "express";
import {
  connectSlack,
  slackCallback,
  slackStatus,
  disconnectSlack,
} from "../controllers/slackController";

const router = Router();

router.get("/connect", connectSlack);
router.get("/callback", slackCallback);
router.get("/status", slackStatus);
router.post("/disconnect", disconnectSlack);

export default router;
