
import {
  SupportedDocumentMime,
} from "./documentValidation";

export type DocumentType =
  "birth_certificate" |
  "national_identity_card";

export interface DocumentProcessingRequest {
  documentType: DocumentType;
  mimeType: SupportedDocumentMime;
  contentBase64: string;
}

export interface ValidatedDocumentRequest {
  documentType: DocumentType;
  mimeType: SupportedDocumentMime;
  content: Buffer;
  sizeBytes: number;
}

export type ExtractionStatus =
  "needs_review" |
  "unreadable";

export interface DocumentExtractionResult {
  documentType: DocumentType;
  status: ExtractionStatus;
  readable: boolean;
  manualVerificationRequired: true;
  provider: "mock" | "gemini";
}
