
import {SanitizedImage} from "./imageSanitization";

export type DeclaredDocumentType =
  "birth_certificate" |
  "national_identity_card";

export type DetectedDocumentType =
  "birth_certificate" |
  "national_identity_card" |
  "unknown";

export type DocumentTypeComparison =
  "match" |
  "mismatch" |
  "inconclusive";

export const SUPPORTED_READABILITY_ISSUES = [
  "blurry",
  "low_resolution",
  "glare",
  "poor_lighting",
  "cut_off",
  "heavily_degraded",
  "other",
] as const;

export type ReadabilityIssue =
  typeof SUPPORTED_READABILITY_ISSUES[number];

export interface DocumentReadability {
  assessed: boolean;
  isReadable: boolean | null;
  confidence: number | null;
  issues: ReadabilityIssue[];
}

export type ExtractionStatus =
  "needs_review" |
  "unreadable";

export interface ExtractionProviderRequest {
  sanitizedImage: SanitizedImage;
  declaredDocumentType: DeclaredDocumentType;
}

export interface ValidatedAiExtractionPayload {
  detectedDocumentType: DetectedDocumentType;
  confidence: number | null;
  isReadable: boolean | null;
  readabilityIssues: ReadabilityIssue[];
}

export interface DocumentExtractionProvider {
  readonly providerId: "mock" | "gemini";
  readonly isSimulated: boolean;
  extract(request: ExtractionProviderRequest): Promise<unknown>;
}

export interface DocumentExtractionResult {
  documentType: DeclaredDocumentType;
  readable: boolean | null;
  declaredDocumentType: DeclaredDocumentType;
  detectedDocumentType: DetectedDocumentType;
  documentTypeComparison: DocumentTypeComparison;
  isTypeMatch: boolean | null;
  status: ExtractionStatus;
  readability: DocumentReadability;
  manualVerificationRequired: true;
  provider: "mock" | "gemini";
  simulated: boolean;
  disclaimer: string;
  extractedAt: string;
}
