/**
 * HARI MAGA | RIGHT PATH
 * Hari AI Government Assistant UI Controller (Frontend Workspace Only — No Simulated AI Replies)
 * File: scripts/ai/ai-assistant.js
 */

import { bootPlatform } from "../core/app.js";
import { fetchJson, resolveRootUrl } from "../core/config.js";
import { getCurrentLanguage, t } from "../core/i18n.js";
import { createEl } from "../utils/dom.js";
import { showToast } from "../components/notifications.js";

let servicesCatalog = [];
let conversations = [];
let activeConvId = null;
let ttsEnabled = false;
let activeRecognition = null;
let isRecording = false;
let userEditedVoiceLang = false;

function nowTimeLabel() {
    return new Intl.DateTimeFormat("en-LK", { hour: "2-digit", minute: "2-digit" }).format(new Date());
}

function getActiveConversation() {
    return conversations.find((c) => c.id === activeConvId) || conversations[0];
}

function createConversation(title = "New Service Search") {
    const id = `conv-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const conv = {
        id,
        title,
        updated: nowTimeLabel(),
        messages: [
            {
                id: `msg-${Date.now()}`,
                role: "system-info",
                text: "Hari AI workspace ready. Enter a natural-language query or use trilingual Voice Input. Note: No live AI model or RAG knowledge service is connected in this frontend-only build.",
                time: nowTimeLabel()
            }
        ]
    };
    conversations.unshift(conv);
    activeConvId = id;
    renderHistory();
    renderMessages();
    return conv;
}

function renderHistory() {
    const list = document.getElementById("aiHistoryList");
    if (!list) return;
    list.innerHTML = "";

    conversations.forEach((conv) => {
        const item = createEl("button", {
            type: "button",
            className: `ai-history-item${conv.id === activeConvId ? " is-active" : ""}`,
            onClick: () => {
                activeConvId = conv.id;
                renderHistory();
                renderMessages();
                document.getElementById("aiSidebar")?.classList.remove("is-open");
            }
        }, [
            createEl("strong", {}, [conv.title]),
            createEl("small", {}, [`${conv.messages.length} entries • ${conv.updated}`])
        ]);
        list.appendChild(item);
    });
}

function renderRecommendations(query = "") {
    const container = document.getElementById("aiRecommendedServices");
    if (!container) return;
    container.innerHTML = "";

    const q = query.trim().toLowerCase();
    const matches = q
        ? servicesCatalog.filter((svc) =>
            `${svc.title} ${svc.categoryLabel} ${svc.summary} ${(svc.keywords || []).join(" ")}`.toLowerCase().includes(q)
        )
        : servicesCatalog.slice(0, 4);

    const list = matches.length > 0 ? matches.slice(0, 4) : servicesCatalog.slice(0, 4);

    list.forEach((svc) => {
        container.appendChild(
            createEl("a", {
                href: resolveRootUrl(`pages/services/online/detail.html?id=${encodeURIComponent(svc.id)}`),
                className: "ai-suggestion-chip"
            }, [
                createEl("i", { className: "fa-solid fa-arrow-up-right-from-square mr-1", "aria-hidden": "true" }),
                ` ${svc.title}`
            ])
        );
    });
}

function renderMessages() {
    const container = document.getElementById("aiMessages");
    const conv = getActiveConversation();
    if (!container || !conv) return;

    container.innerHTML = "";

    conv.messages.forEach((msg) => {
        const isUser = msg.role === "user";
        const metaChildren = [
            createEl("span", {}, [isUser ? `You • ${msg.time}` : `System Status • ${msg.time}`])
        ];

        if (!isUser && ttsEnabled && "speechSynthesis" in window) {
            metaChildren.push(
                createEl("button", {
                    type: "button",
                    className: "ai-msg-action",
                    onClick: () => {
                        const utter = new SpeechSynthesisUtterance(msg.text);
                        utter.lang = document.getElementById("aiVoiceLangSelect")?.value || "en-US";
                        window.speechSynthesis.speak(utter);
                    }
                }, [createEl("i", { className: "fa-solid fa-volume-high", "aria-hidden": "true" }), " Read Aloud"])
            );
        }

        const row = createEl("div", { className: `ai-msg-row ${isUser ? "is-user" : "is-assistant"}` }, [
            createEl("div", { className: "ai-bubble" }, [msg.text]),
            createEl("div", { className: "ai-msg-meta" }, metaChildren)
        ]);
        container.appendChild(row);
    });

    container.scrollTop = container.scrollHeight;
}

function submitQuery(rawText) {
    const text = rawText.trim();
    if (!text) return;
    const conv = getActiveConversation();
    if (!conv) return;

    if (conv.messages.length <= 1) {
        conv.title = text.slice(0, 32) + (text.length > 32 ? "..." : "");
    }
    conv.updated = nowTimeLabel();

    conv.messages.push({
        id: `msg-${Date.now()}-u`,
        role: "user",
        text,
        time: nowTimeLabel()
    });

    conv.messages.push({
        id: `msg-${Date.now()}-s`,
        role: "system-info",
        text: "AI Assistant Service Unavailable: No live AI API or official government RAG backend is connected. Use the Service Recommendations strip below to open the relevant guided application form or physical office guide.",
        time: nowTimeLabel()
    });

    renderRecommendations(text);
    renderHistory();
    renderMessages();
}

function showVoiceNotice(message) {
    const notice = document.getElementById("aiVoiceNotice");
    const noticeText = document.getElementById("aiVoiceNoticeText");
    if (notice && noticeText) {
        noticeText.textContent = message;
        notice.hidden = false;
    }
}

function hideVoiceNotice() {
    const notice = document.getElementById("aiVoiceNotice");
    if (notice) notice.hidden = true;
}

function setRecordingUI(active, langCode = "en-US", interimText = "") {
    const micBtn = document.getElementById("aiComposerMicBtn");
    const statusBar = document.getElementById("aiVoiceStatusBar");
    const statusText = document.getElementById("aiVoiceStatusText");
    const interimEl = document.getElementById("aiVoiceInterimText");

    if (micBtn) {
        micBtn.classList.toggle("is-recording", active);
        micBtn.setAttribute("aria-pressed", String(active));
        micBtn.setAttribute(
            "aria-label",
            active ? t("ai.voiceStopLabel", "Stop voice recording") : t("ai.voiceStart", "Start voice input")
        );
        const icon = micBtn.querySelector("i");
        if (icon) {
            icon.className = active ? "fa-solid fa-stop" : "fa-solid fa-microphone";
        }
    }

    if (statusBar) {
        statusBar.hidden = !active;
    }

    if (active && statusText) {
        statusText.textContent = `${t("ai.voiceListening", "Listening")} (${langCode})...`;
    }

    if (interimEl) {
        interimEl.textContent = interimText || t("ai.voiceSpeakPrompt", "Speak clearly into your microphone. Edit or tap Send when ready.");
    }
}

function stopVoiceRecognition() {
    if (activeRecognition) {
        try {
            activeRecognition.stop();
        } catch {
            // Ignore already-stopped instance
        }
    }
    isRecording = false;
    setRecordingUI(false);
}

function mapSpeechError(errorCode) {
    switch (errorCode) {
        case "not-allowed":
        case "service-not-allowed":
            return "Microphone permission was denied. Allow microphone access in your browser settings to use voice-to-text input.";
        case "audio-capture":
            return "No microphone was detected on this device. Connect a microphone and try again.";
        case "no-speech":
            return "No speech was detected. Tap the microphone button and speak clearly.";
        case "network":
            return "Browser speech recognition service could not be reached. Check your connection or type your query directly.";
        case "language-not-supported":
            return "The selected voice language is not supported by your browser speech engine. Try English (en-US) or type your query.";
        default:
            return "Voice recognition could not complete. You can continue typing your question in the input box.";
    }
}

function syncVoiceLanguageToPortal() {
    if (userEditedVoiceLang) return;
    const langSelect = document.getElementById("aiVoiceLangSelect");
    if (!langSelect) return;
    const map = { en: "en-US", si: "si-LK", ta: "ta-IN" };
    const target = map[getCurrentLanguage()];
    if (target) langSelect.value = target;
}

function bindVoiceControls() {
    const micBtn = document.getElementById("aiComposerMicBtn");
    const stopBtn = document.getElementById("aiVoiceStopBtn");
    const noticeClose = document.getElementById("aiVoiceNoticeClose");
    const input = document.getElementById("aiChatInput");
    const langSelect = document.getElementById("aiVoiceLangSelect");
    const ttsBtn = document.getElementById("aiTtsToggleBtn");

    syncVoiceLanguageToPortal();
    langSelect?.addEventListener("change", () => {
        userEditedVoiceLang = true;
    });
    window.addEventListener("hm:languagechange", syncVoiceLanguageToPortal);

    noticeClose?.addEventListener("click", hideVoiceNotice);

    ttsBtn?.addEventListener("click", () => {
        if (!("speechSynthesis" in window)) {
            showToast("Text-to-Speech is not supported in this browser.", "warning");
            return;
        }
        ttsEnabled = !ttsEnabled;
        ttsBtn.setAttribute("aria-pressed", String(ttsEnabled));
        ttsBtn.querySelector("span").textContent = ttsEnabled ? "TTS: On" : "TTS: Off";
        renderMessages();
    });

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!micBtn) return;

    if (!SpeechRec) {
        micBtn.classList.add("is-unsupported");
        micBtn.setAttribute("title", "Voice input is unsupported in this browser");
        micBtn.addEventListener("click", () => {
            const msg = "Voice-to-text input is not supported in this browser (Web Speech API unavailable). Please type your query directly.";
            showVoiceNotice(msg);
            showToast("Browser speech recognition unavailable.", "warning");
            input?.focus();
        });
        return;
    }

    stopBtn?.addEventListener("click", () => {
        stopVoiceRecognition();
        input?.focus();
    });

    micBtn.addEventListener("click", () => {
        hideVoiceNotice();

        if (isRecording && activeRecognition) {
            stopVoiceRecognition();
            input?.focus();
            return;
        }

        const recognition = new SpeechRec();
        const selectedLang = langSelect?.value || "en-US";
        recognition.lang = selectedLang;
        recognition.interimResults = true;
        recognition.continuous = false;
        recognition.maxAlternatives = 1;

        let committedBase = input?.value.trim() || "";
        let manuallyAborted = false;

        recognition.onstart = () => {
            isRecording = true;
            setRecordingUI(true, selectedLang);
        };

        recognition.onresult = (event) => {
            let finalText = "";
            let interimText = "";

            for (let i = event.resultIndex; i < event.results.length; i += 1) {
                const res = event.results[i];
                const transcript = res?.[0]?.transcript || "";
                if (res.isFinal) {
                    finalText += transcript;
                } else {
                    interimText += transcript;
                }
            }

            const combined = [committedBase, finalText.trim(), interimText.trim()]
                .filter(Boolean)
                .join(" ")
                .replace(/\s+/g, " ")
                .trim();

            if (input) {
                input.value = combined;
            }

            if (finalText.trim()) {
                committedBase = [committedBase, finalText.trim()].filter(Boolean).join(" ").trim();
            }

            setRecordingUI(true, selectedLang, interimText.trim() || finalText.trim());
        };

        recognition.onerror = (event) => {
            const code = event?.error || "unknown";
            if (code === "aborted" && manuallyAborted) return;
            const friendly = mapSpeechError(code);
            showVoiceNotice(friendly);
            showToast(friendly, "warning", 4200);
        };

        recognition.onend = () => {
            if (activeRecognition === recognition) {
                activeRecognition = null;
            }
            isRecording = false;
            setRecordingUI(false);
            if (input && input.value.trim()) {
                input.focus();
            }
        };

        const originalStop = recognition.stop.bind(recognition);
        recognition.stop = () => {
            manuallyAborted = true;
            originalStop();
        };

        try {
            activeRecognition = recognition;
            recognition.start();
        } catch (error) {
            activeRecognition = null;
            isRecording = false;
            setRecordingUI(false);
            const msg = error?.name === "NotAllowedError"
                ? mapSpeechError("not-allowed")
                : "Could not start voice recognition. Check microphone permissions and try again.";
            showVoiceNotice(msg);
            showToast(msg, "warning");
        }
    });
}

async function initAiPage() {
    await bootPlatform();

    try {
        const svcData = await fetchJson("data/services.json");
        servicesCatalog = svcData.services || [];
    } catch {
        servicesCatalog = [];
    }

    const params = new URLSearchParams(window.location.search);
    const initialQ = params.get("q") || "";
    const contextParam = params.get("context") || "";

    const contextBadge = document.getElementById("aiContextBadge");
    if (contextBadge && contextParam) {
        contextBadge.textContent = `Service: ${contextParam}`;
    }

    createConversation("Service Guidance Workspace");
    renderRecommendations(initialQ);
    bindVoiceControls();

    const form = document.getElementById("aiChatForm");
    const input = document.getElementById("aiChatInput");

    if (initialQ && input) {
        input.value = initialQ;
    }

    form?.addEventListener("submit", (e) => {
        e.preventDefault();
        if (isRecording) stopVoiceRecognition();
        if (!input?.value.trim()) return;
        submitQuery(input.value);
        input.value = "";
    });

    document.getElementById("aiNewChatBtn")?.addEventListener("click", () => {
        createConversation("New Service Search");
    });

    document.getElementById("aiClearChatBtn")?.addEventListener("click", () => {
        const conv = getActiveConversation();
        if (!conv) return;
        conv.messages = conv.messages.slice(0, 1);
        renderMessages();
        renderHistory();
        showToast("Thread cleared.", "info", 1800);
    });

    document.getElementById("aiSidebarToggle")?.addEventListener("click", () => {
        document.getElementById("aiSidebar")?.classList.toggle("is-open");
    });

    document.getElementById("aiPrivacySwitch")?.addEventListener("click", (e) => {
        const sw = e.currentTarget;
        const next = sw.getAttribute("aria-checked") !== "true";
        sw.setAttribute("aria-checked", String(next));
        showToast("Privacy-aware UI preference toggled.", "info", 1800);
    });
}

initAiPage();
