import type { UserDocument } from "@/models/user.model";

export type PublicUser = {
  _id: string;
  name: string;
  username?: string | null;
  email: string;
  authProvider: "local" | "google";
  profilePicture?: string | null;
  isEmailVerified: boolean;
  createdAt?: Date;
  updatedAt?: Date;
};

/**
 * Single serializer for every user response. Never spread a User document
 * directly into a response: it contains the password hash, OTP state and
 * password-reset tokens.
 */
export const toPublicUser = (user: UserDocument): PublicUser => ({
  _id: user._id.toString(),
  name: user.name,
  username: user.username ?? null,
  email: user.email,
  authProvider: user.authProvider,
  profilePicture: user.profilePicture ?? null,
  isEmailVerified: Boolean(user.isEmailVerified),
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});

export const toPublicUsers = (users: UserDocument[]): PublicUser[] =>
  users.map(toPublicUser);
