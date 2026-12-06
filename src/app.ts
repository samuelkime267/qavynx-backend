import express from "express";
import helmet from "helmet";
import authRouter from "./routes/auth.route";
import { errorMiddleware } from "./middleware/error.middleware";
import cookieParser from "cookie-parser";
import { FRONTEND_URL } from "./config/env";
import cors from "cors";
import passport from "passport";
import userRouter from "./routes/user.route";
import morgan from "morgan";
import categoryRouter from "./routes/category.route";
import "@/config/passport";
import transactionRouter from "./routes/transaction.route";
import budgetRouter from "./routes/budget.route";
import goalRouter from "./routes/goal.route";
import { apiLimiter } from "./middleware/rateLimit.middleware";

const app = express();

app.disable("x-powered-by");

app.use(helmet());
app.use(
  cors({
    origin: `${FRONTEND_URL}`,
    credentials: true,
  }),
);
app.use(passport.initialize());
app.use(express.json({ limit: "100kb" }));
app.use(express.urlencoded({ extended: true, limit: "100kb" }));
app.use(cookieParser());

if (process.env.NODE_ENV !== "test") {
  app.use(morgan("dev"));
}

app.use("/api", apiLimiter);
app.use("/api/v1/auth", authRouter);
app.use("/api/v1/user", userRouter);
app.use("/api/v1/category", categoryRouter);
app.use("/api/v1/transaction", transactionRouter);
app.use("/api/v1/budget", budgetRouter);
app.use("/api/v1/goal", goalRouter);

app.use(errorMiddleware);

export default app;
