import type { CandidateParsedCv } from "@/types";

export interface CvParserAdapter {
  readonly engine: "pdfjs";
  extractText(fileBuffer: ArrayBuffer): Promise<string>;
  parseProfileSignals(rawText: string): CandidateParsedCv;
}
