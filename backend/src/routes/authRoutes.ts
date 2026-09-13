import { Router } from "express";

import {
  googleLogin,
  getCurrentUser,
  logout,
} from "../controllers/authController";

const authRoutes = Router();

authRoutes.post("/google", googleLogin);

authRoutes.get("/me", getCurrentUser);

authRoutes.post("/logout", logout);

export default authRoutes;