/* ==========================================================
   HARI MAGA AI
   MESSAGE RENDERER (Bubbles, Structured Cards, Message Actions)
   ========================================================== */

import { t, getLanguage } from "../../localization/language-manager.js";
import { $, createEl, createIcon } from "../../utils/dom.js";
import { formatTime } from "../../utils/helpers.js";
import { showToast } from "../../components/toast.js";
import { renderMarkdown } from "./markdown-renderer.js";
import {
    renderServiceCards,
    renderNoticeCards,
    renderOfficeCard,
    renderNextActions,
    renderSources
} from "./service-renderer.js";
import { renderDocumentCards } from "./document-renderer.js";
import { renderJourneyCard } from "./journey-renderer.js";
import { isVoiceOutputSupported, speakText, stopSpeaking } from "./voice-output.js";

let activeSpeechMessageId = null;

async function copyMessageText(text, button) {
    try {
        if (!navigator.clipboard) throw new Error("Clipboard unavailable");
        await navigator.clipboard.writeText(text);
        button.classList.add("is-copied");
        button.replaceChildren(createIcon("fa-solid fa-check"), t("messages.copied"));
        showToast(t("messages.copied"), "success", 2000);
        window.setTimeout(() => {
            if (!button.isConnected) return;
            button.classList.remove("is-copied");
            button.replaceChildren(createIcon("fa-regular fa-copy"), t("messages.copy"));
        }, 1800);
    } catch {
        showToast("Unable to copy automatically. Select text manually.", "warning");
    }
}

function createAssistantActions(message, handlers = {}) {
    const actions = createEl("div", "message-actions");

    // Copy
    const copyBtn = createEl(
        "button",
        { type: "button", className: "message-action message-action--copy" },
        [createIcon("fa-regular fa-copy"), t("messages.copy")]
    );
    copyBtn.addEventListener("click", () => copyMessageText(message.text || "", copyBtn));

    // Read aloud / Stop reading
    const readBtn = createEl(
        "button",
        { type: "button", className: "message-action" },
        [createIcon("fa-solid fa-volume-high"), t("messages.readAloud")]
    );
    readBtn.addEventListener("click", () => {
        if (!isVoiceOutputSupported()) {
            showToast("Text-to-speech is not supported in this browser.", "warning");
            return;
        }
        if (activeSpeechMessageId === message.id) {
            stopSpeaking();
            activeSpeechMessageId = null;
            readBtn.replaceChildren(
                createIcon("fa-solid fa-volume-high"),
                t("messages.readAloud")
            );
            return;
        }
        activeSpeechMessageId = message.id;
        readBtn.replaceChildren(
            createIcon("fa-solid fa-stop"),
            t("messages.stopReading")
        );
        speakText(message.text || "", getLanguage(), {
            onEnd: () => {
                if (activeSpeechMessageId === message.id) {
                    activeSpeechMessageId = null;
                    if (readBtn.isConnected) {
                        readBtn.replaceChildren(
                            createIcon("fa-solid fa-volume-high"),
                            t("messages.readAloud")
                        );
                    }
                }
            }
        });
    });

    // Regenerate
    const regenBtn = createEl(
        "button",
        { type: "button", className: "message-action" },
        [createIcon("fa-solid fa-rotate-right"), t("messages.regenerate")]
    );
    regenBtn.addEventListener("click", () => handlers.onRegenerate?.(message));

    // Feedback
    const feedbackWrap = createEl("div", {
        className: "message-feedback",
        attrs: { role: "group", "aria-label": "Feedback" }
    });

    const likeBtn = createEl(
        "button",
        {
            type: "button",
            className: `message-action ${message.feedback === "like" ? "is-selected" : ""}`,
            attrs: {
                "aria-label": t("messages.helpful"),
                "aria-pressed": String(message.feedback === "like")
            }
        },
        createIcon("fa-regular fa-thumbs-up")
    );

    const dislikeBtn = createEl(
        "button",
        {
            type: "button",
            className: `message-action ${message.feedback === "dislike" ? "is-selected" : ""}`,
            attrs: {
                "aria-label": t("messages.notHelpful"),
                "aria-pressed": String(message.feedback === "dislike")
            }
        },
        createIcon("fa-regular fa-thumbs-down")
    );

    const updateFeedback = (val) => {
        const nextVal = message.feedback === val ? null : val;
        message.feedback = nextVal;
        likeBtn.classList.toggle("is-selected", nextVal === "like");
        likeBtn.setAttribute("aria-pressed", String(nextVal === "like"));
        dislikeBtn.classList.toggle("is-selected", nextVal === "dislike");
        dislikeBtn.setAttribute("aria-pressed", String(nextVal === "dislike"));
        handlers.onFeedback?.(message, nextVal);
    };

    likeBtn.addEventListener("click", () => updateFeedback("like"));
    dislikeBtn.addEventListener("click", () => updateFeedback("dislike"));
    feedbackWrap.append(likeBtn, dislikeBtn);

    actions.append(copyBtn, readBtn, regenBtn, feedbackWrap);
    return actions;
}

export function renderStructuredBlocks(structured, handlers = {}) {
    if (!structured) return null;
    const container = createEl("div", "structured-response");

    const blocks = [
        renderNoticeCards(structured.notices),
        renderJourneyCard(structured.journey),
        renderDocumentCards(structured.documents),
        renderOfficeCard(structured.office),
        renderServiceCards(structured.services),
        renderNextActions(structured.nextActions, handlers.onNextAction),
        renderSources(structured.sources)
    ].filter(Boolean);

    if (blocks.length === 0) return null;
    blocks.forEach((block) => container.appendChild(block));
    return container;
}

export function renderMessage(message, handlers = {}) {
    const list = $("#messageList");
    if (!list) return null;

    const isUser = message.role === "user";
    const isError = message.status === "error";

    const row = createEl("article", {
        className: `message-row ${isUser ? "message-row--user" : "message-row--assistant"}`,
        dataset: { messageId: message.id }
    });

    const avatar = createEl("div", {
        className: "message-avatar",
        text: isUser ? "U" : "HM",
        attrs: { "aria-hidden": "true" }
    });

    const meta = createEl("div", "message-meta", [
        createEl("strong", {
            className: "message-sender",
            text: isUser ? t("messages.you") : t("messages.assistant")
        }),
        createEl("time", {
            className: "message-time",
            text: formatTime(message.createdAt, getLanguage()),
            attrs: { dateTime: new Date(message.createdAt || Date.now()).toISOString() }
        }),
        !isUser && !isError
            ? createEl("span", { className: "message-demo-pill", text: t("messages.demoTag") })
            : null
    ]);

    const content = createEl("div", "message-content", [meta]);

    if (isUser && Array.isArray(message.attachments) && message.attachments.length > 0) {
        const attWrap = createEl("div", "message-attachments");
        message.attachments.forEach((att) => {
            attWrap.appendChild(
                createEl("div", "message-attachment-chip", [
                    att.previewUrl
                        ? createEl("img", { attrs: { src: att.previewUrl, alt: att.name } })
                        : createIcon("fa-regular fa-file"),
                    createEl("span", { text: att.name })
                ])
            );
        });
        content.appendChild(attWrap);
    }

    const bubble = createEl("div", {
        className: `message-bubble ${isError ? "message-bubble--error" : ""}`
    });

    if (isUser || isError) {
        bubble.appendChild(createEl("div", { className: "message-text", text: message.text || "" }));
    } else {
        bubble.appendChild(renderMarkdown(message.text || ""));
        const structuredEl = renderStructuredBlocks(message.structured, handlers);
        if (structuredEl) bubble.appendChild(structuredEl);
    }

    content.appendChild(bubble);

    if (!isUser) {
        if (isError) {
            const retryBtn = createEl(
                "button",
                { type: "button", className: "message-action message-action--retry" },
                [createIcon("fa-solid fa-rotate-right"), t("messages.retry")]
            );
            retryBtn.addEventListener("click", () => handlers.onRetry?.(message));
            content.appendChild(createEl("div", "message-actions", retryBtn));
        } else if (message.status !== "streaming") {
            content.appendChild(createAssistantActions(message, handlers));
        }
    }

    row.append(avatar, content);
    list.appendChild(row);
    return row;
}

export function updateStreamingMessage(row, partialText) {
    if (!row) return;
    const bubble = row.querySelector(".message-bubble");
    if (!bubble) return;
    bubble.classList.add("is-streaming");
    bubble.replaceChildren(renderMarkdown(partialText));
}

export function finalizeStreamingMessage(row, message, handlers = {}) {
    if (!row) return;
    const bubble = row.querySelector(".message-bubble");
    const content = row.querySelector(".message-content");
    if (!bubble || !content) return;

    bubble.classList.remove("is-streaming");
    bubble.replaceChildren(renderMarkdown(message.text || ""));
    const structuredEl = renderStructuredBlocks(message.structured, handlers);
    if (structuredEl) bubble.appendChild(structuredEl);

    const existingActions = content.querySelector(".message-actions");
    existingActions?.remove();
    content.appendChild(createAssistantActions(message, handlers));
}

export function clearMessages() {
    $("#messageList")?.replaceChildren();
}
