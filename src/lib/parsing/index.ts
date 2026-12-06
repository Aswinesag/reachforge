import type { CandidateParsedCv } from "../../types";

export interface CvParserAdapter {
  readonly engine: "pdfjs";
  extractText(fileBuffer: ArrayBuffer): Promise<string>;
  parseProfileSignals(rawText: string): CandidateParsedCv;
}

export {
  CvParsingError,
  extractConservativeCvSignals,
  extractPdfTextWithPdfJs,
  MAX_CV_FILE_BYTES,
  parseCvPdfFile,
  pdfFileValidationSchema,
  validatePdfFile,
} from "./pdf-cv-parser";
export {
  mergeExtractedCvSignalsIntoProfile,
  type CvAutofillMergeResult,
} from "./profile-autofill";
