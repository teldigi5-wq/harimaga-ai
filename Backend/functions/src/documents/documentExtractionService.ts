
import {HttpsError} from "firebase-functions/v2/https";
import {
  DocumentExtractionProvider,
  DocumentExtractionResult,
  DocumentReadability,
  DocumentTypeComparison,
  ExtractionStatus,
} from "./extractionTypes";
import {ValidatedDocumentRequest} from "./documentTypes";
import {sanitizeDocumentImage} from "./imageSanitization";
import {validateAiExtractionPayload} from "./aiResponseValidation";

export const MOCK_DISCLAIMER =
  "SIMULATED ASSESSMENT: Mock provider does not inspect document pixels " +
  "or process citizen PII. No AI document analysis occurred. " +
  "Manual verification required.";

export const AUTOMATED_DISCLAIMER =
  "AUTOMATED ASSESSMENT: AI classification is non-authoritative and " +
  "document authenticity is unverified. Manual verification required.";

/**
 * Service orchestrating document validation, sanitization, and extraction.
 */
export class DocumentExtractionService {
  /**
   * Initializes service with injected extraction provider.
   * @param {DocumentExtractionProvider} provider Extraction provider.
   */
  constructor(
    private readonly provider: DocumentExtractionProvider
  ) {}

  /**
   * Processes validated document request through sanitization and extraction.
   * @param {ValidatedDocumentRequest} request Validated document request.
   * @return {Promise<DocumentExtractionResult>} Trusted extraction result.
   */
  async processDocument(
    request: ValidatedDocumentRequest
  ): Promise<DocumentExtractionResult> {
    if (!this.provider) {
      throw new HttpsError(
        "failed-precondition",
        "Document extraction provider is not configured."
      );
    }

    const sanitizedImage = await sanitizeDocumentImage(
      request.content,
      request.mimeType
    );

    let rawResponse: unknown;
    try {
      rawResponse = await this.provider.extract({
        sanitizedImage,
        declaredDocumentType: request.documentType,
      });
    } catch {
      throw new HttpsError(
        "internal",
        "Document extraction provider execution failed."
      );
    }

    const validatedAi = validateAiExtractionPayload(rawResponse);

    let documentTypeComparison: DocumentTypeComparison;
    let isTypeMatch: boolean | null;

    if (validatedAi.detectedDocumentType === "unknown") {
      documentTypeComparison = "inconclusive";
      isTypeMatch = null;
    } else if (
      validatedAi.detectedDocumentType === request.documentType
    ) {
      documentTypeComparison = "match";
      isTypeMatch = true;
    } else {
      documentTypeComparison = "mismatch";
      isTypeMatch = false;
    }

    const isAssessed = validatedAi.isReadable !== null;
    const readability: DocumentReadability = {
      assessed: isAssessed,
      isReadable: validatedAi.isReadable,
      confidence: validatedAi.confidence,
      issues: validatedAi.readabilityIssues,
    };

    const status: ExtractionStatus =
      validatedAi.isReadable === false ?
        "unreadable" :
        "needs_review";

    const disclaimer = this.provider.isSimulated ?
      MOCK_DISCLAIMER :
      AUTOMATED_DISCLAIMER;

    return {
      documentType: request.documentType,
      readable: validatedAi.isReadable,
      declaredDocumentType: request.documentType,
      detectedDocumentType: validatedAi.detectedDocumentType,
      documentTypeComparison,
      isTypeMatch,
      status,
      readability,
      manualVerificationRequired: true,
      provider: this.provider.providerId,
      simulated: this.provider.isSimulated,
      disclaimer,
      extractedAt: new Date().toISOString(),
    };
  }
}
