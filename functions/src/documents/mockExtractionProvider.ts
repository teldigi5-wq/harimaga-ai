
import {
  DetectedDocumentType,
  DocumentExtractionProvider,
  ExtractionProviderRequest,
} from "./extractionTypes";

export type MockExtractionScenario =
  | "default"
  | "match"
  | "mismatch"
  | "unreadable"
  | "unknown"
  | "malformed"
  | "unexpected_fields"
  | "invalid_confidence"
  | "invalid_readability"
  | "duplicate_issues"
  | "oversized_issues"
  | "provider_failure";

/**
 * Deterministic mock extraction provider for testing and safe development.
 */
export class MockDocumentExtractionProvider
implements DocumentExtractionProvider {
  readonly providerId = "mock" as const;
  readonly isSimulated = true as const;

  private readonly scenario: MockExtractionScenario;

  /**
   * Creates a mock extraction provider instance.
   * @param {MockExtractionScenario} scenario Deterministic test scenario.
   */
  constructor(scenario: MockExtractionScenario = "default") {
    this.scenario = scenario;
  }

  /**
   * Generates deterministic extraction response for testing.
   * @param {ExtractionProviderRequest} request Sanitized extraction request.
   * @return {Promise<unknown>} Raw provider response payload.
   */
  async extract(request: ExtractionProviderRequest): Promise<unknown> {
    switch (this.scenario) {
    case "default":
      return {
        detectedDocumentType: "unknown",
        confidence: null,
        isReadable: null,
        readabilityIssues: [],
      };

    case "match":
      return {
        detectedDocumentType: request.declaredDocumentType,
        confidence: 0.95,
        isReadable: true,
        readabilityIssues: [],
      };

    case "mismatch": {
      const opposing: DetectedDocumentType =
          request.declaredDocumentType === "birth_certificate" ?
            "national_identity_card" :
            "birth_certificate";
      return {
        detectedDocumentType: opposing,
        confidence: 0.9,
        isReadable: true,
        readabilityIssues: [],
      };
    }

    case "unreadable":
      return {
        detectedDocumentType: request.declaredDocumentType,
        confidence: 0.85,
        isReadable: false,
        readabilityIssues: ["blurry", "low_resolution"],
      };

    case "unknown":
      return {
        detectedDocumentType: "unknown",
        confidence: 0.5,
        isReadable: true,
        readabilityIssues: [],
      };

    case "malformed":
      return "raw string that is not an object";

    case "unexpected_fields":
      return {
        detectedDocumentType: "unknown",
        confidence: null,
        isReadable: null,
        readabilityIssues: [],
        nicNumber: "200012345678",
      };

    case "invalid_confidence":
      return {
        detectedDocumentType: "unknown",
        confidence: 1.5,
        isReadable: null,
        readabilityIssues: [],
      };

    case "invalid_readability":
      return {
        detectedDocumentType: "unknown",
        confidence: null,
        isReadable: "yes",
        readabilityIssues: [],
      };

    case "duplicate_issues":
      return {
        detectedDocumentType: "unknown",
        confidence: null,
        isReadable: false,
        readabilityIssues: ["blurry", "blurry"],
      };

    case "oversized_issues":
      return {
        detectedDocumentType: "unknown",
        confidence: null,
        isReadable: false,
        readabilityIssues: [
          "blurry",
          "low_resolution",
          "glare",
          "poor_lighting",
          "cut_off",
          "heavily_degraded",
          "other",
          "other",
        ],
      };

    case "provider_failure":
      throw new Error("Simulated provider outage");
    }
  }
}
