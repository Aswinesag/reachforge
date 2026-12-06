/**
 * Centralised configuration for ReachForge's deterministic founder matching model.
 * Weights sum to exactly 100 points and can be tuned independently of scoring code.
 */
export interface MatchingDimensionWeights {
  skillsOverlap: number;
  projectRelevance: number;
  experienceAndRole: number;
  industryPreference: number;
  startupStagePreference: number;
  locationPreference: number;
}

export const MATCHING_MODEL_VERSION = "v1.0-deterministic";

export const MATCHING_WEIGHTS: MatchingDimensionWeights = {
  skillsOverlap: 30,
  projectRelevance: 20,
  experienceAndRole: 20,
  industryPreference: 15,
  startupStagePreference: 10,
  locationPreference: 5,
};

export const TOTAL_MATCHING_WEIGHT =
  MATCHING_WEIGHTS.skillsOverlap +
  MATCHING_WEIGHTS.projectRelevance +
  MATCHING_WEIGHTS.experienceAndRole +
  MATCHING_WEIGHTS.industryPreference +
  MATCHING_WEIGHTS.startupStagePreference +
  MATCHING_WEIGHTS.locationPreference;

export const EVIDENCE_COVERAGE_THRESHOLDS = {
  highMinPercent: 75,
  moderateMinPercent: 50,
} as const;

/**
 * Canonical technology and skill aliases so case/formatting variants match accurately
 * without overly broad substring collisions.
 */
export const SKILL_ALIAS_MAP: Readonly<Record<string, string>> = {
  ts: "typescript",
  typescript: "typescript",
  js: "javascript",
  javascript: "javascript",
  ecmascript: "javascript",
  react: "react",
  reactjs: "react",
  "react.js": "react",
  next: "next.js",
  nextjs: "next.js",
  "next.js": "next.js",
  node: "node.js",
  nodejs: "node.js",
  "node.js": "node.js",
  py: "python",
  python: "python",
  postgres: "postgresql",
  postgresql: "postgresql",
  pg: "postgresql",
  sql: "sql",
  mysql: "mysql",
  mongodb: "mongodb",
  mongo: "mongodb",
  redis: "redis",
  graphql: "graphql",
  "rest api": "rest api",
  "rest apis": "rest api",
  restful: "rest api",
  rest: "rest api",
  tailwind: "tailwind css",
  tailwindcss: "tailwind css",
  "tailwind css": "tailwind css",
  docker: "docker",
  k8s: "kubernetes",
  kubernetes: "kubernetes",
  aws: "aws",
  "amazon web services": "aws",
  gcp: "gcp",
  "google cloud": "gcp",
  azure: "azure",
  linux: "linux",
  git: "git",
  github: "github",
  java: "java",
  golang: "go",
  go: "go",
  rust: "rust",
  cpp: "c++",
  "c++": "c++",
  csharp: "c#",
  "c#": "c#",
  pytorch: "pytorch",
  tensorflow: "tensorflow",
  ml: "machine learning",
  "machine learning": "machine learning",
  dl: "deep learning",
  "deep learning": "deep learning",
  nlp: "nlp",
  "natural language processing": "nlp",
  llm: "llm",
  llms: "llm",
  ai: "ai",
  "artificial intelligence": "ai",
  fastapi: "fastapi",
  django: "django",
  flask: "flask",
  supabase: "supabase",
  firebase: "firebase",
  figma: "figma",
};

/**
 * Curated domain keyword associations used strictly for evaluating project
 * alignment against documented startup sectors and descriptions.
 */
export const INDUSTRY_DOMAIN_KEYWORDS: Readonly<Record<string, readonly string[]>> = {
  fintech: [
    "fintech",
    "payment",
    "payments",
    "upi",
    "banking",
    "credit",
    "lending",
    "kyc",
    "stock",
    "trading",
    "brokerage",
    "ledger",
    "baas",
    "bnpl",
    "card",
  ],
  "saas & devtools": [
    "saas",
    "developer",
    "devtools",
    "low-code",
    "internal tool",
    "dashboard",
    "graphql",
    "api",
    "compliance",
    "security",
    "workflow",
    "automation",
    "onboarding",
    "hr",
    "hcm",
    "itsm",
  ],
  "ai & machine learning": [
    "ai",
    "llm",
    "agent",
    "agents",
    "voice",
    "speech",
    "tts",
    "stt",
    "nlp",
    "multimodal",
    "gpu",
    "inference",
    "model",
    "indic",
    "rag",
  ],
  healthtech: [
    "health",
    "healthtech",
    "medical",
    "imaging",
    "x-ray",
    "ct",
    "diagnostic",
    "diagnostics",
    "clinical",
    "screening",
    "thermal",
    "cancer",
    "healthcare",
  ],
  "climate & cleantech": [
    "climate",
    "cleantech",
    "solar",
    "rooftop",
    "ev",
    "electric vehicle",
    "battery",
    "charging",
    "energy",
    "clean",
  ],
  "b2b commerce & logistics": [
    "logistics",
    "freight",
    "supply chain",
    "fulfillment",
    "fleet",
    "warehouse",
    "b2b",
    "commerce",
  ],
  edtech: [
    "edtech",
    "education",
    "upskilling",
    "learning",
    "mentorship",
    "curriculum",
    "coding",
    "interview",
  ],
};

export const LOCATION_ALIASES: Readonly<Record<string, string>> = {
  bengaluru: "bengaluru",
  bangalore: "bengaluru",
  blr: "bengaluru",
  mumbai: "mumbai",
  bombay: "mumbai",
  "delhi ncr": "delhi ncr",
  delhi: "delhi ncr",
  "new delhi": "delhi ncr",
  gurugram: "delhi ncr",
  gurgaon: "delhi ncr",
  noida: "delhi ncr",
  hyderabad: "hyderabad",
  hyd: "hyderabad",
  pune: "pune",
  chennai: "chennai",
  madras: "chennai",
  remote: "remote",
  "remote (india)": "remote",
  india: "india",
};

export const STAGE_ADJACENCY: Readonly<Record<string, readonly string[]>> = {
  pre_seed: ["seed"],
  seed: ["pre_seed", "series_a"],
  series_a: ["seed", "series_b"],
  series_b: ["series_a", "growth"],
  growth: ["series_b"],
  bootstrapped: [],
  unknown: [],
};
