import type {Transaction} from "firebase-admin/firestore";
import type {HostedConfiguration} from "../src/security/hostedCompetition";
import type {VerifiedIdentity} from "../src/security/identityVerification";
import type {AuthorizationGrant} from "../src/security/authorizationGuards";
export function verifyScopedIdentity(
  uid: unknown, header: unknown, origin: unknown, config: HostedConfiguration
): Promise<VerifiedIdentity>;
export function readScopedGrant(
  uid: string, role: unknown, version: unknown,
  config: HostedConfiguration, transaction?: Transaction
): Promise<AuthorizationGrant>;
