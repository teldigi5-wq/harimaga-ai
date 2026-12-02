/* ==========================================================
   HARI MAGA AI
   CONVERSATION & SIDEBAR CONTROLLER
   ========================================================== */

import { getState, setState, getActiveConversation, subscribe } from "../../core/state.js";
import { t, getLanguage } from "../../localization/language-manager.js";
import { $, createEl, createIcon, announce } from "../../utils/dom.js";
import { requestGuidance } from "../../services/ai-service.js";
import { generateId } from "../../utils/helpers.js";
import { openModal, closeModal } from "../../components/modal.js";
import { showToast } from "../../components/toast.js";
import { chatHistory, saveJourneyProgress } from "./chat-history.js";
import {
    renderMessage,
    updateStreamingMessage,
    finalizeStreamingMessage,
    clearMessages
} from "./message-renderer.js";
import { setResponseState, resetResponseState } from "./response-state.js";
import { closeSidebar, openContextPanel } from "./ui-state.js";
import { getQueuedAttachments, clearAttachments } from "./attachment-handler.js";

let activeAbortController = null;
let pendingRenameId = null;

function scrollChatToBottom(smooth = true) {
    const scroller = $("#chatScroll");
    if (!scroller) return;
    scroller.scrollTo({
        top: scroller.scrollHeight,
        behavior: smooth ? "smooth" : "auto"
    });
}

function updateScrollButton() {
    const scroller = $("#chatScroll");
    const btn = $("#scrollToBottomBtn");
    if (!scroller || !btn) return;
    const hasChat = !$("#messageList")?.hidden;
    const distanceFromBottom =
        scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;
    btn.hidden = !hasChat || distanceFromBottom < 140;
}

export function setWelcomeVisible(visible) {
    const welcome = $("#welcomeScreen");
    const list = $("#messageList");
    if (welcome) welcome.hidden = !visible;
    if (list) list.hidden = visible;
    updateScrollButton();
}

export function renderWelcomeSuggestions() {
    const grid = $("#suggestionGrid");
    if (!grid) return;
    grid.replaceChildren();

    const prompts = t("welcome.prompts", getLanguage()) || [];
    prompts.forEach((item) => {
        const card = createEl(
            "button",
            {
                type: "button",
                className: "suggestion-card",
                dataset: { prompt: item.prompt }
            },
            [
                createEl("span", `suggestion-icon icon-${item.tone}`, createIcon(item.icon)),
                createEl("span", "suggestion-card-content", [
                    createEl("strong", { text: item.title }),
                    createEl("small", { text: item.subtitle })
                ]),
                createIcon("fa-solid fa-arrow-right", "suggestion-arrow")
            ]
        );
        card.addEventListener("click", () => {
            submitUserPrompt(item.prompt);
        });
        grid.appendChild(card);
    });
}

function buildMessageHandlers() {
    return {
        onRegenerate: (msg) => regenerateResponse(msg),
        onRetry: (msg) => retryResponse(msg),
        onFeedback: (msg, feedback) => {
            chatHistory.updateMessage(msg.conversationId, msg.id, { feedback });
        },
        onNextAction: (act) => {
            if (act.prompt) {
                submitUserPrompt(act.prompt);
            } else if (act.action === "focus-documents") {
                openContextPanel();
                $("#documentsSection")?.scrollIntoView({ behavior: "smooth" });
            } else if (act.action === "save-journey") {
                const ctx = getState().activeContext;
                if (ctx?.journey) {
                    saveJourneyProgress(ctx.journey.id, {
                        title: ctx.journey.title,
                        currentStep: 0,
                        completedSteps: []
                    });
                    showToast(`${ctx.journey.title} saved locally.`, "success");
                }
            }
        }
    };
}

export function loadConversation(id) {
    const conv = chatHistory.get(id);
    if (!conv) return;

    setState({ activeConversationId: id });
    clearMessages();

    const handlers = buildMessageHandlers();
    let latestContext = null;

    conv.messages.forEach((msg) => {
        renderMessage(msg, handlers);
        if (msg.role === "assistant" && msg.structured) {
            latestContext = {
                services: msg.structured.services || [],
                documents: msg.structured.documents || [],
                journey: msg.structured.journey || null
            };
        }
    });

    setState({ activeContext: latestContext });
    setWelcomeVisible(conv.messages.length === 0);
    renderHistorySidebar();
    window.requestAnimationFrame(() => scrollChatToBottom(false));
}

export function startNewChat() {
    stopActiveGeneration();
    const conv = chatHistory.create(t("sidebar.newChat"));
    clearMessages();
    setState({ activeConversationId: conv.id, activeContext: null });
    setWelcomeVisible(true);
    renderHistorySidebar();
    if (window.innerWidth <= 1024) closeSidebar();
    $("#messageInput")?.focus();
}

function createHistoryRow(conv, activeId) {
    const row = createEl("div", {
        className: `history-row ${conv.id === activeId ? "is-active" : ""}`
    });

    const selectBtn = createEl(
        "button",
        {
            type: "button",
            className: "history-item-btn",
            attrs: { "aria-current": conv.id === activeId ? "true" : "false" }
        },
        [
            createIcon(conv.pinned ? "fa-solid fa-thumbtack" : "fa-regular fa-message"),
            createEl("span", { className: "history-item-title", text: conv.title })
        ]
    );
    selectBtn.addEventListener("click", () => {
        loadConversation(conv.id);
        if (window.innerWidth <= 1024) closeSidebar();
    });

    const pinBtn = createEl(
        "button",
        {
            type: "button",
            className: `history-action-btn history-action-btn--pin ${conv.pinned ? "is-pinned" : ""}`,
            attrs: { "aria-label": conv.pinned ? t("sidebar.unpin") : t("sidebar.pin") }
        },
        createIcon("fa-solid fa-thumbtack")
    );
    pinBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        chatHistory.togglePin(conv.id);
        renderHistorySidebar();
    });

    const renameBtn = createEl(
        "button",
        {
            type: "button",
            className: "history-action-btn",
            attrs: { "aria-label": t("sidebar.rename") }
        },
        createIcon("fa-solid fa-pen")
    );
    renameBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        pendingRenameId = conv.id;
        const input = $("#renameInput");
        if (input) input.value = conv.title;
        openModal($("#renameModal"));
    });

    const deleteBtn = createEl(
        "button",
        {
            type: "button",
            className: "history-action-btn history-action-btn--delete",
            attrs: { "aria-label": t("sidebar.delete") }
        },
        createIcon("fa-solid fa-trash")
    );
    deleteBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        openConfirmDialog({
            title: t("modals.deleteTitle"),
            message: t("modals.deleteMessage"),
            onConfirm: () => {
                const wasActive = getState().activeConversationId === conv.id;
                chatHistory.remove(conv.id);
                if (wasActive) {
                    const next = chatHistory.all()[0];
                    if (next) loadConversation(next.id);
                    else {
                        clearMessages();
                        setState({ activeContext: null });
                        setWelcomeVisible(true);
                    }
                }
                renderHistorySidebar();
                showToast(t("sidebar.deletedToast"), "info");
            }
        });
    });

    row.append(
        selectBtn,
        createEl("div", "history-row-actions", [pinBtn, renameBtn, deleteBtn])
    );
    return row;
}

export function renderHistorySidebar() {
    const query = ($("#historySearchInput")?.value || "").trim().toLowerCase();
    const state = getState();
    const all = state.conversations.filter((c) =>
        c.title.toLowerCase().includes(query)
    );

    const pinnedList = $("#pinnedConversations");
    const recentList = $("#recentConversations");
    const pinnedSec = $("#pinnedSection");
    const recentSec = $("#recentSection");
    const emptyEl = $("#historyEmptyState");
    if (!pinnedList || !recentList) return;

    pinnedList.replaceChildren();
    recentList.replaceChildren();

    const pinned = all.filter((c) => c.pinned);
    const recent = all.filter((c) => !c.pinned);

    pinned.forEach((c) => pinnedList.appendChild(createHistoryRow(c, state.activeConversationId)));
    recent.forEach((c) => recentList.appendChild(createHistoryRow(c, state.activeConversationId)));

    if (pinnedSec) pinnedSec.hidden = pinned.length === 0;
    if (recentSec) recentSec.hidden = recent.length === 0;
    if (emptyEl) {
        emptyEl.hidden = all.length > 0;
        const p = emptyEl.querySelector("p");
        if (p) {
            p.textContent = query ? t("sidebar.noSearchMatches") : t("sidebar.emptyTitle");
        }
    }
}

function toggleComposerBusy(busy) {
    setState({ isGenerating: busy });
    const sendBtn = $("#sendMessageButton");
    const stopBtn = $("#stopGenerationButton");
    if (sendBtn) sendBtn.hidden = busy;
    if (stopBtn) stopBtn.hidden = !busy;
}

export function stopActiveGeneration() {
    if (activeAbortController) {
        activeAbortController.abort();
        activeAbortController = null;
    }
    toggleComposerBusy(false);
    resetResponseState();
}

async function runAssistantTurn(conversationId, queryText, attachments = [], sourceMsgId = null) {
    stopActiveGeneration();
    activeAbortController = new AbortController();
    const { signal } = activeAbortController;
    toggleComposerBusy(true);

    const handlers = buildMessageHandlers();
    let streamingRow = null;
    const assistantMsg = {
        id: generateId(),
        conversationId,
        role: "assistant",
        text: "",
        structured: null,
        createdAt: Date.now(),
        status: "streaming",
        sourceUserMessageId: sourceMsgId,
        feedback: null
    };

    try {
        const result = await requestGuidance({
            query: queryText,
            language: getLanguage(),
            attachments,
            customInstructions: getState().preferences.customInstructions,
            signal,
            onStateChange: (phase) => setResponseState(phase),
            onChunk: (partialText) => {
                if (!streamingRow) {
                    assistantMsg.text = partialText;
                    streamingRow = renderMessage(assistantMsg, handlers);
                } else {
                    updateStreamingMessage(streamingRow, partialText);
                }
                scrollChatToBottom(false);
            }
        });

        assistantMsg.text = result.text;
        assistantMsg.status = "complete";
        assistantMsg.structured = {
            services: result.services,
            documents: result.documents,
            journey: result.journey,
            notices: result.notices,
            nextActions: result.nextActions,
            office: result.office,
            sources: result.sources
        };

        if (streamingRow) {
            finalizeStreamingMessage(streamingRow, assistantMsg, handlers);
        } else {
            renderMessage(assistantMsg, handlers);
        }

        chatHistory.saveMessage(conversationId, assistantMsg);
        setState({
            activeContext: {
                services: result.services,
                documents: result.documents,
                journey: result.journey
            }
        });
        renderHistorySidebar();
        announce("Hari Maga AI guidance received.");
        scrollChatToBottom(true);
    } catch (error) {
        if (error?.name === "AbortError") {
            if (streamingRow && assistantMsg.text) {
                assistantMsg.status = "complete";
                finalizeStreamingMessage(streamingRow, assistantMsg, handlers);
                chatHistory.saveMessage(conversationId, assistantMsg);
            }
            showToast(t("messages.stopped"), "info", 2000);
        } else {
            const errMsg = {
                id: generateId(),
                conversationId,
                role: "assistant",
                text: error?.message || "Unable to prepare response. Please try again.",
                createdAt: Date.now(),
                status: "error",
                sourceUserMessageId: sourceMsgId
            };
            chatHistory.saveMessage(conversationId, errMsg);
            renderMessage(errMsg, handlers);
            setResponseState("error", errMsg.text);
        }
    } finally {
        activeAbortController = null;
        toggleComposerBusy(false);
        resetResponseState();
    }
}

export async function submitUserPrompt(rawText) {
    const cleanText = String(rawText || "").trim();
    const attachments = getQueuedAttachments();
    if (!cleanText && attachments.length === 0) return;

    const queryText = cleanText || `Attached ${attachments.length} file(s) for preview.`;

    let convId = getState().activeConversationId;
    if (!convId || !chatHistory.get(convId)) {
        const created = chatHistory.create();
        convId = created.id;
    }

    const userMsg = {
        id: generateId(),
        conversationId: convId,
        role: "user",
        text: queryText,
        attachments,
        createdAt: Date.now(),
        status: "complete"
    };

    setWelcomeVisible(false);
    renderMessage(userMsg, buildMessageHandlers());
    chatHistory.saveMessage(convId, userMsg);
    renderHistorySidebar();
    clearAttachments();
    scrollChatToBottom(true);

    await runAssistantTurn(convId, queryText, attachments, userMsg.id);
}

function regenerateResponse(assistantMessage) {
    const conv = chatHistory.get(assistantMessage.conversationId);
    if (!conv) return;
    const sourceMsg =
        conv.messages.find((m) => m.id === assistantMessage.sourceUserMessageId) ||
        [...conv.messages].reverse().find((m) => m.role === "user");
    if (!sourceMsg) return;
    runAssistantTurn(conv.id, sourceMsg.text, [], sourceMsg.id);
}

function retryResponse(errorMessage) {
    regenerateResponse(errorMessage);
}

export function openConfirmDialog({ title, message, onConfirm }) {
    const modal = $("#confirmModal");
    const titleEl = $("#confirmModalTitle");
    const msgEl = $("#confirmModalMessage");
    const acceptBtn = $("#confirmModalAcceptBtn");
    if (!modal || !acceptBtn) return;

    if (titleEl) titleEl.textContent = title;
    if (msgEl) msgEl.textContent = message;

    const freshBtn = acceptBtn.cloneNode(true);
    acceptBtn.replaceWith(freshBtn);
    freshBtn.addEventListener("click", () => {
        closeModal(modal);
        onConfirm?.();
    });

    openModal(modal);
}

export function initializeChatInterface() {
    $("#newChatButton")?.addEventListener("click", startNewChat);
    $("#stopGenerationButton")?.addEventListener("click", stopActiveGeneration);
    $("#scrollToBottomBtn")?.addEventListener("click", () => scrollChatToBottom(true));
    $("#chatScroll")?.addEventListener("scroll", updateScrollButton);
    $("#historySearchInput")?.addEventListener("input", renderHistorySidebar);

    $("#renameForm")?.addEventListener("submit", (event) => {
        event.preventDefault();
        if (!pendingRenameId) return;
        const val = $("#renameInput")?.value || "";
        if (chatHistory.rename(pendingRenameId, val)) {
            renderHistorySidebar();
            showToast(t("sidebar.renamedToast"), "success");
            closeModal($("#renameModal"));
            pendingRenameId = null;
        }
    });

    document.addEventListener("language:changed", () => {
        renderWelcomeSuggestions();
        renderHistorySidebar();
    });

    subscribe(["conversations"], renderHistorySidebar);

    renderWelcomeSuggestions();
    renderHistorySidebar();

    const firstConv = getActiveConversation() || chatHistory.all()[0];
    if (firstConv && firstConv.messages.length > 0) {
        loadConversation(firstConv.id);
    } else {
        setWelcomeVisible(true);
    }
}
