import { loadEnvConfig } from "@next/env";

// Next.js reads .env files by itself; drizzle-kit and the seed script do not.
// Import this file before "@/lib/env" in anything that runs outside Next.js.
// Variables already set in the shell win over .env files.
const isDevelopment = process.env.NODE_ENV !== "production";
loadEnvConfig(process.cwd(), isDevelopment);
