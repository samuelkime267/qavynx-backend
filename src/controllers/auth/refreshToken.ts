import { IS_PROD } from "@/config/env";
import { UserDocument } from "@/models/user.model";
import Token from "@/models/token.model";
import { generateJwtToken } from "@/utils";
import { NextFunction, Request, Response } from "express";

export const refreshToken = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = req.user as UserDocument;
    const currentRefreshToken = req.cookies.refreshToken;
    const tokenExpiryDate = req.tokenExpiryDate;

    const token = generateJwtToken(user._id);

    // Rotate the refresh token: the old one is revoked so a stolen copy
    // cannot be replayed after the client has refreshed.
    if (currentRefreshToken && tokenExpiryDate) {
      await Token.updateOne(
        { refreshToken: currentRefreshToken },
        {
          $setOnInsert: {
            refreshToken: currentRefreshToken,
            tokenExpiryDate,
            user: user._id,
          },
        },
        { upsert: true },
      );
    }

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
        message: "Generated Access Token Successfully",
        success: true,
        data: { accessToken: token.accessToken },
      });
  } catch (error) {
    next(error);
  }
};
