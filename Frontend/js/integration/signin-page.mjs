// Local synthetic prototype only. The shared client owns authentication.
export async function mountSignIn({
    doc = document,
    origin = location.origin,
    loadClient = async () => (await import("./page-bootstrap.mjs")).client
} = {}) {
    const form = doc.getElementById("loginForm");
    if (!form) return;
    const email = doc.getElementById("loginIdentity");
    const password = doc.getElementById("loginPassword");
    const feedback = doc.getElementById("loginFeedback");
    const submit = doc.getElementById("loginSubmit");
    const logout = doc.getElementById("loginSignOut");
    if (![email, password, feedback, submit, logout].every(Boolean)) {
        form.addEventListener("submit", event => event.preventDefault());
        return;
    }

    let client = null;
    let ready = false;
    let busy = true;
    let session = null;

    function message(value, kind = "") {
        feedback.textContent = value;
        feedback.classList.remove("is-error", "is-success");
        if (kind) feedback.classList.add(kind);
    }

    function render() {
        const locked = !ready || busy || Boolean(session);
        email.disabled = password.disabled = submit.disabled = locked;
        logout.hidden = !session;
        logout.style.display = session ? "" : "none";
        logout.disabled = !ready || busy || !session;
        form.setAttribute("aria-busy", String(busy));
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
        message("Verified local " + session.role + " session. " +
            "Protected dashboards are not connected yet.", "is-success");
    }

    form.addEventListener("submit", async event => {
        event.preventDefault();
        if (!ready || busy || session) return;
        if (!form.reportValidity()) return;
        const identity = email.value.trim();
        const secret = password.value;
        if (!identity || !secret) return;
        password.value = "";
        busy = true;
        render();
        message("Verifying local account...");
        try {
            session = verifiedSession(await client.signIn(identity, secret));
            showSession();
        } catch (error) {
            session = null;
            if (client.getSession() || ["client/session-not-ready", "client/session-exists", "client/session-changed", "client/invalid-context"].includes(error?.code)) {
                ready = false;
                message("Session verification failed. Reload the page.", "is-error");
            } else {
                message("Sign-in failed. Check your synthetic account or local emulator.", "is-error");
            }
        } finally {
            busy = false;
            render();
        }
    });

    logout.addEventListener("click", async () => {
        if (!ready || busy || !session) return;
        busy = true;
        render();
        try {
            await client.signOut();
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
    message("Checking local session...");
    try {
        const url = new URL(origin);
        if (url.protocol !== "http:" || url.origin !== origin ||
            !["localhost", "127.0.0.1"].includes(url.hostname)) {
            throw new Error("Local origin required");
        }
        client = await loadClient();
        const restored = await client.restoreSession();
        if (restored) {
            session = verifiedSession(restored);
            showSession();
        } else {
            if (client.getSession()) throw new Error("Unexpected session");
            message("Local prototype only. Use a provisioned synthetic account.");
        }
        ready = true;
    } catch {
        session = null;
        message("Local authentication unavailable. Check the emulator and reload.", "is-error");
    } finally {
        busy = false;
        render();
    }
}

if (typeof document !== "undefined") {
    void mountSignIn();
}
