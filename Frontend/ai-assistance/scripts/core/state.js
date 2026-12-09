/* ==========================================================
   HARI MAGA AI
   CENTRALIZED REACTIVE STATE STORE
   ========================================================== */

const DEFAULT_PREFERENCES = {
    language: "en",
    sidebarCollapsed: false,
    smartAccessOpen: true,
    highContrast: false,
    fontScale: "normal", // normal | large
    reducedMotion: false,
    customInstructions: ""
};

const initialState = {
    conversations: [],
    activeConversationId: null,
    searchQuery: "",
    attachments: [],
    savedServices: [],
    savedJourneys: {},
    documentChecklist: {},
    responseStatus: "idle", // idle | waiting | thinking | responding | completed | error
    isGenerating: false,
    activeContext: null, // { services, documents, journey, notices }
    preferences: { ...DEFAULT_PREFERENCES },
    isOnline: typeof navigator !== "undefined" ? navigator.onLine : true
};

const state = structuredClone(initialState);
const listeners = new Map();

/**
 * Subscribe to changes on one or more state keys (or "*" for any change).
 */
export function subscribe(keys, callback) {
    const keyList = Array.isArray(keys) ? keys : [keys];
    keyList.forEach((key) => {
        if (!listeners.has(key)) {
            listeners.set(key, new Set());
        }
        listeners.get(key).add(callback);
    });

    return () => {
        keyList.forEach((key) => {
            listeners.get(key)?.delete(callback);
        });
    };
}

function notify(changedKeys) {
    const notified = new Set();
    [...changedKeys, "*"].forEach((key) => {
        const subs = listeners.get(key);
        if (!subs) return;
        subs.forEach((cb) => {
            if (!notified.has(cb)) {
                notified.add(cb);
                cb(state, changedKeys);
            }
        });
    });
}

export function getState() {
    return state;
}

export function setState(partial) {
    const changedKeys = [];
    for (const [key, value] of Object.entries(partial)) {
        if (state[key] !== value) {
            state[key] = value;
            changedKeys.push(key);
        }
    }
    if (changedKeys.length > 0) {
        notify(changedKeys);
    }
}

export function updatePreferences(partial) {
    state.preferences = {
        ...state.preferences,
        ...partial
    };
    notify(["preferences"]);
}

export function getActiveConversation() {
    return (
        state.conversations.find((c) => c.id === state.activeConversationId) ||
        null
    );
}

export { DEFAULT_PREFERENCES };
