import { z } from "zod";
import { startupStageSchema, type StartupStage } from "@/types";

export const startupFilterSchema = z.object({
  query: z.string().trim().max(120).default(""),
  industry: z.string().trim().default("all"),
  stage: z.union([z.literal("all"), startupStageSchema]).default("all"),
  location: z.string().trim().default("all"),
});

export type StartupDiscoveryFilters = z.infer<typeof startupFilterSchema>;

export const INDUSTRY_OPTIONS: readonly string[] = [
  "Fintech",
  "SaaS & DevTools",
  "AI & Machine Learning",
  "HealthTech",
  "Climate & CleanTech",
  "EdTech",
  "B2B Commerce & Logistics",
  "Consumer Tech",
];

export const STARTUP_STAGE_OPTIONS: readonly {
  value: StartupStage;
  label: string;
}[] = [
  { value: "pre_seed", label: "Pre-Seed" },
  { value: "seed", label: "Seed" },
  { value: "series_a", label: "Series A" },
  { value: "series_b", label: "Series B" },
  { value: "growth", label: "Growth" },
  { value: "bootstrapped", label: "Bootstrapped" },
];

export const INDIAN_HUB_LOCATION_OPTIONS: readonly string[] = [
  "Bengaluru",
  "Mumbai",
  "Delhi NCR",
  "Hyderabad",
  "Pune",
  "Chennai",
  "Remote (India)",
];

export const ROLE_SUGGESTIONS: readonly string[] = [
  "Founding Engineer",
  "Full-Stack Engineer",
  "Backend Engineer",
  "Frontend Engineer",
  "ML / AI Engineer",
  "Product Intern",
  "Software Engineering Intern",
  "Product Engineer",
];
