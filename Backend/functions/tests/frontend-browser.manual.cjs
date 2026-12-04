"use strict";

const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const {randomUUID} = require("node:crypto");

const PROJECT = "demo-harimaga-ai";
const HOST = "127.0.0.1";
const PORT = 8765;
const ORIGIN = "http://" + HOST + ":" + PORT;

assert.equal(
  process.env.HARIMAGA_TEST_PROJECT,
  PROJECT
);

assert.ok(process.env.HARIMAGA_PRIVATE_STORAGE_DIR);

for (const [key, port] of [
  ["FIREBASE_AUTH_EMULATOR_HOST", 9099],
  ["FIRESTORE_EMULATOR_HOST", 8080],
  ["FIREBASE_STORAGE_EMULATOR_HOST", 9199]
]) {
  assert.ok([
    "127.0.0.1:" + port,
    "localhost:" + port
  ].includes(process.env[key]), key);
}

for (const key of [
  "GCLOUD_PROJECT",
  "GOOGLE_CLOUD_PROJECT",
  "GCP_PROJECT"
]) {
  if (process.env[key] !== undefined) {
    assert.equal(process.env[key], PROJECT);
  }
}

const {
  initializeApp,
  deleteApp
} = require("firebase-admin/app");

const {getAuth} = require("firebase-admin/auth");
const {getFirestore} = require("firebase-admin/firestore");
const sharp = require("sharp");

const app = initializeApp({projectId: PROJECT});
const auth = getAuth(app);
const db = getFirestore(app);

const createdUsers = [];

async function makeUser(role = "citizen") {
  const uid = "browser-test-" + randomUUID();

  const user = {
    uid,
    email: uid + "@example.com",
    password: randomUUID()
  };

  await auth.createUser({
    ...user,
    emailVerified: true
  });

  createdUsers.push(uid);

  if (role === "officer") {
    await auth.setCustomUserClaims(uid, {
      role: "officer",
      authorizationVersion: 1
    });

    await db.collection("officers").doc(uid).set({
      role: "officer",
      active: true,
      departmentId: "department_immigration_emigration",
      authorizationVersion: 1
    });
  }

  return user;
}

const html = `
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport"
        content="width=device-width, initial-scale=1">
  <title>HARIMAGA AI - Browser Integration Test</title>
</head>
<body>
  <main>
    <h1>HARIMAGA AI</h1>
    <h2>Browser Integration Verification</h2>
    <p>Local emulator prototype. Synthetic documents only.</p>
    <p>No official government approval is represented.</p>
    <button id="run" disabled>Run complete workflow</button>
    <p id="status">Loading Firebase browser SDK...</p>
    <pre id="output" aria-live="polite"></pre>
  </main>
  <script type="module" src="/workflow.mjs"></script>
</body>
</html>
`;

const workflow = `
import {client} from "./browser-bootstrap.mjs";

const button = document.getElementById("run");
const status = document.getElementById("status");
const output = document.getElementById("output");

let stage = "initialization";

function check(value, label) {
    if (!value) {
        throw Object.assign(
            new Error("Browser assertion failed"),
            {code: "browser/assertion-failed"}
        );
    }

    output.textContent += "PASS: " + label + "\\n";
}

async function login(user, role) {
    const session = await client.signIn(
        user.email,
        user.password
    );

    check(
        session.uid === user.uid &&
        session.role === role,
        "Verified " + role + " session"
    );
}

async function expectDenied(endpoint, data, code) {
    try {
        await client.call(endpoint, data);
    } catch (error) {
        check(
            error.code === code,
            endpoint + " correctly denied"
        );
        return;
    }

    throw Object.assign(
        new Error("Unexpected access"),
        {code: "browser/unexpected-access"}
    );
}

const page = {
    limit: 10,
    cursor: null
};

const request = documents => ({
    serviceId: "passport_service",
    categoryId: "new_passport",
    documents
});

const reference = document => ({
    documentId: document.documentId,
    version: document.version
});

async function report(result) {
    const response = await fetch("/result", {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify(result)
    });

    if (!response.ok) {
        throw new Error("Server verification failed");
    }
}

button.disabled = false;
status.textContent = "Ready";

button.addEventListener("click", async () => {
    button.disabled = true;
    status.textContent = "Running browser integration...";

    try {
        stage = "fixtures";

        const response = await fetch("/fixture", {
            method: "POST",
            cache: "no-store"
        });

        check(response.ok, "Synthetic fixtures loaded");

        const fixture = await response.json();

        stage = "citizen-login";

        await login(fixture.citizen, "citizen");

        stage = "readiness";

        const empty = await client.call(
            "assessApplicationReadiness",
            request([])
        );

        check(
            empty.status === "incomplete",
            "Missing evidence identified"
        );

        stage = "upload";

        const documents = [];

        for (const documentTypeId of [
            "national_identity_card",
            "birth_certificate"
        ]) {
            const result = await client.call(
                "uploadDocument",
                {
                    serviceId: "passport_service",
                    categoryId: "new_passport",
                    documentTypeId,
                    mimeType: "image/png",
                    contentBase64: fixture.image,
                    idempotencyKey: crypto.randomUUID()
                }
            );

            check(
                result.mimeType === "image/jpeg" &&
                result.manualVerificationRequired === true,
                documentTypeId + " securely processed"
            );

            documents.push(reference(result));
        }

        const readiness = await client.call(
            "assessApplicationReadiness",
            request(documents)
        );

        check(
            readiness.status === "requires_review" &&
            readiness.manualVerificationRequired === true,
            "Manual review requirement preserved"
        );

        stage = "submission";

        const application = await client.call(
            "submitApplication",
            {
                ...request(documents),
                idempotencyKey: crypto.randomUUID(),
                acknowledgePrototype: true
            }
        );

        const id = application.applicationId;

        check(
            application.status === "submitted_for_review",
            "Application submitted"
        );

        const history = await client.call(
            "listMyApplications",
            page
        );

        check(
            history.items.some(
                item => item.applicationId === id
            ),
            "Application visible to its owner"
        );

        await expectDenied(
            "claimApplicationReview",
            {applicationId: id},
            "functions/permission-denied"
        );

        await client.signOut();

        stage = "foreign-account";

        await login(fixture.other, "citizen");

        await expectDenied(
            "getMyApplicationStatus",
            {applicationId: id},
            "functions/not-found"
        );

        await expectDenied(
            "getMyApplicationNotifications",
            {applicationId: id, language: "en"},
            "functions/not-found"
        );

        await client.signOut();

        stage = "officer-review";

        await login(fixture.officer, "officer");

        const queue = await client.call(
            "listDepartmentApplications",
            page
        );

        check(
            queue.items.some(
                item => item.applicationId === id
            ),
            "Application discovered in officer queue"
        );

        const state = await client.call(
            "claimApplicationReview",
            {applicationId: id}
        );

        check(
            state.status === "under_review",
            "Officer review lease acquired"
        );

        for (const document of documents) {
            const evidence = await client.call(
                "getApplicationReviewEvidence",
                {
                    applicationId: id,
                    lockId: state.lockId,
                    documentId: document.documentId
                }
            );

            check(
                evidence.metadata.documentId ===
                    document.documentId &&
                evidence.contentBase64.startsWith("/9j/"),
                "Authorized JPEG evidence retrieved"
            );
        }

        const completed = await client.call(
            "completeApplicationReview",
            {
                applicationId: id,
                lockId: state.lockId,
                outcome: "review_completed"
            }
        );

        check(
            completed.status === "review_completed" &&
            completed.lockId === null,
            "Internal review completed"
        );

        await client.signOut();

        stage = "tracking";

        await login(fixture.citizen, "citizen");

        const tracked = await client.call(
            "getMyApplicationStatus",
            {applicationId: id}
        );

        check(
            tracked.status === "review_completed" &&
            tracked.milestones.length === 3 &&
            tracked.manualVerificationRequired === true,
            "Citizen timeline verified"
        );

        stage = "notifications";

        let identifiers = null;

        for (const language of ["en", "si", "ta"]) {
            const result = await client.call(
                "getMyApplicationNotifications",
                {applicationId: id, language}
            );

            check(
                result.language === language &&
                result.items.length === 3 &&
                result.prototype === true,
                "Notifications: " + language
            );

            const current = JSON.stringify(
                result.items.map(
                    item => item.notificationId
                )
            );

            if (identifiers !== null) {
                check(
                    identifiers === current,
                    "Stable notification identifiers"
                );
            }

            identifiers = current;
        }

        stage = "logout";

        await client.signOut();

        check(
            client.getSession() === null,
            "Session cleared"
        );

        await expectDenied(
            "listMyApplications",
            page,
            "client/unauthenticated"
        );

        stage = "server-verification";

        await report({
            ok: true,
            applicationId: id
        });

        status.textContent =
            "PASS: COMPLETE BROWSER WORKFLOW VERIFIED";

    } catch (error) {
        status.textContent =
            "FAILED at stage: " + stage;

        output.textContent +=
            "\\nFAIL: " + (error.code || "browser/error");

        try {
            await client.signOut();
        } catch {
            // No private errors are displayed.
        }

        try {
            await report({
                ok: false,
                stage
            });
        } catch {
            // The server may already be closed.
        }
    }
});
`;

async function main() {
  let server;
  let timer;

  try {
    const citizen = await makeUser();
    const other = await makeUser();
    const officer = await makeUser("officer");

    const image = await sharp({
      create: {
        width: 64,
        height: 48,
        channels: 3,
        background: "#315d82"
      }
    }).png().toBuffer();

    const directory = path.resolve(
      __dirname,
      "../../../Frontend/js/integration"
    );

    const assets = new Map([
      ["/", [html, "text/html; charset=utf-8"]],
      [
        "/workflow.mjs",
        [workflow, "text/javascript; charset=utf-8"]
      ],
      [
        "/browser-bootstrap.mjs",
        [
          fs.readFileSync(
            path.join(directory, "browser-bootstrap.mjs")
          ),
          "text/javascript; charset=utf-8"
        ]
      ],
      [
        "/harimaga-client.mjs",
        [
          fs.readFileSync(
            path.join(directory, "harimaga-client.mjs")
          ),
          "text/javascript; charset=utf-8"
        ]
      ]
    ]);

    let finish;

    const completed = new Promise(resolve => {
      finish = resolve;
    });

    let fixtureIssued = false;

    server = http.createServer(async (req, res) => {
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Referrer-Policy", "no-referrer");

      res.setHeader(
        "Content-Security-Policy",
        [
          "default-src 'none'",
          "script-src 'self' https://www.gstatic.com",
          "connect-src 'self' http://127.0.0.1:9099 http://127.0.0.1:5001",
          "frame-ancestors 'none'",
          "base-uri 'none'",
          "form-action 'none'"
        ].join("; ")
      );

      if (req.headers.host !== HOST + ":" + PORT) {
        res.writeHead(403).end();
        return;
      }

      if (
        req.method === "GET" &&
        assets.has(req.url)
      ) {
        const [content, type] = assets.get(req.url);

        res.writeHead(200, {
          "Content-Type": type
        }).end(content);

        return;
      }

      if (
        req.method !== "POST" ||
        req.headers.origin !== ORIGIN
      ) {
        res.writeHead(403).end();
        return;
      }

      if (req.url === "/fixture" && !fixtureIssued) {
        fixtureIssued = true;

        res.writeHead(200, {
          "Content-Type": "application/json"
        }).end(JSON.stringify({
          citizen,
          other,
          officer,
          image: image.toString("base64")
        }));

        return;
      }

      if (req.url !== "/result" || !fixtureIssued) {
        res.writeHead(404).end();
        return;
      }

      try {
        let body = "";

        for await (const chunk of req) {
          body += chunk.toString("utf8");

          if (body.length > 512) {
            throw new Error("Oversized result");
          }
        }

        const result = JSON.parse(body);

        if (result.ok !== true) {
          console.error("Browser workflow reported failure.");

          res.writeHead(200).end(
            "Failed",
            () => finish(false)
          );

          return;
        }

        const applications = await db
          .collection("applications")
          .where("ownerUid", "==", citizen.uid)
          .get();

        assert.equal(applications.size, 1);

        const application = applications.docs[0];

        assert.equal(
          application.id,
          result.applicationId
        );

        assert.equal(
          application.data().prototype,
          true
        );

        const review = await db
          .collection("applicationReviews")
          .doc(application.id)
          .get();

        assert.equal(
          review.data().assignedOfficerUid,
          officer.uid
        );

        assert.equal(
          review.data().status,
          "review_completed"
        );

        assert.equal(review.data().revision, 2);

        const events = await review.ref
          .collection("events").get();

        assert.equal(events.size, 2);

        console.log(
          "PASS: Authoritative browser submission verified."
        );

        console.log(
          "PASS: Authoritative officer review verified."
        );

        console.log(
          "PASS: COMPLETE BROWSER WORKFLOW VERIFIED"
        );

        res.writeHead(200).end(
          "Verified",
          () => finish(true)
        );

      } catch {
        res.writeHead(400).end(
          "Verification failed",
          () => finish(false)
        );
      }
    });

    server.requestTimeout = 15000;

    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(PORT, HOST, resolve);
    });

    console.log("");
    console.log("===== BROWSER TEST READY =====");
    console.log("Open: " + ORIGIN);
    console.log("Click Run complete workflow.");
    console.log("Synthetic accounts only.");
    console.log("");

    timer = setTimeout(
      () => finish(false),
      300000
    );

    const passed = await completed;

    if (!passed) {
      throw new Error(
        "Browser verification did not pass."
      );
    }
  } finally {
    clearTimeout(timer);

    if (server?.listening) {
      await new Promise(resolve => {
        server.close(resolve);
      });
    }

    try {
      for (const uid of createdUsers) {
        await db.collection("officers").doc(uid).delete();
        await auth.deleteUser(uid);
      }
    } finally {
      await deleteApp(app);
    }
  }
}

main().catch(error => {
  console.error(
    "Browser integration failed:",
    error.code || "verification-failed"
  );

  process.exitCode = 1;
});
