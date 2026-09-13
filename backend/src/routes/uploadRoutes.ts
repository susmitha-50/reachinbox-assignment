import { Router } from "express";
import multer from "multer";
import { parseRecipients } from "../controllers/uploadController";

const uploadRoutes = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 2 * 1024 * 1024,
  },
});

uploadRoutes.post(
  "/parse",
  upload.single("file"),
  parseRecipients
);

export default uploadRoutes;