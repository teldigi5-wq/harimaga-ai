import sharp from "sharp";
import {HttpsError} from "firebase-functions/v2/https";
import {
  DefaultGeminiSdkTransport,
} from "../documents/geminiExtractionProvider";
import type {
  GeminiModelTransport,
} from "../documents/geminiExtractionProvider";
import {
  createGeminiConsistencyExtractor,
} from "../consistency/geminiConsistencyExtractor";
import type {
  ConsistencyExtractor,
} from "../consistency/geminiConsistencyExtractor";
import type {
  ComparableDocumentType,
} from "../consistency/consistencyTypes";
import {
  assertLocalDocumentStorageEnvironment,
} from "../storage/storageEnvironment";
import {
  prepareDocumentForStorage,
} from "../storage/prepareDocumentForStorage";
import type {
  PreparedDocument,
} from "../storage/prepareDocumentForStorage";
import type {
  ReadyDocumentVersion,
} from "../storage/documentStorageTypes";
import {
  isDocumentOwnerUid,
} from "../storage/documentStorageValidation";

export const LIVE_READINESS_REQUEST_BUDGET = 4;

export const makeSyntheticReadinessFixture = async (
  type: ComparableDocumentType,
  conflicting = false
) => {
  assertLocalDocumentStorageEnvironment();

  const title = type === "national_identity_card" ?
    "NATIONAL IDENTITY CARD" :
    "BIRTH CERTIFICATE";

  const date = conflicting ?
    "2000-03-01" :
    "2000-02-29";

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg"
         width="1200" height="800">
      <rect width="1200" height="800" fill="white"/>
      <g font-family="sans-serif" fill="black">
        <text x="60" y="90" font-size="32">
          SYNTHETIC TEST FIXTURE
        </text>
        <text x="60" y="190" font-size="48">${title}</text>
        <text x="60" y="320" font-size="32">
          Full Name: SYNTHETIC TEST PERSON
        </text>
        <text x="60" y="430" font-size="32">
          Date of Birth: ${date}
        </text>
        <text x="60" y="650" font-size="30" fill="red">
          FICTIONAL DATA - TESTING ONLY
        </text>
        <text x="60" y="720" font-size="30" fill="red">
          NOT AN OFFICIAL DOCUMENT
        </text>
      </g>
    </svg>`;

  const png = await sharp(Buffer.from(svg))
    .png()
    .toBuffer();

  const prepared = await prepareDocumentForStorage({
    documentType: type,
    mimeType: "image/png",
    contentBase64: png.toString("base64"),
  });

  return {png, prepared};
};

const denied = (): never => {
  throw new HttpsError(
    "failed-precondition",
    "Live synthetic readiness is unavailable."
  );
};

export const createSyntheticReadinessSelector = (
  env: Readonly<NodeJS.ProcessEnv> = process.env,
  transportFactory: (
    key: string
  ) => GeminiModelTransport = (key) =>
    new DefaultGeminiSdkTransport(key, 15000)
) => {
  let reservedRequests = 0;

  return async (
    ownerUid: string,
    records: readonly ReadyDocumentVersion[]
  ): Promise<ConsistencyExtractor | null> => {
    if (env.HARIMAGA_LIVE_READINESS !== "true") {
      return null;
    }

    assertLocalDocumentStorageEnvironment();

    if (
      env.CI ||
      env.GITHUB_ACTIONS ||
      !isDocumentOwnerUid(
        env.HARIMAGA_LIVE_READINESS_UID
      )
    ) {
      return denied();
    }

    if (
      ownerUid !== env.HARIMAGA_LIVE_READINESS_UID
    ) {
      return null;
    }

    const key = env.GEMINI_API_KEY?.trim();

    if (!key || records.length !== 2) {
      return denied();
    }

    const fixtures = await Promise.all([
      makeSyntheticReadinessFixture(
        "national_identity_card"
      ),
      makeSyntheticReadinessFixture(
        "birth_certificate"
      ),
      makeSyntheticReadinessFixture(
        "birth_certificate",
        true
      ),
    ]);

    const selected = new Map<
      ComparableDocumentType,
      PreparedDocument
    >();

    for (const record of records) {
      const type = record.declaredDocumentType;

      const fixture = fixtures.find(({prepared}) =>
        prepared.declaredDocumentType === type &&
        prepared.metadata.contentSha256 ===
          record.contentSha256 &&
        prepared.metadata.sizeBytes === record.sizeBytes
      );

      if (
        !fixture ||
        record.ownerUid !== ownerUid ||
        selected.has(type)
      ) {
        return denied();
      }

      selected.set(type, fixture.prepared);
    }

    if (
      !selected.has("national_identity_card") ||
      !selected.has("birth_certificate")
    ) {
      return denied();
    }

    if (
      reservedRequests + 2 >
      LIVE_READINESS_REQUEST_BUDGET
    ) {
      throw new HttpsError(
        "resource-exhausted",
        "Synthetic live request budget exhausted."
      );
    }

    // Reserve both requests before any inference.
    reservedRequests += 2;

    const extract = createGeminiConsistencyExtractor(
      transportFactory(key),
      15000
    );

    const used = new Set<ComparableDocumentType>();

    return async (content, type) => {
      assertLocalDocumentStorageEnvironment();

      const fixture = selected.get(type);

      if (
        env.HARIMAGA_LIVE_READINESS !== "true" ||
        env.HARIMAGA_LIVE_READINESS_UID !== ownerUid ||
        env.CI ||
        env.GITHUB_ACTIONS ||
        !fixture ||
        used.has(type) ||
        !Buffer.isBuffer(content) ||
        !content.equals(fixture.content)
      ) {
        return denied();
      }

      used.add(type);

      // Send only the server-generated synthetic bytes.
      return extract(
        Buffer.from(fixture.content),
        type
      );
    };
  };
};

export const selectSyntheticLiveReadiness =
  createSyntheticReadinessSelector();
