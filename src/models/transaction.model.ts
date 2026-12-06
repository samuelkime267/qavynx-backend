import mongoose from "mongoose";
import { moneyField } from "@/utils/money";

const transaction = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    type: {
      type: String,
      enum: ["Income", "Expense"],
      required: true,
    },
    amount: moneyField({ required: true }),
    date: {
      type: Date,
      required: true,
    },
    category: {
      id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Category",
        required: true,
      },
      name: {
        type: String,
        required: true,
        trim: true,
      },
      value: {
        type: String,
        required: true,
        lowercase: true,
        trim: true,
      },
    },
    description: {
      type: String,
    },
    goalId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Goal",
      default: null,
    },
    breakdowns: {
      type: [
        {
          name: {
            type: String,
            required: true,
            trim: true,
          },
          amount: moneyField({ required: true }),
        },
      ],
      default: [],
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
    updatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    toJSON: { getters: true },
    toObject: { getters: true },
  },
);

transaction.index({ user: 1, date: -1 });
transaction.index({ user: 1, type: 1, date: -1 });
transaction.index({ user: 1, "category.value": 1, date: -1 });
transaction.index({ user: 1, goalId: 1 });

const Transaction = mongoose.model("Transaction", transaction);

export default Transaction;
