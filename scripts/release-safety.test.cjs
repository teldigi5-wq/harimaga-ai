"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const read = name => fs.readFileSync(path.join(root, name), "utf8");

test("competition package has no deployment shortcut and defaults to the emulator", () => {
    const { scripts } = JSON.parse(read("Backend/functions/package.json"));
    assert.equal(Object.hasOwn(scripts, "deploy"), false);
    for (const command of Object.values(scripts)) {
        assert.doesNotMatch(command, /\bfirebase\s+deploy\b/);
    }
    assert.equal(JSON.parse(read("Backend/.firebaserc")).projects.default, "demo-harimaga-ai");
});

test("office directory has no embedded map dependencies or unsupported location controls", () => {
    for (const name of ["index", "detail", "office-profile"]) {
        const html = read("Frontend/pages/services/physical/" + name + ".html");
        assert.doesNotMatch(html, /unpkg\.com|leaflet@|hmOfficeMap|opMap|officeLocateMeBtn|opCalcDistanceBtn/i);
    }
    for (const name of ["map-service", "physical-service", "office-profile"]) {
        const source = read("Frontend/scripts/services/" + name + ".js");
        assert.doesNotMatch(source, /window\.L\b|tile\.openstreetmap\.org|navigator\.geolocation/);
    }
});

test("restricted demo and hosted build policies do not authorize external map assets", () => {
    for (const name of ["scripts/original-frontend-server.cjs", "scripts/build-hosted-review.cjs"]) {
        const csp = read(name).match(/const CSP\s*=\s*"([^"]+)"/)?.[1];
        assert.ok(csp);
        assert.doesNotMatch(csp, /unpkg\.com|tile\.openstreetmap\.org/);
        assert.match(read(name), /geolocation=\(\)/);
    }
});
