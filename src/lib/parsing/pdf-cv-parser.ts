import { z } from "zod";
import type { ExtractedCvSignals } from "@/types";

export const MAX_CV_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

export const pdfFileValidationSchema = z.object({
  name: z
    .string()
    .min(1, "Please select a PDF file.")
    .refine((name) => name.toLowerCase().endsWith(".pdf"), {
      message: "Only .pdf files are supported.",
    }),
  size: z
    .number()
    .positive("The selected file is empty.")
    .max(MAX_CV_FILE_BYTES, "PDF file must be 5 MB or smaller."),
  type: z
    .string()
    .refine(
      (mime) =>
        mime === "" ||
        mime === "application/pdf" ||
        mime === "application/x-pdf",
      {
        message: "Invalid file type. Please upload a valid PDF document.",
      }
    ),
});

export class CvParsingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CvParsingError";
  }
}

export function validatePdfFile(file: File): void {
  const result = pdfFileValidationSchema.safeParse({
    name: file.name,
    size: file.size,
    type: file.type,
  });

  if (!result.success) {
    const firstIssue = result.error.issues[0];
    throw new CvParsingError(firstIssue?.message ?? "Invalid PDF file.");
  }
}

interface PdfTextItemLike {
  str: string;
  hasEOL?: boolean;
}

function isPdfTextItem(item: unknown): item is PdfTextItemLike {
  return (
    typeof item === "object" &&
    item !== null &&
    "str" in item &&
    typeof (item as { str: unknown }).str === "string"
  );
}

/**
 * Extracts selectable text from a PDF ArrayBuffer in the browser using PDF.js.
 * Never fabricates content if a PDF is scanned/image-only or encrypted.
 */
export async function extractPdfTextWithPdfJs(
  buffer: ArrayBuffer
): Promise<{ rawText: string; pageCount: number }> {
  if (typeof window === "undefined") {
    throw new CvParsingError(
      "Client PDF extraction must run in the browser."
    );
  }

  let pdfjs: typeof import("pdfjs-dist");
  try {
    pdfjs = await import("pdfjs-dist");
  } catch {
    throw new CvParsingError(
      "Could not load the PDF.js parser. Please enter your profile manually."
    );
  }

  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

  let doc: Awaited<ReturnType<typeof pdfjs.getDocument>["promise"]>;
  try {
    const loadingTask = pdfjs.getDocument({
      data: new Uint8Array(buffer),
      useSystemFonts: true,
    });
    doc = await loadingTask.promise;
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    if (message.toLowerCase().includes("password")) {
      throw new CvParsingError(
        "This PDF is password-protected. Please upload an unlocked PDF or enter your profile manually."
      );
    }
    throw new CvParsingError(
      "Could not read this PDF file. It may be corrupted or unsupported. You can still enter your profile manually."
    );
  }

  const pageCount = doc.numPages;
  const pageTexts: string[] = [];

  try {
    for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
      const page = await doc.getPage(pageNumber);
      const content = await page.getTextContent();
      const parts: string[] = [];

      for (const item of content.items) {
        if (!isPdfTextItem(item)) continue;
        const text = item.str;
        if (text.length > 0) {
          parts.push(text);
        }
        parts.push(item.hasEOL ? "\n" : " ");
      }

      const pageString = parts
        .join("")
        .replace(/[ \t]+\n/g, "\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim();

      if (pageString.length > 0) {
        pageTexts.push(pageString);
      }
    }
  } finally {
    await doc.destroy();
  }

  const rawText = pageTexts.join("\n\n").trim();

  if (rawText.length === 0) {
    throw new CvParsingError(
      "No selectable text was found in this PDF (it may be a scanned image). Please enter your profile details manually."
    );
  }

  return { rawText, pageCount };
}

const KNOWN_SKILLS_VOCABULARY: readonly string[] = [
  "TypeScript",
  "JavaScript",
  "Python",
  "Java",
  "C++",
  "C#",
  "Go",
  "Rust",
  "SQL",
  "PostgreSQL",
  "MySQL",
  "MongoDB",
  "Redis",
  "React",
  "Next.js",
  "Node.js",
  "Express",
  "FastAPI",
  "Django",
  "Flask",
  "Spring Boot",
  "Tailwind CSS",
  "HTML",
  "CSS",
  "GraphQL",
  "REST API",
  "Docker",
  "Kubernetes",
  "AWS",
  "GCP",
  "Azure",
  "Supabase",
  "Firebase",
  "Git",
  "Linux",
  "Machine Learning",
  "Deep Learning",
  "PyTorch",
  "TensorFlow",
  "NLP",
  "Data Analysis",
  "Pandas",
  "NumPy",
  "Figma",
  "Product Management",
  "UI/UX",
  "System Design",
];

function escapeRegExp(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeDetectedUrl(rawUrl: string): string {
  const cleaned = rawUrl.replace(/[),.;]+$/, "");
  if (cleaned.startsWith("http://") || cleaned.startsWith("https://")) {
    return cleaned;
  }
  return `https://${cleaned}`;
}

type SectionKey = "education" | "experience" | "projects" | "achievements";

function classifyHeading(line: string): SectionKey | null {
  const normalized = line.trim().toLowerCase().replace(/[:\-–—]/g, "").trim();
  if (normalized.length === 0 || normalized.length > 48) return null;

  if (/^(education|academic background|academics)$/.test(normalized)) {
    return "education";
  }
  if (
    /^(experience|work experience|professional experience|employment|internships?)$/.test(
      normalized
    )
  ) {
    return "experience";
  }
  if (/^(projects|key projects|selected projects|personal projects)$/.test(normalized)) {
    return "projects";
  }
  if (/^(achievements|awards|honors|honours|accomplishments)$/.test(normalized)) {
    return "achievements";
  }
  return null;
}

function isOtherMajorHeading(line: string): boolean {
  const normalized = line.trim().toLowerCase().replace(/[:\-–—]/g, "").trim();
  return /^(skills|technical skills|summary|profile|certifications|publications|interests|languages|contact)$/.test(
    normalized
  );
}

/**
 * Conservatively surfaces only tokens and verbatim lines explicitly present
 * in extracted CV text. Never fabricates or infers unstated credentials.
 */
export function extractConservativeCvSignals(
  rawText: string,
  pageCount: number
): ExtractedCvSignals {
  const emailMatch = rawText.match(
    /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i
  );
  const detectedEmail = emailMatch ? emailMatch[0] : null;

  const linkedinMatch = rawText.match(
    /(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/[A-Za-z0-9_-]+(?:\/)?/i
  );
  const detectedLinkedinUrl = linkedinMatch
    ? normalizeDetectedUrl(linkedinMatch[0])
    : null;

  const githubMatch = rawText.match(
    /(?:https?:\/\/)?(?:www\.)?github\.com\/[A-Za-z0-9_-]+(?:\/)?/i
  );
  const detectedGithubUrl = githubMatch
    ? normalizeDetectedUrl(githubMatch[0])
    : null;

  const urlMatches = rawText.match(/https?:\/\/[^\s)>,;]+/gi) ?? [];
  const otherUrl = urlMatches.find((url) => {
    const lower = url.toLowerCase();
    return !lower.includes("linkedin.com") && !lower.includes("github.com");
  });
  const detectedWebsiteUrl = otherUrl ? normalizeDetectedUrl(otherUrl) : null;

  const detectedSkills = KNOWN_SKILLS_VOCABULARY.filter((skill) => {
    const escaped = escapeRegExp(skill);
    // Use boundary checks resilient to symbols like C++ / C# / Next.js
    const pattern = new RegExp(`(^|[^A-Za-z0-9_])${escaped}([^A-Za-z0-9_]|$)`, "i");
    return pattern.test(rawText);
  });

  const sections: Record<SectionKey, string[]> = {
    education: [],
    experience: [],
    projects: [],
    achievements: [],
  };

  let activeSection: SectionKey | null = null;
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  for (const line of lines) {
    const matchedHeading = classifyHeading(line);
    if (matchedHeading) {
      activeSection = matchedHeading;
      continue;
    }
    if (isOtherMajorHeading(line)) {
      activeSection = null;
      continue;
    }
    if (activeSection && sections[activeSection].length < 8) {
      sections[activeSection].push(line);
    }
  }

  return {
    rawText,
    pageCount,
    characterCount: rawText.length,
    detectedEmail,
    detectedLinkedinUrl,
    detectedGithubUrl,
    detectedWebsiteUrl,
    detectedSkills,
    educationLines: sections.education,
    experienceLines: sections.experience,
    projectLines: sections.projects,
    achievementLines: sections.achievements,
    extractedAt: new Date().toISOString(),
  };
}

export async function parseCvPdfFile(file: File): Promise<ExtractedCvSignals> {
  validatePdfFile(file);
  const buffer = await file.arrayBuffer();
  const { rawText, pageCount } = await extractPdfTextWithPdfJs(buffer);
  return extractConservativeCvSignals(rawText, pageCount);
}
