import { pageMode } from "./page-environment.mjs";
const PROJECT_ID = "demo-harimaga-ai";
const REGION = "asia-south1";
const APP_NAME = "harimaga-local-integration";

const ENDPOINTS = new Set([
    "verifyBackendAccess",
    "getAccessContext",
    "createAssessment",
    "listServices",
    "getServiceCategories",
    "getServiceRequirements",
    "evaluateServiceRequirements",
    "uploadDocument",
    "replaceDocument",
    "getDocument",
    "verifyDocumentConsistency",
    "assessApplicationReadiness",
    "submitApplication",
    "claimApplicationReview",
    "getApplicationReviewEvidence",
    "completeApplicationReview",
    "listMyApplications",
    "getMyApplicationStatus",
    "listDepartmentApplications",
    "getMyApplicationNotifications",
    "listAppointmentSlots",
    "reserveAppointment",
    "getMyAppointment",
    "cancelAppointment",
    "getMyAppointmentQueue",
    "getDepartmentAppointmentQueue",
    "advanceAppointmentQueue",
    "planLifePath",
    "planNaturalLifePath",
    "manageRemoteDemoRequest",
    "startDemoVoice"
]);

const SAFE_CODES = new Set([
    "auth/invalid-credential",
    "auth/wrong-password",
    "auth/user-not-found",
    "auth/user-disabled",
    "auth/invalid-email",
    "auth/network-request-failed",
    "auth/too-many-requests",
    "functions/unauthenticated",
    "functions/permission-denied",
    "functions/invalid-argument",
    "functions/not-found",
    "functions/already-exists",
    "functions/failed-precondition",
    "functions/resource-exhausted",
    "functions/aborted",
    "functions/data-loss",
    "functions/deadline-exceeded",
    "functions/unavailable",
    "functions/internal"
]);

function failure(code, message) {
    const error = new Error(message);
    error.code = code;
    return error;
}

function sanitizeError(error) {
    const code = SAFE_CODES.has(error?.code)
        ? error.code
        : "client/request-failed";

    return failure(
        code,
        "The HARIMAGA request could not be completed."
    );
}

function assertLocalOrigin(origin) {
    let url;

    try {
        url = new URL(origin);
    } catch {
        throw failure(
            "client/environment-denied",
            "A local HTTP development server is required."
        );
    }

    if (
        pageMode(origin) !== "local" ||
        (typeof globalThis.location?.origin === "string" &&
            globalThis.location.origin !== origin)
    ) {
        throw failure(
            "client/environment-denied",
            "Only local prototype connections are permitted."
        );
    }
}

function validateContext(value, uid) {
    if (
        !value ||
        value.authenticated !== true ||
        value.uid !== uid ||
        !["citizen", "officer", "admin"].includes(value.role)
    ) {
        throw failure(
            "client/invalid-context",
            "Account authorization could not be verified."
        );
    }

    if (
        value.role === "officer"
            ? typeof value.departmentId !== "string" ||
                value.departmentId.length === 0
            : value.departmentId !== null
    ) {
        throw failure(
            "client/invalid-context",
            "Account department could not be verified."
        );
    }

    return Object.freeze({
        authenticated: true,
        uid: value.uid,
        role: value.role,
        departmentId: value.departmentId
    });
}

export function createHarimagaClient({
    appSdk,
    authSdk,
    functionsSdk,
    sessionPersistence = "memory",
    tabStorage,
    origin = globalThis.location?.origin
}) {
    assertLocalOrigin(origin);

    if (!["memory", "tab"].includes(sessionPersistence)) {
        throw failure(
            "client/invalid-persistence",
            "Unsupported session persistence."
        );
    }

    const tabSession = sessionPersistence === "tab";

    if (tabSession && !authSdk.browserSessionPersistence) {
        throw failure(
            "client/invalid-persistence",
            "Browser session persistence is unavailable."
        );
    }

    if (
        appSdk.getApps().some(
            app => app.name === APP_NAME
        )
    ) {
        throw failure(
            "client/already-initialized",
            "The integration client is already initialized."
        );
    }

    const restorationKey =
        "harimaga:restore-permitted:v1";

    let storage = null;

    if (tabSession) {
        try {
            storage = tabStorage ??
                globalThis.sessionStorage;

            if (
                !storage ||
                typeof storage.getItem !== "function" ||
                typeof storage.setItem !== "function" ||
                typeof storage.removeItem !== "function"
            ) {
                throw new Error("Storage unavailable.");
            }

            storage.getItem(restorationKey);
        } catch {
            throw failure(
                "client/session-storage-unavailable",
                "Secure page session storage is unavailable."
            );
        }
    }

    const app = appSdk.initializeApp(
        {
            apiKey: "demo-key",
            projectId: PROJECT_ID,
            authDomain: PROJECT_ID + ".firebaseapp.com",
            appId: "1:1234567890:web:harimaga-local"
        },
        APP_NAME
    );

    const auth = authSdk.initializeAuth(app, {
        persistence: tabSession
            ? authSdk.browserSessionPersistence
            : authSdk.inMemoryPersistence
    });

    authSdk.connectAuthEmulator(
        auth,
        "http://127.0.0.1:9099"
    );

    const functions = functionsSdk.getFunctions(
        app,
        REGION
    );

    functionsSdk.connectFunctionsEmulator(
        functions,
        "127.0.0.1",
        5001
    );

    let context = null;
    let generation = 0;
    let authBusy = false;
    let sessionReady = !tabSession;
    let restoreAttempted = false;

    function getSession() {
        if (
            sessionReady &&
            !authBusy &&
            context &&
            auth.currentUser?.uid === context.uid
        ) {
            return context;
        }

        return null;
    }

    function requireIdleAuth() {
        if (authBusy) {
            throw failure(
                "client/auth-busy",
                "An authentication operation is in progress."
            );
        }
    }

    async function invoke(endpoint, data) {
        const callable = functionsSdk.httpsCallable(
            functions,
            endpoint,
            {timeout: 60000}
        );

        const response = await callable(data);

        return response.data;
    }

    function permitRestoration() {
        if (!tabSession) return;

        storage.setItem(restorationKey, "1");

        if (storage.getItem(restorationKey) !== "1") {
            throw new Error(
                "Session persistence could not be established."
            );
        }
    }

    async function clearAuth() {
        let cleanupError = null;

        if (tabSession) {
            try {
                storage.removeItem(restorationKey);

                if (
                    storage.getItem(restorationKey) !== null
                ) {
                    throw new Error(
                        "Session marker cleanup failed."
                    );
                }
            } catch (error) {
                cleanupError = error;
            }
        }

        // SDK logout must still be attempted if
        // browser storage cleanup fails.

        try {
            await authSdk.signOut(auth);
        } catch (error) {
            cleanupError ??= error;
        }

        if (cleanupError) {
            throw cleanupError;
        }
    }

    async function restoreSession() {
        requireIdleAuth();

        if (!tabSession) {
            return getSession();
        }

        if (restoreAttempted) {
            throw failure(
                "client/restore-already-attempted",
                "Session initialization already attempted."
            );
        }

        restoreAttempted = true;
        authBusy = true;
        sessionReady = false;
        context = null;
        generation++;

        try {
            await auth.authStateReady();

            const user = auth.currentUser;

            if (
                !user ||
                storage.getItem(restorationKey) !== "1"
            ) {
                await clearAuth();
                sessionReady = true;
                return null;
            }

            const result = await invoke(
                "getAccessContext",
                {}
            );

            if (auth.currentUser !== user) {
                throw failure(
                    "client/session-changed",
                    "The authenticated session changed."
                );
            }

            context = validateContext(result, user.uid);
            sessionReady = true;

            return context;
        } catch (error) {
            context = null;
            generation++;

            try {
                await clearAuth();
                sessionReady = true;
            } catch {
                // Failed cleanup must leave the client locked.
                sessionReady = false;
            }

            if (
                error?.code === "client/invalid-context" ||
                error?.code === "client/session-changed"
            ) {
                throw error;
            }

            throw sanitizeError(error);
        } finally {
            authBusy = false;
        }
    }

    async function signIn(email, password) {
        requireIdleAuth();

        if (!sessionReady) {
            throw failure(
                "client/session-not-ready",
                "Initialize the page session before signing in."
            );
        }

        if (
            typeof email !== "string" ||
            email.trim().length === 0 ||
            typeof password !== "string" ||
            password.length === 0
        ) {
            throw failure(
                "client/invalid-credentials",
                "Email and password are required."
            );
        }

        if (auth.currentUser || context) {
            throw failure(
                "client/session-exists",
                "Sign out before changing accounts."
            );
        }

        authBusy = true;
        generation++;

        try {
            const credential =
                await authSdk.signInWithEmailAndPassword(
                    auth,
                    email.trim(),
                    password
                );

            const result = await invoke(
                "getAccessContext",
                {}
            );

            if (
                auth.currentUser?.uid !== credential.user.uid
            ) {
                throw failure(
                    "client/session-changed",
                    "The authenticated session changed."
                );
            }

            const verified = validateContext(
                result,
                credential.user.uid
            );

            permitRestoration();

            context = verified;

            return context;
        } catch (error) {
            context = null;
            generation++;

            try {
                await clearAuth();
            } catch {
                // Keep the client locked even if SDK logout fails.
            }

            if (
                error?.code === "client/invalid-context" ||
                error?.code === "client/session-changed"
            ) {
                throw error;
            }

            throw sanitizeError(error);
        } finally {
            authBusy = false;
        }
    }

    async function signOut() {
        requireIdleAuth();

        authBusy = true;
        context = null;
        generation++;

        try {
            await clearAuth();
        } catch (error) {
            if (tabSession) {
                sessionReady = false;
            }

            throw sanitizeError(error);
        } finally {
            authBusy = false;
        }
    }

    async function call(endpoint, data = {}) {
        if (!ENDPOINTS.has(endpoint)) {
            throw failure(
                "client/endpoint-denied",
                "This endpoint is not registered."
            );
        }

        const session = getSession();

        if (!session) {
            throw failure(
                "client/unauthenticated",
                "A verified session is required."
            );
        }

        const startedGeneration = generation;

        let result;

        try {
            result = await invoke(endpoint, data);
        } catch (error) {
            if (
                generation === startedGeneration &&
                error?.code === "functions/unauthenticated"
            ) {
                context = null;
                generation++;
            }

            throw sanitizeError(error);
        }

        if (
            generation !== startedGeneration ||
            getSession()?.uid !== session.uid
        ) {
            throw failure(
                "client/session-changed",
                "The response belongs to an expired session."
            );
        }

        return result;
    }

    return Object.freeze({
        restoreSession,
        signIn,
        signOut,
        getSession,
        call
    });
}
