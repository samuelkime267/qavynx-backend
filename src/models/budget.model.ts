import mongoose from "mongoose";
import { moneyField } from "@/utils/money";

const budgetItem = new mongoose.Schema(
  {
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
    amount: moneyField({
      required: true,
      min: 0,
    }),
    type: {
      type: String,
      enum: ["FIXED", "FLEXIBLE", "GOAL"],
      required: true,
    },
  },
  { _id: false },
);

const budget = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    periodStart: {
      type: Date,
      required: true,
    },
    periodEnd: {
      type: Date,
      required: true,
    },
    income: moneyField({
      required: true,
      min: 0,
    }),
    items: {
      type: [budgetItem],
      default: [],
    },
  },
  {
    timestamps: true,
    toJSON: { getters: true },
    toObject: { getters: true },
  },
);

budget.index({ user: 1, periodStart: 1 }, { unique: true });

const Budget = mongoose.model("Budget", budget);

export default Budget;
