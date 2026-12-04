// Local prototype navigation only. Server-side authorization remains authoritative.
import {pageMode} from "./page-environment.mjs";
import {mountHostedLifePath} from "./hosted-lifepath-ui.mjs";
import {mountCatalog} from "./service-catalog.mjs";
import {mountTracking} from "./application-tracking.mjs";
import {mountLifePath} from "./lifepath-ui.mjs";
import {mountOfficerReview} from "./officer-review.mjs";
import {mountSmartAccess} from "./smart-access.mjs";
import {mountOfficerQueue} from "./officer-queue.mjs";

export function portalPathFor(session) {
    if (session?.authenticated !== true || typeof session.uid !== "string" ||
        !session.uid.trim()) return null;
    if (session.role === "citizen") return "../portal/citizen.html";
    if (session.role === "officer" && typeof session.departmentId === "string" &&
        session.departmentId.trim()) return "../portal/officer.html";
    return null;
}

export function sameSession(candidate, current) {
    return Boolean(candidate && current && candidate.authenticated === true &&
        current.authenticated === true && typeof current.uid === "string" &&
        current.uid.trim() && candidate.uid === current.uid &&
        candidate.role === current.role &&
        candidate.departmentId === current.departmentId);
}

export async function mountPortal({
    doc = document,
    origin = location.origin,
    loadClient = async () => (await import("./page-bootstrap.mjs")).client,
    navigate = url => location.replace(url),
    reload = () => location.reload(),
    events = globalThis
} = {}) {
    const content = doc.getElementById("portalContent");
    const status = doc.getElementById("portalStatus");
    const logout = doc.getElementById("portalSignOut");
    const back = doc.getElementById("portalLogin");
    if (!content || !status || !logout || !back) return;
    const role = content.dataset.role;
    const mode = pageMode(origin);
    const hosted = mode === "hosted";
    let client;
    let session = null;
    let busy = true;
    let disposed = false;
    let stopCatalog = () => {};
    let stopTracking = () => {};
    let stopLifePath = () => {};
    let stopOfficerReview = () => {};
    let stopSmartAccess = () => {};
    let stopOfficerQueue = () => {};

    function lock(message) {
        stopCatalog();
        stopTracking();
        stopLifePath();
        stopOfficerReview();
        stopSmartAccess();
        stopOfficerQueue();
        content.hidden = true;
        logout.disabled = true;
        back.hidden = false;
        status.textContent = message;
    }

    lock(hosted ? "Checking your hosted session..." : "Checking your local session...");
    events.addEventListener?.("pagehide", () => {
        disposed = true;
        session = null;
        lock("Session must be verified again.");
    });
    events.addEventListener?.("pageshow", event => {
        if (event.persisted) reload();
    });
    logout.addEventListener("click", async () => {
        if (busy || disposed || !session) return;
        busy = true;
        session = null;
        lock("Signing out...");
        back.hidden = true;
        try {
            await client.signOut();
            if (client.getSession()) throw new Error("Session remains");
            if (!disposed) navigate("../authentication/signin.html");
        } catch {
            if (!disposed) {
                lock("Sign-out could not be verified. Reload this page before continuing.");
                back.hidden = true;
            }
        }
    });

    try {
        if (!mode || !["citizen", "officer"].includes(role)) {
            throw new Error("Unsupported role route");
        }
        client = await loadClient();
        const restored = await client.restoreSession();
        if (disposed) return;
        const current = client.getSession();
        if (!restored && !current) {
            lock("Sign in to continue.");
            navigate("../authentication/signin.html");
            return;
        }
        if (!sameSession(restored, current)) throw new Error("Session mismatch");
        if (current.role !== role || !portalPathFor(current)) {
            lock("This account is not authorized for this portal.");
            navigate("../authentication/signin.html");
            return;
        }
        session = current;
        busy = false;
        status.textContent = (hosted ? "Verified hosted " : "Verified local ") + role + " session.";
        back.hidden = true;
        content.hidden = false;
        logout.disabled = false;
        if (role === "citizen") {
            stopCatalog = mountCatalog({doc, client, isActive: () =>
                !disposed && !busy && sameSession(session, client.getSession())});
            stopTracking = mountTracking({doc, client, isActive: () =>
                !disposed && !busy && sameSession(session, client.getSession())});
            stopLifePath = (hosted ? mountHostedLifePath : mountLifePath)({doc, client, isActive: () =>
                !disposed && !busy && sameSession(session, client.getSession())});
            stopSmartAccess = mountSmartAccess({doc, client, isActive: () =>
                !disposed && !busy && sameSession(session, client.getSession())});
        } else if (role === "officer") {
            stopOfficerReview = mountOfficerReview({doc, client, isActive: () =>
                !disposed && !busy && sameSession(session, client.getSession())});
            stopOfficerQueue = mountOfficerQueue({doc, client, isActive: () =>
                current.departmentId === "department_immigration_emigration" &&
                !disposed && !busy && sameSession(session, client.getSession())});
        }
    } catch {
        if (!disposed) lock(hosted ? "Hosted session verification failed. Reload or return to sign in." : "Local session verification failed. Reload or return to sign in.");
    }
}

if (typeof document !== "undefined" && document.getElementById("portalContent")) {
    void mountPortal();
}
