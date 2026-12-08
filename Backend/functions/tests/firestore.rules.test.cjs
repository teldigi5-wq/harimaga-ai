
const {test, before, after} = require("node:test");
const fs = require("node:fs");
const path = require("node:path");

const {
  initializeTestEnvironment,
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

test("User A cannot directly read their own assessment", async () => {
  const alice = testEnv.authenticatedContext("alice");
  await assertFails(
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

test("RBAC Rules: explicit citizen role cannot directly read own assessment", async () => {
  const client = testEnv.authenticatedContext("alice", {
    role: "citizen",
  });

  await assertFails(
    getDoc(doc(client.firestore(), assessmentPath))
  );
});

test("RBAC Rules: privileged roles cannot read citizen assessments", async () => {
  for (const role of ["officer", "admin"]) {
    const client = testEnv.authenticatedContext("alice", {
      role,
      authorizationVersion: 1,
    });

    await assertFails(
      getDoc(doc(client.firestore(), assessmentPath))
    );
  }
});

test("RBAC Rules: invalid role claims are denied", async () => {
  for (const role of ["superadmin", "ADMIN", "", null, 123]) {
    const client = testEnv.authenticatedContext("alice", {
      role,
    });

    await assertFails(
      getDoc(doc(client.firestore(), assessmentPath))
    );
  }
});

test("RBAC Rules: citizen tokens cannot carry staff versions", async () => {
  for (const authorizationVersion of [1, 0, null, "1"]) {
    const client = testEnv.authenticatedContext("alice", {
      role: "citizen",
      authorizationVersion,
    });

    await assertFails(
      getDoc(doc(client.firestore(), assessmentPath))
    );
  }
});

test("RBAC Rules: stale citizen claims cannot bypass staff records", async () => {
  for (const collection of ["officers", "administrators"]) {
    for (const active of [true, false]) {
      const uid = `stale-${collection}-${active}`;
      const ownPath = `users/${uid}/assessments/sample`;

      await testEnv.withSecurityRulesDisabled(async (context) => {
        const database = context.firestore();

        await setDoc(doc(database, ownPath), {
          status: "needs_review",
        });

        await setDoc(doc(database, collection, uid), {
          role: collection === "officers" ? "officer" : "admin",
          active,
          departmentId: collection === "officers" ?
            "department_immigration_emigration" : null,
          authorizationVersion: 1,
        });
      });

      for (const claims of [{}, {role: "citizen"}]) {
        const client = testEnv.authenticatedContext(uid, claims);

        await assertFails(
          getDoc(doc(client.firestore(), ownPath))
        );
      }
    }
  }
});

test("RBAC Rules: staff records cannot be read by clients", async () => {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const database = context.firestore();

    await setDoc(doc(database, "officers/staff-reader"), {
      role: "officer",
      active: true,
      departmentId: "department_immigration_emigration",
      authorizationVersion: 1,
    });

    await setDoc(doc(database, "administrators/admin-reader"), {
      role: "admin",
      active: true,
      departmentId: null,
      authorizationVersion: 1,
    });
  });

  const clients = [
    testEnv.unauthenticatedContext(),
    testEnv.authenticatedContext("alice"),
    testEnv.authenticatedContext("staff-reader", {
      role: "officer",
      authorizationVersion: 1,
    }),
    testEnv.authenticatedContext("admin-reader", {
      role: "admin",
      authorizationVersion: 1,
    }),
  ];

  for (const client of clients) {
    for (const path of [
      "officers/staff-reader",
      "administrators/admin-reader",
    ]) {
      await assertFails(
        getDoc(doc(client.firestore(), path))
      );
    }
  }
});

test("RBAC Rules: clients cannot create or modify staff privileges", async () => {
  const uid = "privilege-write-test";

  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(
      doc(context.firestore(), "officers", uid),
      {active: false}
    );
  });

  for (const role of ["citizen", "officer", "admin"]) {
    const client = testEnv.authenticatedContext(uid, {role});
    const database = client.firestore();

    await assertFails(
      setDoc(doc(database, "administrators", uid), {
        role: "admin",
        active: true,
        authorizationVersion: 1,
      })
    );

    await assertFails(
      updateDoc(doc(database, "officers", uid), {
        active: true,
      })
    );

    await assertFails(
      deleteDoc(doc(database, "officers", uid))
    );
  }
});

test("RBAC Rules: future protected collections remain denied", async () => {
  const paths = [
    "applications/example",
    "auditLogs/example",
    "departments/department_immigration_emigration/queues/example",
    "assessmentRateLimits/alice",
    "remoteDemoQueues/department_registrar_general/pending/example",
    "remoteDemoReviewAudit/example",
    "remoteDemoPayments/alice/bills/traffic-fines",
    "remoteDemoVisits/alice/services/national-id",
    "voiceDemoBudget/demo",
  ];

  await testEnv.withSecurityRulesDisabled(async (context) => {
    for (const path of paths) {
      await setDoc(doc(context.firestore(), path), {
        synthetic: true,
      });
    }
  });

  for (const role of ["citizen", "officer", "admin"]) {
    const client = testEnv.authenticatedContext("alice", {role});

    for (const path of paths) {
      const ref = doc(client.firestore(), path);

      await assertFails(getDoc(ref));
      await assertFails(updateDoc(ref, {synthetic: false}));
      await assertFails(deleteDoc(ref));
    }
  }
});


test("remote request records are denied to every client role", async () => {
 const recordPath="remoteDemoRequests/alice/services/birth-certificate";
 await testEnv.withSecurityRulesDisabled(async context=>{
  await setDoc(doc(context.firestore(),recordPath),{prototype:true,status:"received"});
 });
 for(const client of [testEnv.unauthenticatedContext(),testEnv.authenticatedContext("alice"),testEnv.authenticatedContext("bob"),testEnv.authenticatedContext("officer",{role:"officer",authorizationVersion:1}),testEnv.authenticatedContext("admin",{role:"admin",authorizationVersion:1})]){
  const target=doc(client.firestore(),recordPath);
  await assertFails(getDoc(target));
  await assertFails(setDoc(target,{prototype:true,status:"received"}));
  await assertFails(updateDoc(target,{status:"demo_completed"}));
  await assertFails(deleteDoc(target));
 }
});
