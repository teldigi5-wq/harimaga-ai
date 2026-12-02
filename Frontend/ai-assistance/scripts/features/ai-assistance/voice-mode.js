/* ==========================================================
   HARI MAGA AI
   DICTATION & IMMERSIVE FULL-SCREEN VOICE MODE
   ========================================================== */

import { t, getLanguage, setLanguage } from "../../localization/language-manager.js";
import { $, $$ } from "../../utils/dom.js";
import { openModal, closeModal } from "../../components/modal.js";
import { showToast } from "../../components/toast.js";
import { setComposerValue } from "./input-handler.js";
import { submitUserPrompt } from "./chat-interface.js";
import {
    isVoiceInputSupported,
    startVoiceInput,
    stopVoiceInput
} from "./voice-input.js";
import {
    isVoiceOutputSupported,
    speakText,
    stopSpeaking
} from "./voice-output.js";
import { generateMockResponse } from "../../services/mock-ai-service.js";

let isDictating = false;
let isVoiceModeListening = false;
let isMuted = false;
let latestTranscript = "";

function setVoiceVisualState(stateName, statusText) {
    const overlay = $("#voiceOverlay");
    const label = $("#voiceStatusText");
    if (!overlay) return;
    overlay.classList.remove("is-listening", "is-speaking", "is-muted");
    if (stateName === "listening") overlay.classList.add("is-listening");
    if (stateName === "speaking") overlay.classList.add("is-speaking");
    if (stateName === "muted") overlay.classList.add("is-muted");
    if (label && statusText) label.textContent = statusText;
}

function updateVoiceLangButtons(lang) {
    $$("[data-voice-lang]").forEach((btn) => {
        const active = btn.getAttribute("data-voice-lang") === lang;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", String(active));
    });
}

function beginVoiceModeListening() {
    if (isMuted) {
        setVoiceVisualState("muted", t("voice.muted"));
        return;
    }

    if (!isVoiceInputSupported()) {
        setVoiceVisualState("idle", t("voice.unsupported"));
        return;
    }

    const transcriptBox = $("#voiceTranscriptBox");
    latestTranscript = "";

    startVoiceInput({
        language: getLanguage(),
        onStart: () => {
            isVoiceModeListening = true;
            setVoiceVisualState("listening", t("voice.listening"));
        },
        onResult: (transcript, isFinal) => {
            latestTranscript = transcript;
            if (transcriptBox) transcriptBox.textContent = transcript;
            if (isFinal && transcript.trim()) {
                handleVoiceQuery(transcript.trim());
            }
        },
        onError: (err) => {
            isVoiceModeListening = false;
            if (err === "not-allowed" || err === "service-not-allowed") {
                setVoiceVisualState("idle", t("voice.permissionDenied"));
            } else {
                setVoiceVisualState("idle", t("voice.idle"));
            }
        },
        onEnd: () => {
            isVoiceModeListening = false;
            if (!$("#voiceOverlay")?.hidden && !isMuted && !latestTranscript) {
                setVoiceVisualState("idle", t("voice.idle"));
            }
        }
    });
}

async function handleVoiceQuery(promptText) {
    stopVoiceInput();
    setVoiceVisualState("processing", t("voice.processing"));

    const lang = getLanguage();
    const reply = generateMockResponse({ query: promptText, language: lang });
    await submitUserPrompt(promptText);

    if ($("#voiceOverlay")?.hidden) return;

    if (isVoiceOutputSupported()) {
        setVoiceVisualState("speaking", t("voice.speaking"));
        speakText(reply.text, lang, {
            onEnd: () => {
                if (!$("#voiceOverlay")?.hidden) {
                    setVoiceVisualState("idle", t("voice.idle"));
                }
            }
        });
    } else {
        setVoiceVisualState("idle", t("voice.idle"));
    }
}

export function initializeVoiceFeatures() {
    const dictationBtn = $("#voiceInputButton");
    const voiceModeBtn = $("#voiceModeButton");
    const overlay = $("#voiceOverlay");
    const closeBtn = $("#voiceCloseBtn");
    const micActionBtn = $("#voiceMicActionBtn");
    const muteBtn = $("#voiceMuteBtn");
    const stopBtn = $("#voiceStopBtn");

    // 1. Composer inline dictation
    dictationBtn?.addEventListener("click", () => {
        if (isDictating) {
            stopVoiceInput();
            isDictating = false;
            dictationBtn.classList.remove("is-active");
            dictationBtn.setAttribute("aria-pressed", "false");
            return;
        }

        if (!isVoiceInputSupported()) {
            showToast(t("voice.unsupported"), "warning", 4500);
            return;
        }

        startVoiceInput({
            language: getLanguage(),
            onStart: () => {
                isDictating = true;
                dictationBtn.classList.add("is-active");
                dictationBtn.setAttribute("aria-pressed", "true");
                showToast(t("voice.listening"), "info", 2000);
            },
            onResult: (transcript) => {
                setComposerValue(transcript);
            },
            onError: (err) => {
                const msg =
                    err === "not-allowed"
                        ? t("voice.permissionDenied")
                        : t("voice.unsupported");
                showToast(msg, "error");
            },
            onEnd: () => {
                isDictating = false;
                dictationBtn.classList.remove("is-active");
                dictationBtn.setAttribute("aria-pressed", "false");
            }
        });
    });

    // 2. Full-screen Voice Mode
    const closeVoiceOverlay = () => {
        stopVoiceInput();
        stopSpeaking();
        isVoiceModeListening = false;
        closeModal(overlay);
    };

    voiceModeBtn?.addEventListener("click", () => {
        if (!overlay) return;
        updateVoiceLangButtons(getLanguage());
        isMuted = false;
        const transcriptBox = $("#voiceTranscriptBox");
        if (transcriptBox) transcriptBox.textContent = t("voice.transcriptPlaceholder");
        openModal(overlay, { onClose: () => { stopVoiceInput(); stopSpeaking(); } });
        beginVoiceModeListening();
    });

    closeBtn?.addEventListener("click", closeVoiceOverlay);

    micActionBtn?.addEventListener("click", () => {
        if (isVoiceModeListening) {
            stopVoiceInput();
            isVoiceModeListening = false;
            setVoiceVisualState("idle", t("voice.idle"));
        } else {
            isMuted = false;
            beginVoiceModeListening();
        }
    });

    muteBtn?.addEventListener("click", () => {
        isMuted = !isMuted;
        muteBtn.classList.toggle("is-active", isMuted);
        if (isMuted) {
            stopVoiceInput();
            stopSpeaking();
            setVoiceVisualState("muted", t("voice.muted"));
        } else {
            setVoiceVisualState("idle", t("voice.idle"));
        }
    });

    stopBtn?.addEventListener("click", () => {
        stopVoiceInput();
        stopSpeaking();
        isVoiceModeListening = false;
        setVoiceVisualState("idle", t("voice.idle"));
    });

    $$("[data-voice-lang]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const lang = btn.getAttribute("data-voice-lang");
            setLanguage(lang);
            updateVoiceLangButtons(lang);
            stopVoiceInput();
            stopSpeaking();
            beginVoiceModeListening();
        });
    });

    window.addEventListener("pagehide", () => {
        stopVoiceInput();
        stopSpeaking();
    });
}
