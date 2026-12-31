import { SignJWT, jwtVerify } from "jose";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { ENV } from "./_core/env";
import { sendEmail, vendorDispatchRequestEmail } from "./_core/email";
import { escapeText } from "./actionQueue";
import {
  createVendorDispatchRequest,
  getDispatchById,
  getVendorById,
  getWorkOrderById,
  updateVendorDispatchRequest,
  updateWorkOrder,
} from "./db";
import type {
  Vendor,
  WorkOrder,
  VendorDispatchRequest,
} from "../drizzle/schema";

export const dispatchAccess = {
  dispatchId: z.number().int().positive(),
  token: z.string().min(1).max(1600),
};
const audience = "keycove-contractor";
const unavailable = () =>
  new TRPCError({
    code: "NOT_FOUND",
    message: "Request unavailable. Ask the owner for a new link.",
  });
function key() {
  if (!ENV.cookieSecret)
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "Vendor links are unavailable.",
    });
  return new TextEncoder().encode(audience + ":" + ENV.cookieSecret);
}
export function availableVendor(v: Vendor) {
  return v.isActive === 1 && z.string().email().safeParse(v.email).success;
}
export async function recipient(dr: VendorDispatchRequest, owner: number) {
  if (!dr || dr.landlordUserId !== owner) throw unavailable();
  const [wo, vendor] = await Promise.all([
    getWorkOrderById(dr.workOrderId, owner),
    getVendorById(dr.vendorId),
  ]);
  if (!wo || !vendor || vendor.userId !== owner || !vendor.isActive)
    throw unavailable();
  return { wo, vendor, dr };
}
export async function verifyVendor(input: {
  dispatchId: number;
  token: string;
}) {
  const signed = await jwtVerify(input.token, key(), {
    algorithms: ["HS256"],
    audience,
    subject: String(input.dispatchId),
    requiredClaims: ["exp"],
  }).catch(() => null);
  if (!signed) throw unavailable();
  const dr = await getDispatchById(input.dispatchId);
  if (
    !dr ||
    dr.status === "no_response" ||
    signed.payload.vendor !== dr.vendorId ||
    signed.payload.order !== dr.workOrderId ||
    signed.payload.owner !== dr.landlordUserId
  )
    throw unavailable();
  const data = await recipient(dr, dr.landlordUserId);
  if (
    data.wo.status === "cancelled" ||
    data.wo.status === "resolved" ||
    data.vendor.email !== signed.payload.email
  )
    throw unavailable();
  return data;
}
export async function sendRequest(
  wo: WorkOrder,
  vendor: Vendor,
  existing?: VendorDispatchRequest
) {
  if (
    !availableVendor(vendor) ||
    vendor.userId !== wo.userId ||
    (existing &&
      (existing.workOrderId !== wo.id ||
        existing.vendorId !== vendor.id ||
        existing.landlordUserId !== wo.userId))
  )
    throw unavailable();
  // Reserve the response URL without granting access until mail is accepted.
  const id =
    existing?.id ??
    (await createVendorDispatchRequest({
      workOrderId: wo.id,
      vendorId: vendor.id,
      landlordUserId: wo.userId,
      status: "no_response",
    }));
  let accepted = false;
  try {
    const token = await new SignJWT({
      vendor: vendor.id,
      owner: wo.userId,
      order: wo.id,
      email: vendor.email,
    })
      .setProtectedHeader({ alg: "HS256" })
      .setAudience(audience)
      .setSubject(String(id))
      .setIssuedAt()
      .setExpirationTime("30d")
      .sign(key());
    const responseUrl =
      (process.env.VITE_APP_URL || "https://keycove.net") +
      "/vendor/respond/" +
      id +
      "#token=" +
      token;
    const approved = existing?.landlordApproved === 1;
    accepted = await sendEmail({
      to: vendor.email!,
      subject:
        (approved
          ? "Work approved"
          : wo.priority === "emergency"
            ? "Emergency repair request"
            : "Work request") +
        " — " +
        wo.title,
      html: approved
        ? "<p>Your bid was approved for " +
          escapeText(wo.title) +
          ".</p><p><a href='" +
          responseUrl +
          "'>Open inspection and completion reports</a></p>"
        : vendorDispatchRequestEmail({
            vendorName: vendor.name,
            propertyAddress: wo.propertyAddress || "Confirm with owner",
            issueTitle: wo.title,
            description: wo.description || "",
            priority: wo.priority || "medium",
            photos: wo.photos ? JSON.parse(wo.photos) : [],
            responseUrl,
            isEmergency: wo.priority === "emergency",
          }),
    });
  } catch {
    return false;
  }
  if (accepted && (!existing || existing.status === "no_response")) {
    await updateVendorDispatchRequest(id, {
      status: "sent",
      sentAt: new Date(),
    });
  }
  return accepted;
}
export async function requestBids(
  wo: WorkOrder,
  targets: Vendor[],
  reason?: WorkOrder["dispatchReason"],
  prior: VendorDispatchRequest[] = []
) {
  let dispatched = 0;
  for (const vendor of targets) {
    const retry = prior.find(
      b => b.vendorId === vendor.id && b.status === "no_response"
    );
    if (await sendRequest(wo, vendor, retry)) dispatched++;
  }
  if (dispatched)
    await updateWorkOrder(wo.id, wo.userId, {
      status: "dispatched",
      dispatchedAt: new Date(),
      dispatchReason: reason,
    });
  return {
    success: dispatched > 0,
    dispatched,
    failed: targets.length - dispatched,
  };
}

// The upload endpoint returns a path. Contractor emails need an absolute URL.
export const repairPhoto = z.union([
  z
    .string()
    .regex(/^\/uploads\/[a-zA-Z0-9_-]+\.(?:jpg|jpeg|webp|gif|png)$/i)
    .transform(
      path =>
        new URL(path, process.env.VITE_APP_URL || "https://keycove.net").href
    ),
  z
    .string()
    .url()
    .regex(/^https?:\/\//),
]);

// Lease imports can store a complete mailing address in the street field.
export function repairAddress(unit: {
  address?: string | null
  city?: string | null
  state?: string | null
}) {
  const street = unit.address?.trim() || ""
  const city = unit.city?.trim() || ""
  const state = unit.state?.trim() || ""
  const parts = street.replace(/\s+\d{5}(?:-\d{4})?$/, "").split(",").map(s => s.trim().toLowerCase())
  const last = parts[parts.length - 1]
  if (state && (last === state.toLowerCase() || (parts.length > 1 && last.endsWith(" " + state.toLowerCase())))) {
    return street
  }
  return [street, last === city.toLowerCase() ? "" : city, state].filter(Boolean).join(", ") || "Property to confirm"
}
