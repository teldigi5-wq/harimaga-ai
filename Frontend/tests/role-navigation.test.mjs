import test from "node:test";
import assert from "node:assert/strict";
import {mountPortal, portalPathFor} from "../js/integration/role-navigation.mjs";
import {mountSignIn} from "../js/integration/signin-page.mjs";

const citizen = {authenticated: true, uid: "synthetic-citizen", role: "citizen", departmentId: null};
const officer = {authenticated: true, uid: "synthetic-officer", role: "officer", departmentId: "department_immigration_emigration"};
const admin = {authenticated: true, uid: "synthetic-admin", role: "admin", departmentId: null};
const login = "../authentication/signin.html";
function element() {
    return {hidden: true, disabled: true, value: "", textContent: "", style: {}, dataset: {}, handlers: {}, attrs: {},
        classList: {add() {}, remove() {}},
        setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; },
        reportValidity() { return true; }, addEventListener(k, fn) { this.handlers[k] = fn; }};
}
function fixture(role, restored) {
    const nodes = Object.fromEntries(["portalContent", "portalStatus", "portalSignOut", "portalLogin", "loginForm", "loginIdentity", "loginPassword", "loginFeedback", "loginSubmit", "loginSignOut", "loginContinue"].map(id => [id, element()]));
    nodes.portalContent.dataset.role = role;
    let current = null;
    const client = {async restoreSession() { current = restored; return restored; }, getSession() { return current; }, async signOut() { current = null; }, async signIn() { current = citizen; return current; }};
    const redirects = []; let reloads = 0; let loads = 0;
    const events = element();
    const args = {doc: {getElementById: id => nodes[id]}, origin: "http://127.0.0.1:8768", loadClient: async () => { loads++; return client; }, navigate: url => redirects.push(url), reload: () => reloads++, events};
    return {nodes, client, redirects, events, args, loads: () => loads, reloads: () => reloads, setCurrent: v => {current = v;}};
}
test("fixed destinations exclude admin, missing department and unverified contexts", () => {
    assert.equal(portalPathFor(citizen), "../portal/citizen.html");
    assert.equal(portalPathFor(officer), "../portal/officer.html");
    for (const c of [admin, null, {...officer, departmentId: null}, {...citizen, authenticated: false}, {...citizen, uid: ""}, {...citizen, role: "../../admin"}]) assert.equal(portalPathFor(c), null);
});
test("anonymous direct route stays hidden and redirects to fixed login", async () => {
    const f = fixture("citizen", null); await mountPortal(f.args);
    assert.equal(f.nodes.portalContent.hidden, true); assert.deepEqual(f.redirects, [login]);
});
test("citizen cannot enter officer portal", async () => {
    const f = fixture("officer", citizen); await mountPortal(f.args);
    assert.equal(f.nodes.portalContent.hidden, true); assert.deepEqual(f.redirects, [login]);
});
test("officer cannot enter citizen portal", async () => {
    const f = fixture("citizen", officer); await mountPortal(f.args);
    assert.equal(f.nodes.portalContent.hidden, true); assert.deepEqual(f.redirects, [login]);
});
test("authorized citizen and officer see only corresponding portal", async () => {
    for (const session of [citizen, officer]) {
        const f = fixture(session.role, session); await mountPortal(f.args);
        assert.equal(f.nodes.portalContent.hidden, false); assert.equal(f.nodes.portalSignOut.disabled, false); assert.deepEqual(f.redirects, []);
    }
});
test("nonlocal origins never load shared Firebase client", async () => {
    const f = fixture("citizen", citizen); await mountPortal({...f.args, origin: "https://example.test"});
    assert.equal(f.loads(), 0); assert.equal(f.nodes.portalContent.hidden, true);
});
test("restoration failure and stale session are fail closed", async () => {
    for (const restore of [async () => {throw new Error("private error");}, async () => citizen]) {
        const f = fixture("citizen", citizen); f.client.restoreSession = restore; await mountPortal(f.args);
        assert.equal(f.nodes.portalContent.hidden, true); assert.equal(f.nodes.portalSignOut.disabled, true); assert.doesNotMatch(f.nodes.portalStatus.textContent, /private error/);
    }
});
test("logout hides content immediately and redirects only after clearing session", async () => {
    const f = fixture("citizen", citizen); await mountPortal(f.args);
    let release; f.client.signOut = async () => {await new Promise(r => {release = r;}); f.setCurrent(null);};
    const promise = f.nodes.portalSignOut.handlers.click(); assert.equal(f.nodes.portalContent.hidden, true); assert.deepEqual(f.redirects, []);
    release(); await promise; assert.deepEqual(f.redirects, [login]);
});
test("failed logout remains locked without redirect", async () => {
    const f = fixture("officer", officer); await mountPortal(f.args); f.client.signOut = async () => {throw new Error("private error");};
    await f.nodes.portalSignOut.handlers.click(); assert.equal(f.nodes.portalContent.hidden, true); assert.equal(f.nodes.portalLogin.hidden, true); assert.deepEqual(f.redirects, []);
});
test("pagehide during restoration cannot reveal portal and cached return reloads", async () => {
    const f = fixture("citizen", citizen); let release;
    f.client.restoreSession = async () => {await new Promise(r => {release = r;}); f.setCurrent(citizen); return citizen;};
    const promise = mountPortal(f.args); await Promise.resolve(); f.events.handlers.pagehide(); release(); await promise;
    assert.equal(f.nodes.portalContent.hidden, true); f.events.handlers.pageshow({persisted: true}); assert.equal(f.reloads(), 1);
});
test("sign-in continuation follows verified role only, admin and anonymous have no href", async () => {
    for (const session of [citizen, officer, admin, null]) {
        const f = fixture("citizen", session); await mountSignIn(f.args);
        assert.equal(f.nodes.loginContinue.attrs.href, portalPathFor(session) ?? undefined);
        assert.equal(f.nodes.loginContinue.hidden, !portalPathFor(session));
    }
});
test("sign-in blocks stale continuation and hides on cached navigation", async () => {
    const f = fixture("citizen", citizen); await mountSignIn(f.args); f.setCurrent(null); let prevented = false;
    f.nodes.loginContinue.handlers.click({preventDefault() { prevented = true; }}); assert.equal(prevented, true); assert.equal(f.nodes.loginContinue.hidden, true);
    const g = fixture("officer", officer); await mountSignIn(g.args); g.events.handlers.pagehide(); assert.equal(g.nodes.loginContinue.hidden, true); g.events.handlers.pageshow({persisted: true}); assert.equal(g.reloads(), 1);
});
