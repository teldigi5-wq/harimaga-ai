/**
 * HARI MAGA | RIGHT PATH
 * Digital Citizen Profile Controller (No Hardcoded Citizen PII — Neutral Verification States)
 * File: scripts/pages/digital-profile.js
 */

import { bootPlatform } from "../core/app.js";
import { createEl, trapFocus } from "../utils/dom.js";
import { isValidEmail, isValidSriLankanPhone } from "../utils/validation.js";
import { showToast } from "../components/notifications.js";

function emptyProfileState() {
    return {
        personal: {
            fullName: "",
            nic: "",
            dob: "",
            gender: "",
            nationality: "",
            preferredLanguage: ""
        },
        contact: {
            mobile: "",
            email: "",
            address: "",
            district: "",
            dsDivision: "",
            postalCode: ""
        },
        family: [],
        career: {
            occupation: "",
            sector: "",
            employer: "",
            highestQualification: "",
            institution: ""
        }
    };
}

let state = emptyProfileState();

function makeFieldBox(label, value, statusLabel = "Not Verified") {
    return createEl("div", { className: "profile-field-box" }, [
        createEl("div", { className: "profile-field-top" }, [
            createEl("small", {}, [label]),
            createEl("span", { className: "unverified-pill" }, [statusLabel])
        ]),
        createEl("strong", {}, [value || "Not provided"])
    ]);
}

function renderProfile() {
    const personalGrid = document.getElementById("profPersonalGrid");
    if (personalGrid) {
        personalGrid.innerHTML = "";
        personalGrid.appendChild(makeFieldBox("Full Legal Name", state.personal.fullName, "Verification Unavailable"));
        personalGrid.appendChild(makeFieldBox("National Identity Card (NIC)", state.personal.nic, "Not Verified"));
        personalGrid.appendChild(makeFieldBox("Date of Birth", state.personal.dob, "Not Verified"));
        const natGender = [state.personal.nationality, state.personal.gender].filter(Boolean).join(" • ");
        personalGrid.appendChild(makeFieldBox("Nationality & Gender", natGender, "Not Verified"));
        personalGrid.appendChild(makeFieldBox("Preferred Language", state.personal.preferredLanguage, "User-Provided"));
    }

    const contactGrid = document.getElementById("profContactGrid");
    if (contactGrid) {
        contactGrid.innerHTML = "";
        contactGrid.appendChild(makeFieldBox("Mobile Number", state.contact.mobile, state.contact.mobile ? "Session Draft (Not Verified)" : "Not Verified"));
        contactGrid.appendChild(makeFieldBox("Email Address", state.contact.email, state.contact.email ? "Session Draft (Not Verified)" : "Not Verified"));
        contactGrid.appendChild(makeFieldBox("Residential Address", state.contact.address, state.contact.address ? "Session Draft" : "Not Verified"));
        const geo = [state.contact.district, state.contact.dsDivision, state.contact.postalCode].filter(Boolean).join(" • ");
        contactGrid.appendChild(makeFieldBox("District / DS Division / Postal Code", geo, geo ? "Session Draft" : "Not Verified"));
    }

    const familyList = document.getElementById("profFamilyList");
    if (familyList) {
        familyList.innerHTML = "";
        if (state.family.length === 0) {
            familyList.appendChild(
                createEl("div", { className: "empty-state" }, [
                    createEl("p", {}, ["No family members recorded. Add local session entries or connect to the civil registry."])
                ])
            );
        } else {
            state.family.forEach((member) => {
                familyList.appendChild(
                    createEl("div", { className: "profile-list-card" }, [
                        createEl("div", {}, [
                            createEl("div", { className: "flex items-center gap-2 mb-1" }, [
                                createEl("strong", {}, [member.name]),
                                createEl("span", { className: "unverified-pill" }, ["Session Draft (Not Verified)"])
                            ]),
                            createEl("small", { className: "text-muted" }, [`${member.relationship} • ${member.phone}`])
                        ]),
                        createEl("button", {
                            type: "button",
                            className: "btn btn-outline btn-sm",
                            onClick: () => {
                                state.family = state.family.filter((f) => f.id !== member.id);
                                renderProfile();
                                showToast("Family entry removed from session.", "info");
                            }
                        }, ["Remove"])
                    ])
                );
            });
        }
    }

    const careerGrid = document.getElementById("profCareerGrid");
    if (careerGrid) {
        careerGrid.innerHTML = "";
        careerGrid.appendChild(makeFieldBox("Occupation / Role", state.career.occupation, state.career.occupation ? "Session Draft" : "User-Provided"));
        careerGrid.appendChild(makeFieldBox("Employment Sector", state.career.sector, state.career.sector ? "Session Draft" : "User-Provided"));
        careerGrid.appendChild(makeFieldBox("Employer / Organization", state.career.employer, state.career.employer ? "Session Draft" : "User-Provided"));
        careerGrid.appendChild(makeFieldBox("Highest Education Qualification", state.career.highestQualification, state.career.highestQualification ? "Session Draft" : "User-Provided"));
        careerGrid.appendChild(makeFieldBox("Academic Institution", state.career.institution, state.career.institution ? "Session Draft" : "User-Provided"));
    }
}

let releaseModalTrap = null;
let lastModalTrigger = null;
let avatarObjectUrl = null;

function closeProfileModal() {
    const backdrop = document.getElementById("profModalBackdrop");
    if (!backdrop || backdrop.hidden) return;
    backdrop.hidden = true;
    releaseModalTrap?.();
    releaseModalTrap = null;
    if (lastModalTrigger instanceof HTMLElement) {
        lastModalTrigger.focus();
    }
}

function openFormModal(title, fields, onSave) {
    const backdrop = document.getElementById("profModalBackdrop");
    const modal = backdrop?.querySelector(".a11y-modal");
    const titleEl = document.getElementById("profModalTitle");
    const form = document.getElementById("profModalForm");
    if (!backdrop || !titleEl || !form) return;

    lastModalTrigger = document.activeElement;
    titleEl.textContent = title;
    form.innerHTML = "";

    fields.forEach((f) => {
        const group = createEl("div", { className: "form-group" }, [
            createEl("label", { for: `modal-${f.name}`, className: f.required ? "form-label required" : "form-label" }, [f.label]),
            createEl("input", {
                id: `modal-${f.name}`,
                name: f.name,
                type: f.type || "text",
                className: "form-input",
                value: f.value || "",
                placeholder: f.placeholder || "",
                required: f.required ? true : null
            })
        ]);
        form.appendChild(group);
    });

    form.appendChild(
        createEl("p", { className: "text-xs text-muted" }, [
            "Entries remain in browser session memory only and are not saved to permanent storage or submitted to a server."
        ])
    );

    const footer = createEl("div", { className: "flex justify-between gap-2 mt-2" }, [
        createEl("button", {
            type: "button",
            className: "btn btn-outline",
            onClick: closeProfileModal
        }, ["Cancel"]),
        createEl("button", { type: "submit", className: "btn btn-primary" }, ["Save to Session"])
    ]);
    form.appendChild(footer);

    form.onsubmit = (e) => {
        e.preventDefault();
        const data = Object.fromEntries(new FormData(form).entries());
        if (onSave(data) !== false) {
            closeProfileModal();
            renderProfile();
        }
    };

    backdrop.hidden = false;
    if (modal) {
        releaseModalTrap = trapFocus(modal);
    }
    form.querySelector("input")?.focus();
}

function bindEvents() {
    document.querySelectorAll(".dash-nav a[href^='#']").forEach((link) => {
        link.addEventListener("click", () => {
            document.querySelectorAll(".dash-nav a[href^='#']").forEach((l) => l.classList.toggle("is-active", l === link));
        });
    });

    document.getElementById("profPhotoUpload")?.addEventListener("change", (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const imgEl = document.getElementById("profAvatarImg");
        if (avatarObjectUrl) URL.revokeObjectURL(avatarObjectUrl);
        avatarObjectUrl = URL.createObjectURL(file);
        if (imgEl) imgEl.src = avatarObjectUrl;
        showToast("Profile photo updated for current browser session only.", "info");
    });

    document.getElementById("profEditContactBtn")?.addEventListener("click", () => {
        openFormModal("Edit Contact & Address (Session Draft)", [
            { name: "mobile", label: "Mobile Number", type: "tel", value: state.contact.mobile, placeholder: "+94 7X XXX XXXX", required: true },
            { name: "email", label: "Email Address", type: "email", value: state.contact.email, placeholder: "name@example.lk", required: true },
            { name: "address", label: "Residential Address", value: state.contact.address, required: true },
            { name: "district", label: "District", value: state.contact.district, required: true },
            { name: "dsDivision", label: "DS Division", value: state.contact.dsDivision, required: false },
            { name: "postalCode", label: "Postal Code", value: state.contact.postalCode, required: false }
        ], (data) => {
            if (!isValidSriLankanPhone(data.mobile)) {
                showToast("Enter a valid Sri Lankan mobile number.", "error");
                return false;
            }
            if (!isValidEmail(data.email)) {
                showToast("Enter a valid email address.", "error");
                return false;
            }
            state.contact = {
                mobile: data.mobile.trim(),
                email: data.email.trim(),
                address: data.address.trim(),
                district: data.district.trim(),
                dsDivision: data.dsDivision.trim(),
                postalCode: data.postalCode.trim()
            };
            showToast("Contact draft updated in session memory.", "success");
            return true;
        });
    });

    document.getElementById("profAddFamilyBtn")?.addEventListener("click", () => {
        openFormModal("Add Family Member (Session Draft)", [
            { name: "name", label: "Full Name", value: "", required: true },
            { name: "relationship", label: "Relationship", value: "", placeholder: "e.g. Parent, Spouse, Child", required: true },
            { name: "phone", label: "Contact Number", type: "tel", value: "", placeholder: "+94 7X XXX XXXX", required: true }
        ], (data) => {
            if (!isValidSriLankanPhone(data.phone)) {
                showToast("Enter a valid Sri Lankan phone number.", "error");
                return false;
            }
            state.family.push({
                id: `fam-${Date.now()}`,
                name: data.name.trim(),
                relationship: data.relationship.trim(),
                phone: data.phone.trim()
            });
            showToast("Family entry added to session draft.", "success");
            return true;
        });
    });

    document.getElementById("profEditCareerBtn")?.addEventListener("click", () => {
        openFormModal("Edit Employment & Education (Session Draft)", [
            { name: "occupation", label: "Occupation / Role", value: state.career.occupation, required: true },
            { name: "sector", label: "Sector", value: state.career.sector, required: false },
            { name: "employer", label: "Employer / Organization", value: state.career.employer, required: false },
            { name: "highestQualification", label: "Highest Qualification", value: state.career.highestQualification, required: false },
            { name: "institution", label: "Academic Institution", value: state.career.institution, required: false }
        ], (data) => {
            state.career = {
                occupation: data.occupation.trim(),
                sector: data.sector.trim(),
                employer: data.employer.trim(),
                highestQualification: data.highestQualification.trim(),
                institution: data.institution.trim()
            };
            showToast("Employment & education draft updated in session.", "success");
            return true;
        });
    });

    ["profConsentSwitch", "profPrivacySwitch"].forEach((id) => {
        const sw = document.getElementById(id);
        sw?.addEventListener("click", () => {
            const next = sw.getAttribute("aria-checked") !== "true";
            sw.setAttribute("aria-checked", String(next));
            showToast("UI toggle updated locally. Backend connection required to persist consent.", "info", 2400);
        });
    });

    document.getElementById("profResetBtn")?.addEventListener("click", () => {
        state = emptyProfileState();
        renderProfile();
        showToast("Session profile entries cleared.", "info");
    });

    document.getElementById("profModalClose")?.addEventListener("click", closeProfileModal);
    document.getElementById("profModalBackdrop")?.addEventListener("click", (e) => {
        if (e.target.id === "profModalBackdrop") closeProfileModal();
    });
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") closeProfileModal();
    });
}

async function initProfilePage() {
    await bootPlatform();
    bindEvents();
    renderProfile();
}

initProfilePage();
