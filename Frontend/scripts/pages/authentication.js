/**
 * HARI MAGA | RIGHT PATH
 * Authentication & Account Security UI Controller
 * Registration flow: details -> email link verification -> optional mobile verification.
 * Real email delivery and verification require the configured backend endpoints below.
 */
import { bootPlatform } from "../core/app.js";
import { pageMode } from "../../js/integration/page-environment.mjs";
import { mountRecovery } from "../../js/integration/account-actions.mjs";
import { isValidEmail, isValidSriLankanNic, isValidSriLankanPhone, setFieldError } from "../utils/validation.js";
import { showToast } from "../components/notifications.js";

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

async function connectRegistration(){
 const get=id=>document.getElementById(id),form=get("hmRegisterForm");if(!form)return;
 const pass=get("regPassword"),confirm=get("regConfirmPassword"),email=get("verifyEmailAddr"),next=get("registerDetailsNext"),send=get("sendVerificationButton");
 const acknowledgements=["consentTerms","consentPrivacy","consentProcessing"].map(get);
 let client,ready=false,busy=false,complete=false,disposed=false,step="details";
 const active=()=>!disposed&&ready&&!busy&&!complete&&!client?.getSession();
 const valid=()=>pass.value===confirm.value&&Object.values(getPasswordRules(pass.value)).every(Boolean)&&acknowledgements.every(n=>n.checked);
 function sync(){const enabled=active();for(const n of [pass,confirm,next,...acknowledgements])n.disabled=!enabled||step!=="details";email.disabled=send.disabled=!enabled||step!=="email";}
 function stepTo(n){step=n;setRegistrationStep(n);sync();}
 function clear(){pass.value=confirm.value="";email.value="";for(const n of acknowledgements)n.checked=false;}
 form.addEventListener("submit",e=>{e.preventDefault();if(!active()||!form.reportValidity()||!valid()){showStatus(get("registerStatusBox"),"Check your password and acknowledgements.","error");return;}stepTo("email");email.focus();});
 for(const b of document.querySelectorAll('[data-register-back="details"]'))b.addEventListener("click",()=>{if(active())stepTo("details");});
 get("hmEmailVerifyForm").addEventListener("submit",async e=>{
  e.preventDefault();if(!active()||step!=="email"||!valid()||!email.reportValidity())return;
  const address=email.value.trim(),secret=pass.value;busy=true;sync();pass.value=confirm.value="";
  showStatus(get("emailVerifyStatus"),"Requesting email verification…");
  try{const r=await client.register(address,secret);if(disposed)return;if(r?.verificationSent!==true||client.getSession())throw Error();complete=true;get("emailSentNotice").hidden=false;showStatus(get("emailVerifyStatus"),"Verification email requested. Verify your email, then sign in.","success");}
  catch{if(!disposed){showStatus(get("registerStatusBox"),"Registration or email delivery could not be confirmed. Check your inbox or use sign-in recovery.","error");stepTo("details");}}
  finally{busy=false;clear();sync();}
 });
 get("hmMobileOtpForm")?.addEventListener("submit",e=>e.preventDefault());
 addEventListener("pagehide",()=>{disposed=true;clear();sync();});addEventListener("pageshow",e=>{if(e.persisted)location.reload();});
 sync();
 if(pageMode(location.origin)!=="hosted"){showStatus(get("registerStatusBox"),"Use a provisioned project account for the local demonstration.");return;}
 try{client=(await import("../../js/integration/page-bootstrap.mjs")).client;const restored=await client.restoreSession();if(disposed)return;if(restored||client.getSession()){showStatus(get("registerStatusBox"),"Sign out before registering.");return;}ready=true;showStatus(get("registerStatusBox"),"Create a project account using your email.");}
 catch{if(!disposed)showStatus(get("registerStatusBox"),"Account registration unavailable.","error");}
 finally{sync();}
}
async function initAuth(){
 void bootPlatform().catch(()=>{});
 initPasswordToggles();initAuthTabs();initPasswordStrength();
 void connectRegistration();
 if(document.getElementById("hmForgotForm")){
  const aliases={forgotPasswordForm:"hmForgotForm",recoveryEmail:"forgotEmail",forgotFeedback:"forgotStatus"};
  const view={getElementById:id=>document.getElementById(aliases[id]||id)};
  document.getElementById("hmRecoveryForm")?.addEventListener("submit",e=>e.preventDefault());
  void mountRecovery({doc:view});
 }
}
void initAuth();
