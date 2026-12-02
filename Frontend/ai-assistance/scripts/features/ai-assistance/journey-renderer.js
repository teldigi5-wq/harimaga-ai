/* ==========================================================
   HARI MAGA AI
   INTERACTIVE STEP-BY-STEP APPLICATION JOURNEY
   ========================================================== */

import { getState } from "../../core/state.js";
import { t } from "../../localization/language-manager.js";
import { createEl, createIcon } from "../../utils/dom.js";
import { showToast } from "../../components/toast.js";
import { saveJourneyProgress } from "./chat-history.js";

export function renderJourneyCard(journey) {
    if (!journey || !Array.isArray(journey.steps) || journey.steps.length === 0) {
        return null;
    }

    const saved = getState().savedJourneys[journey.id] || {
        currentStep: 0,
        completedSteps: []
    };

    let currentStep = Number.isInteger(saved.currentStep) ? saved.currentStep : 0;
    const completedSet = new Set(saved.completedSteps || []);
    let expandedStep = currentStep;

    const card = createEl("section", "journey-card");
    const progressFill = createEl("div", "journey-progress-fill");
    const stepsList = createEl("div", "journey-steps-list");
    const progressLabel = createEl("span", "hm-badge hm-badge--accent");

    const saveBtn = createEl(
        "button",
        { type: "button", className: "btn btn--ghost btn--sm" },
        [createIcon("fa-regular fa-bookmark"), t("responses.saveJourney")]
    );

    saveBtn.addEventListener("click", () => {
        saveJourneyProgress(journey.id, {
            title: journey.title,
            currentStep,
            completedSteps: Array.from(completedSet)
        });
        saveBtn.replaceChildren(
            createIcon("fa-solid fa-bookmark"),
            t("responses.journeySaved")
        );
        showToast(`${journey.title} saved locally.`, "success");
    });

    function syncProgress() {
        const pct = Math.round((completedSet.size / journey.steps.length) * 100);
        progressFill.style.width = `${pct}%`;
        progressLabel.textContent = `${t("responses.progressLabel")}: ${completedSet.size}/${journey.steps.length}`;
    }

    function renderSteps() {
        stepsList.replaceChildren();
        syncProgress();

        journey.steps.forEach((step, idx) => {
            const isCompleted = completedSet.has(idx);
            const isCurrent = idx === currentStep;
            const isExpanded = idx === expandedStep;

            const stepEl = createEl("div", {
                className: `journey-step ${isCurrent ? "is-current" : ""} ${
                    isCompleted ? "is-completed" : ""
                } ${isExpanded ? "is-expanded" : ""}`
            });

            const trigger = createEl(
                "button",
                {
                    type: "button",
                    className: "journey-step__trigger",
                    attrs: { "aria-expanded": String(isExpanded) }
                },
                [
                    createEl("span", {
                        className: "journey-step__marker",
                        text: isCompleted ? "✓" : String(idx + 1).padStart(2, "0")
                    }),
                    createEl("span", {
                        className: "journey-step__title",
                        text: step.title
                    }),
                    createIcon("fa-solid fa-chevron-down", "journey-step__chevron")
                ]
            );

            trigger.addEventListener("click", () => {
                expandedStep = expandedStep === idx ? -1 : idx;
                currentStep = idx;
                renderSteps();
            });

            stepEl.appendChild(trigger);

            if (isExpanded) {
                const toggleCompleteBtn = createEl(
                    "button",
                    {
                        type: "button",
                        className: `btn btn--sm ${isCompleted ? "btn--secondary" : "btn--primary"}`
                    },
                    isCompleted ? t("responses.completed") : t("responses.markComplete")
                );
                toggleCompleteBtn.addEventListener("click", () => {
                    if (completedSet.has(idx)) {
                        completedSet.delete(idx);
                    } else {
                        completedSet.add(idx);
                        if (idx + 1 < journey.steps.length) {
                            currentStep = idx + 1;
                            expandedStep = idx + 1;
                        }
                    }
                    saveJourneyProgress(journey.id, {
                        title: journey.title,
                        currentStep,
                        completedSteps: Array.from(completedSet)
                    });
                    renderSteps();
                });

                const actionsRow = createEl("div", "journey-step__actions", [
                    toggleCompleteBtn
                ]);

                if (idx > 0) {
                    const prevBtn = createEl(
                        "button",
                        { type: "button", className: "btn btn--ghost btn--sm" },
                        t("responses.prevStep")
                    );
                    prevBtn.addEventListener("click", () => {
                        currentStep = idx - 1;
                        expandedStep = idx - 1;
                        renderSteps();
                    });
                    actionsRow.appendChild(prevBtn);
                }

                if (idx + 1 < journey.steps.length) {
                    const nextBtn = createEl(
                        "button",
                        { type: "button", className: "btn btn--ghost btn--sm" },
                        t("responses.nextStep")
                    );
                    nextBtn.addEventListener("click", () => {
                        currentStep = idx + 1;
                        expandedStep = idx + 1;
                        renderSteps();
                    });
                    actionsRow.appendChild(nextBtn);
                }

                stepEl.appendChild(
                    createEl("div", "journey-step__panel", [
                        createEl("p", {
                            className: "journey-step__desc",
                            text: step.description || ""
                        }),
                        actionsRow
                    ])
                );
            }

            stepsList.appendChild(stepEl);
        });
    }

    card.append(
        createEl("div", "journey-card__header", [
            createEl("div", {}, [
                createEl("h4", { className: "journey-card__title", text: journey.title }),
                createEl("span", {
                    className: "hm-badge hm-badge--neutral",
                    text: t("responses.verifiedLabel")
                })
            ]),
            createEl("div", { className: "journey-step__actions" }, [
                progressLabel,
                saveBtn
            ])
        ]),
        createEl("div", "journey-progress-bar", progressFill),
        stepsList
    );

    renderSteps();
    return card;
}
