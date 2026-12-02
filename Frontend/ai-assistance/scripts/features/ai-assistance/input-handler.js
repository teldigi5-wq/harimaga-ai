/* ==========================================================
   HARI MAGA AI
   COMPOSER INPUT HANDLER
   ========================================================== */

import { CONFIG } from "../../core/config.js";
import { getState, subscribe } from "../../core/state.js";
import { $ } from "../../utils/dom.js";
import { validateMessageInput } from "../../utils/validators.js";
import { showToast } from "../../components/toast.js";
import { submitUserPrompt } from "./chat-interface.js";

const MAX_INPUT_HEIGHT = 170;

export function resizeMessageInput() {
    const input = $("#messageInput");
    if (!input) return;
    input.style.height = "auto";
    const nextHeight = Math.min(input.scrollHeight, MAX_INPUT_HEIGHT);
    input.style.height = `${nextHeight}px`;
    input.style.overflowY = input.scrollHeight > MAX_INPUT_HEIGHT ? "auto" : "hidden";
}

export function updateComposerState() {
    const input = $("#messageInput");
    const sendBtn = $("#sendMessageButton");
    const countEl = $("#composerCharCount");
    if (!input || !sendBtn) return;

    const len = input.value.length;
    const hasText = input.value.trim().length > 0;
    const hasFiles = getState().attachments.length > 0;

    sendBtn.disabled = (!hasText && !hasFiles) || getState().isGenerating;
    if (countEl) {
        countEl.textContent = `${len} / ${CONFIG.MAX_MESSAGE_LENGTH}`;
    }
}

export function setComposerValue(value) {
    const input = $("#messageInput");
    if (!input) return;
    input.value = String(value || "");
    resizeMessageInput();
    updateComposerState();
}

export function clearComposer() {
    setComposerValue("");
}

export function initializeInputHandler() {
    const form = $("#messageComposer");
    const input = $("#messageInput");
    if (!form || !input) return;

    const handleSend = () => {
        if (getState().isGenerating) return;
        const raw = input.value;
        const hasFiles = getState().attachments.length > 0;

        if (!raw.trim() && !hasFiles) {
            updateComposerState();
            return;
        }

        if (raw.trim()) {
            const check = validateMessageInput(raw);
            if (!check.valid && check.reason === "too_long") {
                showToast(`Message exceeds ${CONFIG.MAX_MESSAGE_LENGTH} characters.`, "warning");
                return;
            }
        }

        const textToSend = raw.trim();
        clearComposer();
        input.focus();
        submitUserPrompt(textToSend);
    };

    form.addEventListener("submit", (event) => {
        event.preventDefault();
        handleSend();
    });

    input.addEventListener("input", () => {
        resizeMessageInput();
        updateComposerState();
    });

    input.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
        event.preventDefault();
        handleSend();
    });

    subscribe(["attachments", "isGenerating"], updateComposerState);
    resizeMessageInput();
    updateComposerState();
}
