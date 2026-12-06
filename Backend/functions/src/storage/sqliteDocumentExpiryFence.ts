import {randomBytes} from "node:crypto";
import type {DatabaseSync} from "node:sqlite";
import {HttpsError} from "firebase-functions/v2/https";
import type {
  PendingDocumentVersion,
  ReadyDocumentVersion,
} from "./documentStorageTypes";
import {
  isDocumentVersion,
} from "./documentStorageValidation";
import {
  assertLocalDocumentStorageEnvironment,
} from "./storageEnvironment";

const invalidExpiry = (): never => {
  throw new HttpsError(
    "failed-precondition",
    "Document is not eligible for expiry fencing."
  );
};

/**
 * Installs a permanent object-key fence.
 *
 * The caller must first claim authoritative metadata
 * through the recovery transaction.
 *
 * @param {DatabaseSync} database Trusted SQLite connection.
 * @param {PendingDocumentVersion | ReadyDocumentVersion} version
 * Authoritative expired version.
 * @return {void} Completes expiry fencing.
 */
export const fenceExpiredDocumentObject = (
  database: DatabaseSync,
  version: PendingDocumentVersion | ReadyDocumentVersion
): void => {
  assertLocalDocumentStorageEnvironment();

  if (
    !isDocumentVersion(version) ||
    database.isTransaction !== false
  ) {
    return invalidExpiry();
  }

  const nowMs = Date.now();

  if (
    (version.status !== "pending" &&
      version.status !== "ready") ||
    nowMs < version.reservedAtMs
  ) {
    return invalidExpiry();
  }

  if (
    version.status === "pending" &&
    nowMs < version.leaseExpiresAtMs
  ) {
    return invalidExpiry();
  }

  if (
    version.status === "ready" &&
    nowMs < version.expiresAtMs
  ) {
    return invalidExpiry();
  }

  const expectedGeneration =
    version.status === "ready" ?
      version.storageGeneration :
      null;

  const tombstoneGeneration =
    expectedGeneration ??
    (
      randomBytes(8).readBigUInt64BE() +
      BigInt(1)
    ).toString(10);

  let changed: number;

  try {
    const result = database.prepare(`
      INSERT INTO private_document_objects (
        object_key,
        generation,
        content
      )
      VALUES (?, ?, NULL)
      ON CONFLICT(object_key)
      DO UPDATE SET content = NULL
      WHERE ? IS NULL
        OR private_document_objects.generation = ?
    `).run(
      version.objectKey,
      tombstoneGeneration,
      expectedGeneration,
      expectedGeneration
    );

    changed = Number(result.changes);
  } catch {
    throw new HttpsError(
      "internal",
      "Private document expiry fencing failed."
    );
  }

  if (changed !== 1) {
    throw new HttpsError(
      "data-loss",
      "Document storage generation mismatch."
    );
  }
};
