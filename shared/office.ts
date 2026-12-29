export const desks = [
  ["Partnerships", "Compare active rentals across three target cities."],
  ["Growth Marketing", "Prepare an invitation for the priority market."],
  ["Finance", "Measure active listings per invitation."],
  ["Product and Engineering", "Review the latest site checks."],
  ["Customer Success", "Check support volume and recorded replies."],
  ["Operations and Compliance", "Check repairs and missing photos."],
  ["Chief of Staff", "Consolidate department reports and set priorities."],
  ["CEO", "Deliver the owner briefing."],
] as const;
export type Desk = {
  state: "queued" | "working" | "ready" | "failed";
  start?: number;
  end?: number;
  text?: string;
};
export type OfficeRun = {
  started: number;
  finished?: number;
  desks: Desk[];
  facts: Record<string, string | number>;
  events: { at: number; desk: number; message: string }[];
};
export const destination = (i: number) =>
  i === 7 ? "Chad" : i === 6 ? "CEO" : "Chief of Staff";
