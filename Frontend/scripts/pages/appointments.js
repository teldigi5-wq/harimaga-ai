/**
 * HARI MAGA | RIGHT PATH
 * Appointment & Queue Management UI Controller
 * File: scripts/pages/appointments.js
 */

import { bootPlatform } from "../core/app.js";
import { fetchJson } from "../core/config.js";
import { createEl } from "../utils/dom.js";
import { isValidSriLankanNic, isValidSriLankanPhone, setFieldError } from "../utils/validation.js";

function bindTabs() {
    const buttons = document.querySelectorAll("[data-appt-tab]");
    buttons.forEach((btn) => {
        btn.addEventListener("click", () => {
            const target = btn.dataset.apptTab;
            buttons.forEach((b) => b.classList.toggle("is-active", b === btn));
            ["book", "manage", "ticket", "queue"].forEach((id) => {
                const panel = document.getElementById(`apptPanel-${id}`);
                if (panel) panel.hidden = id !== target;
            });
        });
    });
}

function bindForms() {
    document.getElementById("apptBookForm")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const svc = document.getElementById("apptService");
        const off = document.getElementById("apptOffice");
        const date = document.getElementById("apptDate");
        const slot = document.getElementById("apptSlot");
        const nic = document.getElementById("apptNic");
        const phone = document.getElementById("apptPhone");
        const status = document.getElementById("apptBookStatus");
        let ok = true;

        [svc, off, date, slot].forEach((el) => {
            if (!el.value) {
                setFieldError(el, "This field is required.");
                ok = false;
            } else setFieldError(el);
        });

        if (!isValidSriLankanNic(nic.value)) {
            setFieldError(nic, "Enter a valid Sri Lankan NIC.");
            ok = false;
        } else setFieldError(nic);

        if (!isValidSriLankanPhone(phone.value)) {
            setFieldError(phone, "Enter a valid Sri Lankan mobile number.");
            ok = false;
        } else setFieldError(phone);

        if (!ok) return;
        if (status) {
            status.hidden = false;
            status.textContent = "Appointment Inputs Validated — Scheduling Server Not Connected. No booking or queue number was issued.";
        }
    });

    document.getElementById("apptRescheduleForm")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const ref = document.getElementById("reschedRef");
        const date = document.getElementById("reschedDate");
        const status = document.getElementById("reschedStatus");
        let ok = true;
        if (!ref.value.trim()) { setFieldError(ref, "Reference required."); ok = false; } else setFieldError(ref);
        if (!date.value) { setFieldError(date, "New date required."); ok = false; } else setFieldError(date);
        if (!ok) return;
        if (status) {
            status.hidden = false;
            status.textContent = "Rescheduling Unavailable: Appointment server is not connected.";
        }
    });

    document.getElementById("apptCancelForm")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const ref = document.getElementById("apptCancelRef");
        const reason = document.getElementById("apptCancelReason");
        const status = document.getElementById("apptCancelStatus");
        let ok = true;
        if (!ref.value.trim()) { setFieldError(ref, "Reference required."); ok = false; } else setFieldError(ref);
        if (!reason.value.trim()) { setFieldError(reason, "Reason required."); ok = false; } else setFieldError(reason);
        if (!ok) return;
        if (status) {
            status.hidden = false;
            status.textContent = "Cancellation Unavailable: Appointment server is not connected.";
        }
    });
}

async function initAppointmentsPage() {
    await bootPlatform();

    const [servicesData, officesData] = await Promise.all([
        fetchJson("data/services.json").catch(() => ({ services: [] })),
        fetchJson("data/offices.json").catch(() => ({ offices: [] }))
    ]);

    const svcSel = document.getElementById("apptService");
    const offSel = document.getElementById("apptOffice");

    if (svcSel) {
        (servicesData.services || []).forEach((s) => {
            svcSel.appendChild(createEl("option", { value: s.id }, [s.title]));
        });
    }
    if (offSel) {
        (officesData.offices || []).forEach((o) => {
            offSel.appendChild(createEl("option", { value: o.id }, [`${o.name} (${o.district})`]));
        });
    }

    bindTabs();
    bindForms();
}

initAppointmentsPage();
