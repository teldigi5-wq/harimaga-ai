import {CallableRequest} from "firebase-functions/v2/https";
import {
  verifyDemoCallableIdentity,
} from "../security/callableAuthorization";
import {
  readAuthorizationGrant,
} from "../security/authorizationRepository";
import {
  AuthorizationGrant,
} from "../security/authorizationGuards";

export const authorizeRegistryRequest = async (
  request: CallableRequest
): Promise<AuthorizationGrant> => {
  const identity = await verifyDemoCallableIdentity(request);

  return readAuthorizationGrant(
    identity.uid,
    identity.claimedRole,
    identity.claimedVersion
  );
};
