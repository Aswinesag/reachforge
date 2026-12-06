import { z } from "zod";
import {
  startupStageSchema,
  type ResearchStatus,
  type SourceKind,
  type StartupStage,
} from "@/types";

export const startupFilterSchema = z.object({
  query: z.string().trim().max(120).default(""),
  industry: z.string().trim().default("all"),
  stage: z.union([z.literal("all"), startupStageSchema]).default("all"),
  location: z.string().trim().default("all"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(9),
});

export type StartupDiscoveryFilters = z.infer<typeof startupFilterSchema>;

export function getStageLabel(stage: StartupStage): string {
  switch (stage) {
    case "pre_seed":
      return "Pre-Seed";
    case "seed":
      return "Seed";
    case "series_a":
      return "Series A";
    case "series_b":
      return "Series B";
    case "growth":
      return "Growth (Series C+)";
    case "bootstrapped":
      return "Bootstrapped";
    case "unknown":
      return "Stage unknown";
  }
}

export function getResearchStatusLabel(status: ResearchStatus): string {
  switch (status) {
    case "corroborated":
      return "Corroborated (2+ sources)";
    case "primary_sourced":
      return "Primary sourced";
    case "partial":
      return "Partial";
    case "unverified":
      return "Unverified";
  }
}

export function getSourceKindLabel(kind: SourceKind): string {
  switch (kind) {
    case "company_website":
      return "Official website";
    case "official_blog":
      return "Official blog";
    case "linkedin_public":
      return "Public LinkedIn";
    case "github_profile":
      return "GitHub repository";
    case "press_release":
      return "Press coverage";
    case "investor_directory":
      return "Investor / YC directory";
    case "dns_mx_record":
      return "DNS MX record";
    case "public_directory":
      return "Public directory";
    case "candidate_provided":
      return "Candidate provided";
  }
}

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
