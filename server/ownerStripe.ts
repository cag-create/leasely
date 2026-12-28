import {standalone} from "./redrock";
import { randomBytes } from "node:crypto";
import { parse } from "cookie";
import type { Express } from "express";
import Stripe from "stripe";
import { sdk } from "./_core/sdk";
import { getUserSubscription, linkRentDestination } from "./db";

const callback = "/api/stripe/owner/callback";
const cookie = "__Host-ownerStripe";
// Payout access is scoped separately from platform administration.
export function rentProfileEmail(email?: string | null) {
  const recipients =
    process.env.RENT_PROFILE_EMAILS ?? process.env.OWNER_EMAIL ?? "";
  return (
    !!email &&
    recipients
      .toLowerCase()
      .split(",")
      .map(e => e.trim())
      .includes(email.toLowerCase())
  );
}
export function isPlatformOwner(user: { email?: string | null; role: string }) {
  return user.role === "admin" && rentProfileEmail(user.email);
}

export function replaceableSetup(
  a: Pick<
    Stripe.Account,
    | "type"
    | "charges_enabled"
    | "payouts_enabled"
    | "details_submitted"
    | "metadata"
    | "capabilities"
  >,
  uid: number
) {
  return (
    a.type === "express" &&
    !a.details_submitted &&
    !a.charges_enabled &&
    !a.payouts_enabled &&
    a.capabilities?.transfers !== "active" &&
    a.metadata?.leaselyUserId === String(uid)
  );
}

export function existingAccountConfig() {
  if(standalone())return null;
  const client = process.env.STRIPE_CONNECT_CLIENT_ID;
  const target = process.env.REDROCK_STRIPE_ACCOUNT_ID;
  if (
    process.env.STRIPE_RENT_WEBHOOK_SECRET?.startsWith("whsec_") &&
    client &&
    /^ca_[a-zA-Z0-9]+$/.test(client) &&
    target &&
    /^acct_[a-zA-Z0-9]+$/.test(target) &&
    target !== process.env.STRIPE_PLATFORM_ACCOUNT_ID &&
    process.env.STRIPE_SECRET_KEY?.startsWith("sk_live_")
  ) {
    return { client, target };
  }
}
export function eligibleDestination(
  a: Pick<
    Stripe.Account,
    "id" | "type" | "payouts_enabled" | "charges_enabled" | "capabilities"
  >,
  target: string
) {
  return (
    a.id === target &&
    a.type === "standard" &&
    a.payouts_enabled &&
    a.charges_enabled &&
    a.capabilities?.transfers === "active"
  );
}
export function registerOwnerStripe(app: Express) {
  for (const path of ["/api/stripe/owner/start", callback]) {
    app.get(path, async (req, res) => {
      res.set({
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
      });
      const finish = (result: string) =>
        res.redirect("/payouts?stripe=" + result);
      try {
        const config = existingAccountConfig();
        const user = await sdk.authenticateRequest(req);
        if (!config || !isPlatformOwner(user) || !user.emailVerified)
          return finish("blocked");
        const sub = await getUserSubscription(user.id);
        if (sub?.tier !== "paid") return finish("blocked");
        const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
        const prior = sub.stripeConnectAccountId;
        if (
          prior &&
          (prior === config.target ||
            sub.stripeConnectStatus !== "pending" ||
            !replaceableSetup(await stripe.accounts.retrieve(prior), user.id))
        )
          return finish("blocked");
        const options = {
          httpOnly: true,
          secure: true,
          sameSite: "lax" as const,
          path: "/",
        };
        if (path !== callback) {
          const state = randomBytes(32).toString("hex");
          res.cookie(cookie, user.id + "." + state, {
            ...options,
            maxAge: 600000,
          });
          const query = new URLSearchParams({
            client_id: config.client,
            response_type: "code",
            scope: "read_write",
            redirect_uri: "https://keycove.net" + callback,
            state,
          });
          return res.redirect(
            "https://connect.stripe.com/oauth/authorize?" + query
          );
        }
        const { state, code } = req.query;
        const saved = parse(req.headers.cookie ?? "")[cookie];
        res.clearCookie(cookie, options);
        if (
          typeof state !== "string" ||
          !/^[a-f0-9]{64}$/.test(state) ||
          saved !== user.id + "." + state ||
          typeof code !== "string" ||
          !code
        )
          return finish("blocked");
        const grant = await stripe.oauth.token({
          grant_type: "authorization_code",
          code,
        });
        if (
          !grant.livemode ||
          grant.scope !== "read_write" ||
          grant.stripe_user_id !== config.target
        )
          return finish("mismatch");
        const account = await stripe.accounts.retrieve(config.target);
        if (!eligibleDestination(account, config.target))
          return finish("incomplete");
        if (!(await linkRentDestination(user.id, prior, config.target)))
          return finish("blocked");

        return finish("linked");
      } catch {
        return finish("blocked");
      }
    });
  }
}
