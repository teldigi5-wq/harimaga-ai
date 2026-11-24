import {onCall} from "firebase-functions/v2/https";
import {ApplicationRole} from "./authorizationRoles";
import {verifyDemoCallableIdentity} from "./callableAuthorization";
import {readAuthorizationGrant} from "./authorizationRepository";

export interface AccessContext {
  authenticated: true;
  uid: string;
  role: ApplicationRole;
  departmentId: string | null;
}

export const getAccessContext = onCall(
  {region: "asia-south1"},
  async (request): Promise<AccessContext> => {
    const identity = await verifyDemoCallableIdentity(request);

    const grant = await readAuthorizationGrant(
      identity.uid,
      identity.claimedRole,
      identity.claimedVersion
    );

    return {
      authenticated: true,
      uid: identity.uid,
      role: grant.role,
      departmentId: grant.departmentId,
    };
  }
);
