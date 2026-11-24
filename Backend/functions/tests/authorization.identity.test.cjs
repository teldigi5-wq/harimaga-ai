const {test} = require("node:test");
const assert = require("node:assert/strict");

const {
  verifyCurrentIdentity,
} = require("../lib/security/identityVerification");

const header = "Bearer synthetic.test.token";
const unauthenticated = {code: "unauthenticated"};

const validVerifier = async () => ({
  uid: "test-user",
});

test("Identity: valid citizen identity is returned", async () => {
  const identity = await verifyCurrentIdentity(
    "test-user",
    header,
    validVerifier
  );

  assert.deepEqual(identity, {
    uid: "test-user",
    claimedRole: undefined,
    claimedVersion: undefined,
  });
});

test("Identity: token revocation checking is mandatory", async () => {
  let calls = 0;

  const verifier = async (token, checkRevoked) => {
    calls++;

    assert.equal(token, "synthetic.test.token");
    assert.equal(checkRevoked, true);

    return {uid: "test-user"};
  };

  await verifyCurrentIdentity(
    "test-user", header, verifier
  );

  assert.equal(calls, 1);
});

test("Identity: verified staff claims are preserved", async () => {
  const identity = await verifyCurrentIdentity(
    "test-user",
    header,
    async () => ({
      uid: "test-user",
      role: "officer",
      authorizationVersion: 2,
      email: "synthetic@example.com",
    })
  );

  assert.deepEqual(identity, {
    uid: "test-user",
    claimedRole: "officer",
    claimedVersion: 2,
  });
});

test("Identity: missing authenticated UID is denied", async () => {
  for (const uid of [
    undefined,
    null,
    "",
    " ",
    123,
  ]) {
    await assert.rejects(
      () => verifyCurrentIdentity(
        uid, header, validVerifier
      ),
      unauthenticated
    );
  }
});

test("Identity: malformed authorization headers are denied", async () => {
  for (const value of [
    undefined,
    null,
    [],
    "",
    "Bearer",
    "Bearer ",
    "Basic test-token",
    "Bearer token another-token",
    "Bearer token`n",
    "Bearer " + "a".repeat(16385),
  ]) {
    await assert.rejects(
      () => verifyCurrentIdentity(
        "test-user", value, validVerifier
      ),
      unauthenticated
    );
  }
});

test("Identity: invalid input never reaches the verifier", async () => {
  let calls = 0;

  const verifier = async () => {
    calls++;
    return {uid: "test-user"};
  };

  await assert.rejects(
    () => verifyCurrentIdentity(
      "test-user", undefined, verifier
    ),
    unauthenticated
  );

  assert.equal(calls, 0);
});

test("Identity: mismatched token UID is denied", async () => {
  await assert.rejects(
    () => verifyCurrentIdentity(
      "test-user",
      header,
      async () => ({uid: "another-user"})
    ),
    unauthenticated
  );
});

test("Identity: revoked and expired tokens are denied", async () => {
  for (const code of [
    "auth/id-token-revoked",
    "auth/id-token-expired",
    "auth/invalid-id-token",
  ]) {
    await assert.rejects(
      () => verifyCurrentIdentity(
        "test-user",
        header,
        async () => {
          throw Object.assign(
            new Error("Synthetic authentication failure"),
            {code}
          );
        }
      ),
      unauthenticated
    );
  }
});

test("Identity: disabled or deleted accounts are denied", async () => {
  for (const code of [
    "auth/user-disabled",
    "auth/user-not-found",
  ]) {
    await assert.rejects(
      () => verifyCurrentIdentity(
        "test-user",
        header,
        async () => {
          throw Object.assign(
            new Error("Synthetic account failure"),
            {code}
          );
        }
      ),
      unauthenticated
    );
  }
});

test("Identity: unexpected backend failures fail closed", async () => {
  await assert.rejects(
    () => verifyCurrentIdentity(
      "test-user",
      header,
      async () => {
        throw new Error(
          "Sensitive internal authentication details"
        );
      }
    ),
    {
      code: "internal",
      message: "Unable to verify account identity.",
    }
  );
});
