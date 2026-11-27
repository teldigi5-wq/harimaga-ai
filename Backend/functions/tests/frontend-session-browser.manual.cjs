"use strict";

const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const {randomUUID} = require("node:crypto");

const PROJECT = "demo-harimaga-ai";
const HOST = "127.0.0.1";
const PORT = 8766;
const ORIGIN = "http://" + HOST + ":" + PORT;

assert.equal(
  process.env.HARIMAGA_TEST_PROJECT,
  PROJECT
);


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


const html = [
  "<!doctype html>",
  '<html lang="en">',
  '<meta charset="utf-8">',
  "<title>HARIMAGA Session Acceptance</title>",
  "<h1>HARIMAGA AI</h1>",
  "<h2>Secure Multi-page Session Acceptance</h2>",
  "<p>Local synthetic accounts only.</p>",
  '<button id="start" disabled>Run session acceptance</button>',
  '<pre id="status" aria-live="polite">Initializing...</pre>',
  '<script type="module" src="/session-test.mjs"></script>',
  "</html>"
].join("\n");

const browser = [
  'import {client} from "./page-bootstrap.mjs";',
  'const status = document.getElementById("status");',
  'const start = document.getElementById("start");',
  '',
  'function check(condition) {',
  '    if (!condition) throw new Error("Assertion failed");',
  '}',
  '',
  'async function post(url, data = {}) {',
  '    const response = await fetch(url, {',
  '        method: "POST",',
  '        headers: {"Content-Type": "application/json"},',
  '        body: JSON.stringify(data)',
  '    });',
  '    check(response.ok);',
  '    return response.json();',
  '}',
  '',
  'async function step(name, session = null) {',
  '    await post("/step", {',
  '        name,',
  '        uid: session?.uid ?? null,',
  '        role: session?.role ?? null',
  '    });',
  '    status.textContent = "PASS: " + name;',
  '}',
  '',
  'async function denied() {',
  '    let rejected = false;',
  '    try {',
  '        await client.call("verifyBackendAccess");',
  '    } catch (error) {',
  '        rejected = error.code === "client/unauthenticated";',
  '    }',
  '    check(rejected);',
  '}',
  '',
  'async function workflow() {',
  '    const page = location.pathname;',
  '    start.hidden = page !== "/";',
  '',
  '    check(client.getSession() === null);',
  '    await denied();',
  '',
  '    if (page === "/revoked") {',
  '        try {',
  '            check(await client.restoreSession() === null);',
  '        } catch (error) {',
  '            check([',
  '                "functions/unauthenticated",',
  '                "auth/user-disabled",',
  '                "auth/user-not-found"',
  '            ].includes(error.code));',
  '        }',
  '        check(client.getSession() === null);',
  '        await denied();',
  '        await step("revoked-account-denied");',
  '        await post("/complete");',
  '        status.textContent = "PASS: COMPLETE SESSION ACCEPTANCE";',
  '        return;',
  '    }',
  '',
  '    const restored = await client.restoreSession();',
  '',
  '    if (page === "/") {',
  '        check(restored === null);',
  '        const fixture = await post("/citizen");',
  '        const session = await client.signIn(',
  '            fixture.email, fixture.password',
  '        );',
  '        check(session.role === "citizen");',
  '        const access = await client.call("verifyBackendAccess");',
  '        check(access.uid === session.uid);',
  '        await step("citizen-login", session);',
  '        location.replace("/dashboard");',
  '        return;',
  '    }',
  '',
  '    if (page === "/dashboard") {',
  '        check(restored?.role === "citizen");',
  '        const access = await client.call("verifyBackendAccess");',
  '        check(access.uid === restored.uid);',
  '',
  '        if (location.search !== "?reload=1") {',
  '            await step("citizen-navigation", restored);',
  '            history.replaceState(null, "", "/dashboard?reload=1");',
  '            location.reload();',
  '            return;',
  '        }',
  '',
  '        await step("citizen-refresh", restored);',
  '        await client.signOut();',
  '        check(client.getSession() === null);',
  '        await denied();',
  '        await step("citizen-logout");',
  '        location.replace("/signed-out");',
  '        return;',
  '    }',
  '',
  '    if (page === "/signed-out") {',
  '        check(restored === null);',
  '        await denied();',
  '        await step("logout-navigation-denied");',
  '        const fixture = await post("/officer");',
  '        const session = await client.signIn(',
  '            fixture.email, fixture.password',
  '        );',
  '        check(session.role === "officer");',
  '        await step("officer-login", session);',
  '        location.replace("/officer-dashboard");',
  '        return;',
  '    }',
  '',
  '    if (page === "/officer-dashboard") {',
  '        check(restored?.role === "officer");',
  '        check(restored.departmentId ===',
  '            "department_immigration_emigration");',
  '        await step("officer-navigation", restored);',
  '        await post("/disable-officer");',
  '        location.replace("/revoked");',
  '        return;',
  '    }',
  '',
  '    throw new Error("Unexpected page");',
  '}',
  '',
  'async function run() {',
  '    try {',
  '        await workflow();',
  '    } catch (error) {',
  '        status.textContent = "FAIL: " +',
  '            (error.code || "assertion-failed");',
  '        try { await client.signOut(); } catch {}',
  '        try { await post("/failure"); } catch {}',
  '    }',
  '}',
  '',
  'if (location.pathname === "/") {',
  '    start.disabled = false;',
  '    status.textContent = "Ready";',
  '    start.addEventListener("click", () => {',
  '        start.disabled = true;',
  '        void run();',
  '    }, {once: true});',
  '} else {',
  '    void run();',
  '}'
].join("\n");

async function main() {
  let server;
  let timer;

  try {
    const citizen = await makeUser();
    const officer = await makeUser("officer");

    const stages = [
      ["citizen-login", citizen.uid, "citizen"],
      ["citizen-navigation", citizen.uid, "citizen"],
      ["citizen-refresh", citizen.uid, "citizen"],
      ["citizen-logout", null, null],
      ["logout-navigation-denied", null, null],
      ["officer-login", officer.uid, "officer"],
      ["officer-navigation", officer.uid, "officer"],
      ["revoked-account-denied", null, null]
    ];

    let progress = 0;
    let citizenIssued = false;
    let officerIssued = false;
    let officerDisabled = false;
    let finish;

    const completed = new Promise(resolve => {
      finish = resolve;
    });

    const directory = path.resolve(
      __dirname,
      "../../../Frontend/js/integration"
    );

    const assets = new Map([
      ["/session-test.mjs", browser],
      [
        "/page-bootstrap.mjs",
        fs.readFileSync(
          path.join(directory, "page-bootstrap.mjs")
        )
      ],
      [
        "/harimaga-client.mjs",
        fs.readFileSync(
          path.join(directory, "harimaga-client.mjs")
        )
      ]
    ]);

    const pages = new Set([
      "/",
      "/dashboard",
      "/dashboard?reload=1",
      "/signed-out",
      "/officer-dashboard",
      "/revoked"
    ]);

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

      if (req.method === "GET") {
        if (pages.has(req.url)) {
          res.writeHead(200, {
            "Content-Type": "text/html; charset=utf-8"
          }).end(html);
        } else if (assets.has(req.url)) {
          res.writeHead(200, {
            "Content-Type": "text/javascript; charset=utf-8"
          }).end(assets.get(req.url));
        } else {
          res.writeHead(404).end();
        }
        return;
      }

      if (
        req.method !== "POST" ||
        req.headers.origin !== ORIGIN
      ) {
        res.writeHead(403).end();
        return;
      }

      function reply(data, callback) {
        res.writeHead(200, {
          "Content-Type": "application/json"
        }).end(JSON.stringify(data), callback);
      }

      try {
        let body = "";

        for await (const chunk of req) {
          body += chunk.toString("utf8");
          assert.ok(body.length <= 512);
        }

        const input = JSON.parse(body);

        if (req.url === "/failure") {
          reply({}, () => finish(false));
          return;
        }

        if (
          req.url === "/citizen" &&
          !citizenIssued &&
          progress === 0
        ) {
          citizenIssued = true;
          reply(citizen);
          return;
        }

        if (
          req.url === "/officer" &&
          !officerIssued &&
          progress === 5
        ) {
          officerIssued = true;
          reply(officer);
          return;
        }

        if (req.url === "/step") {
          const expected = stages[progress];

          assert.ok(expected);

          assert.deepEqual(
            [input.name, input.uid, input.role],
            expected
          );

          progress++;

          console.log("PASS: " + expected[0]);

          reply({});
          return;
        }

        if (
          req.url === "/disable-officer" &&
          progress === 7 &&
          !officerDisabled
        ) {
          await auth.updateUser(officer.uid, {
            disabled: true
          });

          const stored = await auth.getUser(officer.uid);

          assert.equal(stored.disabled, true);

          officerDisabled = true;

          console.log(
            "PASS: Synthetic officer disabled by server."
          );

          reply({});
          return;
        }

        if (
          req.url === "/complete" &&
          progress === stages.length &&
          officerDisabled
        ) {
          console.log(
            "PASS: COMPLETE SESSION ACCEPTANCE"
          );

          reply({}, () => finish(true));
          return;
        }

        res.writeHead(409).end();
      } catch {
        res.writeHead(400).end(
          "Verification failed",
          () => finish(false)
        );
      }
    });

    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(PORT, HOST, resolve);
    });

    console.log("Open: " + ORIGIN);
    console.log("Click Run session acceptance.");

    timer = setTimeout(
      () => finish(false),
      300000
    );

    assert.equal(await completed, true);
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

main().catch(() => {
  console.error("SESSION ACCEPTANCE FAILED");
  process.exitCode = 1;
});
