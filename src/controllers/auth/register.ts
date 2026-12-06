import { NextFunction, Request, Response } from "express";
import { RegisterSchemaType } from "@/schemas/auth";
import User from "@/models/user.model";
import { CustomError } from "@/types";
import { generateJwtToken } from "@/utils";
import { toPublicUser } from "@/utils/publicUser";
import bcrypt from "bcryptjs";
import { IS_PROD } from "@/config/env";

export const register = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { email, name, username, password } = req.body as RegisterSchemaType;
    const existingUserEmail = await User.findOne({ email });
    const existingUserUsername = await User.findOne({ username });

    if (existingUserEmail) {
      const error = new Error() as CustomError;
      error.message = "User with given email already exists";
      error.statusCode = 400;
      throw error;
    }
    if (existingUserUsername) {
      const error = new Error() as CustomError;
      error.message = "User with given username already exists";
      error.statusCode = 400;
      throw error;
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await User.create({
      email,
      name,
      username,
      password: hashedPassword,
    });

    const token = generateJwtToken(user._id);

    res
      .cookie("refreshToken", token.refreshToken, {
        httpOnly: true,
        secure: IS_PROD,
        sameSite: IS_PROD ? "none" : "lax",
        maxAge: 30 * 24 * 60 * 60 * 1000,
        path: "/api/v1/auth",
      })
      .status(201)
      .json({
        message: "User created successfully",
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
