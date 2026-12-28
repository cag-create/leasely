import { and, eq } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import {
  associationSites as a,
  userSubscriptions as sub,
} from "../../drizzle/schema";
import { hoaSlug, siteInput } from "../../shared/sites";
import { publicProcedure, router } from "../_core/trpc";
import { database, pro } from "../buyers";
const verified = pro.use(async ({ ctx, next }) => {
  if (!ctx.user.emailVerified)
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Verify your email before managing an association site.",
    });
  return next({ ctx });
});
export const sites = router({
  mine: verified.query(async ({ ctx }) =>
    (await database()).select().from(a).where(eq(a.owner, ctx.user.id))
  ),
  save: verified.input(siteInput).mutation(async ({ ctx, input }) => {
    const { existing, authorized, published, slug, ...fields } = input;
    const db = await database(),
      owner = ctx.user.id;
    const changes = { ...fields, published: Number(published) };
    if (existing) {
      const where = and(eq(a.slug, slug), eq(a.owner, owner));
      const [row] = await db.select({ slug: a.slug }).from(a).where(where);
      if (!row) throw new TRPCError({ code: "NOT_FOUND" });
      await db.update(a).set(changes).where(where);
    } else {
      try {
        await db.insert(a).values({ ...changes, slug, owner });
      } catch (e: any) {
        if ((e.cause ?? e).code === "ER_DUP_ENTRY")
          throw new TRPCError({
            code: "CONFLICT",
            message: "This address is taken. Choose a different name.",
          });
        throw e;
      }
    }
    return { slug };
  }),
  public: publicProcedure.input(hoaSlug).query(async ({ input }) => {
    const [site] = await (
      await database()
    )
      .select({
        name: a.name,
        description: a.description,
        email: a.email,
        phone: a.phone,
        instructions: a.instructions,
        color: a.color,
        paymentUrl: a.paymentUrl,
      })
      .from(a)
      .innerJoin(sub, eq(sub.userId, a.owner))
      .where(and(eq(a.slug, input), eq(a.published, 1), eq(sub.tier, "paid")));
    if (!site) throw new TRPCError({ code: "NOT_FOUND" });
    return site;
  }),
});
