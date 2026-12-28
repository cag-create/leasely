import { randomBytes } from "node:crypto";
import { parse } from "cookie";
import type { Express } from "express";
import Stripe from "stripe";
import { sdk } from "./_core/sdk";
import { getUserSubscription, setStripeConnectAccount } from "./db";

const callback = "/api/stripe/owner/callback";
const cookie = "__Host-ownerStripe";
export function isPlatformOwner(user: { email?: string | null; role: string }) {
  return (
    user.role === "admin" &&
    !!process.env.OWNER_EMAIL &&
    user.email?.toLowerCase() === process.env.OWNER_EMAIL.toLowerCase()
  );
}
export function existingAccountConfig() {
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
        if (sub?.tier !== "paid" || sub.stripeConnectAccountId)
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
        const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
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
        if ((await getUserSubscription(user.id))?.stripeConnectAccountId)
          return finish("blocked");
        await setStripeConnectAccount(user.id, config.target, "active");
        return finish("linked");
      } catch {
        return finish("blocked");
      }
    });
  }
}
