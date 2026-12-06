import { UserDocument } from "../../src/models/user.model";

declare global {
  namespace Express {
    // Passport types `req.user` as `Express.User`. Bind it to the hydrated
    // Mongoose user document so controllers get `_id`, `balance`, etc.
    interface User extends UserDocument {}
    interface Request {
      tokenExpiryDate?: Date;
      resource?: any;
    }
  }
}
