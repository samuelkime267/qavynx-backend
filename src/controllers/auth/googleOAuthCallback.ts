import { FRONTEND_URL, IS_PROD } from "@/config/env";
import { UserDocument } from "@/models/user.model";
import { CustomError } from "@/types";
import { generateJwtToken } from "@/utils";
import { NextFunction, Request, Response } from "express";
import passport from "passport";

const loginPage = (params: Record<string, string>) => {
  const base = FRONTEND_URL.replace(/\/$/, "");
  return `${base}/auth/login?${new URLSearchParams(params).toString()}`;
};

/**
 * Google sign-in runs in the same tab, not a popup.
 *
 * A popup version used `window.opener.postMessage`, but Google's sign-in page
 * severs the opener relationship (verified in Chrome: `window.opener` is null
 * on accounts.google.com, and the opener's handle is already `closed: true`).
 * Nothing can be posted back, and polling from the opener cannot work either.
 *
 * So: set the httpOnly refresh cookie here, then send the browser back to the
 * login page. `AuthProvider` bootstraps from that cookie, gets an access token
 * and redirects to the dashboard; `useOAuth` surfaces `?error=` if we failed.
 */
export const googleOAuthCallback = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  passport.authenticate(
    "google",
    { session: false },
    (err: CustomError, user: UserDocument, info?: { message?: string }) => {
      if (err || !user) {
        const message =
          req.query.error === "access_denied"
            ? "Google sign-in was cancelled."
            : err?.message || info?.message || "Google sign-in failed.";

        return res.redirect(loginPage({ provider: "google", error: message }));
      }

      const token = generateJwtToken(user._id);

      res.cookie("refreshToken", token.refreshToken, {
        httpOnly: true,
        secure: IS_PROD,
        sameSite: IS_PROD ? "none" : "lax",
        maxAge: 30 * 24 * 60 * 60 * 1000,
        path: "/api/v1/auth",
      });

      return res.redirect(loginPage({ provider: "google" }));
    },
  )(req, res, next);
};

/* Popup variant: no longer usable, kept for reference.
 *
 * Helmet also blocked it until the CSP was relaxed with a nonce, and COOP had
 * to be `unsafe-none` to keep the opener — but Google severs the opener before
 * the callback ever loads, so there is nothing left to post to.
 */
// const sendPopup = (res: Response, payload: unknown) => {
//   const nonce = crypto.randomBytes(16).toString("base64");
//   res.setHeader("Content-Security-Policy", `default-src 'none'; script-src 'nonce-${nonce}'`);
//   res.setHeader("Cross-Origin-Opener-Policy", "unsafe-none");
//   return res.type("html").send(`
//     <script nonce="${nonce}">
//       window.opener?.postMessage(${JSON.stringify(payload)}, "*");
//       window.close();
//     </script>
//   `);
// };
