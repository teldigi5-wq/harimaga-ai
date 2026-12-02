/* ==========================================================
   HARI MAGA AI
   FEATURE COORDINATOR (Modals, Shortcuts, i18n, Export, A11y)
   ========================================================== */

import { getState, setState, updatePreferences } from "../../core/state.js";
import { storageService } from "../../services/storage-service.js";
import {
    t,
    getLanguage,
    setLanguage,
    applyStaticTranslations
} from "../../localization/language-manager.js";
import { $, $$, createEl } from "../../utils/dom.js";
import { openModal, closeModal, bindModalDismiss } from "../../components/modal.js";
import { bindDropdown } from "../../components/dropdown.js";
import { showToast } from "../../components/toast.js";
import { initializeUIState } from "./ui-state.js";
import {
    loadPersistedHistory,
    chatHistory
} from "./chat-history.js";
import {
    initializeChatInterface,
    loadConversation,
    startNewChat,
    submitUserPrompt,
    openConfirmDialog,
    renderHistorySidebar,
    setWelcomeVisible
} from "./chat-interface.js";
import { initializeInputHandler } from "./input-handler.js";
import { initializeAttachmentHandler } from "./attachment-handler.js";
import { initializeCameraHandler } from "./camera-handler.js";
import { initializeVoiceFeatures } from "./voice-mode.js";
import { initializeSmartAccess } from "./smart-access.js";
import { clearMessages } from "./message-renderer.js";

function applyAccessibilitySettings() {
    const prefs = getState().preferences;
    document.body.dataset.contrast = prefs.highContrast ? "high" : "normal";
    document.body.dataset.fontScale = prefs.fontScale || "normal";
    document.body.dataset.reducedMotion = prefs.reducedMotion ? "true" : "false";

    const hc = $("#toggleHighContrast");
    const fs = $("#toggleFontScale");
    const rm = $("#toggleReducedMotion");
    const langSel = $("#settingsLangSelect");
    const customInput = $("#customInstructionsInput");

    if (hc) hc.checked = Boolean(prefs.highContrast);
    if (fs) fs.checked = prefs.fontScale === "large";
    if (rm) rm.checked = Boolean(prefs.reducedMotion);
    if (langSel) langSel.value = prefs.language || "en";
    if (customInput) customInput.value = prefs.customInstructions || "";

    const langPill = $("#activeLangCode");
    if (langPill) langPill.textContent = (prefs.language || "en").toUpperCase();
}

function renderSearchModalResults(query = "") {
    const container = $("#commandSearchResults");
    if (!container) return;
    container.replaceChildren();

    const q = query.trim().toLowerCase();
    const matches = chatHistory
        .all()
        .filter((c) => c.title.toLowerCase().includes(q));

    if (matches.length === 0) {
        container.appendChild(
            createEl("p", {
                className: "context-section-empty",
                text: t("sidebar.noSearchMatches")
            })
        );
        return;
    }

    matches.forEach((conv) => {
        const btn = createEl(
            "button",
            { type: "button", className: "search-result-item" },
            [
                createEl("span", { text: conv.title }),
                createEl("small", { text: `${conv.messages.length} msgs` })
            ]
        );
        btn.addEventListener("click", () => {
            closeModal($("#searchModal"));
            loadConversation(conv.id);
        });
        container.appendChild(btn);
    });
}

function exportActiveConversation() {
    const activeId = getState().activeConversationId;
    const conv = activeId ? chatHistory.get(activeId) : null;
    if (!conv || conv.messages.length === 0) {
        showToast("Start a conversation first before exporting.", "info");
        return;
    }

    const lines = [
        `# ${conv.title}`,
        `Exported from Hari Maga AI (Frontend Demo) — ${new Date().toLocaleString()}`,
        ""
    ];
    conv.messages.forEach((m) => {
        lines.push(`## ${m.role === "user" ? "Citizen" : "Hari Maga AI"}`);
        lines.push(m.text || "");
        lines.push("");
    });

    const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `hari-maga-${conv.id.slice(0, 8)}.md`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast("Conversation exported as Markdown.", "success");
}

function initializeModalsAndMenus() {
    // Bind modal backdrop & close buttons
    [
        "#searchModal",
        "#settingsModal",
        "#aboutModal",
        "#serviceDetailsModal",
        "#renameModal",
        "#confirmModal"
    ].forEach((sel) => bindModalDismiss($(sel)));

    // Header Dropdowns
    bindDropdown($("#languageDropdownBtn"), $("#languageMenu"));
    bindDropdown($("#headerMoreButton"), $("#headerMoreMenu"));

    // Language Switchers
    $$("[data-lang-option]").forEach((btn) => {
        btn.addEventListener("click", () => {
            setLanguage(btn.getAttribute("data-lang-option"));
            applyAccessibilitySettings();
        });
    });

    $("#settingsLangSelect")?.addEventListener("change", (e) => {
        setLanguage(e.target.value);
        applyAccessibilitySettings();
    });

    // Settings & Accessibility Controls
    const openSettings = () => {
        applyAccessibilitySettings();
        openModal($("#settingsModal"));
    };
    $("#settingsButton")?.addEventListener("click", openSettings);
    $("#userSettingsShortcut")?.addEventListener("click", openSettings);

    $("#toggleHighContrast")?.addEventListener("change", (e) => {
        updatePreferences({ highContrast: e.target.checked });
        storageService.write("preferences", getState().preferences);
        applyAccessibilitySettings();
    });

    $("#toggleFontScale")?.addEventListener("change", (e) => {
        updatePreferences({ fontScale: e.target.checked ? "large" : "normal" });
        storageService.write("preferences", getState().preferences);
        applyAccessibilitySettings();
    });

    $("#toggleReducedMotion")?.addEventListener("change", (e) => {
        updatePreferences({ reducedMotion: e.target.checked });
        storageService.write("preferences", getState().preferences);
        applyAccessibilitySettings();
    });

    $("#customInstructionsInput")?.addEventListener("input", (e) => {
        updatePreferences({ customInstructions: e.target.value });
        storageService.write("preferences", getState().preferences);
    });

    $("#clearAllDataBtn")?.addEventListener("click", () => {
        openConfirmDialog({
            title: t("modals.clearDataLabel"),
            message: t("modals.deleteMessage"),
            onConfirm: () => {
                storageService.clearAllAppData();
                chatHistory.clearAll();
                clearMessages();
                setState({ savedServices: [], savedJourneys: {}, documentChecklist: {} });
                setWelcomeVisible(true);
                renderHistorySidebar();
                closeModal($("#settingsModal"));
                showToast(t("modals.clearDataConfirm"), "success");
            }
        });
    });

    // About Modal
    const openAbout = () => openModal($("#aboutModal"));
    $("#aboutButton")?.addEventListener("click", openAbout);
    $("#menuAboutBtn")?.addEventListener("click", openAbout);

    // Search Modal
    const openSearch = () => {
        const input = $("#commandSearchInput");
        if (input) input.value = "";
        renderSearchModalResults("");
        openModal($("#searchModal"));
    };
    $("#menuSearchBtn")?.addEventListener("click", openSearch);
    $("#commandSearchInput")?.addEventListener("input", (e) =>
        renderSearchModalResults(e.target.value)
    );

    // Export & Clear All from Header Menu
    $("#menuExportBtn")?.addEventListener("click", exportActiveConversation);
    $("#menuClearChatsBtn")?.addEventListener("click", () => {
        openConfirmDialog({
            title: t("header.clearChat"),
            message: t("modals.deleteMessage"),
            onConfirm: () => {
                chatHistory.clearAll();
                clearMessages();
                setWelcomeVisible(true);
                renderHistorySidebar();
                showToast(t("modals.clearDataConfirm"), "info");
            }
        });
    });

    // Global Keyboard Shortcuts
    document.addEventListener("keydown", (event) => {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
            event.preventDefault();
            openSearch();
        } else if (
            (event.ctrlKey || event.metaKey) &&
            event.shiftKey &&
            event.key.toLowerCase() === "o"
        ) {
            event.preventDefault();
            startNewChat();
        }
    });

    // Online/Offline listener
    const syncNetworkStatus = () => {
        const pill = $("#connectionStatus");
        const label = $("#connectionStatusText");
        if (!pill || !label) return;
        const online = navigator.onLine;
        pill.classList.toggle("is-offline", !online);
        label.textContent = online ? t("statusReady") : t("statusOffline");
    };
    window.addEventListener("online", syncNetworkStatus);
    window.addEventListener("offline", syncNetworkStatus);
}

export function initializeAiAssistance() {
    // 1. Load saved preferences & persisted demo state
    const savedPrefs = storageService.read("preferences", null);
    if (savedPrefs && typeof savedPrefs === "object") {
        updatePreferences(savedPrefs);
    }
    loadPersistedHistory();

    // 2. Apply language & accessibility settings
    const lang = getLanguage();
    document.documentElement.lang = lang;
    document.body.dataset.lang = lang;
    applyStaticTranslations(lang);
    applyAccessibilitySettings();

    // 3. Initialize subsystems cleanly
    initializeUIState();
    initializeChatInterface();
    initializeInputHandler();
    initializeAttachmentHandler();
    initializeCameraHandler();
    initializeVoiceFeatures();
    initializeSmartAccess((prompt) => submitUserPrompt(prompt));
    initializeModalsAndMenus();
}
