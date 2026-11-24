
import {
  SupportedDocumentMime,
} from "./documentValidation";
import {
  DeclaredDocumentType,
  DetectedDocumentType,
  DocumentExtractionProvider,
  DocumentExtractionResult,
  DocumentReadability,
  DocumentTypeComparison,
  ExtractionProviderRequest,
  ExtractionStatus,
  ReadabilityIssue,
  SUPPORTED_READABILITY_ISSUES,
  ValidatedAiExtractionPayload,
} from "./extractionTypes";

export type DocumentType = DeclaredDocumentType;

export {
  DeclaredDocumentType,
  DetectedDocumentType,
  DocumentExtractionProvider,
  DocumentExtractionResult,
  DocumentReadability,
  DocumentTypeComparison,
  ExtractionProviderRequest,
  ExtractionStatus,
  ReadabilityIssue,
  SUPPORTED_READABILITY_ISSUES,
  ValidatedAiExtractionPayload,
};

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
