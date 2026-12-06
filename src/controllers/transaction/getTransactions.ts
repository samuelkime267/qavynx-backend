import Transaction from "@/models/transaction.model";
import { UserDocument } from "@/models/user.model";
import { paginate } from "@/utils";
import { escapeRegExp } from "@/utils/regex";
import { toMinorUnits } from "@/utils/money";
import { NextFunction, Request, Response } from "express";

export const getTransactions = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const user = req.user as UserDocument;

    const type = req.query.type;
    const startDate = Number(req.query.startDate) || 0;
    const endDate = Number(req.query.endDate) || Date.now();
    const count = Number(req.query.count) || 20;
    const page = Number(req.query.page) || 1;
    const search =
      typeof req.query.search === "string" ? req.query.search.trim() : "";
    const category =
      typeof req.query.category === "string" ? req.query.category : undefined;
    const minAmount = Number(req.query.minAmount);
    const maxAmount = Number(req.query.maxAmount);
    const hasMinAmount = Number.isFinite(minAmount) && minAmount > 0;
    const hasMaxAmount = Number.isFinite(maxAmount) && maxAmount > 0;
    const sort: Record<string, 1 | -1> =
      req.query.sort === "asc" ? { date: 1 } : { date: -1 };

    if (type && type !== "Income" && type !== "Expense") {
      const error = new Error("Invalid transaction type") as Error & {
        statusCode?: number;
      };
      error.statusCode = 400;
      throw error;
    }

    const filter = {
      user: user._id,
      ...(type && { type }),
      ...(search && {
        name: { $regex: escapeRegExp(search), $options: "i" },
      }),
      ...(category && { "category.value": category }),
      ...((hasMinAmount || hasMaxAmount) && {
        amount: {
          ...(hasMinAmount && { $gte: toMinorUnits(minAmount) }),
          ...(hasMaxAmount && { $lte: toMinorUnits(maxAmount) }),
        },
      }),
      date: {
        $gte: startDate,
        $lte: endDate,
      },
    };

    const { data: transactions, pagination } = await paginate({
      model: Transaction,
      filter,
      page,
      count,
      sort,
    });

    res.status(200).json({
      success: true,
      message: "Transactions retrieved successfully",
      data: {
        transactions,
        pagination,
      },
    });
  } catch (error) {
    next(error);
  }
};
