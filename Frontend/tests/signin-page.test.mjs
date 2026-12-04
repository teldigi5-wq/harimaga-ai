import test from "node:test";
import assert from "node:assert/strict";
import {mountSignIn} from "../js/integration/signin-page.mjs";

function fixture({role = "citizen", restored = false} = {}) {
    const ids = ["loginForm", "loginIdentity", "loginPassword", "loginFeedback", "loginSubmit", "loginSignOut"];
    const nodes = Object.fromEntries(ids.map(id => [id, {
        disabled: true, hidden: true, value: "", textContent: "", style: {}, handlers: {},
        classList: {add() {}, remove() {}}, setAttribute() {}, reportValidity: () => true,
        addEventListener(name, callback) { this.handlers[name] = callback; }
    }]));
    const context = {authenticated: true, uid: "synthetic-test", role};
    let session = restored ? context : null;
    let count = 0;
    const client = {
        async restoreSession() { return session; },
        getSession() { return session; },
        async signIn() { count++; session = context; return context; },
        async signOut() { session = null; }
    };
    const start = (origin = "http://localhost:8080", loadClient = async () => client) =>
        mountSignIn({doc: {getElementById: id => nodes[id]}, origin, loadClient});
    const submit = () => {
        nodes.loginIdentity.value = "demo@example.test";
        nodes.loginPassword.value = "synthetic-password";
        return nodes.loginForm.handlers.submit({preventDefault() {}});
    };
    return {nodes, client, start, submit, count: () => count, context};
}

test("citizen signs in and signs out through shared client", async () => {
    const f = fixture(); await f.start();
    assert.equal(f.nodes.loginSubmit.disabled, false);
    await f.submit();
    assert.equal(f.count(), 1);
    assert.equal(f.nodes.loginPassword.value, "");
    assert.match(f.nodes.loginFeedback.textContent, /Verified local citizen/);
    assert.equal(f.nodes.loginSubmit.disabled, true);
    assert.equal(f.nodes.loginSignOut.disabled, false);
    await f.nodes.loginSignOut.handlers.click();
    assert.equal(f.nodes.loginSubmit.disabled, false);
    assert.equal(f.client.getSession(), null);
});
test("restores verified officer session without another sign-in", async () => {
    const f = fixture({role: "officer", restored: true}); await f.start();
    assert.match(f.nodes.loginFeedback.textContent, /Verified local officer/);
    assert.equal(f.count(), 0);
    assert.equal(f.nodes.loginSubmit.disabled, true);
});
test("invalid credentials do not expose raw error or password", async () => {
    const f = fixture(); f.client.signIn = async () => { throw new Error("sensitive diagnostic"); };
    await f.start(); await f.submit();
    assert.doesNotMatch(f.nodes.loginFeedback.textContent, /sensitive diagnostic/);
    assert.equal(f.nodes.loginPassword.value, "");
    assert.equal(f.nodes.loginSubmit.disabled, false);
});
test("duplicate submission cannot start second authentication", async () => {
    const f = fixture(); let release; let calls = 0;
    f.client.signIn = async () => { calls++; await new Promise(resolve => { release = resolve; }); throw new Error("failed"); };
    await f.start(); const first = f.submit(); await f.submit(); release(); await first;
    assert.equal(calls, 1);
});
test("nonlocal origin never imports Firebase client", async () => {
    const f = fixture(); let loads = 0;
    await f.start("https://example.com", async () => { loads++; return f.client; });
    assert.equal(loads, 0); assert.equal(f.nodes.loginSubmit.disabled, true);
});
test("restore failure keeps sign-in locked", async () => {
    const f = fixture(); f.client.restoreSession = async () => { throw new Error("denied"); };
    await f.start(); assert.equal(f.nodes.loginSubmit.disabled, true);
    await f.submit(); assert.equal(f.count(), 0);
});
test("unverified returned context cannot display success", async () => {
    const f = fixture(); f.client.signIn = async () => f.context;
    await f.start(); await f.submit();
    assert.doesNotMatch(f.nodes.loginFeedback.textContent, /Verified local/);
});
test("failed logout locks form until reload", async () => {
    const f = fixture({restored: true}); f.client.signOut = async () => { throw new Error("failed"); };
    await f.start(); await f.nodes.loginSignOut.handlers.click();
    assert.equal(f.nodes.loginSubmit.disabled, true);
    assert.match(f.nodes.loginFeedback.textContent, /could not be verified/);
});
