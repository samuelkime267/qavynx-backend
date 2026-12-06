import mongoose from "mongoose";
import { MONGO_URL } from "@/config/env";

const MARKER_ID = "money-minor-units-v1";
const MINOR_UNITS = 100;

/**
 * One-off migration from major-unit numbers to integer minor units.
 * Runs inside a transaction and records a marker so it is safe to re-run.
 *
 * Do not run this against a populated database you have not backed up.
 */
const migrate = async () => {
  await mongoose.connect(MONGO_URL);
  const db = mongoose.connection.db;

  if (!db) throw new Error("Database connection not ready");

  const markers = db.collection("migrations");
  const alreadyApplied = await markers.findOne({ _id: MARKER_ID as never });
  if (alreadyApplied) {
    console.log(`Migration ${MARKER_ID} already applied. Nothing to do.`);
    await mongoose.disconnect();
    return;
  }

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      await db.collection("users").updateMany(
        {},
        [{ $set: { balance: { $multiply: ["$balance", MINOR_UNITS] } } }],
        { session },
      );

      await db.collection("transactions").updateMany(
        {},
        [
          {
            $set: {
              amount: { $multiply: ["$amount", MINOR_UNITS] },
              breakdowns: {
                $map: {
                  input: { $ifNull: ["$breakdowns", []] },
                  as: "breakdown",
                  in: {
                    $mergeObjects: [
                      "$$breakdown",
                      {
                        amount: {
                          $multiply: ["$$breakdown.amount", MINOR_UNITS],
                        },
                      },
                    ],
                  },
                },
              },
            },
          },
        ],
        { session },
      );

      await db.collection("goals").updateMany(
        {},
        [
          {
            $set: {
              targetAmount: {
                $multiply: ["$targetAmount", MINOR_UNITS],
              },
              monthlyContribution: {
                $multiply: ["$monthlyContribution", MINOR_UNITS],
              },
            },
          },
        ],
        { session },
      );

      await db.collection("budgets").updateMany(
        {},
        [
          {
            $set: {
              income: { $multiply: ["$income", MINOR_UNITS] },
              items: {
                $map: {
                  input: { $ifNull: ["$items", []] },
                  as: "item",
                  in: {
                    $mergeObjects: [
                      "$$item",
                      {
                        amount: {
                          $multiply: ["$$item.amount", MINOR_UNITS],
                        },
                      },
                    ],
                  },
                },
              },
            },
          },
        ],
        { session },
      );

      await markers.insertOne(
        {
          _id: MARKER_ID as never,
          appliedAt: new Date(),
          description: "Convert major-unit money fields to integer minor units",
        },
        { session },
      );
    });

    console.log(`Applied ${MARKER_ID}.`);
  } finally {
    await session.endSession();
    await mongoose.disconnect();
  }
};

migrate().catch((error) => {
  console.error("Money migration failed:", error);
  process.exitCode = 1;
});
