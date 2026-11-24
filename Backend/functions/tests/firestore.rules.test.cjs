
const {test, before, after} = require("node:test");
const fs = require("node:fs");
const path = require("node:path");

const {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails,
} = require("@firebase/rules-unit-testing");

const {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
} = require("firebase/firestore");

let testEnv;

const assessmentPath = "users/alice/assessments/sample";

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId:
    process.env.HARIMAGA_TEST_PROJECT || "harimaga-ai-2026",
    firestore: {
      host: "127.0.0.1",
      port: 8080,
      rules: fs.readFileSync(
        path.resolve(__dirname, "../../firestore.rules"),
        "utf8"
      ),
    },
  });

  await testEnv.clearFirestore();

  // Seed a fictional assessment without client restrictions.
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), assessmentPath), {
      status: "needs_review",
      missingDocuments: [],
    });
  });
});

after(async () => {
  if (testEnv) {
    await testEnv.clearFirestore();
    await testEnv.cleanup();
  }
});

test("User A can read their own assessment", async () => {
  const alice = testEnv.authenticatedContext("alice");
  await assertSucceeds(
    getDoc(doc(alice.firestore(), assessmentPath))
  );
});

test("User B cannot read User A's assessment", async () => {
  const bob = testEnv.authenticatedContext("bob");
  await assertFails(
    getDoc(doc(bob.firestore(), assessmentPath))
  );
});

test("Anonymous users cannot read assessments", async () => {
  const guest = testEnv.unauthenticatedContext();
  await assertFails(
    getDoc(doc(guest.firestore(), assessmentPath))
  );
});

test("Clients cannot create assessments", async () => {
  const alice = testEnv.authenticatedContext("alice");
  await assertFails(
    setDoc(
      doc(alice.firestore(), "users/alice/assessments/new"),
      {status: "ready"}
    )
  );
});

test("Clients cannot modify assessments", async () => {
  const alice = testEnv.authenticatedContext("alice");
  await assertFails(
    updateDoc(
      doc(alice.firestore(), assessmentPath),
      {status: "ready"}
    )
  );
});

test("Clients cannot delete assessments", async () => {
  const alice = testEnv.authenticatedContext("alice");
  await assertFails(
    deleteDoc(doc(alice.firestore(), assessmentPath))
  );
});
