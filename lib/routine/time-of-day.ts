// Shared by the DB schema, Zod schemas and the client-side routine UI, so this
// module must stay free of server-only imports.
export const TIMES_OF_DAY = ["am", "pm"] as const;
export type TimeOfDay = (typeof TIMES_OF_DAY)[number];
