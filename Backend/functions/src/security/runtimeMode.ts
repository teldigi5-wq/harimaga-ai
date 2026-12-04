import {getApp} from "firebase-admin/app";
import {HttpsError} from "firebase-functions/v2/https";
import {
  assertHostedAdminProject,
  HOSTED_MODE,
  resolveHostedConfiguration,
} from "./hostedCompetition";
import type {HostedConfiguration} from "./hostedCompetition";

export const resolveApplicationRuntimeMode = (
  env: Readonly<NodeJS.ProcessEnv>
): "local" | "hosted" => {
  const mode = env.HARIMAGA_RUNTIME_MODE;
  if (mode === undefined || mode === "") {
    return "local";
  }
  if (mode === HOSTED_MODE) {
    return "hosted";
  }
  throw new HttpsError("failed-precondition", "Unknown runtime mode.");
};

export const requireHostedRuntime = (): HostedConfiguration => {
  const config = resolveHostedConfiguration(process.env);
  let projectId: unknown;
  try {
    projectId = getApp().options.projectId;
  } catch {
    throw new HttpsError(
      "failed-precondition", "Hosted demonstration unavailable."
    );
  }
  assertHostedAdminProject(projectId);
  return config;
};

export const isCompetitionUid = (uid: unknown): uid is string =>
  typeof uid === "string" &&
  /^competition-[a-z0-9-]{1,80}$/.exec(uid)?.[0] === uid;
