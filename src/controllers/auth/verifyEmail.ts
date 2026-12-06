import { UserDocument } from "@/models/user.model";
import { NextFunction, Request, Response } from "express";
import crypto from "crypto";
import { CustomError } from "@/types";
import { hashKey } from "@/lib/encryption";

const safeEqual = (left: string, right: string) => {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  if (leftBuffer.length !== rightBuffer.length) return false;
  return crypto.timingSafeEqual(leftBuffer, rightBuffer);
};

export const verifyEmail = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { token } = req.params;
    const user = req.user as UserDocument;

    if (user.isEmailVerified) {
      const error = new Error() as CustomError;
      error.message = "Email is already verified.";
      error.statusCode = 400;
      throw error;
    }

    if (typeof token !== "string" || !token) {
      const error = new Error() as CustomError;
      error.message = "Invalid token format";
      error.statusCode = 400;
      throw error;
    }

    const hashedOtp = hashKey(token);
    const isExpired =
      !user.emailVerificationTokenExpiryDate ||
      user.emailVerificationTokenExpiryDate.getTime() < Date.now();
    const isMatch =
      Boolean(user.emailVerificationToken) &&
      safeEqual(user.emailVerificationToken as string, hashedOtp);

    if (isExpired || !isMatch) {
      user.otpAttempts = (user.otpAttempts || 0) + 1;
      await user.save();

      const error = new Error() as CustomError;
      error.message = "Invalid or expired token";
      error.statusCode = 400;
      throw error;
    }

    user.isEmailVerified = true;
    user.emailVerificationToken = null;
    user.emailVerificationTokenExpiryDate = null;
    user.otpLastSentAt = null;
    user.otpAttempts = 0;

    await user.save();

    res.status(200).json({
      message: "Email verified successfully",
      success: true,
    });
  } catch (error) {
    next(error);
  }
};
