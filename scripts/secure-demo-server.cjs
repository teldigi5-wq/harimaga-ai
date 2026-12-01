"use strict";
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "../Frontend");
const HOST = "127.0.0.1";
const PORT = 8768;
const FILES = Object.freeze([
    "home.html",
    "pages/authentication/signin.html",
    "pages/portal/citizen.html",
    "pages/portal/officer.html",
    "css/style.css", "css/authentication.css", "css/portal.css",
    "js/script.js", "js/hero-slideshow.js", "js/authentication.js",
    ...["role-navigation", "service-catalog", "application-tracking",
        "lifepath-ui", "officer-review", "smart-access", "officer-queue",
        "page-bootstrap", "harimaga-client", "signin-page", "synthetic-document"
    ].map(name => "js/integration/" + name + ".mjs"),
    "assets/images/logo/header.jpeg",
    ...[1, 2, 3, 4].map(n => "assets/images/hero/hero-" + n + ".jpg"),
    ...["birth-certificate.jpeg", "national-id.jpeg", "passport.png",
        "driving-licence.png", "vehicle-registration.jpeg", "police-clearance.png",
        "marriage-certificate.png", "tin-registration.jpg"
    ].map(name => "assets/images/services/" + name),
    "assets/images/ai/hari-ai-hologram.png"
]);
const MIME = Object.freeze({
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png"
});
const CSP = [
    "default-src 'none'", "script-src 'self' https://www.gstatic.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdnjs.cloudflare.com",
    "font-src 'self' https://fonts.gstatic.com https://cdnjs.cloudflare.com",
    "img-src 'self' data: blob:",
    "connect-src 'self' http://127.0.0.1:9099 http://127.0.0.1:5001",
    "object-src 'none'", "base-uri 'none'", "frame-ancestors 'none'", "form-action 'none'"
].join("; ");
const HEADERS = Object.freeze({
    "Content-Security-Policy": CSP,
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "Cache-Control": "no-store",
    "Cross-Origin-Resource-Policy": "same-origin"
});

function loadFiles(root) {
    const resolved = path.resolve(root);
    const canonical = fs.realpathSync.native(resolved);
    if (path.relative(resolved, canonical) || !fs.lstatSync(resolved).isDirectory()) {
        throw new Error("Invalid frontend root.");
    }
    const files = new Map();
    let total = 0;
    for (const name of FILES) {
        const filename = path.join(canonical, ...name.split("/"));
        const info = fs.lstatSync(filename);
        if (!info.isFile() || info.isSymbolicLink() || info.nlink !== 1 ||
            path.relative(filename, fs.realpathSync.native(filename)) ||
            info.size < 1 || info.size > 32 * 1024 * 1024) {
            throw new Error("Invalid allowlisted file: " + name);
        }
        total += info.size;
        if (total > 128 * 1024 * 1024) throw new Error("Asset budget exceeded.");
        const data = fs.readFileSync(filename);
        if (data.length !== info.size) throw new Error("File changed while loading.");
        const type = MIME[path.extname(name)];
        if (!type) throw new Error("Unexpected content type.");
        files.set("/" + name, {data, type});
    }
    files.set("/", files.get("/home.html"));
    return files;
}

function createDemoServer(root = ROOT) {
    const files = loadFiles(root);
    return http.createServer({maxHeaderSize: 16384, requestTimeout: 10000,
        headersTimeout: 5000, keepAliveTimeout: 1000}, (req, res) => {
        const fail = (status, message, extra = {}) => {
            const bytes = Buffer.from(message + "\n");
            res.writeHead(status, {...HEADERS, ...extra,
                "Content-Type": "text/plain; charset=utf-8",
                "Content-Length": bytes.length, "Connection": "close"});
            res.end(req.method === "HEAD" ? undefined : bytes);
        };
        const expected = HOST + ":" + req.socket.localPort;
        const hosts = req.rawHeaders.filter((_, i) => i % 2 === 0)
            .filter(name => name.toLowerCase() === "host");
        if (req.socket.remoteAddress !== HOST || hosts.length !== 1 ||
            req.headers.host !== expected ||
            (req.headers.origin !== undefined && req.headers.origin !== "http://" + expected)) {
            return fail(403, "Forbidden");
        }
        if (req.method !== "GET" && req.method !== "HEAD") {
            return fail(405, "Method not allowed", {Allow: "GET, HEAD"});
        }
        if (req.headers["transfer-encoding"] !== undefined ||
            (req.headers["content-length"] !== undefined && req.headers["content-length"] !== "0")) {
            return fail(400, "Request body not allowed");
        }
        const file = files.get(req.url);
        if (!file) return fail(404, "Not found");
        res.writeHead(200, {...HEADERS, "Content-Type": file.type,
            "Content-Length": file.data.length});
        res.end(req.method === "HEAD" ? undefined : file.data);
    });
}

function startDemoServer(root = ROOT, port = PORT) {
    const server = createDemoServer(root);
    server.listen(port, HOST);
    return server;
}

if (require.main === module) {
    const server = startDemoServer();
    server.once("listening", () => console.log("HARIMAGA AI local synthetic demo: http://" + HOST + ":" + PORT + "/"));
    server.on("error", () => { console.error("Demo server failed to start."); process.exitCode = 1; });
}
module.exports = Object.freeze({FILES, HEADERS, startDemoServer});
