import { z } from "zod";
export const placements = [
  "Featured listing",
  "Local services",
  "Market sponsor",
] as const;
export const stages = [
  "Received",
  "In review",
  "Contacted",
  "Approved",
  "Closed",
] as const;
export const requestFields = z.object({
  business: z.string().trim().min(2).max(100),
  market: z.string().trim().min(2).max(100),
  placement: z.enum(placements),
  contact: z.string().trim().email().max(254),
  message: z.string().trim().max(600),
});
