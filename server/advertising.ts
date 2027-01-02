import { z } from "zod";
import { and, desc, eq } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { router, protectedProcedure, adminProcedure } from "./_core/trpc";
import { advertisingRequests as ads } from "../drizzle/schema";
import { requestFields, stages } from "../shared/advertising";
import { database } from "./buyers";
import { throttle } from "./portalAccess";

export const advertising = router({
  request: protectedProcedure
    .input(requestFields)
    .mutation(async ({ ctx, input }) => {
      throttle("ad-request:" + ctx.user.id, 5, 3600000);
      await (
        await database()
      )
        .insert(ads)
        .values({ ...input, owner: ctx.user.id });
      return { ok: true };
    }),
  list: protectedProcedure.query(async ({ ctx }) =>
    (await database())
      .select()
      .from(ads)
      .where(ctx.user.role === "admin" ? undefined : eq(ads.owner, ctx.user.id))
      .orderBy(desc(ads.id))
  ),
  update: adminProcedure
    .input(
      z.object({
        id: z.number().int().positive(),
        status: z.enum(stages),
        previous: z.enum(stages),
      })
    )
    .mutation(async ({ input }) => {
      const [result] = await (
        await database()
      )
        .update(ads)
        .set({ status: input.status })
        .where(and(eq(ads.id, input.id), eq(ads.status, input.previous)));
      if (!result.affectedRows)
        throw new TRPCError({
          code: "CONFLICT",
          message: "Refresh to see the latest status.",
        });
      return { ok: true };
    }),
});
