import type {
  CallableRequest,
} from "firebase-functions/v2/https";
import {HttpsError} from "firebase-functions/v2/https";
import type {
  CitizenDocumentAccess,
} from "../storage/citizenDocumentAccess";
import type {
  ReadyDocumentVersion,
} from "../storage/documentStorageTypes";
import {
  isDocumentOwnerUid,
  isDocumentVersion,
  isRetrievableDocumentVersion,
} from "../storage/documentStorageValidation";
import {
  verifyDocumentIntegrity,
} from "../storage/documentIntegrity";
import {
  assertLocalDocumentStorageEnvironment,
} from "../storage/storageEnvironment";
import {
  createStoredDocumentConsistency,
} from "../consistency/storedDocumentConsistency";
import {
  createGeminiConsistencyExtractor,
} from "../consistency/geminiConsistencyExtractor";
import {
  parseReadinessRequest,
} from "./readinessRequest";
import {
  buildReadinessReport,
  sameReadyMetadata,
} from "./readinessEngine";
import {
  selectSyntheticLiveReadiness,
} from "./syntheticLiveReadiness";
import type {
  ReadinessReport,
  ReadinessConsistencySignal,
} from "./readinessTypes";

export type ReadinessSnapshotGuard = (
  request: CallableRequest,
  ownerUid: string,
  records: readonly ReadyDocumentVersion[]
) => Promise<void>;

const unavailable = (): never => {
  throw new HttpsError(
    "not-found",
    "Readiness document evidence is unavailable."
  );
};

export const createStoredReadiness = (
  access: CitizenDocumentAccess,
  confirmCurrent: ReadinessSnapshotGuard,
  selectLive = selectSyntheticLiveReadiness
) => {
  assertLocalDocumentStorageEnvironment();

  return async (
    request: CallableRequest,
    input: unknown
  ): Promise<ReadinessReport> => {
    assertLocalDocumentStorageEnvironment();

    const ownerUid = request.auth?.uid;

    if (!isDocumentOwnerUid(ownerUid)) {
      throw new HttpsError(
        "unauthenticated",
        "Authentication is required."
      );
    }

    const parsed = parseReadinessRequest(input);

    // Check the authenticated grant even for empty requests.

    await confirmCurrent(request, ownerUid, []);

    const snapshots = new Map<
      string,
      ReadyDocumentVersion
    >();

    const trackedAccess: CitizenDocumentAccess = {
      ...access,
      readOwnDocument: async (
        caller,
        documentId,
        version
      ) => {
        const stored = await access.readOwnDocument(
          caller,
          documentId,
          version
        );

        const metadata = stored.metadata;

        if (
          !isDocumentVersion(metadata) ||
          metadata.status !== "ready" ||
          metadata.ownerUid !== ownerUid ||
          metadata.documentId !== documentId ||
          metadata.version !== version ||
          !isRetrievableDocumentVersion(metadata, Date.now())
        ) {
          return unavailable();
        }

        if (
          !verifyDocumentIntegrity(
            stored.content,
            metadata.contentSha256,
            metadata.sizeBytes
          )
        ) {
          throw new HttpsError(
            "data-loss",
            "Readiness document integrity failed."
          );
        }

        const previous = snapshots.get(documentId);

        if (previous) {
          if (!sameReadyMetadata(previous, metadata)) {
            return unavailable();
          }
        } else {
          snapshots.set(
            documentId,
            Object.freeze({...metadata})
          );
        }

        return {
          metadata,
          content: Buffer.from(stored.content),
        };
      },
    };

    for (const reference of parsed.documents) {
      await trackedAccess.readOwnDocument(
        request,
        reference.documentId,
        reference.version
      );
    }

    const records = Object.freeze(
      Array.from(snapshots.values())
    );

    // Validate registry context before consistency processing.

    buildReadinessReport(
      ownerUid,
      records,
      {mode: "not_run"}
    );

    await confirmCurrent(
      request,
      ownerUid,
      records
    );

    let signal: ReadinessConsistencySignal = {
      mode: "not_run",
    };

    if (records.length === 2) {
      const live = await selectLive(ownerUid, records);

      const extract = live ?? createGeminiConsistencyExtractor({
        generateContent: async () => ({
          text: JSON.stringify({
            detectedDocumentType: "unknown",
            isReadable: null,
            fullName: null,
            dateOfBirth: null,
          }),
          candidates: [{finishReason: "STOP"}],
        }),
      });

      const verify = createStoredDocumentConsistency(
        trackedAccess,
        extract
      );

      const result = await verify(
        request,
        parsed.documents[0],
        parsed.documents[1]
      );

      if (live) {
        const fullName = result.consistency.findings.find(
          (item) => item.field === "fullName"
        );

        const dateOfBirth = result.consistency.findings.find(
          (item) => item.field === "dateOfBirth"
        );

        if (!fullName || !dateOfBirth) {
          throw new HttpsError(
            "internal",
            "Incomplete advisory evidence."
          );
        }

        signal = {
          mode: "advisory",
          fullName: fullName.status,
          dateOfBirth: dateOfBirth.status,
        };
      } else {
        if (
          result.consistency.overallStatus !==
            "insufficient_evidence" ||
          result.extraction.length !== 2 ||
          result.extraction.some((item) =>
            item.status !== "inconclusive"
          )
        ) {
          throw new HttpsError(
            "internal",
            "Unexpected simulated verification result."
          );
        }

        signal = {mode: "simulated"};
      }
    }

    // Re-read selected documents before final disclosure.

    for (const reference of parsed.documents) {
      await trackedAccess.readOwnDocument(
        request,
        reference.documentId,
        reference.version
      );
    }

    await confirmCurrent(
      request,
      ownerUid,
      records
    );

    assertLocalDocumentStorageEnvironment();

    return buildReadinessReport(
      ownerUid,
      records,
      signal
    );
  };
};
