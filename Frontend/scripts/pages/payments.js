/**
 * HARI MAGA | RIGHT PATH
 * Government Payment Management UI Controller
 * File: scripts/pages/payments.js
 */

import { bootPlatform } from "../core/app.js";
import { setFieldError } from "../utils/validation.js";

function bindTabs() {
    const buttons = document.querySelectorAll("[data-pay-tab]");
    buttons.forEach((btn) => {
        btn.addEventListener("click", () => {
            const target = btn.dataset.payTab;
            buttons.forEach((b) => b.classList.toggle("is-active", b === btn));
            ["overview", "history", "failed", "reconciliation"].forEach((id) => {
                const panel = document.getElementById(`payPanel-${id}`);
                if (panel) panel.hidden = id !== target;
            });
        });
    });
}

function bindForms() {
    document.getElementById("payLookupForm")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const input = document.getElementById("payRefInput");
        const status = document.getElementById("payLookupStatus");
        if (!input.value.trim()) {
            setFieldError(input, "Enter a payment reference number.");
            return;
        }
        setFieldError(input);
        if (status) {
            status.hidden = false;
            status.textContent = "Payment Verification Unavailable: Live payment gateway and reconciliation backend are not connected.";
        }
    });

    document.getElementById("refundTrackForm")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const input = document.getElementById("refundRefInput");
        const status = document.getElementById("refundTrackStatus");
        if (!input.value.trim()) {
            setFieldError(input, "Enter a transaction or refund reference.");
            return;
        }
        setFieldError(input);
        if (status) {
            status.hidden = false;
            status.textContent = "Refund Tracking Unavailable: Official treasury refund service is not connected.";
        }
    });
}

async function initPaymentsPage() {
    await bootPlatform();
    bindTabs();
    bindForms();
}

initPaymentsPage();
