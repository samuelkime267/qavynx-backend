import Transaction from "@/models/transaction.model";
import { UserDocument } from "@/models/user.model";
import { CustomError } from "@/types";
import { incrementBalanceMinor } from "@/utils/balance";
import { toMinorUnits } from "@/utils/money";
import { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";

export const deleteTransaction = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    const user = req.user as UserDocument;
    const { id } = req.params;

    if (!id || typeof id !== "string") {
      const error = new Error("Invalid id") as CustomError;
      error.statusCode = 400;
      throw error;
    }

    const deletedTransaction = await Transaction.findOneAndDelete(
      {
        _id: id,
        user: user._id,
      },
      { session },
    );

    if (!deletedTransaction) {
      const error = new Error("Transaction not found") as CustomError;
      error.statusCode = 404;
      throw error;
    }

    const amountMinor = toMinorUnits(deletedTransaction.amount as number);
    const signedAmount =
      deletedTransaction.type === "Income" ? amountMinor : -amountMinor;

    await incrementBalanceMinor(user._id, -signedAmount, session);

    await session.commitTransaction();

    res.status(200).json({
      message: "Transaction deleted successfully",
      success: true,
      data: deletedTransaction,
    });
  } catch (error) {
    await session.abortTransaction();
    next(error);
  } finally {
    await session.endSession();
  }
};
