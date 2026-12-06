import mongoose from "mongoose";
import { moneyField } from "@/utils/money";

const goal = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    targetAmount: moneyField({
      required: true,
      min: 0,
    }),
    targetDate: {
      type: Date,
      required: true,
    },
    monthlyContribution: moneyField({
      required: true,
      min: 0,
    }),
  },
  {
    timestamps: true,
    toJSON: { getters: true },
    toObject: { getters: true },
  },
);

goal.index({ user: 1, createdAt: 1 });

const Goal = mongoose.model("Goal", goal);

export default Goal;
