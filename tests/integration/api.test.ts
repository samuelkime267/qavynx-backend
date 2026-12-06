import request from "supertest";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import app from "@/app";
import Budget from "@/models/budget.model";
import Goal from "@/models/goal.model";
import Transaction from "@/models/transaction.model";
import User from "@/models/user.model";
import { insertDefaultCategories } from "@/utils";

let replSet: MongoMemoryReplSet | undefined;

const pastDate = () => new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

const register = async (suffix: string) => {
  const response = await request(app)
    .post("/api/v1/auth/register")
    .send({
      name: `Test User ${suffix}`,
      username: `testuser${suffix}`,
      email: `testuser${suffix}@example.com`,
      password: "Password1!",
    })
    .expect(201);

  return {
    response,
    token: response.body.data.token.accessToken as string,
    id: response.body.data.user._id as string,
  };
};

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

const createTransaction = (
  token: string,
  overrides: Record<string, unknown> = {},
) =>
  request(app)
    .post("/api/v1/transaction")
    .set(auth(token))
    .send({
      name: "Lunch",
      amount: 250,
      category: "food",
      type: "Expense",
      date: pastDate(),
      ...overrides,
    });

const getBalance = async (token: string) => {
  const response = await request(app)
    .get("/api/v1/user/balance")
    .set(auth(token))
    .expect(200);

  return response.body.data.balance as number;
};

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });

  await mongoose.connect(replSet.getUri());
}, 180_000);

afterAll(async () => {
  await mongoose.disconnect();
  await replSet?.stop();
});

beforeEach(async () => {
  const collections = mongoose.connection.collections;
  await Promise.all(
    Object.values(collections).map((collection) => collection.deleteMany({})),
  );
  await insertDefaultCategories(false);
});

describe("auth responses", () => {
  it("never returns the password hash or the refresh token in JSON", async () => {
    const { response } = await register("secrets");

    expect(response.body.data.user).not.toHaveProperty("password");
    expect(response.body.data.user).not.toHaveProperty(
      "emailVerificationToken",
    );
    expect(response.body.data.token).toEqual({
      accessToken: expect.any(String),
    });
    expect(response.body.data.token).not.toHaveProperty("refreshToken");
    expect(JSON.stringify(response.body)).not.toContain("Password1!");

    const cookie = response.headers["set-cookie"]?.[0] ?? "";
    expect(cookie).toContain("refreshToken=");
    expect(cookie.toLowerCase()).toContain("httponly");
  });

  it("does not reveal unknown emails on forgot-password", async () => {
    const response = await request(app)
      .post("/api/v1/auth/forgot-password")
      .send({ email: "nobody@example.com" })
      .expect(200);

    expect(response.body.success).toBe(true);
  });

  it("sends the OAuth callback back to the login page", async () => {
    // `error` makes Passport fail before any Google network call, so this
    // exercises the same-tab redirect without touching Google.
    const response = await request(app)
      .get("/api/v1/auth/google/callback?error=access_denied")
      .expect(302);

    expect(response.headers.location).toBe(
      "http://localhost:5173/auth/login?provider=google&error=Google+sign-in+was+cancelled.",
    );
    expect(response.headers["set-cookie"]).toBeUndefined();
  });

  it("starts a demo session without exposing credentials", async () => {
    const response = await request(app).post("/api/v1/auth/demo").expect(200);

    expect(response.body.data.user.email).toBe("demo@qavynx.app");
    expect(response.body.data.token.accessToken).toEqual(expect.any(String));
    expect(JSON.stringify(response.body)).not.toContain("password");
  });

  it("seeds the demo account once with sample data", async () => {
    const first = await request(app).post("/api/v1/auth/demo").expect(200);
    const token = first.body.data.token.accessToken as string;

    const user = await User.findOne({ email: "demo@qavynx.app" });
    expect(user).toBeTruthy();

    const raw = await mongoose.connection
      .collection("users")
      .findOne({ _id: user!._id });

    expect(raw?.balance).toBe(25_800_000);
    expect(await getBalance(token)).toBe(258_000);
    expect(await Transaction.countDocuments({ user: user!._id })).toBe(6);
    expect(await Budget.countDocuments({ user: user!._id })).toBe(1);
    expect(await Goal.countDocuments({ user: user!._id })).toBe(1);

    await request(app).post("/api/v1/auth/demo").expect(200);

    expect(await Transaction.countDocuments({ user: user!._id })).toBe(6);
    expect(await Budget.countDocuments({ user: user!._id })).toBe(1);
    expect(await Goal.countDocuments({ user: user!._id })).toBe(1);
  });
});

describe("ownership isolation", () => {
  it("does not let another user read, update or delete a transaction", async () => {
    const owner = await register("owner");
    const intruder = await register("intruder");

    const created = await createTransaction(owner.token).expect(200);
    const transactionId = created.body.data._id as string;

    await request(app)
      .get(`/api/v1/transaction/${transactionId}`)
      .set(auth(intruder.token))
      .expect(404);

    await request(app)
      .put(`/api/v1/transaction/${transactionId}`)
      .set(auth(intruder.token))
      .send({
        name: "Hijacked",
        amount: 1,
        category: "food",
        type: "Expense",
        date: pastDate(),
      })
      .expect(404);

    await request(app)
      .delete(`/api/v1/transaction/${transactionId}`)
      .set(auth(intruder.token))
      .expect(404);

    const stillThere = await request(app)
      .get(`/api/v1/transaction/${transactionId}`)
      .set(auth(owner.token))
      .expect(200);

    expect(stillThere.body.data.name).toBe("Lunch");
  });
});

describe("balance invariants", () => {
  it("stores the balance in integer minor units", async () => {
    const { token, id } = await register("minorunits");

    await createTransaction(token, {
      name: "Salary",
      amount: 12.34,
      category: "salary",
      type: "Income",
    }).expect(200);

    const raw = await mongoose.connection
      .collection("users")
      .findOne({ _id: new mongoose.Types.ObjectId(id) });

    expect(raw?.balance).toBe(1234);
    expect(Number.isInteger(raw?.balance)).toBe(true);
    expect(await getBalance(token)).toBe(12.34);
  });

  it("keeps the balance in sync through create, update and delete", async () => {
    const { token } = await register("balance");

    await createTransaction(token, {
      name: "Salary",
      amount: 1000,
      category: "salary",
      type: "Income",
    }).expect(200);
    expect(await getBalance(token)).toBe(1000);

    const expense = await createTransaction(token, { amount: 250 }).expect(
      200,
    );
    expect(await getBalance(token)).toBe(750);

    await request(app)
      .put(`/api/v1/transaction/${expense.body.data._id}`)
      .set(auth(token))
      .send({
        name: "Lunch",
        amount: 300,
        category: "food",
        type: "Expense",
        date: pastDate(),
      })
      .expect(200);
    expect(await getBalance(token)).toBe(700);

    await request(app)
      .delete(`/api/v1/transaction/${expense.body.data._id}`)
      .set(auth(token))
      .expect(200);
    expect(await getBalance(token)).toBe(1000);
  });

  it("rejects changing a transaction type because it would invert the balance", async () => {
    const { token } = await register("typechange");

    await createTransaction(token, {
      name: "Salary",
      amount: 1000,
      category: "salary",
      type: "Income",
    }).expect(200);

    const expense = await createTransaction(token, { amount: 100 }).expect(200);

    const response = await request(app)
      .put(`/api/v1/transaction/${expense.body.data._id}`)
      .set(auth(token))
      .send({
        name: "Lunch",
        amount: 100,
        category: "food",
        type: "Income",
        date: pastDate(),
      })
      .expect(400);

    expect(response.body.message).toMatch(/type cannot be changed/i);
    expect(await getBalance(token)).toBe(900);
  });
});

describe("goal contributions", () => {
  const createGoal = async (token: string) => {
    const response = await request(app)
      .post("/api/v1/goal")
      .set(auth(token))
      .send({
        name: "Emergency fund",
        targetAmount: 1000,
        targetDate: new Date(
          Date.now() + 180 * 24 * 60 * 60 * 1000,
        ).toISOString(),
      })
      .expect(200);

    return response.body.data._id as string;
  };

  it("refuses to debit more than the available balance", async () => {
    const { token } = await register("goalpoor");

    await createTransaction(token, {
      name: "Salary",
      amount: 100,
      category: "salary",
      type: "Income",
    }).expect(200);

    const goalId = await createGoal(token);

    const response = await request(app)
      .post(`/api/v1/goal/${goalId}/contribute`)
      .set(auth(token))
      .send({ amount: 150 })
      .expect(400);

    expect(response.body.message).toMatch(/insufficient balance/i);
    expect(await getBalance(token)).toBe(100);

    const goals = await request(app)
      .get("/api/v1/goal")
      .set(auth(token))
      .expect(200);
    expect(goals.body.data[0].saved).toBe(0);
  });

  it("debits the balance and writes the ledger entry together", async () => {
    const { token } = await register("goalrich");

    await createTransaction(token, {
      name: "Salary",
      amount: 100,
      category: "salary",
      type: "Income",
    }).expect(200);

    const goalId = await createGoal(token);

    const contribution = await request(app)
      .post(`/api/v1/goal/${goalId}/contribute`)
      .set(auth(token))
      .send({ amount: 40 })
      .expect(200);

    expect(contribution.body.data.goalId).toBe(goalId);
    expect(await getBalance(token)).toBe(60);

    const goals = await request(app)
      .get("/api/v1/goal")
      .set(auth(token))
      .expect(200);
    expect(goals.body.data[0].saved).toBe(40);
    expect(goals.body.data[0].remaining).toBe(960);
  });

  it("prevents two racing contributions from overdrawing the balance", async () => {
    const { token } = await register("goalrace");

    await createTransaction(token, {
      name: "Salary",
      amount: 100,
      category: "salary",
      type: "Income",
    }).expect(200);

    const goalId = await createGoal(token);

    const [first, second] = await Promise.all([
      request(app)
        .post(`/api/v1/goal/${goalId}/contribute`)
        .set(auth(token))
        .send({ amount: 60 }),
      request(app)
        .post(`/api/v1/goal/${goalId}/contribute`)
        .set(auth(token))
        .send({ amount: 60 }),
    ]);

    const statuses = [first.status, second.status].sort();
    expect(statuses).toEqual([200, 400]);
    expect(await getBalance(token)).toBe(40);
  });
});
