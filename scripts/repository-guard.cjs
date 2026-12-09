"use strict";
// Current tracked working tree only. Never print credential values.
const fs = require("node:fs");
const path = require("node:path");
const {execFileSync} = require("node:child_process");
// PEM delimiters alone may occur in credential validation source.
// Detect a payload after actual or escaped line breaks, even without an end delimiter.
const patterns = [
  ["private-key", /-----BEGIN (?:RSA |EC |DSA |OPENSSH |ENCRYPTED )?PRIVATE KEY-----(?:[\t \r\n]|\\[rn])+[A-Za-z0-9+/=]{16,}/],
  ["google-api-key", /\bAIza[0-9A-Za-z_-]{35}\b/],
  ["github-token", /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{60,})\b/],
  ["service-account-key", /"private_key"\s*:\s*"[^"]{30,}"/],
];
function forbiddenPath(name) {
  const base = path.posix.basename(name).toLowerCase();
  if (/^\.(?:env|secret)(?:\.|$)/.test(base)) {
    return !/^\.(?:env|secret)\.example$/.test(base);
  }
  return /\.(?:pem|key|p12|pfx|sqlite(?:3)?|db)(?:-(?:wal|shm|journal))?$/.test(base) ||
    /^(?:service[-_]?account|credentials|.*firebase-adminsdk.*)\.json$/.test(base);
}
function contentFindings(bytes) {
  // Scan raw bytes, including text embedded in assets. No binary decoding required.
  const text = bytes.toString("latin1");
  return patterns.filter(([, regex]) => regex.test(text)).map(([kind]) => kind);
}
function inspect(root) {
  const names = execFileSync("git", ["ls-files", "-z"], {
    cwd: root, encoding: "utf8", maxBuffer: 16 * 1024 * 1024,
  }).split("\0").filter(Boolean);
  const findings = [];
  for (const name of names) {
    if (forbiddenPath(name)) findings.push({name, kind: "restricted-path"});
    const file = path.join(root, name);
    const st = fs.lstatSync(file);
    if (!st.isFile() || st.isSymbolicLink()) {
      findings.push({name, kind: "non-regular-file"});
      continue;
    }
    if (st.size > 64 * 1024 * 1024) {
      findings.push({name, kind: "scan-size-limit"});
      continue;
    }
    for (const kind of contentFindings(fs.readFileSync(file))) {
      findings.push({name, kind});
    }
  }
  return {count: names.length, findings};
}
if (require.main === module) {
  try {
    const result = inspect(path.resolve(__dirname, ".."));
    for (const {name, kind} of result.findings) {
      // JSON encoding prevents control characters in a path from injecting log lines.
      console.error("REPOSITORY_GUARD:", kind, JSON.stringify(name));
    }
    if (result.findings.length) process.exitCode = 1;
    else console.log("REPOSITORY_GUARD_PASS: " + result.count + " tracked files");
  } catch {
    console.error("REPOSITORY_GUARD: unable to complete scan");
    process.exitCode = 1;
  }
}
module.exports = {forbiddenPath, contentFindings, inspect};
