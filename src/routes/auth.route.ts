import { Router } from "express";
import {
  register,
  login,
  logout,
  refreshToken,
  googleOAuthCallback,
  googleOAuthLogin,
  demoLogin,
  sendVerificationEmail,
  verifyEmail,
  sendResetPasswordLink,
  resetPassword,
} from "@/controllers/auth";
import {
  loginValidator,
  registerValidator,
  sendResetPasswordLinkValidator,
  updatePasswordValidator,
} from "@/validators/auth.validator";
import { isValidRefreshToken, isAuthenticated } from "@/middleware";
import {
  loginLimiter,
  passwordResetLimiter,
  registerLimiter,
  verificationLimiter,
} from "@/middleware/rateLimit.middleware";

const authRouter = Router();

authRouter.post("/register", registerLimiter, registerValidator, register);
authRouter.post("/login", loginLimiter, loginValidator, login);
authRouter.post("/demo", loginLimiter, demoLogin);
authRouter.post("/logout", isAuthenticated, isValidRefreshToken, logout);
authRouter.post("/refresh-token", isValidRefreshToken, refreshToken);
authRouter.get("/google", googleOAuthLogin);
authRouter.get("/google/callback", googleOAuthCallback);
authRouter.post(
  "/verify-email",
  isAuthenticated,
  verificationLimiter,
  sendVerificationEmail,
);
authRouter.get("/verify-email/:token", isAuthenticated, verifyEmail);

authRouter.post(
  "/forgot-password",
  passwordResetLimiter,
  sendResetPasswordLinkValidator,
  sendResetPasswordLink,
);
authRouter.post(
  "/reset-password/:token",
  passwordResetLimiter,
  updatePasswordValidator,
  resetPassword,
);

export default authRouter;
