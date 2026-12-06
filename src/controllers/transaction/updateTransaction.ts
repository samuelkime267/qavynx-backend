import Category from "@/models/category.model";
import Transaction from "@/models/transaction.model";
import { UserDocument } from "@/models/user.model";
import { CreateTransactionSchemaType } from "@/schemas/transaction";
import { CustomError } from "@/types";
import { incrementBalanceMinor } from "@/utils/balance";
import { toMinorUnits } from "@/utils/money";
import { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";

export const updateTransaction = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    const user = req.user as UserDocument;
    const { amount, category, description, date, type, breakdowns } =
      req.body as CreateTransactionSchemaType;

    const previousTransaction = await Transaction.findOne({
      _id: req.params.id,
      user: user._id,
    }).session(session);

    if (!previousTransaction) {
      const error = new Error("Transaction not found") as CustomError;
      error.statusCode = 404;
      throw error;
    }

    // Changing the type would invert the effect on the balance and make the
    // ledger inconsistent. Force the client to delete and recreate instead.
    if (previousTransaction.type !== type) {
      const error = new Error(
        "Transaction type cannot be changed. Delete and recreate the transaction instead.",
      ) as CustomError;
      error.statusCode = 400;
      throw error;
    }

    const categoryExists = await Category.findOne({
      value: category,
      isIncome: previousTransaction.type === "Income",
    }).session(session);

    if (!categoryExists) {
      const error = new Error("Category not found") as CustomError;
      error.statusCode = 404;
      throw error;
    }

    const finalAmount =
      breakdowns && breakdowns.length > 0
        ? breakdowns.reduce((sum, item) => sum + item.amount, 0)
        : amount;

    const previousMinor = toMinorUnits(previousTransaction.amount as number);
    const finalMinor = toMinorUnits(finalAmount);
    const previousSigned =
      previousTransaction.type === "Income" ? previousMinor : -previousMinor;
    const finalSigned =
      previousTransaction.type === "Income" ? finalMinor : -finalMinor;

    await incrementBalanceMinor(
      user._id,
      finalSigned - previousSigned,
      session,
    );

    const updatedTransaction = await Transaction.findOneAndUpdate(
      {
        _id: req.params.id,
        user: user._id,
      },
      {
        $set: {
          amount: finalAmount,
          date,
          category: {
            id: categoryExists._id,
            name: categoryExists.name,
            value: categoryExists.value,
          },
          description,
          breakdowns,
          updatedAt: new Date(),
        },
      },
      {
        new: true,
        runValidators: true,
        session,
      },
    );

    if (!updatedTransaction) {
      const error = new Error("Transaction not found") as CustomError;
      error.statusCode = 404;
      throw error;
    }

    await session.commitTransaction();

    res.status(200).json({
      message: "Transaction updated successfully",
      success: true,
      data: updatedTransaction,
    });
  } catch (error) {
    await session.abortTransaction();
    next(error);
  } finally {
    await session.endSession();
  }
};
