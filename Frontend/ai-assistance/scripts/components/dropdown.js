/* ==========================================================
   HARI MAGA AI
   ACCESSIBLE DROPDOWN / POPOVER COMPONENT
   ========================================================== */

let activeDropdown = null;

function closeActiveDropdown() {
    if (!activeDropdown) return;
    const { trigger, menu } = activeDropdown;
    menu.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
    activeDropdown = null;
}

document.addEventListener("click", (event) => {
    if (!activeDropdown) return;
    const { trigger, menu } = activeDropdown;
    if (!menu.contains(event.target) && !trigger.contains(event.target)) {
        closeActiveDropdown();
    }
});

document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && activeDropdown) {
        const { trigger } = activeDropdown;
        closeActiveDropdown();
        trigger.focus();
    }
});

export function bindDropdown(trigger, menu) {
    if (!trigger || !menu) return;

    trigger.addEventListener("click", (event) => {
        event.stopPropagation();
        const isCurrentlyOpen = !menu.hidden;
        closeActiveDropdown();

        if (!isCurrentlyOpen) {
            menu.hidden = false;
            trigger.setAttribute("aria-expanded", "true");
            activeDropdown = { trigger, menu };
            const firstItem = menu.querySelector(
                "button:not([disabled]), [role='menuitem']:not([disabled])"
            );
            firstItem?.focus();
        }
    });

    menu.addEventListener("click", (event) => {
        if (event.target.closest("button, [role='menuitem']")) {
            closeActiveDropdown();
        }
    });
}

export { closeActiveDropdown };
