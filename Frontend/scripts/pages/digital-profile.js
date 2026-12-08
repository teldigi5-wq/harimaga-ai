/**
 * HARI MAGA | RIGHT PATH
 * Digital Citizen Profile Controller (No Hardcoded Citizen PII — Neutral Verification States)
 * File: scripts/pages/digital-profile.js
 */

import { bootPlatform } from "../core/app.js";
import { createEl } from "../utils/dom.js";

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
                    createEl("p", {}, ["Family records are not connected."])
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

async function initProfilePage() {
    await bootPlatform();
    renderProfile();
    const heading=document.getElementById("profOverviewHeading");
    let ended=false;
    addEventListener("pagehide",()=>{ended=true;heading.textContent="Session ended";});
    addEventListener("pageshow",e=>{if(e.persisted)location.reload();});
    try{
      const {client}=await import("../../js/integration/page-bootstrap.mjs");
      const {sameSession}=await import("../../js/integration/role-navigation.mjs");
      const session=await client.restoreSession();
      if(!ended&&session?.role==="citizen"&&sameSession(session,client.getSession())){
       heading.textContent="Verified project account";
       const grid=document.getElementById("profPersonalGrid");
       grid.prepend(makeFieldBox("Account status","Signed in","Project account only"));
      }
    }catch{if(!ended)heading.textContent="Account service unavailable";}
}
void initProfilePage();
