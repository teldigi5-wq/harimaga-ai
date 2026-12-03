/**
 * HARI MAGA | RIGHT PATH
 * Hari AI Government Assistant UI Controller (Frontend Workspace Only — No Simulated AI Replies)
 * File: scripts/ai/ai-assistant.js
 */

import { bootPlatform } from "../core/app.js";
import { fetchJson, resolveRootUrl } from "../core/config.js";
import { createEl } from "../utils/dom.js";
import { showToast } from "../components/notifications.js";

let servicesCatalog = [];
let conversations = [];
let activeConvId = null;
let ttsEnabled = false;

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

function bindVoiceControls() {
    const voiceBtn = document.getElementById("aiVoiceInputBtn");
    const input = document.getElementById("aiChatInput");
    const langSelect = document.getElementById("aiVoiceLangSelect");
    const ttsBtn = document.getElementById("aiTtsToggleBtn");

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
    if (!voiceBtn) return;

    if (!SpeechRec) {
        voiceBtn.addEventListener("click", () => {
            showToast("Browser speech recognition is unavailable; type your search query instead.", "warning");
        });
        return;
    }

    voiceBtn.addEventListener("click", () => {
        const recognition = new SpeechRec();
        recognition.lang = langSelect?.value || "en-US";
        showToast(`Listening (${recognition.lang})...`, "info", 2200);
        recognition.onresult = (event) => {
            const transcript = event.results?.[0]?.[0]?.transcript || "";
            if (transcript && input) {
                input.value = transcript;
                input.focus();
            }
        };
        recognition.onerror = () => showToast("Voice capture did not complete.", "warning");
        recognition.start();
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
