import mongoose from "mongoose";
import User from "@/models/user.model";

/**
 * The user balance is stored in integer minor units and the schema defines a
 * `set` that scales major-unit input. Mongoose runs schema setters on update
 * operators (`$inc`), so a value that is already in minor units would be
 * scaled a second time. These helpers write through the raw collection to
 * keep balance arithmetic in minor units only.
 */

export const incrementBalanceMinor = (
  userId: mongoose.Types.ObjectId,
  deltaMinor: number,
  session?: mongoose.ClientSession,
) =>
  User.collection.updateOne(
    { _id: userId },
    { $inc: { balance: deltaMinor } },
    { session },
  );

/**
 * Debits only when the stored balance covers the amount. This is a single
 * conditional write, so concurrent debits cannot overdraw the balance.
 * Returns true when the debit happened.
 */
export const debitBalanceMinor = async (
  userId: mongoose.Types.ObjectId,
  amountMinor: number,
  session?: mongoose.ClientSession,
): Promise<boolean> => {
  const result = await User.collection.updateOne(
    { _id: userId, balance: { $gte: amountMinor } },
    { $inc: { balance: -amountMinor } },
    { session },
  );

  return result.modifiedCount === 1;
};
