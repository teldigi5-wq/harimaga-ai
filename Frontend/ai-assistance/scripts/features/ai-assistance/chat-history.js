/* ==========================================================
   HARI MAGA AI
   CHAT HISTORY & LOCAL PREFERENCE PERSISTENCE
   ========================================================== */

import { getState, setState } from "../../core/state.js";
import { storageService } from "../../services/storage-service.js";
import { generateId, truncateText } from "../../utils/helpers.js";
import { showToast } from "../../components/toast.js";

const CONV_KEY = "conversations";
const SAVED_SERVICES_KEY = "savedServices";
const SAVED_JOURNEYS_KEY = "savedJourneys";
const CHECKLIST_KEY = "documentChecklist";

function persistConversations(conversations) {
    const res = storageService.write(CONV_KEY, conversations);
    if (!res.ok && res.error === "quota") {
        showToast("Browser storage is full. Older conversations may not persist.", "warning");
    }
}

export function loadPersistedHistory() {
    const conversations = storageService.read(CONV_KEY, []);
    const savedServices = storageService.read(SAVED_SERVICES_KEY, []);
    const savedJourneys = storageService.read(SAVED_JOURNEYS_KEY, {});
    const documentChecklist = storageService.read(CHECKLIST_KEY, {});

    setState({
        conversations: Array.isArray(conversations) ? conversations : [],
        savedServices: Array.isArray(savedServices) ? savedServices : [],
        savedJourneys: savedJourneys && typeof savedJourneys === "object" ? savedJourneys : {},
        documentChecklist:
            documentChecklist && typeof documentChecklist === "object"
                ? documentChecklist
                : {}
    });
}

export const chatHistory = {
    all() {
        return getState().conversations;
    },

    get(id) {
        return getState().conversations.find((item) => item.id === id) || null;
    },

    create(title = "New conversation") {
        const item = {
            id: generateId(),
            title,
            pinned: false,
            createdAt: Date.now(),
            updatedAt: Date.now(),
            messages: []
        };
        const updated = [item, ...getState().conversations];
        setState({ conversations: updated, activeConversationId: item.id });
        persistConversations(updated);
        return item;
    },

    saveMessage(conversationId, message) {
        const list = getState().conversations.map((conv) => {
            if (conv.id !== conversationId) return conv;
            // Strip raw file blobs/objectURLs; store lightweight metadata only
            const cleanAttachments = Array.isArray(message.attachments)
                ? message.attachments.map((att) => ({
                      name: att.name,
                      size: att.size,
                      kind: att.kind,
                      label: att.label
                  }))
                : undefined;

            const safeMessage = {
                ...message,
                attachments: cleanAttachments
            };

            const nextMessages = [...conv.messages, safeMessage];
            const shouldAutoTitle =
                conv.messages.length === 0 &&
                message.role === "user" &&
                message.text;

            return {
                ...conv,
                title: shouldAutoTitle
                    ? truncateText(message.text, 44)
                    : conv.title,
                updatedAt: Date.now(),
                messages: nextMessages
            };
        });

        list.sort((a, b) => b.updatedAt - a.updatedAt);
        setState({ conversations: list });
        persistConversations(list);
    },

    updateMessage(conversationId, messageId, updates) {
        const list = getState().conversations.map((conv) => {
            if (conv.id !== conversationId) return conv;
            return {
                ...conv,
                updatedAt: Date.now(),
                messages: conv.messages.map((msg) =>
                    msg.id === messageId
                        ? { ...msg, ...updates, updatedAt: Date.now() }
                        : msg
                )
            };
        });
        setState({ conversations: list });
        persistConversations(list);
    },

    togglePin(id) {
        const list = getState().conversations.map((conv) =>
            conv.id === id ? { ...conv, pinned: !conv.pinned } : conv
        );
        setState({ conversations: list });
        persistConversations(list);
    },

    rename(id, newTitle) {
        const clean = truncateText(newTitle, 80);
        if (!clean) return false;
        const list = getState().conversations.map((conv) =>
            conv.id === id ? { ...conv, title: clean, updatedAt: Date.now() } : conv
        );
        setState({ conversations: list });
        persistConversations(list);
        return true;
    },

    remove(id) {
        const filtered = getState().conversations.filter((conv) => conv.id !== id);
        const nextActive =
            getState().activeConversationId === id
                ? null
                : getState().activeConversationId;
        setState({ conversations: filtered, activeConversationId: nextActive });
        persistConversations(filtered);
    },

    clearAll() {
        setState({
            conversations: [],
            activeConversationId: null,
            activeContext: null
        });
        persistConversations([]);
    }
};

export function toggleSavedService(service) {
    if (!service?.id) return false;
    const current = getState().savedServices;
    const exists = current.some((item) => item.id === service.id);
    const next = exists
        ? current.filter((item) => item.id !== service.id)
        : [{ ...service, savedAt: Date.now() }, ...current];

    setState({ savedServices: next });
    storageService.write(SAVED_SERVICES_KEY, next);
    return !exists;
}

export function saveJourneyProgress(journeyId, progress) {
    if (!journeyId) return;
    const next = {
        ...getState().savedJourneys,
        [journeyId]: {
            ...progress,
            savedAt: Date.now()
        }
    };
    setState({ savedJourneys: next });
    storageService.write(SAVED_JOURNEYS_KEY, next);
}

export function toggleDocumentCheck(docId) {
    if (!docId) return false;
    const current = getState().documentChecklist;
    const nextVal = !current[docId];
    const next = { ...current, [docId]: nextVal };
    setState({ documentChecklist: next });
    storageService.write(CHECKLIST_KEY, next);
    return nextVal;
}
