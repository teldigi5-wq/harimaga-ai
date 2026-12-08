/* ==========================================================
   HARI MAGA AI
   STRUCTURED SERVICE, NOTICE, OFFICE, ACTION & SOURCE RENDERER
   ========================================================== */

import { getState } from "../../core/state.js";
import { t } from "../../localization/language-manager.js";
import { $, createEl, createIcon } from "../../utils/dom.js";
import { isSafeHttpUrl } from "../../utils/validators.js";
import { openModal } from "../../components/modal.js";
import { showToast } from "../../components/toast.js";
import { toggleSavedService } from "./chat-history.js";

const NOTICE_ICONS = {
    warning: "fa-solid fa-triangle-exclamation",
    info: "fa-solid fa-circle-info",
    success: "fa-solid fa-circle-check",
    neutral: "fa-solid fa-note-sticky"
};

export function openServiceDetailsModal(service) {
    const modal = $("#serviceDetailsModal");
    const title = $("#serviceDetailsTitle");
    const subtitle = $("#serviceDetailsSubtitle");
    const body = $("#serviceDetailsBody");
    if (!modal || !title || !body) return;

    title.textContent = service.title || "Service Details";
    subtitle.textContent = `${service.category || ""} • ${service.serviceType || ""}`;
    body.replaceChildren();

    body.appendChild(
        createEl("div", "notice-card notice-card--info", [
            createIcon("fa-solid fa-circle-info", "notice-card__icon"),
            createEl("div", "notice-card__content", [
                createEl("strong", {
                    className: "notice-card__title",
                    text: t("responses.verifiedLabel")
                }),
                createEl("p", {
                    className: "notice-card__text",
                    text: t("responses.demoDisclaimer")
                })
            ])
        ])
    );

    if (service.estimateNote) {
        body.appendChild(
            createEl("div", "office-card", [
                createEl("strong", {
                    className: "office-card__name",
                    text: t("responses.unverifiedLabel")
                }),
                createEl("p", {
                    className: "office-card__note",
                    text: service.estimateNote
                })
            ])
        );
    }

    if (Array.isArray(service.documentsPreview) && service.documentsPreview.length > 0) {
        const list = createEl("ul", "markdown-list markdown-list--unordered");
        service.documentsPreview.forEach((docName) => {
            list.appendChild(createEl("li", { text: docName }));
        });
        body.appendChild(
            createEl("div", {}, [
                createEl("p", {
                    className: "response-section-title",
                    text: t("responses.documentsTitle")
                }),
                list
            ])
        );
    }

    if (service.url && isSafeHttpUrl(service.url)) {
        const link = createEl(
            "a",
            {
                className: "btn btn--secondary btn--sm",
                attrs: {
                    href: service.url,
                    target: "_blank",
                    rel: "noopener noreferrer"
                }
            },
            [createIcon("fa-solid fa-arrow-up-right-from-square"), service.url]
        );
        body.appendChild(link);
    }

    openModal(modal);
}

export function renderServiceCards(services = []) {
    if (!Array.isArray(services) || services.length === 0) return null;

    const savedIds = new Set(getState().savedServices.map((s) => s.id));

    const section = createEl("section", { className: "response-block" }, [
        createEl("div", "response-section-title", [
            createIcon("fa-solid fa-building-columns"),
            t("responses.servicesTitle")
        ])
    ]);

    const grid = createEl("div", "service-cards-grid");

    services.forEach((service) => {
        const isSaved = savedIds.has(service.id);
        const saveBtn = createEl(
            "button",
            {
                type: "button",
                className: `btn btn--sm ${isSaved ? "btn--primary" : "btn--ghost"}`
            },
            [
                createIcon(isSaved ? "fa-solid fa-bookmark" : "fa-regular fa-bookmark"),
                isSaved ? t("responses.savedService") : t("responses.saveService")
            ]
        );

        saveBtn.addEventListener("click", () => {
            const nowSaved = toggleSavedService(service);
            saveBtn.className = `btn btn--sm ${nowSaved ? "btn--primary" : "btn--ghost"}`;
            saveBtn.replaceChildren(
                createIcon(nowSaved ? "fa-solid fa-bookmark" : "fa-regular fa-bookmark"),
                nowSaved ? t("responses.savedService") : t("responses.saveService")
            );
            showToast(
                nowSaved ? `${service.title} saved.` : `${service.title} removed from saved.`,
                "success"
            );
        });

        const detailsBtn = createEl(
            "button",
            { type: "button", className: "btn btn--secondary btn--sm" },
            t("responses.viewDetails")
        );
        detailsBtn.addEventListener("click", () => openServiceDetailsModal(service));

        const card = createEl("article", "service-card", [
            createEl("div", "service-card__top", [
                createEl("span", { className: "service-card__category", text: service.category }),
                createEl("span", { className: "hm-badge hm-badge--accent", text: service.serviceType })
            ]),
            createEl("h4", { className: "service-card__title", text: service.title }),
            createEl("p", { className: "service-card__estimate", text: service.estimateNote }),
            createEl(
                "div",
                "service-card__docs",
                (service.documentsPreview || []).map((docName) =>
                    createEl("span", { className: "service-card__doc-tag", text: docName })
                )
            ),
            createEl("div", "service-card__actions", [detailsBtn, saveBtn])
        ]);

        grid.appendChild(card);
    });

    section.appendChild(grid);
    return section;
}

export function renderNoticeCards(notices = []) {
    if (!Array.isArray(notices) || notices.length === 0) return null;

    const wrap = createEl("section", "response-block");
    const stack = createEl("div", { className: "structured-response" });

    notices.forEach((notice) => {
        const variant = NOTICE_ICONS[notice.variant] ? notice.variant : "info";
        stack.appendChild(
            createEl("div", `notice-card notice-card--${variant}`, [
                createIcon(NOTICE_ICONS[variant], "notice-card__icon"),
                createEl("div", "notice-card__content", [
                    createEl("strong", { className: "notice-card__title", text: notice.title }),
                    createEl("p", { className: "notice-card__text", text: notice.text })
                ])
            ])
        );
    });

    wrap.appendChild(stack);
    return wrap;
}

export function renderOfficeCard(office) {
    if (!office?.name) return null;
    return createEl("section", "response-block", [
        createEl("div", "response-section-title", [
            createIcon("fa-solid fa-location-dot"),
            t("responses.officeTitle")
        ]),
        createEl("div", "office-card", [
            createEl("div", "office-card__header", [
                createEl("strong", { className: "office-card__name", text: office.name }),
                createEl("span", {
                    className: "hm-badge hm-badge--neutral",
                    text: t("responses.unverifiedLabel")
                })
            ]),
            createEl("span", { className: "office-card__channel", text: office.channel || "" }),
            createEl("p", { className: "office-card__note", text: office.note || "" })
        ])
    ]);
}

export function renderNextActions(actions = [], onAction) {
    if (!Array.isArray(actions) || actions.length === 0) return null;

    const section = createEl("section", "response-block", [
        createEl("div", "response-section-title", [
            createIcon("fa-solid fa-bolt"),
            t("responses.nextActionsTitle")
        ])
    ]);

    const grid = createEl("div", "next-actions-grid");
    actions.forEach((act) => {
        const btn = createEl(
            "button",
            { type: "button", className: "next-action-chip" },
            [createIcon("fa-solid fa-arrow-right"), act.label]
        );
        btn.addEventListener("click", () => onAction?.(act));
        grid.appendChild(btn);
    });

    section.appendChild(grid);
    return section;
}

export function renderSources(sources = []) {
    const valid = (sources || []).filter((src) => isSafeHttpUrl(src?.url));
    if (valid.length === 0) return null;

    return createEl(
        "div",
        "sources-strip",
        [
            createEl("span", {
                className: "hm-badge hm-badge--neutral",
                text: t("responses.sourcesTitle")
            }),
            ...valid.map((src) =>
                createEl(
                    "a",
                    {
                        className: "source-link-pill",
                        attrs: {
                            href: src.url,
                            target: "_blank",
                            rel: "noopener noreferrer"
                        }
                    },
                    [createIcon("fa-solid fa-arrow-up-right-from-square"), src.label]
                )
            )
        ]
    );
}
