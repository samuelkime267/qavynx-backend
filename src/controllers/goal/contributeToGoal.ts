import Category from "@/models/category.model";
import Goal from "@/models/goal.model";
import Transaction from "@/models/transaction.model";
import { UserDocument } from "@/models/user.model";
import { ContributeGoalSchemaType } from "@/schemas/goal";
import { CustomError } from "@/types";
import { debitBalanceMinor } from "@/utils/balance";
import { toMinorUnits } from "@/utils/money";
import { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";

export const contributeToGoal = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  const session = await mongoose.startSession();
  try {
    const user = req.user as UserDocument;
    const { id } = req.params;
    const { amount } = req.body as ContributeGoalSchemaType;
    const amountMinor = toMinorUnits(amount);

    let contribution: unknown;

    // withTransaction retries the whole body when Mongo reports a transient
    // write conflict. A racing contribution therefore re-runs the conditional
    // debit against the committed balance and fails cleanly with 400 instead
    // of leaking a 500.
    await session.withTransaction(async () => {
      const goal = await Goal.findOne({ _id: id, user: user._id }).session(
        session,
      );

      if (!goal) {
        const error = new Error("Goal not found") as CustomError;
        error.statusCode = 404;
        throw error;
      }

      const category = await Category.findOne({
        value: "savings",
        isIncome: false,
      }).session(session);

      if (!category) {
        const error = new Error("Savings category not found") as CustomError;
        error.statusCode = 500;
        throw error;
      }

      const debited = await debitBalanceMinor(
        user._id,
        amountMinor,
        session,
      );

      if (!debited) {
        const error = new Error("Insufficient balance") as CustomError;
        error.statusCode = 400;
        throw error;
      }

      const [created] = await Transaction.create(
        [
          {
            user: user._id,
            name: `Contribution to ${goal.name}`,
            amount,
            date: new Date(),
            category: {
              id: category._id,
              name: category.name,
              value: category.value,
            },
            type: "Expense",
            goalId: goal._id,
          },
        ],
        { session },
      );

      contribution = created;
    });

    return res.status(200).json({
      success: true,
      message: "Contribution added successfully",
      data: contribution,
    });
  } catch (error) {
    next(error);
  } finally {
    await session.endSession();
  }
};
