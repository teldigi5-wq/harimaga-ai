/* ==========================================================
   HARI MAGA AI
   SMART ACCESS HUB CONTROLLER
   ========================================================== */

import { getState, subscribe } from "../../core/state.js";
import { t, getLanguage } from "../../localization/language-manager.js";
import { $, createEl, createIcon } from "../../utils/dom.js";
import { getServiceCatalog } from "../../services/mock-ai-service.js";
import { toggleDocumentCheck, toggleSavedService } from "./chat-history.js";
import { renderJourneyCard } from "./journey-renderer.js";
import { openServiceDetailsModal } from "./service-renderer.js";

function renderSmartAccess(onSelectPrompt) {
    const state = getState();
    const emptyState = $("#contextEmptyState");
    const journeySection = $("#journeySection");
    const journeyContent = $("#journeyContent");
    const docsSection = $("#documentsSection");
    const docsContent = $("#documentsContent");
    const savedContent = $("#savedServicesContent");
    const shortcutsContent = $("#quickShortcutsContent");

    const ctx = state.activeContext;
    const hasActiveContext = Boolean(
        ctx && (ctx.journey || (ctx.documents && ctx.documents.length > 0))
    );
    const hasSaved = state.savedServices.length > 0;

    if (emptyState) {
        emptyState.hidden = hasActiveContext || hasSaved;
    }

    // Active Journey
    if (journeySection && journeyContent) {
        journeyContent.replaceChildren();
        if (ctx?.journey) {
            journeyContent.appendChild(renderJourneyCard(ctx.journey));
            journeySection.hidden = false;
        } else {
            journeySection.hidden = true;
        }
    }

    // Required Documents Checklist
    if (docsSection && docsContent) {
        docsContent.replaceChildren();
        if (ctx?.documents?.length > 0) {
            ctx.documents.forEach((doc) => {
                const label = createEl("label", "document-check");
                const cb = createEl("input", { type: "checkbox" });
                cb.checked = Boolean(state.documentChecklist[doc.id]);
                cb.addEventListener("change", () => toggleDocumentCheck(doc.id));

                const span = createEl("span", {}, [
                    createEl("strong", { text: doc.name }),
                    createEl("small", { text: doc.description || "" })
                ]);
                label.append(cb, span);
                docsContent.appendChild(label);
            });
            docsSection.hidden = false;
        } else {
            docsSection.hidden = true;
        }
    }

    // Saved Services
    if (savedContent) {
        savedContent.replaceChildren();
        if (state.savedServices.length === 0) {
            savedContent.appendChild(
                createEl("p", {
                    className: "context-section-empty",
                    text: t("smartAccess.noSaved")
                })
            );
        } else {
            state.savedServices.forEach((service) => {
                const openBtn = createEl(
                    "button",
                    { type: "button", className: "smart-item-card__btn" },
                    [
                        createEl("strong", { text: service.title }),
                        createEl("small", { text: service.category || "" })
                    ]
                );
                openBtn.addEventListener("click", () => openServiceDetailsModal(service));

                const removeBtn = createEl(
                    "button",
                    {
                        type: "button",
                        className: "history-action-btn",
                        attrs: { "aria-label": `Remove ${service.title}` }
                    },
                    createIcon("fa-solid fa-xmark")
                );
                removeBtn.addEventListener("click", () => toggleSavedService(service));

                savedContent.appendChild(
                    createEl("div", "smart-item-card", [openBtn, removeBtn])
                );
            });
        }
    }

    // Quick Service Shortcuts
    if (shortcutsContent) {
        shortcutsContent.replaceChildren();
        const prompts = t("welcome.prompts", getLanguage()) || [];
        const catalog = getServiceCatalog(getLanguage());
        prompts.slice(0, 4).forEach((item, index) => {
            const btn = createEl(
                "button",
                { type: "button", className: "smart-shortcut-btn" },
                [
                    createEl("span", { text: catalog[index]?.title || item.title }),
                    createIcon("fa-solid fa-arrow-right")
                ]
            );
            btn.addEventListener("click", () => onSelectPrompt?.(item.prompt));
            shortcutsContent.appendChild(btn);
        });
    }
}

export function initializeSmartAccess(onSelectPrompt) {
    const refresh = () => renderSmartAccess(onSelectPrompt);
    subscribe(["activeContext", "savedServices", "documentChecklist", "preferences"], refresh);
    document.addEventListener("language:changed", refresh);
    refresh();
}
