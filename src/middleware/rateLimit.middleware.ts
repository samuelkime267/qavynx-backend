import { rateLimit } from "express-rate-limit";
import { NODE_ENV } from "@/config/env";

const isTest = NODE_ENV === "test";

const message = {
  success: false,
  message: "Too many requests. Please try again later.",
};

const createLimiter = (windowMs: number, limit: number) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skip: () => isTest,
    handler: (_req, res) => {
      res.status(429).json(message);
    },
  });

export const apiLimiter = createLimiter(15 * 60 * 1000, 300);

export const loginLimiter = createLimiter(15 * 60 * 1000, 10);

export const registerLimiter = createLimiter(60 * 60 * 1000, 5);

export const passwordResetLimiter = createLimiter(15 * 60 * 1000, 5);

export const verificationLimiter = createLimiter(15 * 60 * 1000, 5);
