import {resolveApplicationRuntimeMode} from "../security/runtimeMode";
import {
  assertRuntimeDocumentEnvironment,
} from "../storage/runtimeDocumentDatabase";
import {
  createGeminiConsistencyExtractor,
} from "./geminiConsistencyExtractor";
import type {ConsistencyExtractor} from "./geminiConsistencyExtractor";

const simulatedEvidence = () => ({
  detectedDocumentType: "unknown",
  isReadable: null,
  fullName: null,
  dateOfBirth: null,
});

// Never construct an external model transport in this simulated path.
export const createRuntimeSimulatedConsistencyExtractor =
  (): ConsistencyExtractor => {
    assertRuntimeDocumentEnvironment();
    if (resolveApplicationRuntimeMode(process.env) === "hosted") {
      return async () => {
        assertRuntimeDocumentEnvironment();
        return simulatedEvidence();
      };
    }
    return createGeminiConsistencyExtractor({
      generateContent: async () => ({
        text: JSON.stringify(simulatedEvidence()),
        candidates: [{finishReason: "STOP"}],
      }),
    });
  };
