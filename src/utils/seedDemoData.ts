import Budget from "@/models/budget.model";
import Category from "@/models/category.model";
import Goal from "@/models/goal.model";
import Transaction from "@/models/transaction.model";
import User, { UserDocument } from "@/models/user.model";
import { roundUpToNearest } from "@/utils/budget";
import { toMinorUnits } from "@/utils/money";

const DAY = 24 * 60 * 60 * 1000;

const DEMO_TRANSACTIONS = [
  { name: "Monthly salary", type: "Income", value: "salary", amount: 480_000, daysAgo: 12 },
  { name: "Rent", type: "Expense", value: "rent_housing", amount: 120_000, daysAgo: 11 },
  { name: "Groceries", type: "Expense", value: "groceries", amount: 45_000, daysAgo: 8 },
  { name: "Lunch", type: "Expense", value: "food", amount: 12_000, daysAgo: 5 },
  { name: "Transport", type: "Expense", value: "transport", amount: 15_000, daysAgo: 4 },
  { name: "Shopping", type: "Expense", value: "shopping", amount: 30_000, daysAgo: 2 },
] as const;

const DEMO_BUDGET: Array<[string, number, "FIXED" | "FLEXIBLE"]> = [
  ["rent_housing", 120_000, "FIXED"],
  ["utilities", 20_000, "FIXED"],
  ["groceries", 50_000, "FIXED"],
  ["food", 20_000, "FIXED"],
  ["transport", 20_000, "FIXED"],
  ["shopping", 35_000, "FLEXIBLE"],
  ["entertainment", 15_000, "FLEXIBLE"],
];

const snapshot = (category: {
  _id: unknown;
  name: string;
  value: string;
}) => ({
  id: category._id,
  name: category.name,
  value: category.value,
});

const addMonths = (date: Date, months: number) => {
  const result = new Date(date);
  result.setMonth(result.getMonth() + months);
  return result;
};

/**
 * Seeds the shared demo account once, so the landing page's "preloaded with
 * sample data" promise is true. Safe to call only when the demo user is first
 * created; the demo login guards against re-seeding.
 */
export const seedDemoData = async (user: UserDocument) => {
  const now = new Date();
  const values = [
    ...new Set([
      ...DEMO_TRANSACTIONS.map((item) => item.value),
      ...DEMO_BUDGET.map(([value]) => value),
    ]),
  ];

  const categories = await Category.find({ value: { $in: values } });
  const byValue = new Map(
    categories.map((category) => [category.value, category]),
  );

  const transactions = DEMO_TRANSACTIONS.flatMap((item) => {
    const category = byValue.get(item.value);
    if (!category) return [];

    return [
      {
        user: user._id,
        name: item.name,
        type: item.type,
        amount: item.amount,
        date: new Date(now.getTime() - item.daysAgo * DAY),
        category: snapshot(category),
      },
    ];
  });

  if (transactions.length > 0) {
    await Transaction.insertMany(transactions);
  }

  const netMajor = transactions.reduce(
    (total, transaction) =>
      transaction.type === "Income"
        ? total + transaction.amount
        : total - transaction.amount,
    0,
  );

  // Write the derived balance in minor units without going through the
  // schema setter a second time.
  await User.collection.updateOne(
    { _id: user._id },
    { $set: { balance: toMinorUnits(netMajor) } },
  );

  const items = DEMO_BUDGET.flatMap(([value, amount, type]) => {
    const category = byValue.get(value);
    if (!category) return [];

    return [{ category: snapshot(category), amount, type }];
  });

  if (items.length > 0) {
    const periodStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const periodEnd = new Date(
      now.getFullYear(),
      now.getMonth() + 1,
      0,
      23,
      59,
      59,
      999,
    );
    const income = transactions
      .filter((transaction) => transaction.type === "Income")
      .reduce((total, transaction) => total + transaction.amount, 0);

    await Budget.create({
      user: user._id,
      periodStart,
      periodEnd,
      income,
      items,
    });
  }

  await Goal.create({
    user: user._id,
    name: "Emergency fund",
    targetAmount: 500_000,
    targetDate: addMonths(now, 6),
    monthlyContribution: roundUpToNearest(500_000 / 6, 1_000),
  });
};
