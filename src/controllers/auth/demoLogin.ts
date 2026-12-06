import { IS_PROD } from "@/config/env";
import User, { UserDocument } from "@/models/user.model";
import { generateJwtToken } from "@/utils";
import { toPublicUser } from "@/utils/publicUser";
import { seedDemoData } from "@/utils/seedDemoData";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { NextFunction, Request, Response } from "express";

const DEMO_EMAIL = "demo@qavynx.app";
const DEMO_USERNAME = "demo";

const findDemoUser = () => User.findOne({ email: DEMO_EMAIL });

/** Creates the demo account with sample data the first time it is requested. */
const getOrCreateDemoUser = async (): Promise<UserDocument> => {
  const existing = await findDemoUser();
  if (existing) return existing;

  const passwordHash = await bcrypt.hash(crypto.randomUUID(), 10);

  try {
    const user = await User.create({
      email: DEMO_EMAIL,
      name: "Demo User",
      username: DEMO_USERNAME,
      password: passwordHash,
      authProvider: "local",
      isEmailVerified: true,
    });

    await seedDemoData(user);
    return user;
  } catch (error) {
    // A concurrent first request may have created the account already.
    if ((error as { code?: number })?.code === 11000) {
      const user = await findDemoUser();
      if (user) return user;
    }

    throw error;
  }
};

export const demoLogin = async (
  _req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = await getOrCreateDemoUser();
    const token = generateJwtToken(user._id);

    res
      .cookie("refreshToken", token.refreshToken, {
        httpOnly: true,
        secure: IS_PROD,
        sameSite: IS_PROD ? "none" : "lax",
        maxAge: 30 * 24 * 60 * 60 * 1000,
        path: "/api/v1/auth",
      })
      .status(200)
      .json({
        message: "Demo session started",
        success: true,
        data: {
          user: toPublicUser(user),
          token: { accessToken: token.accessToken },
        },
      });
  } catch (error) {
    next(error);
  }
};
