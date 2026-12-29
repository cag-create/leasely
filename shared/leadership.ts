export const leaders = ["CEO", "COO", "Chief of Staff"] as const;
export const departments = [
  "Partnerships",
  "Marketing",
  "Finance",
  "Engineering",
  "Support",
  "Operations",
  "Sales and Retention",
] as const;
export type Leader = (typeof leaders)[number];
export type Job = {
  department: (typeof departments)[number];
  assignment: string;
  report?: string;
  error?: boolean;
};
export type Turn = {
  requestId: string;
  thread: string;
  at: number;
  leader: Leader;
  message: string;
  delegate?: (typeof departments)[number];
  jobs: Job[];
  answer?: string;
  failed?: boolean;
  finished?: number;
  cost?: number;
};
export const cap = 1000000,
  reserve = 10000;
