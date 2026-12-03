/**
 * HARI MAGA | RIGHT PATH
 * Safe DOM Utilities
 * File: scripts/utils/dom.js
 */

export const $ = (selector, parent = document) => parent.querySelector(selector);
export const $$ = (selector, parent = document) => [...parent.querySelectorAll(selector)];

/**
 * Escapes HTML special characters to prevent XSS in dynamic text.
 * @param {unknown} value
 * @returns {string}
 */
export function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}

/**
 * Creates an element safely with attributes, text, and child nodes.
 * @param {string} tag
 * @param {Record<string, any>} [attrs]
 * @param {Array<Node|string>} [children]
 * @returns {HTMLElement}
 */
export function createEl(tag, attrs = {}, children = []) {
    const el = document.createElement(tag);
    Object.entries(attrs).forEach(([key, val]) => {
        if (val === undefined || val === null) return;
        if (key === "className") {
            el.className = val;
        } else if (key === "dataset" && typeof val === "object") {
            Object.entries(val).forEach(([dKey, dVal]) => {
                el.dataset[dKey] = String(dVal);
            });
        } else if (key.startsWith("on") && typeof val === "function") {
            el.addEventListener(key.slice(2).toLowerCase(), val);
        } else {
            el.setAttribute(key, String(val));
        }
    });

    children.forEach((child) => {
        if (child === null || child === undefined) return;
        el.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
    });

    return el;
}

/**
 * Traps Tab focus inside a dialog container while open.
 * Returns a cleanup function.
 * @param {HTMLElement} container
 * @returns {() => void}
 */
export function trapFocus(container) {
    const selector = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const handleKeydown = (event) => {
        if (event.key !== "Tab") return;
        const focusables = [...container.querySelectorAll(selector)].filter((el) => el.offsetParent !== null);
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
        }
    };
    container.addEventListener("keydown", handleKeydown);
    return () => container.removeEventListener("keydown", handleKeydown);
}
