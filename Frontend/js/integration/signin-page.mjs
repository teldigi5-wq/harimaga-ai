// Local synthetic prototype only. The shared client owns authentication.
import {mountAccountActions} from "./account-actions.mjs";
import {pageMode} from "./page-environment.mjs";
import {portalPathFor, sameSession} from "./role-navigation.mjs";
export async function mountSignIn({
    doc = document,
    origin = location.origin,
    loadClient = async () => (await import("./page-bootstrap.mjs")).client,
    events = globalThis,
    reload = () => location.reload(),
    resolvePortalPath = null
} = {}) {
    const form = doc.getElementById("loginForm");
    if (!form) return;
    const email = doc.getElementById("loginIdentity");
    const password = doc.getElementById("loginPassword");
    const feedback = doc.getElementById("loginFeedback");
    const submit = doc.getElementById("loginSubmit");
    const logout = doc.getElementById("loginSignOut");
    const continuation = doc.getElementById("loginContinue");
    const invitation = doc.getElementById("loginStaffInvitation");
    if (![email, password, feedback, submit, logout].every(Boolean)) {
        form.addEventListener("submit", event => event.preventDefault());
        return;
    }

    const mode = pageMode(origin);
    const hosted = mode === "hosted";
    const defaultPathFor = s => hosted && s?.authenticated === true && s.role === "admin" && typeof s.uid === "string" && s.uid.trim() && s.departmentId === null ? "../portal/staff.html" : portalPathFor(s);
    const pathFor = resolvePortalPath || defaultPathFor;
    let client = null;
    let ready = false;
    let busy = true;
    let session = null;
    let disposed = false;
    let accountActions;
    const canAct = () => !disposed && ready && !busy && !session && !client?.getSession();
    async function runAccountAction(action) {
        if (!canAct()) return;
        busy = true;
        render();
        try { await action(client); }
        finally {
            if (client?.getSession()) { ready = false; session = null; }
            busy = false;
            render();
        }
    }
    accountActions = mountAccountActions({doc, hosted, canAct, run: runAccountAction});

    function message(value, kind = "") {
        feedback.textContent = value;
        feedback.classList.remove("is-error", "is-success");
        if (kind) feedback.classList.add(kind);
    }

    function render() {
        const locked = disposed || !ready || busy || Boolean(session);
        email.disabled = password.disabled = submit.disabled = locked;
        const signedIn=Boolean(session);
        for(const id of ["loginRoleGuide","loginIdentityGroup","loginPasswordGroup","loginGuestLinks","loginSecurityNote"]){
            const element=doc.getElementById(id);if(element)element.hidden=signedIn;
        }
        submit.hidden=signedIn;
        const heading=doc.getElementById("signInHeading"),intro=doc.getElementById("signInIntro");
        if(heading)heading.textContent=signedIn?"You are signed in":"Sign in to HARIMAGA";
        if(intro)intro.textContent=signedIn?"Your account is verified. Continue to your workspace.":"Use your project account. We will open the correct workspace for your verified role.";
        logout.hidden = !session;
        logout.style.display = session ? "" : "none";
        logout.disabled = disposed || !ready || busy || !session;
        if (continuation) {
            const current = client?.getSession();
            const path = !disposed && ready && !busy && sameSession(session, current)
                ? pathFor(current) : null;
            continuation.hidden = !path;
            continuation.style.display = path ? "" : "none";
            if (path) {
                continuation.setAttribute("href", path);
                continuation.textContent=session.role==="citizen"?"Open citizen dashboard":session.role==="officer"?"Open officer workspace":"Open staff workspace";
            }
            else continuation.removeAttribute("href");
        }
        if (invitation) {
            const allowed = hosted && !disposed && ready && !busy && session?.role === "citizen" && sameSession(session, client?.getSession());
            invitation.hidden = !allowed;
            invitation.style.display = allowed ? "" : "none";
            if (allowed) invitation.setAttribute("href", "../portal/staff.html");
            else invitation.removeAttribute("href");
        }
        form.setAttribute("aria-busy", String(busy));
        accountActions?.sync();
    }

    function verifiedSession(candidate) {
        const current = client.getSession();
        if (!candidate || !current || candidate.authenticated !== true ||
            candidate.uid !== current.uid || candidate.role !== current.role ||
            !["citizen", "officer", "admin"].includes(current.role)) {
            const error = new Error("Session not verified");
            error.code = "client/invalid-context";
            throw error;
        }
        return current;
    }

    function showSession() {
        message((hosted ? "Verified hosted " : "Verified local ") + session.role + " session. " +
            (pathFor(session) ? hosted ? "Continue to your portal." : "Continue to your local portal." :
                "No portal is available for this account."), "is-success");
    }

    events.addEventListener?.("pagehide", () => {
        disposed = true;
        accountActions?.dispose();
        session = null;
        render();
    });
    events.addEventListener?.("pageshow", event => {
        if (event.persisted) reload();
    });
    continuation?.addEventListener("click", event => {
        if (disposed || !ready || busy || !sameSession(session, client?.getSession()) ||
            !pathFor(session)) {
            event.preventDefault();
            ready = false;
            session = null;
            message("Session verification failed. Reload the page.", "is-error");
            render();
        }
    });

    invitation?.addEventListener("click", event => {
        if (!hosted || disposed || !ready || busy || session?.role !== "citizen" || !sameSession(session, client?.getSession())) event.preventDefault();
    });

    form.addEventListener("submit", async event => {
        event.preventDefault();
        if (disposed || !ready || busy || session) return;
        if (!form.reportValidity()) return;
        const identity = email.value.trim();
        const secret = password.value;
        if (!identity || !secret) return;
        password.value = "";
        busy = true;
        render();
        message(hosted ? "Verifying account..." : "Verifying local account...");
        try {
            const verified = verifiedSession(await client.signIn(identity, secret));
            if (disposed) return;
            session = verified;
            showSession();
        } catch (error) {
            session = null;
            if (client.getSession() || ["client/session-not-ready", "client/session-exists", "client/session-changed", "client/invalid-context"].includes(error?.code)) {
                ready = false;
                message("Session verification failed. Reload the page.", "is-error");
            } else {
                message(hosted ? (error?.code === "client/email-unverified" ? "Verify your email before signing in." : "Sign-in failed. Check your account and try again.") : "Sign-in failed. Check your synthetic account or local emulator.", "is-error");
            }
        } finally {
            busy = false;
            render();
        }
    });

    logout.addEventListener("click", async () => {
        if (disposed || !ready || busy || !session) return;
        busy = true;
        render();
        try {
            await client.signOut();
            if (disposed) return;
            if (client.getSession()) throw new Error("Session not cleared");
            session = null;
            email.value = password.value = "";
            message("Signed out.", "is-success");
        } catch {
            session = null;
            ready = false;
            message("Sign-out could not be verified. Reload the page.", "is-error");
        } finally {
            busy = false;
            render();
        }
    });

    render();
    message(hosted ? "Checking hosted session..." : "Checking local session...");
    try {
        if (!mode) throw new Error("Unsupported origin");
        if (hosted) {
            const label = doc.querySelector?.('label[for="loginIdentity"]');
            if (label) label.textContent = "Verified email address";
        }
        client = await loadClient();
        const restored = await client.restoreSession();
        if (disposed) return;
        if (restored) {
            session = verifiedSession(restored);
            showSession();
        } else {
            if (client.getSession()) throw new Error("Unexpected session");
            message(hosted ? "Sign in with a verified email. Staff access requires independent approval." : "Local prototype only. Use a provisioned synthetic account.");
        }
        ready = true;
    } catch {
        session = null;
        message(hosted ? "Hosted authentication unavailable. Reload after configuration is enabled." : "Local authentication unavailable. Check the emulator and reload.", "is-error");
    } finally {
        busy = false;
        render();
    }
}

if (typeof document !== "undefined") {
    void mountSignIn();
}
