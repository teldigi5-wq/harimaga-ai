import {HttpsError} from "firebase-functions/v2/https";

export const HOSTED_PROJECT = "harimaga-ai-2026";
export const HOSTED_MODE = "hosted-competition";
export const COMPETITION_ACCOUNTS = "competitionAccounts";

export interface HostedConfiguration {
  readonly projectId: string;
  readonly origin: string;
  readonly expiresAtMs: number;
}

const unavailable = (): never => {
  throw new HttpsError(
    "failed-precondition",
    "Hosted demonstration unavailable."
  );
};

const denied = (): never => {
  throw new HttpsError(
    "permission-denied",
    "Competition access denied."
  );
};

export const resolveHostedConfiguration = (
  env: Readonly<NodeJS.ProcessEnv>,
  nowMs: number = Date.now()
): HostedConfiguration => {
  if (
    env.HARIMAGA_RUNTIME_MODE !== HOSTED_MODE ||
    env.HARIMAGA_HOSTED_PROJECT !== HOSTED_PROJECT
  ) {
    return unavailable();
  }

  const emulatorVariables = [
    "FUNCTIONS_EMULATOR",
    "FIREBASE_AUTH_EMULATOR_HOST",
    "FIRESTORE_EMULATOR_HOST",
    "FIREBASE_STORAGE_EMULATOR_HOST",
    "STORAGE_EMULATOR_HOST",
    "FIREBASE_DATABASE_EMULATOR_HOST",
  ];

  if (emulatorVariables.some((key) => env[key])) {
    return unavailable();
  }

  for (const key of [
    "GCLOUD_PROJECT",
    "GOOGLE_CLOUD_PROJECT",
    "GCP_PROJECT",
  ]) {
    if (
      env[key] !== undefined &&
      env[key] !== HOSTED_PROJECT
    ) {
      return unavailable();
    }
  }

  const configuredOrigin = env.HARIMAGA_HOSTED_ORIGIN;

  if (!configuredOrigin) {
    return unavailable();
  }

  let url: URL;

  try {
    url = new URL(configuredOrigin);
  } catch {
    return unavailable();
  }

  const vercelHost =
    /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.vercel\.app$/;

  if (
    url.protocol !== "https:" ||
    url.origin !== configuredOrigin ||
    url.username ||
    url.password ||
    url.port ||
    !vercelHost.test(url.hostname)
  ) {
    return unavailable();
  }

  const expiry = env.HARIMAGA_HOSTED_EXPIRES_AT_MS;

  if (!expiry || !/^[0-9]{13}$/.test(expiry)) {
    return unavailable();
  }

  const expiresAtMs = Number(expiry);

  if (
    !Number.isSafeInteger(nowMs) ||
    !Number.isSafeInteger(expiresAtMs) ||
    expiresAtMs <= nowMs
  ) {
    return unavailable();
  }

  return Object.freeze({
    projectId: HOSTED_PROJECT,
    origin: configuredOrigin,
    expiresAtMs,
  });
};

export const assertHostedOrigin = (
  origin: unknown,
  config: HostedConfiguration
): void => {
  if (origin !== config.origin) {
    denied();
  }
};

export const assertHostedAdminProject = (
  projectId: unknown
): void => {
  if (projectId !== HOSTED_PROJECT) {
    unavailable();
  }
};

export const assertCompetitionAccount = (
  uid: unknown,
  role: unknown,
  record: unknown,
  config: HostedConfiguration,
  nowMs: number = Date.now()
): void => {
  if (
    typeof uid !== "string" ||
    !/^competition-[a-z0-9-]{1,80}$/.test(uid) ||
    (role !== "citizen" && role !== "officer") ||
    !Number.isSafeInteger(nowMs) ||
    nowMs >= config.expiresAtMs
  ) {
    return denied();
  }

  if (
    typeof record !== "object" ||
    record === null ||
    Object.getPrototypeOf(record) !== Object.prototype
  ) {
    return denied();
  }

  const descriptors = Object.getOwnPropertyDescriptors(record);
  const keys = [
    "schemaVersion",
    "active",
    "role",
    "expiresAtMs",
  ];

  if (
    Reflect.ownKeys(record).length !== keys.length ||
    keys.some((key) =>
      !Object.prototype.hasOwnProperty.call(descriptors, key) ||
      !Object.prototype.hasOwnProperty.call(
        descriptors[key], "value"
      )
    )
  ) {
    return denied();
  }

  const data = record as Record<string, unknown>;

  if (
    data.schemaVersion !== 1 ||
    data.active !== true ||
    data.role !== role ||
    typeof data.expiresAtMs !== "number" ||
    !Number.isSafeInteger(data.expiresAtMs) ||
    data.expiresAtMs <= nowMs ||
    data.expiresAtMs > config.expiresAtMs
  ) {
    return denied();
  }
};
