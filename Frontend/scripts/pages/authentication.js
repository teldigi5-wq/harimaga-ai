/**
 * HARI MAGA | RIGHT PATH
 * Authentication & Account Security UI Controller
 * Registration flow: details -> email link verification -> optional mobile verification.
 * Real email delivery and verification require the configured backend endpoints below.
 */
import { bootPlatform } from "../core/app.js";
import { isValidEmail, isValidSriLankanNic, isValidSriLankanPhone, setFieldError } from "../utils/validation.js";
import { showToast } from "../components/notifications.js";

const EMAIL_REQUEST_ENDPOINT = "/api/auth/email-verification/request";
const MOBILE_REQUEST_ENDPOINT = "/api/auth/mobile-verification/request";
const COMMON_PASSWORDS = new Set([
    "password", "password1", "password123", "12345678", "123456789", "qwerty123",
    "admin123", "letmein123", "welcome123", "iloveyou", "abc12345", "11111111"
]);

function initPasswordToggles() {
    document.querySelectorAll("[data-toggle-password]").forEach((btn) => {
        btn.setAttribute("aria-pressed", "false");
        btn.addEventListener("click", () => {
            const input = document.getElementById(btn.dataset.togglePassword);
            if (!input) return;
            const show = input.type === "password";
            input.type = show ? "text" : "password";
            btn.setAttribute("aria-pressed", String(show));
            btn.setAttribute("aria-label", show ? "Hide password" : "Show password");
            const icon = btn.querySelector("i");
            if (icon) icon.className = show ? "fa-regular fa-eye-slash" : "fa-regular fa-eye";
        });
    });
}

function initAuthTabs() {
    // Kept for compatibility with any other authentication sub-pages using the shared tab pattern.
    const tabButtons = document.querySelectorAll("[data-auth-tab]");
    if (!tabButtons.length) return;
    tabButtons.forEach((btn) => btn.addEventListener("click", () => {
        const target = btn.dataset.authTab;
        tabButtons.forEach((b) => {
            const active = b === btn;
            b.classList.toggle("is-active", active);
            b.setAttribute("aria-selected", String(active));
        });
        document.querySelectorAll('[id^="authTab-"]').forEach((panel) => {
            panel.hidden = panel.id !== `authTab-${target}`;
        });
    }));
}

function setRuleState(el, met) {
    if (!el) return;
    el.classList.toggle("is-met", met);
    const icon = el.querySelector("i");
    if (icon) icon.className = met ? "fa-solid fa-circle-check" : "fa-regular fa-circle";
}

function getPasswordRules(value) {
    return {
        length: value.length >= 8,
        case: /[A-Z]/.test(value) && /[a-z]/.test(value),
        number: /\d/.test(value),
        symbol: /[^A-Za-z0-9]/.test(value),
        common: value.length > 0 && !COMMON_PASSWORDS.has(value.toLowerCase())
    };
}

function initPasswordStrength() {
    const input = document.getElementById("regPassword");
    const confirm = document.getElementById("regConfirmPassword");
    const label = document.getElementById("pwStrengthLabel");
    const fill = document.getElementById("pwStrengthFill");
    const matchStatus = document.getElementById("passwordMatchStatus");
    if (!input || !label || !fill) return;

    const ruleElements = {
        length: document.getElementById("pwRuleLength"),
        case: document.getElementById("pwRuleCase"),
        number: document.getElementById("pwRuleNumber"),
        symbol: document.getElementById("pwRuleSymbol"),
        common: document.getElementById("pwRuleCommon")
    };

    const update = () => {
        const value = input.value;
        const rules = getPasswordRules(value);
        const score = Object.values(rules).filter(Boolean).length;
        Object.entries(rules).forEach(([key, met]) => setRuleState(ruleElements[key], met));
        fill.className = "pw-strength-fill";
        if (!value) label.textContent = "Not entered";
        else if (score <= 2) { label.textContent = "Weak"; fill.classList.add("is-weak"); }
        else if (score === 3) { label.textContent = "Fair"; fill.classList.add("is-fair"); }
        else if (score === 4) { label.textContent = "Good"; fill.classList.add("is-good"); }
        else { label.textContent = "Strong"; fill.classList.add("is-strong"); }
        updatePasswordMatch();
    };

    const updatePasswordMatch = () => {
        if (!confirm || !matchStatus) return;
        if (!confirm.value) {
            matchStatus.textContent = "";
            matchStatus.className = "hm-match-status";
        } else if (input.value === confirm.value) {
            matchStatus.textContent = "Passwords match.";
            matchStatus.className = "hm-match-status is-match";
            setFieldError(confirm);
        } else {
            matchStatus.textContent = "Passwords do not match.";
            matchStatus.className = "hm-match-status is-mismatch";
        }
    };

    input.addEventListener("input", update);
    confirm?.addEventListener("input", updatePasswordMatch);
    update();
}

function showStatus(el, message, type = "info") {
    if (!el) return;
    el.hidden = false;
    el.className = `hm-inline-status is-${type}`;
    el.textContent = message;
}

function setRegistrationStep(step) {
    const steps = ["details", "email", "mobile"];
    steps.forEach((name) => {
        const panel = document.getElementById(`registerStep-${name}`);
        if (panel) panel.hidden = name !== step;
        const button = document.querySelector(`[data-register-step="${name}"]`);
        if (button) {
            button.classList.toggle("is-active", name === step);
            if (name === step) button.setAttribute("aria-current", "step");
            else button.removeAttribute("aria-current");
        }
    });
    const card = document.querySelector(".hm-registration-card");
    if (card) card.dataset.currentStep = step;
}

function showUnavailableMessage(el, title, detail) {
    if (!el) return;
    el.hidden = false;
    el.innerHTML = "";
    const strong = document.createElement("strong");
    strong.textContent = title;
    const p = document.createElement("p");
    p.textContent = detail;
    el.append(strong, p);
}

function validateRegistrationDetails() {
    const fullName = document.getElementById("regFullName");
    const nic = document.getElementById("regNic");
    const phone = document.getElementById("regPhone");
    const password = document.getElementById("regPassword");
    const confirm = document.getElementById("regConfirmPassword");
    const consentIds = ["consentTerms", "consentPrivacy", "consentProcessing"];
    let valid = true;

    const checks = [
        [fullName, fullName.value.trim().length >= 2, "Enter your full legal name."],
        [nic, isValidSriLankanNic(nic.value), "Enter a valid 12-digit NIC or 9 digits followed by V/X."],
        [phone, isValidSriLankanPhone(phone.value), "Enter a valid Sri Lankan mobile number."],
        [password, Object.values(getPasswordRules(password.value)).every(Boolean), "Password must meet every requirement and must not be commonly used."],
        [confirm, confirm.value.length > 0 && confirm.value === password.value, "Passwords do not match."]
    ];

    checks.forEach(([field, passed, message]) => {
        setFieldError(field, passed ? "" : message);
        if (!passed) valid = false;
    });

    const consentError = document.getElementById("consentError");
    const allConsented = consentIds.every((id) => document.getElementById(id)?.checked);
    if (consentError) consentError.hidden = allConsented;
    if (!allConsented) valid = false;

    if (!valid) {
        document.getElementById("registerStatusBox")?.removeAttribute("hidden");
        showStatus(document.getElementById("registerStatusBox"), "Please review the highlighted fields and accept all required acknowledgements.", "error");
    }
    return valid;
}

function initRegisterForm() {
    const form = document.getElementById("hmRegisterForm");
    if (!form) return;

    form.addEventListener("submit", (event) => {
        event.preventDefault();
        if (!validateRegistrationDetails()) return;

        const emailStepButton = document.querySelector('[data-register-step="email"]');
        if (emailStepButton) emailStepButton.disabled = false;

        // Keep only the minimum details needed for this multi-step UI in session storage.
        // Never store the password in browser storage.
        sessionStorage.setItem("hm_registration_pending", JSON.stringify({
            fullName: document.getElementById("regFullName").value.trim(),
            nic: document.getElementById("regNic").value.trim().toUpperCase(),
            mobile: document.getElementById("regPhone").value.trim()
        }));
        setRegistrationStep("email");
        const emailInput = document.getElementById("verifyEmailAddr");
        emailInput?.focus();
    });

    document.querySelectorAll('[data-register-step="mobile"]').forEach((btn) => {
        btn.addEventListener("click", () => setRegistrationStep("mobile"));
    });
    document.querySelectorAll("[data-register-back]").forEach((btn) => {
        btn.addEventListener("click", () => setRegistrationStep(btn.dataset.registerBack));
    });

    const emailForm = document.getElementById("hmEmailVerifyForm");
    emailForm?.addEventListener("submit", async (event) => {
        event.preventDefault();
        const email = document.getElementById("verifyEmailAddr");
        if (!isValidEmail(email.value)) {
            setFieldError(email, "Enter a valid email address.");
            return;
        }
        setFieldError(email);

        const button = document.getElementById("sendVerificationButton");
        button.disabled = true;
        button.innerHTML = '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> Sending...';

        try {
            const response = await fetch(EMAIL_REQUEST_ENDPOINT, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                credentials: "same-origin",
                body: JSON.stringify({
                    email: email.value.trim(),
                    returnUrl: `${window.location.origin}${window.location.pathname}?email_verified=1`
                })
            });
            if (!response.ok) throw new Error(`Verification request failed (${response.status}).`);
            showStatus(document.getElementById("emailVerifyStatus"), "Verification email requested. Please check your inbox.", "success");
            document.getElementById("emailSentNotice").hidden = false;
        } catch (error) {
            showStatus(
                document.getElementById("emailVerifyStatus"),
                "Email verification service is not connected or could not be reached. Connect the backend endpoint /api/auth/email-verification/request to send a real verification email.",
                "error"
            );
            console.warn("Email verification request unavailable:", error);
        } finally {
            button.disabled = false;
            button.innerHTML = '<i class="fa-regular fa-envelope" aria-hidden="true"></i> Verify Now';
        }
    });

    // The backend must validate the signed, one-time verification token before redirecting here.
    // This query flag is for displaying the completed state only; it is not proof of identity.
    const params = new URLSearchParams(window.location.search);
    if (params.get("email_verified") === "1") {
        document.getElementById("emailVerifiedPanel").hidden = false;
        document.getElementById("hmEmailVerifyForm").hidden = true;
        document.getElementById("emailSentNotice").hidden = true;
        setRegistrationStep("email");
        showStatus(document.getElementById("emailVerifyStatus"), "Email verification completed.", "success");
    }

    const pending = sessionStorage.getItem("hm_registration_pending");
    if (pending) {
        try {
            const details = JSON.parse(pending);
            const mobileInput = document.getElementById("otpMobileNumber");
            if (mobileInput && details.mobile) mobileInput.value = details.mobile;
        } catch { /* Ignore invalid session data. */ }
    }

    document.getElementById("hmMobileOtpForm")?.addEventListener("submit", async (event) => {
        event.preventDefault();
        const phone = document.getElementById("otpMobileNumber");
        if (!phone.value.trim()) {
            showStatus(document.getElementById("mobileOtpStatus"), "Mobile verification is optional. Enter a number only if you want to request verification.", "info");
            return;
        }
        if (!isValidSriLankanPhone(phone.value)) {
            setFieldError(phone, "Enter a valid Sri Lankan mobile number.");
            return;
        }
        setFieldError(phone);
        try {
            const response = await fetch(MOBILE_REQUEST_ENDPOINT, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                credentials: "same-origin",
                body: JSON.stringify({ mobile: phone.value.trim() })
            });
            if (!response.ok) throw new Error("Mobile verification request failed.");
            showStatus(document.getElementById("mobileOtpStatus"), "Mobile verification request submitted.", "success");
        } catch (error) {
            showStatus(document.getElementById("mobileOtpStatus"), "Mobile OTP delivery is not connected. Configure the SMS backend endpoint to enable this optional feature.", "error");
            console.warn("Mobile verification request unavailable:", error);
        }
    });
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
            setFieldError(identifier, "Enter a valid email address or Sri Lankan NIC."); ok = false;
        } else setFieldError(identifier);
        if (password.value.length < 8) {
            setFieldError(password, "Password must be at least 8 characters."); ok = false;
        } else setFieldError(password);
        if (mfa && mfa.value.trim() && !/^\d{6}$/.test(mfa.value.trim())) {
            setFieldError(mfa, "MFA code must be 6 digits."); ok = false;
        } else if (mfa) setFieldError(mfa);
        if (!ok) return;
        showUnavailableMessage(document.getElementById("signInStatusBox"),
            "Inputs validated locally — Authentication Service Required",
            "No backend identity provider is connected in this frontend-only build. Actual login and session issuance cannot occur.");
        showToast("Authentication service is not connected.", "warning");
    });
}

function initForgotAndRecoveryForms() {
    document.getElementById("hmForgotForm")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const email = document.getElementById("forgotEmail");
        if (!isValidEmail(email.value)) { setFieldError(email, "Enter a valid email address."); return; }
        setFieldError(email);
        showUnavailableMessage(document.getElementById("forgotStatus"), "Password Reset Service Not Connected",
            "No password reset email was dispatched. Connect an authorized identity service to enable recovery links.");
    });
    document.getElementById("hmRecoveryForm")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const nic = document.getElementById("recNic");
        const code = document.getElementById("recCode");
        let ok = true;
        if (!isValidSriLankanNic(nic.value)) { setFieldError(nic, "Enter a valid NIC number."); ok = false; }
        else setFieldError(nic);
        if (code.value.trim().length < 6) { setFieldError(code, "Enter your recovery code."); ok = false; }
        else setFieldError(code);
        if (!ok) return;
        showUnavailableMessage(document.getElementById("recoveryStatus"), "Account Recovery Unavailable",
            "Recovery verification requires backend identity validation.");
    });
}

async function initAuth() {
    await bootPlatform();
    document.querySelectorAll(".dash-nav a[href^='#']").forEach((link) => {
        link.addEventListener("click", () => {
            document.querySelectorAll(".dash-nav a[href^='#']").forEach((item) => item.classList.toggle("is-active", item === link));
        });
    });
    initPasswordToggles();
    initAuthTabs();
    initPasswordStrength();
    initRegisterForm();
    initSignInForm();
    initForgotAndRecoveryForms();
}
initAuth();
