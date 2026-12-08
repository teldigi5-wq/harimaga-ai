/* ==========================================================
   HARI MAGA AI
   REQUIRED DOCUMENT CARDS & INTERACTIVE CHECKLIST
   ========================================================== */

import { getState } from "../../core/state.js";
import { t } from "../../localization/language-manager.js";
import { createEl, createIcon } from "../../utils/dom.js";
import { showToast } from "../../components/toast.js";
import { toggleDocumentCheck } from "./chat-history.js";

export function renderDocumentCards(documents = []) {
    if (!Array.isArray(documents) || documents.length === 0) return null;

    const checklistState = getState().documentChecklist;

    const section = createEl("section", "response-block", [
        createEl("div", "response-section-title", [
            createIcon("fa-solid fa-file-circle-check"),
            t("responses.documentsTitle")
        ])
    ]);

    const list = createEl("div", "document-cards-list");

    documents.forEach((doc) => {
        const checked = Boolean(checklistState[doc.id]);

        const checkbox = createEl("input", {
            type: "checkbox",
            className: "document-card__checkbox",
            attrs: { "aria-label": doc.name }
        });
        checkbox.checked = checked;

        const card = createEl("div", {
            className: `document-card ${checked ? "is-checked" : ""}`
        });

        checkbox.addEventListener("change", () => {
            const isNowChecked = toggleDocumentCheck(doc.id);
            card.classList.toggle("is-checked", isNowChecked);
        });

        const infoBtn = createEl(
            "button",
            {
                type: "button",
                className: "document-card__info-btn",
                attrs: { "aria-label": `Details about ${doc.name}` }
            },
            createIcon("fa-solid fa-circle-info")
        );
        infoBtn.addEventListener("click", () => {
            showToast(doc.description || doc.name, "info", 4200);
        });

        const badge = createEl("span", {
            className: `hm-badge ${doc.required ? "hm-badge--warning" : "hm-badge--neutral"}`,
            text: doc.required
                ? t("responses.requiredBadge")
                : t("responses.optionalBadge")
        });

        const body = createEl("div", "document-card__body", [
            createEl("div", "document-card__header", [
                createEl("span", { className: "document-card__title", text: doc.name }),
                badge
            ]),
            createEl("p", { className: "document-card__desc", text: doc.description || "" })
        ]);

        card.append(checkbox, body, infoBtn);
        list.appendChild(card);
    });

    section.appendChild(list);
    return section;
}
