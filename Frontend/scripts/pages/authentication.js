/**
 * HARI MAGA | RIGHT PATH
 * Authentication & Account Security UI Controller (Frontend Validation Only — No Simulated Auth)
 * File: scripts/pages/authentication.js
 */

import { bootPlatform } from "../core/app.js";
import { isValidEmail, isValidSriLankanNic, isValidSriLankanPhone, setFieldError } from "../utils/validation.js";
import { showToast } from "../components/notifications.js";

function initPasswordToggles() {
    document.querySelectorAll("[data-toggle-password]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const input = document.getElementById(btn.dataset.togglePassword);
            if (!input) return;
            const show = input.type === "password";
            input.type = show ? "text" : "password";
            const icon = btn.querySelector("i");
            if (icon) {
                icon.className = show ? "fa-regular fa-eye-slash" : "fa-regular fa-eye";
            }
        });
    });
}

function initAuthTabs() {
    const tabButtons = document.querySelectorAll("[data-auth-tab]");
    if (tabButtons.length === 0) return;

    tabButtons.forEach((btn) => {
        btn.addEventListener("click", () => {
            const target = btn.dataset.authTab;
            tabButtons.forEach((b) => {
                const active = b === btn;
                b.classList.toggle("is-active", active);
                b.setAttribute("aria-selected", String(active));
            });
            document.querySelectorAll('[id^="authTab-"]').forEach((panel) => {
                panel.hidden = panel.id !== `authTab-${target}`;
            });
        });
    });
}

function initPasswordStrength() {
    const input = document.getElementById("regPassword");
    const label = document.getElementById("pwStrengthLabel");
    const fill = document.getElementById("pwStrengthFill");
    if (!input || !label || !fill) return;

    const rules = [
        { el: document.getElementById("pwRuleLength"), test: (v) => v.length >= 8 },
        { el: document.getElementById("pwRuleUpper"), test: (v) => /[A-Z]/.test(v) },
        { el: document.getElementById("pwRuleNumber"), test: (v) => /\d/.test(v) },
        { el: document.getElementById("pwRuleSymbol"), test: (v) => /[^A-Za-z0-9]/.test(v) }
    ];

    input.addEventListener("input", () => {
        const val = input.value;
        let score = 0;

        rules.forEach(({ el, test }) => {
            const met = test(val);
            if (met) score += 1;
            if (el) {
                el.classList.toggle("is-met", met);
                const icon = el.querySelector("i");
                if (icon) {
                    icon.className = met ? "fa-solid fa-circle-check" : "fa-regular fa-circle";
                }
            }
        });

        fill.className = "pw-strength-fill";
        if (!val) {
            label.textContent = "Not entered";
        } else if (score <= 1) {
            label.textContent = "Weak";
            fill.classList.add("is-weak");
        } else if (score === 2) {
            label.textContent = "Fair";
            fill.classList.add("is-fair");
        } else if (score === 3) {
            label.textContent = "Good";
            fill.classList.add("is-good");
        } else {
            label.textContent = "Strong";
            fill.classList.add("is-strong");
        }
    });
}

function showUnavailableMessage(el, title, detail) {
    if (!el) return;
    el.hidden = false;
    el.innerHTML = "";
    const strong = document.createElement("strong");
    strong.textContent = title;
    const p = document.createElement("p");
    p.textContent = detail;
    el.appendChild(strong);
    el.appendChild(p);
}

function initSignInForm() {
    const form = document.getElementById("hmSignInForm");
    if (!form) return;

    form.addEventListener("submit", (e) => {
        e.preventDefault();
        const identifier = document.getElementById("authEmailOrNic");
        const password = document.getElementById("authPassword");
        const mfa = document.getElementById("authMfaCode");
        let ok = true;

        const idVal = identifier.value.trim();
        if (!isValidEmail(idVal) && !isValidSriLankanNic(idVal)) {
            setFieldError(identifier, "Enter a valid email address or Sri Lankan NIC.");
            ok = false;
        } else {
            setFieldError(identifier);
        }

        if (password.value.length < 8) {
            setFieldError(password, "Password must be at least 8 characters.");
            ok = false;
        } else {
            setFieldError(password);
        }

        if (mfa && mfa.value.trim() && !/^\d{6}$/.test(mfa.value.trim())) {
            setFieldError(mfa, "MFA code must be 6 digits.");
            ok = false;
        } else if (mfa) {
            setFieldError(mfa);
        }

        if (!ok) return;

        showUnavailableMessage(
            document.getElementById("signInStatusBox"),
            "Inputs validated locally — Authentication Service Required",
            "No backend identity provider is connected in this frontend-only build. Actual login and session issuance cannot occur."
        );
        showToast("Authentication service is not connected.", "warning");
    });
}

function initRegisterForm() {
    const form = document.getElementById("hmRegisterForm");
    if (form) {
        form.addEventListener("submit", (e) => {
            e.preventDefault();
            const fullName = document.getElementById("regFullName");
            const nic = document.getElementById("regNic");
            const phone = document.getElementById("regPhone");
            const email = document.getElementById("regEmail");
            const password = document.getElementById("regPassword");
            let ok = true;

            if (!fullName.value.trim()) {
                setFieldError(fullName, "Enter your legal full name.");
                ok = false;
            } else {
                setFieldError(fullName);
            }

            if (!isValidSriLankanNic(nic.value)) {
                setFieldError(nic, "Enter a valid 9-digit (V/X) or 12-digit NIC.");
                ok = false;
            } else {
                setFieldError(nic);
            }

            if (!isValidSriLankanPhone(phone.value)) {
                setFieldError(phone, "Enter a valid Sri Lankan mobile number.");
                ok = false;
            } else {
                setFieldError(phone);
            }

            if (!isValidEmail(email.value)) {
                setFieldError(email, "Enter a valid email address.");
                ok = false;
            } else {
                setFieldError(email);
            }

            if (password.value.length < 8) {
                setFieldError(password, "Choose at least 8 characters.");
                ok = false;
            } else {
                setFieldError(password);
            }

            if (!ok) return;

            showUnavailableMessage(
                document.getElementById("registerStatusBox"),
                "Registration inputs validated — Identity Service Required",
                "Account creation, email verification, and NIC validation require connection to an authorized citizen identity backend."
            );
            showToast("Registration backend is not connected.", "warning");
        });
    }

    document.getElementById("hmEmailVerifyForm")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const email = document.getElementById("verifyEmailAddr");
        const code = document.getElementById("verifyEmailCode");
        let ok = true;
        if (!isValidEmail(email.value)) {
            setFieldError(email, "Enter a valid email address.");
            ok = false;
        } else setFieldError(email);

        if (!/^\d{6}$/.test(code.value.trim())) {
            setFieldError(code, "Enter a 6-digit numeric verification code.");
            ok = false;
        } else setFieldError(code);

        if (!ok) return;
        showUnavailableMessage(
            document.getElementById("emailVerifyStatus"),
            "Email Verification Unavailable",
            "Verification token checking requires an active email verification backend."
        );
    });

    document.getElementById("hmMobileOtpForm")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const phone = document.getElementById("otpMobileNumber");
        const code = document.getElementById("otpCodeInput");
        let ok = true;
        if (!isValidSriLankanPhone(phone.value)) {
            setFieldError(phone, "Enter a valid Sri Lankan mobile number.");
            ok = false;
        } else setFieldError(phone);

        if (!/^\d{6}$/.test(code.value.trim())) {
            setFieldError(code, "Enter a 6-digit numeric OTP.");
            ok = false;
        } else setFieldError(code);

        if (!ok) return;
        showUnavailableMessage(
            document.getElementById("mobileOtpStatus"),
            "SMS OTP Verification Unavailable",
            "One-time passcode verification requires connection to an authorized SMS gateway."
        );
    });
}

function initForgotAndRecoveryForms() {
    document.getElementById("hmForgotForm")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const email = document.getElementById("forgotEmail");
        if (!isValidEmail(email.value)) {
            setFieldError(email, "Enter a valid email address.");
            return;
        }
        setFieldError(email);
        showUnavailableMessage(
            document.getElementById("forgotStatus"),
            "Password Reset Service Not Connected",
            "No password reset email was dispatched. Connect an authorized identity service to enable recovery links."
        );
    });

    document.getElementById("hmRecoveryForm")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const nic = document.getElementById("recNic");
        const code = document.getElementById("recCode");
        let ok = true;
        if (!isValidSriLankanNic(nic.value)) {
            setFieldError(nic, "Enter a valid NIC number.");
            ok = false;
        } else setFieldError(nic);

        if (code.value.trim().length < 6) {
            setFieldError(code, "Enter your recovery code.");
            ok = false;
        } else setFieldError(code);

        if (!ok) return;
        showUnavailableMessage(
            document.getElementById("recoveryStatus"),
            "Account Recovery Unavailable",
            "Recovery verification requires backend identity validation."
        );
    });
}

async function initAuth() {
    await bootPlatform();
    initPasswordToggles();
    initAuthTabs();
    initPasswordStrength();
    initSignInForm();
    initRegisterForm();
    initForgotAndRecoveryForms();
}

initAuth();
