import {
  closeSync,
  lstatSync,
  openSync,
  realpathSync,
} from "node:fs";
import {tmpdir} from "node:os";
import * as path from "node:path";
import {DatabaseSync} from "node:sqlite";
import {HttpsError} from "firebase-functions/v2/https";
import {
  assertLocalDocumentStorageEnvironment,
} from "./storageEnvironment";
import {
  createSqlitePrivateDocumentStorage,
} from "./sqlitePrivateDocumentStorage";
import type {
  PrivateDocumentStorage,
} from "./privateDocumentStorage";

export const PRIVATE_DATABASE_FILENAME =
  "documents.sqlite";

export const PRIVATE_DATABASE_APPLICATION_ID =
  0x48415249;

export const PRIVATE_DATABASE_SCHEMA_VERSION = 1;

export const PRIVATE_DATABASE_PAGE_SIZE = 4096;

export const PRIVATE_DATABASE_MAX_PAGES = 16384;

export const PRIVATE_DATABASE_MAX_BYTES =
  PRIVATE_DATABASE_PAGE_SIZE *
  PRIVATE_DATABASE_MAX_PAGES;

export interface PrivateDocumentDatabase {
  readonly storage: PrivateDocumentStorage;
  readonly close: () => void;
}

const invalidDatabase = (): never => {
  throw new HttpsError(
    "failed-precondition",
    "Invalid private document database configuration."
  );
};

const isSamePath = (
  first: string,
  second: string
): boolean => {
  return path.relative(first, second) === "";
};

const resolvePrivateDirectory = (): string => {
  const configured =
    process.env.HARIMAGA_PRIVATE_STORAGE_DIR;

  if (
    !configured ||
    !path.isAbsolute(configured)
  ) {
    return invalidDatabase();
  }

  const directory = path.resolve(configured);
  const directoryInfo = lstatSync(directory);

  if (
    !directoryInfo.isDirectory() ||
    directoryInfo.isSymbolicLink()
  ) {
    return invalidDatabase();
  }

  const canonicalDirectory =
    realpathSync.native(directory);

  const canonicalTemp =
    realpathSync.native(tmpdir());

  const directoryName =
    path.basename(canonicalDirectory);

  if (
    !isSamePath(
      path.dirname(canonicalDirectory),
      canonicalTemp
    ) ||
    !/^harimaga-private-[0-9a-f]{32}$/
      .test(directoryName)
  ) {
    return invalidDatabase();
  }

  if (
    process.platform !== "win32" &&
    (
      (directoryInfo.mode & 0o077) !== 0 ||
      directoryInfo.uid !== process.getuid?.()
    )
  ) {
    return invalidDatabase();
  }

  return canonicalDirectory;
};

const verifyPrivateFile = (
  filename: string,
  required: boolean
): void => {
  let info;

  try {
    info = lstatSync(filename);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;

    if (code === "ENOENT" && !required) {
      return;
    }

    throw error;
  }

  if (
    !info.isFile() ||
    info.isSymbolicLink() ||
    info.nlink !== 1 ||
    !isSamePath(
      realpathSync.native(filename),
      filename
    )
  ) {
    return invalidDatabase();
  }

  if (
    process.platform !== "win32" &&
    (
      (info.mode & 0o077) !== 0 ||
      info.uid !== process.getuid?.()
    )
  ) {
    return invalidDatabase();
  }
};

const prepareDatabasePath = (
  directory: string
): string => {
  const filename = path.join(
    directory,
    PRIVATE_DATABASE_FILENAME
  );

  try {
    const descriptor = openSync(
      filename,
      "wx",
      0o600
    );

    closeSync(descriptor);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;

    if (code !== "EEXIST") {
      throw error;
    }
  }

  verifyPrivateFile(filename, true);

  for (const suffix of [
    "-journal",
    "-wal",
    "-shm",
  ]) {
    verifyPrivateFile(
      filename + suffix,
      false
    );
  }

  return filename;
};

const readSchema = (
  database: DatabaseSync
): string => {
  const rows = database.prepare(`
    SELECT type, name, tbl_name, sql
    FROM sqlite_schema
    ORDER BY type, name
  `).all();

  return JSON.stringify(rows);
};

const expectedSchema = (): string => {
  const reference = new DatabaseSync(":memory:");

  try {
    createSqlitePrivateDocumentStorage(reference);

    return readSchema(reference);
  } finally {
    reference.close();
  }
};

const configureDatabase = (
  database: DatabaseSync
): void => {
  database.exec(`
    PRAGMA trusted_schema = OFF;
    PRAGMA foreign_keys = ON;
    PRAGMA secure_delete = ON;
    PRAGMA synchronous = FULL;
    PRAGMA page_size = ${PRIVATE_DATABASE_PAGE_SIZE};
  `);

  const journal = database.prepare(
    "PRAGMA journal_mode = DELETE"
  ).get();

  const pageSize = database.prepare(
    "PRAGMA page_size"
  ).get();

  const maxPages = database.prepare(
    "PRAGMA max_page_count = " +
    PRIVATE_DATABASE_MAX_PAGES
  ).get();

  const synchronous = database.prepare(
    "PRAGMA synchronous"
  ).get();

  const secureDelete = database.prepare(
    "PRAGMA secure_delete"
  ).get();

  const trustedSchema = database.prepare(
    "PRAGMA trusted_schema"
  ).get();

  if (
    journal?.journal_mode !== "delete" ||
    pageSize?.page_size !==
      PRIVATE_DATABASE_PAGE_SIZE ||
    maxPages?.max_page_count !==
      PRIVATE_DATABASE_MAX_PAGES ||
    synchronous?.synchronous !== 2 ||
    secureDelete?.secure_delete !== 1 ||
    trustedSchema?.trusted_schema !== 0
  ) {
    return invalidDatabase();
  }
};

const initializeSchema = (
  database: DatabaseSync
): PrivateDocumentStorage => {
  const schema = expectedSchema();

  database.exec("BEGIN IMMEDIATE");

  try {
    const application = database.prepare(
      "PRAGMA application_id"
    ).get();

    const version = database.prepare(
      "PRAGMA user_version"
    ).get();

    const currentSchema = readSchema(database);

    if (
      application?.application_id === 0 &&
      version?.user_version === 0 &&
      currentSchema === "[]"
    ) {
      database.exec(`
        PRAGMA application_id =
          ${PRIVATE_DATABASE_APPLICATION_ID};

        PRAGMA user_version =
          ${PRIVATE_DATABASE_SCHEMA_VERSION};
      `);
    } else if (
      application?.application_id !==
        PRIVATE_DATABASE_APPLICATION_ID ||
      version?.user_version !==
        PRIVATE_DATABASE_SCHEMA_VERSION ||
      currentSchema !== schema
    ) {
      return invalidDatabase();
    }

    const storage =
      createSqlitePrivateDocumentStorage(database);

    if (readSchema(database) !== schema) {
      return invalidDatabase();
    }

    database.exec("COMMIT");

    return storage;
  } catch (error) {
    database.exec("ROLLBACK");

    throw error;
  }
};

export const openPrivateDocumentDatabase =
  (): PrivateDocumentDatabase => {
    assertLocalDocumentStorageEnvironment();

    let database: DatabaseSync | undefined;

    try {
      const directory = resolvePrivateDirectory();

      const filename =
        prepareDatabasePath(directory);

      const connection = new DatabaseSync(
        filename,
        {
          timeout: 5000,
        }
      );

      database = connection;

      configureDatabase(connection);

      const storage = initializeSchema(connection);

      verifyPrivateFile(filename, true);

      let closed = false;

      return Object.freeze({
        storage,

        close: (): void => {
          if (!closed) {
            connection.close();

            closed = true;
          }
        },
      });
    } catch {
      if (database) {
        try {
          database.close();
        } catch {
          // Preserve the sanitized initialization error.
        }
      }

      return invalidDatabase();
    }
  };
