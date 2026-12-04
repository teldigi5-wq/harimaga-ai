"use strict";
const {test, before, after} = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {once} = require("node:events");
const {FILES, HEADERS, startDemoServer} = require("./secure-demo-server.cjs");

let server;
let fixture;
const realRoot = path.resolve(__dirname, "../Frontend");
before(async () => {
    // Use the actual application in the repository; isolated fixtures support local harness testing.
    let root = realRoot;
    if (!fs.existsSync(realRoot)) {
        throw new Error("Frontend directory missing.");
    }
    server = startDemoServer(root, 0);
    await once(server, "listening");
});
after(async () => {
    if (server) {server.closeAllConnections(); await new Promise(resolve => server.close(resolve));}
    if (fixture) fs.rmSync(fixture, {recursive: true, force: true});
});
function request(url, method = "GET", headers = {}) {
    return new Promise((resolve, reject) => {
        const req = http.request({host: "127.0.0.1", port: server.address().port,
            path: url, method, headers, agent: false, timeout: 5000}, res => {
            const chunks = [];
            res.on("data", c => chunks.push(c));
            res.on("end", () => resolve({status: res.statusCode, headers: res.headers,
                body: Buffer.concat(chunks)}));
            res.on("error", reject);
        });
        req.on("timeout", () => req.destroy(new Error("Request timeout")));
        req.on("error", reject);
        req.end();
    });
}
function secure(response) {
    for (const [key, value] of Object.entries(HEADERS)) {
        assert.equal(response.headers[key.toLowerCase()], value, key);
    }
}
test("listener binds only IPv4 loopback", () => {
    assert.equal(server.address().address, "127.0.0.1");
});
test("every explicitly allowed asset is served byte-for-byte with headers", async () => {
    assert.equal(new Set(FILES).size, FILES.length);
    for (const file of FILES) {
        const r = await request("/" + file);
        assert.equal(r.status, 200, file); secure(r);
        assert.deepEqual(r.body, fs.readFileSync(path.join(realRoot, file)), file);
        if (/\.m?js$/.test(file)) assert.match(r.headers["content-type"], /^text\/javascript/);
        if (/\.html$/.test(file)) assert.match(r.headers["content-type"], /^text\/html/);
    }
    console.log("PASS: " + FILES.length + " exact allowlisted files.");
});
test("root serves homepage and HEAD omits content", async () => {
    const r = await request("/"); secure(r); assert.equal(r.status, 200);
    assert.deepEqual(r.body, fs.readFileSync(path.join(realRoot, "home.html")));
    const h = await request("/home.html", "HEAD"); secure(h);
    assert.equal(h.status, 200); assert.equal(h.body.length, 0);
    assert.equal(Number(h.headers["content-length"]), r.body.length);
});
test("legacy HTML, secrets, tests and directory listings are denied", async () => {
    for (const p of ["/.env", "/.git/config", "/Backend/firebase.json", "/tests/smart-access.test.mjs",
        "/pages/AI-Assistance.html", "/pages/digital-wallet.html", "/js/wallet/digital-wallet.js",
        "/pages/authentication/forgot-password.html", "/pages/authentication/register.html",
        "/pages/authentication/reset-password.html", "/pages/service-details/passport.html", "/assets/", "/js/"]) {
        const r = await request(p); secure(r); assert.equal(r.status, 404, p);
    }
});
test("encoded paths, traversal and absolute request targets are rejected", async () => {
    for (const p of ["/../home.html", "/%2e%2e/home.html", "/%68ome.html", "/js/../home.html",
        "/..%5cBackend/firebase.json", "//home.html", "/home.html?x=1", "http://example.invalid/home.html"]) {
        const r = await request(p); secure(r); assert.equal(r.status, 404, p);
    }
});
test("untrusted Host and Origin headers are denied", async () => {
    for (const headers of [{Host: "example.invalid"}, {Host: "localhost:" + server.address().port},
        {Origin: "https://example.invalid"}, {Origin: "null"}]) {
        const r = await request("/home.html", "GET", headers); secure(r); assert.equal(r.status, 403);
    }
});
test("non-read methods and GET requests with a body are denied", async () => {
    for (const method of ["POST", "PUT", "DELETE", "OPTIONS", "PATCH"]) {
        const r = await request("/home.html", method); secure(r); assert.equal(r.status, 405);
        assert.equal(r.headers.allow, "GET, HEAD");
    }
    const r = await request("/home.html", "GET", {"Content-Length": "1"});
    secure(r); assert.equal(r.status, 400);
});
test("security policy denies inline scripts, embedding and native form submission", () => {
    const csp = HEADERS["Content-Security-Policy"];
    const scripts = csp.split("; ").find(s => s.startsWith("script-src "));
    assert.equal(scripts, "script-src 'self' https://www.gstatic.com");
    assert.match(csp, /frame-ancestors 'none'/); assert.match(csp, /form-action 'none'/);
    assert.match(csp, /object-src 'none'/); assert.match(csp, /img-src 'self' data: blob:/);
    assert.equal(HEADERS["Cache-Control"], "no-store");
});
test("startup fails closed on missing or empty allowlisted files", () => {
    fixture = fs.mkdtempSync(path.join(os.tmpdir(), "harimaga-server-test-"));
    assert.throws(() => startDemoServer(fixture, 0));
    for (const file of FILES) {
        const target = path.join(fixture, file);
        fs.mkdirSync(path.dirname(target), {recursive: true});
        fs.writeFileSync(target, "fixture");
    }
    fs.writeFileSync(path.join(fixture, "home.html"), "");
    assert.throws(() => startDemoServer(fixture, 0), /Invalid allowlisted file/);
});
