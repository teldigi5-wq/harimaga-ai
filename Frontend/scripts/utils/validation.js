/**
 * HARI MAGA | RIGHT PATH
 * Shared Form Validation Utilities
 * File: scripts/utils/validation.js
 */

export function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || "").trim());
}

/**
 * Validates old (9 digits + V/X) or new (12 digits) Sri Lankan NIC format.
 */
export function isValidSriLankanNic(nic) {
    const clean = String(nic || "").trim().toUpperCase();
    return /^(\d{9}[VX]|\d{12})$/.test(clean);
}

/**
 * Validates Sri Lankan phone numbers (+947XXXXXXXX or 07XXXXXXXX or 011XXXXXXX).
 */
export function isValidSriLankanPhone(phone) {
    const clean = String(phone || "").replace(/[\s-]/g, "");
    return /^(\+94|0)\d{9}$/.test(clean);
}

export function setFieldError(inputEl, message = "") {
    if (!inputEl) return;
    const group = inputEl.closest(".form-group") || inputEl.parentElement;
    let errorEl = group?.querySelector(".hm-field-error");
    if (message) {
        inputEl.setAttribute("aria-invalid", "true");
        inputEl.classList.add("is-invalid");
        if (!errorEl && group) {
            errorEl = document.createElement("small");
            errorEl.className = "hm-field-error text-danger";
            errorEl.setAttribute("role", "alert");
            group.appendChild(errorEl);
        }
        if (errorEl) errorEl.textContent = message;
    } else {
        inputEl.removeAttribute("aria-invalid");
        inputEl.classList.remove("is-invalid");
        if (errorEl) errorEl.remove();
    }
}
