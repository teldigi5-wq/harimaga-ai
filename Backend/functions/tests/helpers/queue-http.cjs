"use strict";
const http = require("node:http");

// Test transport only. Fresh loopback connection per request, no redirects,
// no retries, one wall-clock deadline including the entire response body.
function postJson(url, body, headers, label, timeoutMs = 60000) {
  const target = new URL(url);
  if (target.protocol !== "http:" || target.hostname !== "127.0.0.1" ||
      target.username || target.password || target.hash) {
    throw Error("QUEUE_TEST_NONLOCAL_REQUEST");
  }
  const payload = Buffer.from(JSON.stringify(body));
  return new Promise((resolve, reject) => {
    let request, timer, settled = false;
    const finish = (error, result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) {
        request?.destroy();
        reject(error);
      } else resolve(result);
    };
    const fail = reason => finish(Error("QUEUE_TEST " + label + " " + reason));
    timer = setTimeout(() => fail("HTTP_DEADLINE"), timeoutMs);
    try {
      request = http.request(target, {
        method: "POST",
        agent: false,
        headers: {...headers, "Content-Length": payload.length, Connection: "close"}
      }, response => {
        const chunks = [];
        let bytes = 0;
        if (response.statusCode >= 300 && response.statusCode < 400) {
          fail("REDIRECT_DENIED");
          return;
        }
        response.on("error", () => fail("RESPONSE_ERROR"));
        response.on("aborted", () => fail("RESPONSE_ABORTED"));
        response.on("data", chunk => {
          bytes += chunk.length;
          if (bytes > 8 * 1024 * 1024) fail("RESPONSE_LIMIT");
          else if (!settled) chunks.push(chunk);
        });
        response.on("end", () => {
          if (settled) return;
          try {
            finish(null, {
              status: response.statusCode,
              cacheControl: response.headers["cache-control"] ?? null,
              body: JSON.parse(Buffer.concat(chunks).toString("utf8"))
            });
          } catch { fail("INVALID_JSON"); }
        });
      });
      request.on("error", () => fail("REQUEST_ERROR"));
      request.end(payload);
    } catch { fail("REQUEST_SETUP"); }
  });
}
module.exports = {postJson};
