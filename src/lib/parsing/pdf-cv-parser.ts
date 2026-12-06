import { z } from "zod";
import type {
  CandidateEducation,
  CandidateExperienceItem,
  CandidateProjectItem,
  ExtractedCvSignals,
} from "../../types";
import {
  candidateExperienceItemSchema,
  candidateProjectItemSchema,
  optionalHttpUrlSchema,
} from "../../types";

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
  width?: number;
  transform?: number[];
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
 * Extracts selectable text and link annotations from a PDF ArrayBuffer in the browser using PDF.js.
 * Uses vertical/horizontal coordinate shifts so visual lines remain intact even when hasEOL is omitted.
 */
export async function extractPdfTextWithPdfJs(
  buffer: ArrayBuffer
): Promise<{ rawText: string; pageCount: number; annotationUrls: string[] }> {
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
  const annotationUrlSet = new Set<string>();

  try {
    for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
      const page = await doc.getPage(pageNumber);
      const content = await page.getTextContent();
      const parts: string[] = [];

      let lastY: number | null = null;
      let lastX: number | null = null;
      let lastEndX: number | null = null;

      for (const item of content.items) {
        if (!isPdfTextItem(item)) continue;
        const text = item.str;
        const tx = Array.isArray(item.transform) ? item.transform : null;
        const itemX = tx && typeof tx[4] === "number" ? tx[4] : null;
        const itemY = tx && typeof tx[5] === "number" ? tx[5] : null;
        const itemWidth = typeof item.width === "number" ? item.width : null;

        const prevPart = parts[parts.length - 1];
        if (itemY !== null && lastY !== null && Math.abs(itemY - lastY) > 3.5) {
          if (prevPart !== undefined && !prevPart.endsWith("\n")) {
            parts.push("\n");
          }
        } else if (
          prevPart !== undefined &&
          !prevPart.endsWith("\n") &&
          !prevPart.endsWith(" ")
        ) {
          const movedToPrevColOrGap =
            itemX === null ||
            lastEndX === null ||
            itemX - lastEndX > 1.5 ||
            (lastX !== null && itemX < lastX - 2);
          if (movedToPrevColOrGap) {
            parts.push(" ");
          }
        }

        if (text.length > 0) {
          parts.push(text);
        }
        if (item.hasEOL) {
          parts.push("\n");
        }

        if (itemY !== null) {
          lastY = itemY;
        }
        if (itemX !== null) {
          lastX = itemX;
          lastEndX = itemWidth !== null ? itemX + itemWidth : null;
        } else {
          lastEndX = null;
        }
      }

      const pageString = parts
        .join("")
        .replace(/[ \t]+\n/g, "\n")
        .replace(/[ \t]{2,}/g, " ")
        .replace(/\n{3,}/g, "\n\n")
        .trim();

      if (pageString.length > 0) {
        pageTexts.push(pageString);
      }

      try {
        const annotations = await page.getAnnotations();
        for (const ann of annotations) {
          if (
            typeof ann === "object" &&
            ann !== null &&
            "url" in ann &&
            typeof (ann as { url?: unknown }).url === "string"
          ) {
            const url = (ann as { url: string }).url.trim();
            if (
              url.startsWith("http://") ||
              url.startsWith("https://") ||
              url.startsWith("mailto:")
            ) {
              annotationUrlSet.add(url);
            }
          }
        }
      } catch {
        // Non-fatal: continue if a PDF has unreadable link annotations.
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

  return { rawText, pageCount, annotationUrls: Array.from(annotationUrlSet) };
}

const KNOWN_SKILLS_VOCABULARY: readonly string[] = [
  "TypeScript",
  "JavaScript",
  "Python",
  "Java",
  "C++",
  "C#",
  "Golang",
  "Rust",
  "SQL",
  "PostgreSQL",
  "MySQL",
  "SQLite",
  "MongoDB",
  "Redis",
  "Prisma",
  "React",
  "React Native",
  "Next.js",
  "Vue.js",
  "Angular",
  "Svelte",
  "Node.js",
  "Express",
  "NestJS",
  "FastAPI",
  "Django",
  "Flask",
  "Spring Boot",
  "Tailwind CSS",
  "HTML",
  "CSS",
  "Redux",
  "GraphQL",
  "REST API",
  "gRPC",
  "Docker",
  "Kubernetes",
  "Terraform",
  "CI/CD",
  "GitHub Actions",
  "AWS",
  "GCP",
  "Azure",
  "Supabase",
  "Firebase",
  "Vercel",
  "Git",
  "Linux",
  "Machine Learning",
  "Deep Learning",
  "PyTorch",
  "TensorFlow",
  "Scikit-learn",
  "LLM",
  "RAG",
  "LangChain",
  "NLP",
  "Computer Vision",
  "Data Analysis",
  "Pandas",
  "NumPy",
  "Spark",
  "Kafka",
  "Figma",
  "Product Management",
  "UI/UX",
  "System Design",
  "Playwright",
  "Jest",
  "Vitest",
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

function makeParsedItemId(prefix: string, index: number, seed: string): string {
  const cleanSeed = seed
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);
  return `cv-${prefix}-${index + 1}-${cleanSeed || "item"}`;
}

type SectionKey =
  | "summary"
  | "skills"
  | "education"
  | "experience"
  | "internships"
  | "projects"
  | "achievements"
  | "other";

function normalizeHeadingText(line: string): string {
  return line
    .trim()
    .replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, "")
    .replace(/[:\-–—_]+/g, " ")
    .replace(/\s+/g, " ")
    .toLowerCase();
}

function classifyHeading(line: string): SectionKey | null {
  const trimmed = line.trim();
  if (trimmed.length === 0 || trimmed.length > 52 || trimmed.endsWith(".")) {
    return null;
  }

  const normalized = normalizeHeadingText(trimmed);
  if (!normalized || normalized.split(" ").length > 5) {
    return null;
  }

  if (
    /^(summary|professional summary|profile|about|about me|objective|career objective)$/.test(
      normalized
    )
  ) {
    return "summary";
  }
  if (
    /^(skills|technical skills|core competencies|tech stack|technologies|skills and tools|programming languages)$/.test(
      normalized
    )
  ) {
    return "skills";
  }
  if (/^(education|academic background|academics|qualifications)$/.test(normalized)) {
    return "education";
  }
  if (/^(internships?|internship experience|industrial training)$/.test(normalized)) {
    return "internships";
  }
  if (
    /^(experience|work experience|professional experience|employment|employment history|career history)$/.test(
      normalized
    )
  ) {
    return "experience";
  }
  if (
    /^(projects|key projects|selected projects|personal projects|academic projects|featured projects)$/.test(
      normalized
    )
  ) {
    return "projects";
  }
  if (
    /^(achievements|awards|honors|honours|accomplishments|awards and achievements|honors and awards)$/.test(
      normalized
    )
  ) {
    return "achievements";
  }
  if (
    /^(certifications|certificates|publications|interests|hobbies|languages|contact|references|extracurricular|coursework|relevant coursework)$/.test(
      normalized
    )
  ) {
    return "other";
  }

  return null;
}

function isBulletLine(line: string): boolean {
  return /^(?:[•●▪◦‣*-]|–\s+|—\s+)/.test(line.trim());
}

function stripBulletPrefix(line: string): string {
  return line.trim().replace(/^(?:[•●▪◦‣*-]|–|—)\s*/, "").trim();
}

function extractMatchingSkills(text: string): string[] {
  return KNOWN_SKILLS_VOCABULARY.filter((skill) => {
    const escaped = escapeRegExp(skill);
    // Keep "Go" case-sensitive so prose like "go to" is never misclassified.
    const flags = skill === "Go" ? "" : "i";
    const pattern = new RegExp(
      `(^|[^A-Za-z0-9_])${escaped}([^A-Za-z0-9_]|$)`,
      flags
    );
    return pattern.test(text);
  });
}

function extractSkillsFromSectionLines(skillLines: string[]): string[] {
  const results: string[] = [];
  for (const rawLine of skillLines) {
    const line = stripBulletPrefix(rawLine);
    const colonIdx = line.indexOf(":");
    const content =
      colonIdx > 0 && colonIdx < 32 ? line.slice(colonIdx + 1) : line;

    const tokens = content
      .split(/[,|•·/]/)
      .map((token) => token.trim().replace(/^[(\s]+|[).\s]+$/g, ""))
      .filter(Boolean);

    for (const token of tokens) {
      if (
        token.length >= 2 &&
        token.length <= 36 &&
        token.split(/\s+/).length <= 4 &&
        !/[@]|https?:\/\//i.test(token) &&
        !/^\d{4}$/.test(token)
      ) {
        results.push(token);
      }
    }
  }
  return results;
}

function deduplicateCaseInsensitive(items: string[], max = 50): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const clean = item.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= max) break;
  }
  return out;
}

function toDisplayNameCase(value: string): string {
  const words = value.trim().split(/\s+/);
  if (words.every((w) => w === w.toUpperCase())) {
    return words
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(" ");
  }
  return value.trim();
}

function extractFullName(headerLines: string[]): string | null {
  for (const rawLine of headerLines.slice(0, 8)) {
    const candidate = rawLine.split(/\s*[|•·]\s*/)[0]?.trim() ?? "";
    if (candidate.length < 3 || candidate.length > 60) continue;
    if (/[@\d]|https?:\/\/|www\.|linkedin|github/i.test(candidate)) continue;
    if (/^(resume|curriculum vitae|cv|portfolio|contact)$/i.test(candidate)) {
      continue;
    }

    const words = candidate.split(/\s+/);
    if (words.length < 2 || words.length > 5) continue;
    if (
      !words.every((word) => /^[A-Z][A-Za-z'.-]*$/.test(word))
    ) {
      continue;
    }

    return toDisplayNameCase(candidate);
  }
  return null;
}

const DEGREE_PATTERN =
  /\b(?:Bachelor\s+of\s+(?:Technology|Engineering|Science|Arts|Business\s+Administration|Computer\s+Applications)|Master\s+of\s+(?:Technology|Engineering|Science|Business\s+Administration|Computer\s+Applications)|Integrated\s+M\.?\s*Tech|Dual\s+Degree|B\.?\s*Tech|M\.?\s*Tech|B\.?\s*E\.?|M\.?\s*E\.?|B\.?\s*Sc\.?|M\.?\s*Sc\.?|B\.?\s*Des\.?|M\.?\s*Des\.?|B\.?\s*C\.?\s*A\.?|M\.?\s*C\.?\s*A\.?|M\.?\s*B\.?\s*A\.?|B\.?\s*B\.?\s*A\.?|Ph\.?\s*D\.?)\b/i;

const INSTITUTION_PATTERN =
  /\b(?:Institute|University|College|IIT|NIT|IIIT|BITS|VIT|SRM|Manipal|School\s+of|Academy|Polytechnic)\b/i;

function stripDateAndScoreNoise(value: string): string {
  return value
    .replace(
      /(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s*\d{4}\s*[-–—to]+\s*(?:Present|Expected|Current|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s*\d{4})/gi,
      ""
    )
    .replace(/(?:19|20)\d{2}\s*[-–—to]+\s*(?:Present|Expected|Current|(?:19|20)\d{2})/gi, "")
    .replace(/\b(?:CGPA|GPA|CPI|Percentage)\s*[:\-]?\s*\d+(?:\.\d+)?(?:\s*\/\s*\d+(?:\.\d+)?)?%?/gi, "")
    .replace(/\s*[|•·]\s*$/g, "")
    .replace(/^\s*[|•·]\s*/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function extractEducationDetails(educationLines: string[]): CandidateEducation | null {
  if (educationLines.length === 0) return null;

  // Prefer the first higher-education block (stop before Class XII / High School if college lines already matched)
  const relevantLines: string[] = [];
  for (const rawLine of educationLines) {
    const clean = stripBulletPrefix(rawLine);
    if (
      relevantLines.length > 0 &&
      /\b(?:high\s*school|senior\s*secondary|secondary|class\s*x(?:ii)?|12th|10th|cbse|icse)\b/i.test(
        clean
      )
    ) {
      break;
    }
    relevantLines.push(clean);
  }

  const joined = relevantLines.join("\n");

  let institution = "";
  let degree = "";
  let fieldOfStudy = "";
  let graduationYear: number | null = null;

  // Graduation year: prefer the latest year inside a range or after Expected/Class of
  const yearRangeMatch = joined.match(
    /(?:19[89]\d|20[0-3]\d)\s*[-–—to]+\s*(20[0-3]\d|19[89]\d)/
  );
  if (yearRangeMatch?.[1]) {
    graduationYear = Number(yearRangeMatch[1]);
  } else {
    const allYears = Array.from(joined.matchAll(/\b(19[89]\d|20[0-3]\d)\b/g)).map((m) =>
      Number(m[1])
    );
    if (allYears.length > 0) {
      graduationYear = Math.max(...allYears);
    }
  }

  for (const line of relevantLines) {
    const degreeMatch = line.match(DEGREE_PATTERN);
    if (degreeMatch && !degree) {
      degree = degreeMatch[0].replace(/\s+/g, " ").trim().slice(0, 120);

      const afterDegree = line.slice(
        (degreeMatch.index ?? 0) + degreeMatch[0].length
      );
      const branchMatch = afterDegree.match(
        /^\s*(?:in|of|[-–—,:(])\s*([^|;\n)]+)/i
      );
      if (branchMatch?.[1]) {
        const cleanedField = stripDateAndScoreNoise(branchMatch[1])
          .replace(/[,;:\-]+$/, "")
          .trim();
        if (
          cleanedField.length >= 2 &&
          !/^\d/.test(cleanedField) &&
          !INSTITUTION_PATTERN.test(cleanedField)
        ) {
          fieldOfStudy = cleanedField.slice(0, 120);
        }
      }
    }

    if (!institution && INSTITUTION_PATTERN.test(line)) {
      const firstPart = line.split(/\s*[|•·]\s*/)[0] ?? line;
      const beforeDegree = degreeMatch && (degreeMatch.index ?? 0) > 4
        ? firstPart.slice(0, degreeMatch.index)
        : firstPart;
      const cleanedInstitution = stripDateAndScoreNoise(beforeDegree)
        .replace(/[,;:\-–—]+$/, "")
        .trim();
      if (cleanedInstitution.length >= 2) {
        institution = cleanedInstitution.slice(0, 160);
      }
    }
  }

  const firstRelevant = relevantLines[0];
  if (!institution && firstRelevant) {
    const fallbackLine = stripDateAndScoreNoise(
      firstRelevant.split(/\s*[|•·]\s*/)[0] ?? firstRelevant
    );
    if (fallbackLine && fallbackLine !== degree) {
      institution = fallbackLine.slice(0, 160);
    }
  }

  if (!institution && !degree && !fieldOfStudy && graduationYear === null) {
    return null;
  }

  return {
    institution,
    degree,
    fieldOfStudy,
    graduationYear,
  };
}

const DATE_RANGE_PATTERN =
  /(?:(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s*(?:\d{4}|'\d{2})|(?:Spring|Summer|Fall|Winter)\s+\d{4}|(?:19|20)\d{2})\s*(?:[-–—]|to)\s*(?:Present|Current|Ongoing|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s*(?:\d{4}|'\d{2})|(?:19|20)\d{2})/i;

const SINGLE_DATE_PATTERN =
  /(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+\d{4}/i;

const ROLE_TITLE_PATTERN =
  /\b(?:intern(?:ship)?|engineer|developer|designer|analyst|manager|lead|associate|consultant|researcher|fellow|architect|scientist|founder|co-founder|coordinator|trainee|specialist|head|president|tutor|mentor|ta|teaching assistant|sde)\b/i;

function extractPeriod(text: string): { period: string; remaining: string } {
  const rangeMatch = text.match(DATE_RANGE_PATTERN);
  if (rangeMatch?.[0]) {
    return {
      period: rangeMatch[0].trim().slice(0, 80),
      remaining: text.replace(rangeMatch[0], " ").trim(),
    };
  }

  const singleMatch = text.match(SINGLE_DATE_PATTERN);
  if (singleMatch?.[0]) {
    return {
      period: singleMatch[0].trim().slice(0, 80),
      remaining: text.replace(singleMatch[0], " ").trim(),
    };
  }

  return { period: "", remaining: text };
}

function splitRoleAndOrganization(
  headerLines: string[]
): { role: string; organization: string; period: string } | null {
  const combined = headerLines.join(" | ");
  const { period } = extractPeriod(combined);

  const rawSegments: string[] = [];
  for (const line of headerLines) {
    const cleanedLine = extractPeriod(line)
      .remaining.replace(/^[\s|•·\-–—]+|[\s|•·\-–—]+$/g, "")
      .trim();
    if (!cleanedLine) continue;

    const parts = cleanedLine
      .split(/\s*(?:\||•|·|—|–|\s+at\s+|\s+-\s+)\s*/i)
      .map((part) => part.replace(/^[,;\s]+|[,;\s]+$/g, "").trim())
      .filter(Boolean);

    rawSegments.push(...parts);
  }

  let segments = rawSegments.filter((seg) => !/^(?:remote|hybrid|india)$/i.test(seg));
  const onlySegment = segments[0];
  if (segments.length === 1 && onlySegment && onlySegment.includes(",")) {
    const commaParts = onlySegment
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (commaParts.length >= 2) {
      segments = commaParts;
    }
  }

  const first = segments[0];
  const second = segments[1];
  if (!first || !second) {
    return null;
  }

  const firstIsRole = ROLE_TITLE_PATTERN.test(first);
  const secondIsRole = ROLE_TITLE_PATTERN.test(second);

  let role = first;
  let organization = second;

  if (!firstIsRole && secondIsRole) {
    role = second;
    organization = first;
  }

  role = role.slice(0, 120).trim();
  organization = organization.slice(0, 120).trim();

  if (!role || !organization) {
    return null;
  }

  return { role, organization, period };
}

function extractExperienceItems(
  lines: string[],
  forceInternship: boolean
): {
  workExperience: CandidateExperienceItem[];
  internships: CandidateExperienceItem[];
} {
  interface RawBlock {
    headers: string[];
    bullets: string[];
  }

  const blocks: RawBlock[] = [];
  let current: RawBlock | null = null;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    if (isBulletLine(trimmed)) {
      if (!current) {
        current = { headers: [], bullets: [] };
        blocks.push(current);
      }
      current.bullets.push(stripBulletPrefix(trimmed));
      continue;
    }

    const hasDate =
      DATE_RANGE_PATTERN.test(trimmed) || SINGLE_DATE_PATTERN.test(trimmed);
    const firstHeader = current?.headers[0];
    const shouldStartNew =
      current === null ||
      current.bullets.length > 0 ||
      current.headers.length >= 2 ||
      (firstHeader !== undefined &&
        hasDate &&
        (DATE_RANGE_PATTERN.test(firstHeader) ||
          SINGLE_DATE_PATTERN.test(firstHeader)));

    if (shouldStartNew) {
      current = { headers: [trimmed], bullets: [] };
      blocks.push(current);
    } else if (current) {
      current.headers.push(trimmed);
    }
  }

  const workExperience: CandidateExperienceItem[] = [];
  const internships: CandidateExperienceItem[] = [];

  for (const block of blocks) {
    if (block.headers.length === 0) continue;
    const parsedHeader = splitRoleAndOrganization(block.headers);
    if (!parsedHeader) continue;

    const highlights = block.bullets.join("\n").slice(0, 1000).trim();
    const isIntern =
      forceInternship ||
      /\bintern(?:ship)?\b|\btrainee\b|\bsummer\s+analyst\b/i.test(
        parsedHeader.role
      );

    const itemResult = candidateExperienceItemSchema.safeParse({
      id: makeParsedItemId(
        isIntern ? "intern" : "work",
        isIntern ? internships.length : workExperience.length,
        `${parsedHeader.role}-${parsedHeader.organization}`
      ),
      role: parsedHeader.role,
      organization: parsedHeader.organization,
      period: parsedHeader.period,
      highlights,
    });

    if (!itemResult.success) continue;
    if (isIntern) {
      if (internships.length < 20) internships.push(itemResult.data);
    } else if (workExperience.length < 20) {
      workExperience.push(itemResult.data);
    }
  }

  return { workExperience, internships };
}

function extractProjectItems(projectLines: string[]): CandidateProjectItem[] {
  interface RawProjectBlock {
    header: string | null;
    lines: string[];
  }

  const blocks: RawProjectBlock[] = [];
  let current: RawProjectBlock | null = null;

  for (const rawLine of projectLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    if (isBulletLine(trimmed)) {
      if (!current) {
        current = { header: null, lines: [] };
        blocks.push(current);
      }
      current.lines.push(stripBulletPrefix(trimmed));
      continue;
    }

    if (
      current === null ||
      current.lines.length > 0 ||
      current.header !== null
    ) {
      current = { header: trimmed, lines: [] };
      blocks.push(current);
    }
  }

  const projects: CandidateProjectItem[] = [];

  for (const block of blocks) {
    if (!block.header && block.lines.length === 0) continue;

    const combinedText = [block.header ?? "", ...block.lines]
      .filter(Boolean)
      .join("\n");

    const urlMatch = combinedText.match(
      /(?:https?:\/\/[^\s)>,;]+|(?:www\.)?github\.com\/[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)?)/i
    );
    const candidateUrl = urlMatch ? normalizeDetectedUrl(urlMatch[0]) : "";
    const url = optionalHttpUrlSchema.safeParse(candidateUrl).success
      ? candidateUrl
      : "";

    let name = "";
    const extraTechTokens: string[] = [];

    if (block.header) {
      const cleanedHeader = extractPeriod(block.header)
        .remaining.replace(urlMatch?.[0] ?? "", "")
        .trim();
      const parts = cleanedHeader
        .split(/\s*(?:\||—|–)\s*/)
        .map((p) => p.trim())
        .filter(Boolean);
      name = (parts[0] ?? cleanedHeader).replace(/[|,:\-–—]+$/, "").trim();

      if (parts.length > 1) {
        for (const techGroup of parts.slice(1)) {
          for (const token of techGroup.split(/[,/]/)) {
            const clean = token.trim();
            if (
              clean.length >= 2 &&
              clean.length <= 40 &&
              clean.split(/\s+/).length <= 4 &&
              !/^github|live|demo|link|code$/i.test(clean)
            ) {
              extraTechTokens.push(clean);
            }
          }
        }
      }
    } else if (block.lines[0]) {
      const firstLine = block.lines[0];
      const colonSplit = firstLine.split(/[:—–]/);
      name =
        colonSplit[0] && colonSplit[0].trim().length <= 80
          ? colonSplit[0].trim()
          : firstLine.split(/\s+/).slice(0, 6).join(" ");
    }

    name = name.slice(0, 120).trim();
    if (!name) continue;

    const techStack = deduplicateCaseInsensitive(
      [...extractMatchingSkills(combinedText), ...extraTechTokens],
      25
    );
    const summary = block.lines.join("\n").slice(0, 1000).trim();

    const parsed = candidateProjectItemSchema.safeParse({
      id: makeParsedItemId("project", projects.length, name),
      name,
      summary,
      techStack,
      url,
    });

    if (parsed.success && projects.length < 20) {
      projects.push(parsed.data);
    }
  }

  return projects;
}

function extractAchievements(achievementLines: string[]): string[] {
  const cleaned = achievementLines
    .map(stripBulletPrefix)
    .map((line) => line.trim())
    .filter((line) => line.length >= 6)
    .map((line) => line.slice(0, 300));

  return deduplicateCaseInsensitive(cleaned, 30);
}

function extractPreferredLocations(headerLines: string[]): string[] {
  const headerText = headerLines.slice(0, 8).join(" ");
  const detected: string[] = [];

  if (/\b(?:bengaluru|bangalore)\b/i.test(headerText)) detected.push("Bengaluru");
  if (/\bmumbai\b/i.test(headerText)) detected.push("Mumbai");
  if (/\b(?:delhi|new delhi|delhi ncr|gurugram|gurgaon|noida)\b/i.test(headerText)) {
    detected.push("Delhi NCR");
  }
  if (/\bhyderabad\b/i.test(headerText)) detected.push("Hyderabad");
  if (/\bpune\b/i.test(headerText)) detected.push("Pune");
  if (/\bchennai\b/i.test(headerText)) detected.push("Chennai");

  return detected;
}

function extractPreferredRoles(
  workExperience: CandidateExperienceItem[],
  internships: CandidateExperienceItem[],
  summaryLines: string[]
): string[] {
  const sourceText = [
    ...summaryLines,
    ...workExperience.map((item) => item.role),
    ...internships.map((item) => item.role),
  ]
    .join(" ")
    .toLowerCase();

  const roles: string[] = [];
  if (/full[-\s]?stack/.test(sourceText)) roles.push("Full-Stack Engineer");
  if (/back[-\s]?end/.test(sourceText)) roles.push("Backend Engineer");
  if (/front[-\s]?end/.test(sourceText)) roles.push("Frontend Engineer");
  if (/\b(?:ml|machine learning|ai engineer|deep learning)\b/.test(sourceText)) {
    roles.push("ML / AI Engineer");
  }
  if (/\bproduct\s+(?:engineer|manager|intern)\b/.test(sourceText)) {
    roles.push("Product Engineer");
  }
  if (/\bdata\s+(?:scientist|analyst|engineer)\b/.test(sourceText)) {
    roles.push("Data Engineer");
  }

  return deduplicateCaseInsensitive(roles, 10);
}

/**
 * Conservatively surfaces structured fields and verbatim lines explicitly present
 * in extracted CV text (plus PDF link annotations when provided).
 */
export function extractConservativeCvSignals(
  rawText: string,
  pageCount: number,
  annotationUrls: string[] = []
): ExtractedCvSignals {
  const searchCorpus =
    annotationUrls.length > 0
      ? `${rawText}\n${annotationUrls.join("\n")}`
      : rawText;

  const mailtoUrl = annotationUrls.find((url) =>
    url.toLowerCase().startsWith("mailto:")
  );
  const emailMatch = searchCorpus.match(
    /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i
  );
  const detectedEmail = emailMatch
    ? emailMatch[0]
    : mailtoUrl
    ? mailtoUrl.slice("mailto:".length).split("?")[0]
    : null;

  const linkedinMatch = searchCorpus.match(
    /(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/[A-Za-z0-9_-]+(?:\/)?/i
  );
  const detectedLinkedinUrl = linkedinMatch
    ? normalizeDetectedUrl(linkedinMatch[0])
    : null;

  const githubMatches =
    searchCorpus.match(
      /(?:https?:\/\/)?(?:www\.)?github\.com\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_.-]+)?/gi
    ) ?? [];
  const sortedGithub = [...githubMatches]
    .map(normalizeDetectedUrl)
    .sort((a, b) => a.length - b.length);
  const profileGithub =
    sortedGithub.find((url) => {
      try {
        const parts = new URL(url).pathname.split("/").filter(Boolean);
        return parts.length === 1;
      } catch {
        return false;
      }
    }) ?? sortedGithub[0] ?? null;

  const urlMatches = searchCorpus.match(/https?:\/\/[^\s)>,;]+/gi) ?? [];
  const otherUrl = urlMatches.find((url) => {
    const lower = url.toLowerCase();
    return (
      !lower.includes("linkedin.com") &&
      !lower.includes("github.com") &&
      !lower.includes("fonts.googleapis.com") &&
      !lower.includes("shields.io")
    );
  });
  const detectedWebsiteUrl = otherUrl ? normalizeDetectedUrl(otherUrl) : null;

  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  const headerLines: string[] = [];
  const sections: Record<Exclude<SectionKey, "other">, string[]> = {
    summary: [],
    skills: [],
    education: [],
    experience: [],
    internships: [],
    projects: [],
    achievements: [],
  };

  let activeSection: SectionKey | null = null;
  let seenFirstHeading = false;

  for (const line of lines) {
    const matchedHeading = classifyHeading(line);
    if (matchedHeading) {
      activeSection = matchedHeading;
      seenFirstHeading = true;
      continue;
    }

    if (!seenFirstHeading) {
      headerLines.push(line);
      continue;
    }

    if (activeSection && activeSection !== "other" && sections[activeSection].length < 40) {
      sections[activeSection].push(line);
    }
  }

  const detectedFullName = extractFullName(headerLines);
  const detectedEducation = extractEducationDetails(sections.education);

  const expFromExperience = extractExperienceItems(sections.experience, false);
  const expFromInternships = extractExperienceItems(sections.internships, true);

  const detectedWorkExperience = expFromExperience.workExperience.slice(0, 20);
  const detectedInternships = [
    ...expFromExperience.internships,
    ...expFromInternships.internships,
    ...expFromInternships.workExperience,
  ].slice(0, 20);

  const detectedProjects = extractProjectItems(sections.projects);
  const detectedAchievements = extractAchievements(sections.achievements);

  const detectedSkills = deduplicateCaseInsensitive(
    [
      ...extractMatchingSkills(rawText),
      ...extractSkillsFromSectionLines(sections.skills),
    ],
    50
  );

  const detectedPreferredLocations = extractPreferredLocations(headerLines);
  const detectedPreferredRoles = extractPreferredRoles(
    detectedWorkExperience,
    detectedInternships,
    sections.summary
  );

  const combinedExperienceLines = [
    ...sections.experience,
    ...sections.internships,
  ];

  return {
    rawText,
    pageCount,
    characterCount: rawText.length,
    detectedFullName,
    detectedEmail: detectedEmail ?? null,
    detectedLinkedinUrl,
    detectedGithubUrl: profileGithub,
    detectedWebsiteUrl,
    detectedSkills,
    detectedEducation,
    detectedWorkExperience,
    detectedInternships,
    detectedProjects,
    detectedAchievements,
    detectedPreferredRoles,
    detectedPreferredLocations,
    educationLines: sections.education.slice(0, 8),
    experienceLines: combinedExperienceLines.slice(0, 8),
    projectLines: sections.projects.slice(0, 8),
    achievementLines: sections.achievements.slice(0, 8),
    extractedAt: new Date().toISOString(),
  };
}

export async function parseCvPdfFile(file: File): Promise<ExtractedCvSignals> {
  validatePdfFile(file);
  const buffer = await file.arrayBuffer();
  const { rawText, pageCount, annotationUrls } =
    await extractPdfTextWithPdfJs(buffer);
  return extractConservativeCvSignals(rawText, pageCount, annotationUrls);
}
