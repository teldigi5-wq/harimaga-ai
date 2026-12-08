"use strict";
const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {execFileSync} = require("node:child_process");
const {forbiddenPath, contentFindings, inspect} = require("./repository-guard.cjs");
test("restricted local credentials and databases are rejected", () => {
  for (const name of [".env", "Frontend/.env.local", "Backend/.secret",
    "private.pem", "a.p12", "data.sqlite-wal", "credentials.json",
    "harimaga-firebase-adminsdk-abcd.json"]) assert.equal(forbiddenPath(name), true);
  for (const name of [".env.example", ".secret.example", "package-lock.json",
    "Frontend/data/services.json", "storage.sqlite.test.cjs"]) assert.equal(forbiddenPath(name), false);
});
test("recognizes credential signatures without flagging ordinary placeholders", () => {
  const examples = [
    ["private-key", ["-----BEGIN RSA ", "PRIVATE KEY-----", "\n", "A".repeat(64)].join("")],
    ["private-key", ["-----BEGIN ", "PRIVATE KEY-----", "\\n", "B".repeat(64)].join("")],
    ["private-key", ["-----BEGIN OPENSSH ", "PRIVATE KEY-----", "\r\n", "C".repeat(64)].join("")],
    ["google-api-key", "AI" + "za" + "A".repeat(35)],
    ["github-token", "gh" + "p_" + "x".repeat(36)],
    ["github-token", "github" + "_pat_" + "A".repeat(60)],
    ["service-account-key", JSON.stringify({private_key: "x".repeat(40)})],
  ];
  for (const [kind, value] of examples) assert.ok(contentFindings(Buffer.from(value)).includes(kind));
  assert.deepEqual(contentFindings(Buffer.from("GEMINI_API_KEY=demo-key; token=fake")), []);
});
test("PEM validation literals are not private-key material", () => {
  const begin = "-----BEGIN " + "PRIVATE KEY-----";
  const end = "-----END " + "PRIVATE KEY-----";
  const validation = 'v.private_key.startsWith("' + begin + '\\n") || !v.private_key.trimEnd().endsWith("' + end + '")';
  assert.deepEqual(contentFindings(Buffer.from(begin)), []);
  assert.deepEqual(contentFindings(Buffer.from(validation)), []);
  const productionSource = fs.readFileSync(path.join(__dirname,
    "../Backend/functions/hosted/hostedHttpEntry.cjs"));
  assert.deepEqual(contentFindings(productionSource), []);
  assert.ok(contentFindings(Buffer.from(begin + "\n" + "A".repeat(64) + "\n" + end)).includes("private-key"));
});
test("scan detects tracked credentials, not untracked rehearsal secrets", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "harimaga-guard-"));
  try {
    const git = (...args) => execFileSync("git", args, {cwd: root, stdio: "ignore"});
    git("init", "-q");
    fs.writeFileSync(path.join(root, "README.md"), "safe");
    fs.writeFileSync(path.join(root, ".env.local"), "not tracked");
    git("add", "README.md");
    assert.deepEqual(inspect(root), {count: 1, findings: []});
    git("add", ".env.local");
    assert.deepEqual(inspect(root).findings, [{name: ".env.local", kind: "restricted-path"}]);
  } finally { fs.rmSync(root, {recursive: true, force: true}); }
});
