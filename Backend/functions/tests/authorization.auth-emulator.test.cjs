const {test, after} = require("node:test");
const assert = require("node:assert/strict");
const {randomUUID} = require("node:crypto");
const {setTimeout: delay} = require("node:timers/promises");

const {
  initializeApp,
  deleteApp,
  getApps,
} = require("firebase-admin/app");

const {getAuth} = require("firebase-admin/auth");

assert.equal(
  process.env.HARIMAGA_TEST_PROJECT,
  "demo-harimaga-ai",
  "Dedicated demo project required."
);

assert.ok(
  ["127.0.0.1:9099", "localhost:9099"].includes(
    process.env.FIREBASE_AUTH_EMULATOR_HOST
  ),
  "Local Authentication emulator required."
);

assert.equal(getApps().length, 0);

const app = initializeApp({
  projectId: "demo-harimaga-ai",
});

const auth = getAuth(app);

const {
  verifyCurrentIdentity,
} = require("../lib/security/identityVerification");

const createdUsers = [];

const unauthenticated = {
  code: "unauthenticated",
};

async function createUser(claims) {
  const uid = `rbac-auth-${randomUUID()}`;
  const email = `${uid}@example.com`;
  const password = randomUUID();

  await auth.createUser({
    uid,
    email,
    password,
    emailVerified: true,
  });

  createdUsers.push(uid);

  if (claims) {
    await auth.setCustomUserClaims(uid, claims);
  }

  return {uid, email, password};
}

async function signIn(user) {
  const endpoint =
    "http://127.0.0.1:9099/" +
    "identitytoolkit.googleapis.com/v1/" +
    "accounts:signInWithPassword?key=demo-key";

  const response = await fetch(endpoint, {
    method: "POST",
    redirect: "error",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email: user.email,
      password: user.password,
      returnSecureToken: true,
    }),
    signal: AbortSignal.timeout(10000),
  });

  assert.equal(
    response.ok,
    true,
    `Emulator sign-in failed: HTTP ${response.status}`
  );

  const data = await response.json();

  assert.equal(typeof data.idToken, "string");
  assert.equal(data.localId, user.uid);

  return data.idToken;
}

after(async () => {
  try {
    for (const uid of createdUsers) {
      try {
        await auth.deleteUser(uid);
      } catch (error) {
        if (error.code !== "auth/user-not-found") {
          throw error;
        }
      }
    }
  } finally {
    await deleteApp(app);
  }
});

test("Auth emulator: citizen ID token is accepted", async () => {
  const user = await createUser();
  const token = await signIn(user);

  const identity = await verifyCurrentIdentity(
    user.uid,
    `Bearer ${token}`
  );

  assert.deepEqual(identity, {
    uid: user.uid,
    claimedRole: undefined,
    claimedVersion: undefined,
  });
});

test("Auth emulator: server-issued officer claims are preserved", async () => {
  const user = await createUser({
    role: "officer",
    authorizationVersion: 1,
  });

  const token = await signIn(user);

  const identity = await verifyCurrentIdentity(
    user.uid,
    `Bearer ${token}`
  );

  assert.equal(identity.uid, user.uid);
  assert.equal(identity.claimedRole, "officer");
  assert.equal(identity.claimedVersion, 1);
});

test("Auth emulator: mismatched identity is denied", async () => {
  const user = await createUser();
  const token = await signIn(user);

  await assert.rejects(
    () => verifyCurrentIdentity(
      "different-user",
      `Bearer ${token}`
    ),
    unauthenticated
  );
});

test("Auth emulator: disabled accounts are denied", async () => {
  const user = await createUser();
  const token = await signIn(user);

  await verifyCurrentIdentity(
    user.uid,
    `Bearer ${token}`
  );

  await auth.updateUser(user.uid, {
    disabled: true,
  });

  await assert.rejects(
    () => verifyCurrentIdentity(
      user.uid,
      `Bearer ${token}`
    ),
    unauthenticated
  );
});

test("Auth emulator: deleted accounts are denied", async () => {
  const user = await createUser();
  const token = await signIn(user);

  await verifyCurrentIdentity(
    user.uid,
    `Bearer ${token}`
  );

  await auth.deleteUser(user.uid);

  await assert.rejects(
    () => verifyCurrentIdentity(
      user.uid,
      `Bearer ${token}`
    ),
    unauthenticated
  );
});

test("Auth emulator: revoked sessions fail and fresh sign-in succeeds", async () => {
  const user = await createUser();
  const oldToken = await signIn(user);

  await verifyCurrentIdentity(
    user.uid,
    `Bearer ${oldToken}`
  );

  const decoded = await auth.verifyIdToken(oldToken);

  // Avoid authentication and revocation occurring
  // within the same timestamp second.
  await delay(1500);

  await auth.revokeRefreshTokens(user.uid);

  const account = await auth.getUser(user.uid);

  const revokedAt = Math.floor(
    Date.parse(account.tokensValidAfterTime) / 1000
  );

  assert.ok(revokedAt > decoded.auth_time);

  await assert.rejects(
    () => verifyCurrentIdentity(
      user.uid,
      `Bearer ${oldToken}`
    ),
    unauthenticated
  );

  const newToken = await signIn(user);

  const identity = await verifyCurrentIdentity(
    user.uid,
    `Bearer ${newToken}`
  );

  assert.equal(identity.uid, user.uid);
});
