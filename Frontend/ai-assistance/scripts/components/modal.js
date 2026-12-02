/* ==========================================================
   HARI MAGA AI
   ACCESSIBLE MODAL & FOCUS-TRAP CONTROLLER
   ========================================================== */

const FOCUSABLE_SELECTOR = [
    "a[href]",
    "button:not([disabled])",
    "textarea:not([disabled])",
    "input:not([disabled]):not([type='hidden'])",
    "select:not([disabled])",
    "[tabindex]:not([tabindex='-1'])"
].join(", ");

const openStack = [];
let keyListenerBound = false;

function getFocusableElements(container) {
    return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
        (el) => !el.hasAttribute("hidden") && el.offsetParent !== null
    );
}

function handleGlobalKeydown(event) {
    if (openStack.length === 0) return;
    const top = openStack[openStack.length - 1];

    if (event.key === "Escape") {
        event.preventDefault();
        closeModal(top.element);
        return;
    }

    if (event.key === "Tab") {
        const focusable = getFocusableElements(top.element);
        if (focusable.length === 0) {
            event.preventDefault();
            return;
        }
        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
        }
    }
}

export function openModal(modalElement, options = {}) {
    if (!modalElement) return;
    if (!keyListenerBound) {
        document.addEventListener("keydown", handleGlobalKeydown);
        keyListenerBound = true;
    }

    const alreadyOpen = openStack.some((entry) => entry.element === modalElement);
    if (alreadyOpen) return;

    const previousFocus = document.activeElement;
    modalElement.hidden = false;
    modalElement.setAttribute("aria-hidden", "false");
    document.body.classList.add("modal-open");

    openStack.push({
        element: modalElement,
        previousFocus,
        onClose: options.onClose || null
    });

    const targetFocus =
        options.initialFocus ||
        modalElement.querySelector("[data-autofocus]") ||
        getFocusableElements(modalElement)[0] ||
        modalElement;

    window.requestAnimationFrame(() => {
        targetFocus?.focus?.();
    });
}

export function closeModal(modalElement) {
    if (!modalElement) return;
    const index = openStack.findIndex((entry) => entry.element === modalElement);

    modalElement.hidden = true;
    modalElement.setAttribute("aria-hidden", "true");

    if (index !== -1) {
        const [entry] = openStack.splice(index, 1);
        if (typeof entry.onClose === "function") {
            entry.onClose();
        }
        if (openStack.length === 0) {
            document.body.classList.remove("modal-open");
        }
        entry.previousFocus?.focus?.();
    } else if (openStack.length === 0) {
        document.body.classList.remove("modal-open");
    }
}

export function closeAllModals() {
    while (openStack.length > 0) {
        closeModal(openStack[openStack.length - 1].element);
    }
}

export function bindModalDismiss(modalElement, onClose = null) {
    if (!modalElement) return;
    modalElement.addEventListener("click", (event) => {
        if (
            event.target === modalElement ||
            event.target.closest("[data-modal-close]")
        ) {
            closeModal(modalElement);
            onClose?.();
        }
    });
}
