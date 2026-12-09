/* ==========================================================
   HARI MAGA AI
   SAFE DOM UTILITIES
   ========================================================== */

export function $(selector, root = document) {
    return root.querySelector(selector);
}

export function $$(selector, root = document) {
    return Array.from(root.querySelectorAll(selector));
}

/**
 * Create a DOM element safely without innerHTML.
 */
export function createEl(tag, options = {}, children = []) {
    const el = document.createElement(tag);

    if (typeof options === "string") {
        el.className = options;
    } else if (options && typeof options === "object") {
        if (options.className) el.className = options.className;
        if (options.id) el.id = options.id;
        if (options.text !== undefined && options.text !== null) {
            el.textContent = String(options.text);
        }
        if (options.type) el.type = options.type;
        if (options.attrs) {
            for (const [key, val] of Object.entries(options.attrs)) {
                if (val !== null && val !== undefined) {
                    el.setAttribute(key, String(val));
                }
            }
        }
        if (options.dataset) {
            for (const [key, val] of Object.entries(options.dataset)) {
                if (val !== null && val !== undefined) {
                    el.dataset[key] = String(val);
                }
            }
        }
    }

    const childList = Array.isArray(children) ? children : [children];
    childList.forEach((child) => {
        if (child === null || child === undefined || child === false) return;
        if (typeof child === "string" || typeof child === "number") {
            el.appendChild(document.createTextNode(String(child)));
        } else {
            el.appendChild(child);
        }
    });

    return el;
}

/**
 * Create a Font Awesome icon with aria-hidden="true".
 */
export function createIcon(iconClass, extraClass = "") {
    const cls = extraClass ? `${iconClass} ${extraClass}` : iconClass;
    return createEl("i", {
        className: cls,
        attrs: { "aria-hidden": "true" }
    });
}

/**
 * Announce polite messages to screen readers.
 */
export function announce(message) {
    const region = document.getElementById("srAnnouncer");
    if (!region) return;
    region.textContent = "";
    window.requestAnimationFrame(() => {
        region.textContent = String(message || "");
    });
}
