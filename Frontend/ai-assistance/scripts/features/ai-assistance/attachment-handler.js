/* ==========================================================
   HARI MAGA AI
   FILE & IMAGE ATTACHMENT HANDLER (Local Preview Only)
   ========================================================== */

import { CONFIG } from "../../core/config.js";
import { getState, setState } from "../../core/state.js";
import { t } from "../../localization/language-manager.js";
import { $, createEl, createIcon } from "../../utils/dom.js";
import { formatFileSize, generateId } from "../../utils/helpers.js";
import { validateUploadedFile } from "../../utils/validators.js";
import { showToast } from "../../components/toast.js";

function revokePreviewUrls(items) {
    (items || []).forEach((item) => {
        if (item.previewUrl) {
            URL.revokeObjectURL(item.previewUrl);
        }
    });
}

function renderAttachmentPreviews() {
    const list = $("#attachmentPreviewList");
    const note = $("#attachmentDemoNote");
    if (!list) return;

    const items = getState().attachments;
    list.replaceChildren();

    const hasItems = items.length > 0;
    list.hidden = !hasItems;
    if (note) note.hidden = !hasItems;
    if (!hasItems) return;

    items.forEach((item) => {
        const thumb = item.previewUrl
            ? createEl("img", {
                  className: "attachment-thumb",
                  attrs: { src: item.previewUrl, alt: item.name }
              })
            : createEl(
                  "div",
                  "attachment-thumb",
                  createIcon("fa-regular fa-file-lines")
              );

        const removeBtn = createEl(
            "button",
            {
                type: "button",
                className: "attachment-remove",
                attrs: { "aria-label": `Remove ${item.name}` }
            },
            createIcon("fa-solid fa-xmark")
        );
        removeBtn.addEventListener("click", () => removeAttachment(item.id));

        list.appendChild(
            createEl("div", "attachment-item", [
                thumb,
                createEl("div", "attachment-meta", [
                    createEl("span", { className: "attachment-name", text: item.name }),
                    createEl("span", {
                        className: "attachment-size",
                        text: `${item.label} • ${formatFileSize(item.size)}`
                    })
                ]),
                removeBtn
            ])
        );
    });
}

export async function addFilesToComposer(fileList) {
    const incoming = Array.from(fileList || []);
    if (incoming.length === 0) return;

    let current = [...getState().attachments];
    let addedCount = 0;

    for (const file of incoming) {
        if (current.length >= CONFIG.MAX_ATTACHMENTS) {
            showToast(t("attachment.maxReached"), "warning");
            break;
        }

        const result = await validateUploadedFile(file);
        if (!result.valid) {
            showToast(t(result.errorKey), "error");
            continue;
        }

        const previewUrl =
            result.meta.kind === "image" ? URL.createObjectURL(file) : null;

        current.push({
            id: generateId(),
            ...result.meta,
            previewUrl
        });
        addedCount += 1;
    }

    if (addedCount > 0) {
        setState({ attachments: current });
        renderAttachmentPreviews();
        showToast(t("attachment.added"), "success", 2200);
    }
}

export function removeAttachment(id) {
    const current = getState().attachments;
    const removed = current.filter((item) => item.id === id);
    revokePreviewUrls(removed);
    setState({ attachments: current.filter((item) => item.id !== id) });
    renderAttachmentPreviews();
}

export function clearAttachments() {
    const current = getState().attachments;
    // Keep object URLs alive only until messages finish; clean queue cleanly
    setState({ attachments: [] });
    renderAttachmentPreviews();
    // Note: previewUrl references copied into rendered user messages remain valid for session
    void current;
}

export function getQueuedAttachments() {
    return getState().attachments.map((item) => ({ ...item }));
}

export function initializeAttachmentHandler() {
    const attachBtn = $("#attachmentButton");
    const fileInput = $("#attachmentInput");
    const shell = $("#composerShell");
    const dropBanner = $("#composerDropBanner");

    attachBtn?.addEventListener("click", () => fileInput?.click());

    fileInput?.addEventListener("change", async (event) => {
        await addFilesToComposer(event.target.files);
        fileInput.value = "";
    });

    if (shell) {
        let dragCounter = 0;

        shell.addEventListener("dragenter", (event) => {
            event.preventDefault();
            dragCounter += 1;
            shell.classList.add("is-drag-over");
            if (dropBanner) dropBanner.hidden = false;
        });

        shell.addEventListener("dragover", (event) => {
            event.preventDefault();
        });

        shell.addEventListener("dragleave", (event) => {
            event.preventDefault();
            dragCounter = Math.max(0, dragCounter - 1);
            if (dragCounter === 0) {
                shell.classList.remove("is-drag-over");
                if (dropBanner) dropBanner.hidden = true;
            }
        });

        shell.addEventListener("drop", async (event) => {
            event.preventDefault();
            dragCounter = 0;
            shell.classList.remove("is-drag-over");
            if (dropBanner) dropBanner.hidden = true;
            if (event.dataTransfer?.files?.length) {
                await addFilesToComposer(event.dataTransfer.files);
            }
        });
    }

    window.addEventListener("pagehide", () => {
        revokePreviewUrls(getState().attachments);
    });
}
