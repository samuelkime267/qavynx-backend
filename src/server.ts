import app from "./app";
import { connectDb } from "./config/db";
import { PORT } from "./config/env";

connectDb(() => {
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });
});
