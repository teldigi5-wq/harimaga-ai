/* =========================================================
   HARI MAGA
   PHYSICAL PASSPORT SERVICE PAGE

   File:
   scripts/services/physical/passport.js

   CONTENTS:

   01. Configuration
   02. Passport Service Data
   03. Document Checklist Data
   04. DOM Elements
   05. Utility Functions
   06. Service Details Modal
   07. Document Checklist
   08. Local Storage
   09. Checklist Progress
   10. FAQ Accordion
   11. Smooth Scrolling
   12. Back to Top
   13. Modal Accessibility
   14. Component Integration
   15. Initialization
========================================================= */

"use strict";


/* =========================================================
   01. CONFIGURATION
========================================================= */

const PassportApp = {

    storagePrefix: "hariMagaPassportChecklist",

    scrollThreshold: 350,

    animationDuration: 300,

    defaultService: "first-time",

    currentService: null,

    previousFocusedElement: null,

    isModalOpen: false

};


/* =========================================================
   02. PASSPORT SERVICE DATA
========================================================= */

const passportServices = {

    "first-time": {

        title: "First-Time Passport Application",

        icon: "fa-solid fa-user-plus",

        description:
            "This service category is intended for individuals " +
            "applying for a Sri Lankan passport for the first time. " +
            "Applicants should prepare identity-related documents " +
            "and complete the applicable application procedure.",

        points: [

            "Confirm that you are selecting the correct first-time application category.",

            "Prepare identity and birth-related supporting documents.",

            "Check the current application form and completion instructions.",

            "Verify whether an appointment is required.",

            "Confirm the applicable service fee and payment procedure.",

            "Visit the appropriate passport service office with the required documents."

        ],

        documents: [

            "National Identity Card, where applicable.",

            "Birth Certificate or relevant birth registration evidence.",

            "Completed applicable passport application form.",

            "Passport photographs or photographic arrangements, if required.",

            "Additional supporting documents, if requested."

        ],

        notice:
            "The exact documents, eligibility requirements and " +
            "application procedure must be confirmed according " +
            "to the current instructions for first-time applicants."

    },


    "renewal": {

        title: "Passport Renewal",

        icon: "fa-solid fa-arrows-rotate",

        description:
            "This category provides preparation guidance for " +
            "individuals who need to renew or replace an existing " +
            "passport according to the applicable procedure.",

        points: [

            "Keep your existing passport available for inspection.",

            "Check the validity and personal details recorded in your passport.",

            "Prepare the identity and supporting documents requested for renewal.",

            "Confirm the applicable application form and submission process.",

            "Verify current fees and processing options.",

            "Follow the office instructions regarding the existing passport."

        ],

        documents: [

            "Existing passport.",

            "National Identity Card, where applicable.",

            "Birth Certificate or supporting identity evidence, if required.",

            "Completed applicable application form.",

            "Passport photographs or photographic arrangements, if required.",

            "Additional supporting documents, where applicable."

        ],

        notice:
            "Renewal requirements may depend on the passport's " +
            "condition, validity, personal information and " +
            "the circumstances of the applicant."

    },


    "lost": {

        title: "Lost Passport Replacement",

        icon: "fa-solid fa-magnifying-glass",

        description:
            "This service category is for applicants whose " +
            "existing passport has been lost. Lost passport cases " +
            "may involve additional reporting, verification and " +
            "supporting documentation.",

        points: [

            "Follow the applicable passport loss-reporting instructions.",

            "Obtain any relevant loss report or supporting documentation requested.",

            "Prepare your identity documents.",

            "Provide available information about the lost passport.",

            "Confirm the applicable replacement application procedure.",

            "Check whether additional verification or charges apply."

        ],

        documents: [

            "National Identity Card, where applicable.",

            "Birth Certificate or supporting identity evidence.",

            "Relevant passport loss report or documentation, as required.",

            "Available details or copies of the lost passport, if available.",

            "Completed applicable replacement application form.",

            "Additional supporting documents requested by the responsible office."

        ],

        notice:
            "A lost passport case is not necessarily handled " +
            "like an ordinary renewal. Confirm the reporting " +
            "requirements and replacement procedure before visiting."

    },


    "damaged": {

        title: "Damaged Passport Replacement",

        icon: "fa-solid fa-file-circle-exclamation",

        description:
            "This service category provides guidance for " +
            "individuals whose existing passport is damaged. " +
            "The condition of the document may affect the " +
            "replacement procedure.",

        points: [

            "Retain the damaged passport.",

            "Avoid further unnecessary damage to the document.",

            "Prepare your identity and supporting documents.",

            "Seek guidance about the applicable replacement category.",

            "Confirm whether additional assessment is necessary.",

            "Verify the applicable service fees and submission procedure."

        ],

        documents: [

            "Damaged existing passport.",

            "National Identity Card, where applicable.",

            "Birth Certificate or supporting identity evidence, if required.",

            "Completed applicable replacement application form.",

            "Supporting evidence requested for the specific damage case.",

            "Additional documents, where applicable."

        ],

        notice:
            "The replacement process may depend on the extent " +
            "and nature of the passport damage. Keep the original " +
            "damaged document for assessment."

    },


    "minor": {

        title: "Passport for Minors / Children",

        icon: "fa-solid fa-children",

        description:
            "This service category provides preparation guidance " +
            "for parents or legal guardians applying for a passport " +
            "on behalf of a minor or child.",

        points: [

            "Identify the applicable minor passport application category.",

            "Prepare the child's identity and birth-related documents.",

            "Review the parent or guardian documentation requirements.",

            "Confirm applicable consent requirements.",

            "Check whether the child and parents or guardians must attend.",

            "Verify the current application procedure before visiting."

        ],

        documents: [

            "Child's Birth Certificate.",

            "Parent or guardian National Identity Card, where applicable.",

            "Parent or guardian supporting documents, where requested.",

            "Completed applicable minor passport application form.",

            "Consent or authorization documents, where applicable.",

            "Existing passport, if relevant.",

            "Additional supporting documents requested for the case."

        ],

        notice:
            "Minor applications may involve additional consent, " +
            "parental responsibility and attendance requirements. " +
            "Confirm the applicable arrangements before travelling."

    },


    "changes": {

        title: "Passport Information Changes",

        icon: "fa-solid fa-pen-to-square",

        description:
            "This service category is intended for individuals " +
            "who need to update or correct personal information " +
            "or other details associated with their passport.",

        points: [

            "Identify the exact information that needs to be changed.",

            "Prepare documentary evidence supporting the requested change.",

            "Keep your existing passport available.",

            "Confirm whether the change requires a new passport application.",

            "Check the applicable application and verification procedure.",

            "Verify the relevant service fees and processing arrangements."

        ],

        documents: [

            "Existing passport.",

            "National Identity Card, where applicable.",

            "Birth Certificate, where relevant.",

            "Supporting legal or official documents proving the requested change.",

            "Completed applicable application form.",

            "Additional documents depending on the requested amendment."

        ],

        notice:
            "The supporting documents depend on the type of " +
            "information change. Do not assume that every " +
            "amendment follows the same procedure."

    }

};


/* =========================================================
   03. DOCUMENT CHECKLIST DATA
========================================================= */

/*
   IMPORTANT:

   These items are preparation reminders.

   They are not a declaration that every document is
   mandatory for every applicant.

   Update this data after verifying current requirements.
*/

const passportDocuments = {

    "first-time": {

        title: "First-Time Passport Application",

        description:
            "Prepare the identity and supporting documents " +
            "relevant to a first-time application.",

        documents: [

            {
                id: "national-id",
                title: "National Identity Card",
                description:
                    "Prepare your NIC or applicable identity " +
                    "documentation according to current instructions.",
                tag: "IDENTITY"
            },

            {
                id: "birth-certificate",
                title: "Birth Certificate",
                description:
                    "Prepare the relevant birth certificate " +
                    "or supporting birth registration evidence.",
                tag: "IDENTITY"
            },

            {
                id: "application-form",
                title: "Completed Application Form",
                description:
                    "Obtain and complete the applicable passport " +
                    "application form.",
                tag: "APPLICATION"
            },

            {
                id: "photograph",
                title: "Passport Photograph",
                description:
                    "Check whether photographs are required " +
                    "or captured through the applicable procedure.",
                tag: "PHOTOGRAPH"
            },

            {
                id: "supporting-documents",
                title: "Additional Supporting Documents",
                description:
                    "Prepare any additional evidence requested " +
                    "for your individual circumstances.",
                tag: "IF APPLICABLE"
            }

        ]

    },


    "renewal": {

        title: "Passport Renewal",

        description:
            "Prepare your existing passport and relevant " +
            "supporting identity documents.",

        documents: [

            {
                id: "existing-passport",
                title: "Existing Passport",
                description:
                    "Keep your current or expired passport " +
                    "available for inspection.",
                tag: "IMPORTANT"
            },

            {
                id: "national-id",
                title: "National Identity Card",
                description:
                    "Prepare the applicable identity document.",
                tag: "IDENTITY"
            },

            {
                id: "birth-certificate",
                title: "Birth Certificate",
                description:
                    "Prepare supporting birth documentation " +
                    "if requested.",
                tag: "IF REQUIRED"
            },

            {
                id: "application-form",
                title: "Completed Application Form",
                description:
                    "Prepare the form applicable to the renewal " +
                    "or replacement procedure.",
                tag: "APPLICATION"
            },

            {
                id: "photograph",
                title: "Passport Photograph",
                description:
                    "Check the current photograph submission " +
                    "or capture arrangements.",
                tag: "IF REQUIRED"
            },

            {
                id: "additional-documents",
                title: "Additional Supporting Documents",
                description:
                    "Prepare any additional documents required " +
                    "for your circumstances.",
                tag: "IF APPLICABLE"
            }

        ]

    },


    "lost": {

        title: "Lost Passport Replacement",

        description:
            "Organize identity documents and the relevant " +
            "lost passport reporting information.",

        documents: [

            {
                id: "national-id",
                title: "National Identity Card",
                description:
                    "Prepare the applicable identity document.",
                tag: "IDENTITY"
            },

            {
                id: "birth-certificate",
                title: "Birth Certificate",
                description:
                    "Prepare supporting birth documentation " +
                    "if required.",
                tag: "IDENTITY"
            },

            {
                id: "loss-report",
                title: "Passport Loss Report",
                description:
                    "Prepare the relevant loss report or " +
                    "supporting documentation according to " +
                    "the applicable procedure.",
                tag: "IMPORTANT"
            },

            {
                id: "passport-details",
                title: "Available Lost Passport Information",
                description:
                    "Keep any available passport number, " +
                    "copy or related reference information.",
                tag: "IF AVAILABLE"
            },

            {
                id: "application-form",
                title: "Replacement Application Form",
                description:
                    "Prepare the form applicable to lost " +
                    "passport replacement.",
                tag: "APPLICATION"
            },

            {
                id: "additional-documents",
                title: "Additional Supporting Documents",
                description:
                    "Prepare any additional evidence requested " +
                    "for the loss case.",
                tag: "IF APPLICABLE"
            }

        ]

    },


    "damaged": {

        title: "Damaged Passport Replacement",

        description:
            "Prepare the damaged passport and supporting " +
            "identity documents.",

        documents: [

            {
                id: "damaged-passport",
                title: "Damaged Existing Passport",
                description:
                    "Keep the damaged passport available " +
                    "for assessment.",
                tag: "IMPORTANT"
            },

            {
                id: "national-id",
                title: "National Identity Card",
                description:
                    "Prepare the applicable identity document.",
                tag: "IDENTITY"
            },

            {
                id: "birth-certificate",
                title: "Birth Certificate",
                description:
                    "Prepare supporting birth documentation " +
                    "if required.",
                tag: "IF REQUIRED"
            },

            {
                id: "application-form",
                title: "Replacement Application Form",
                description:
                    "Complete the form applicable to the " +
                    "damaged passport case.",
                tag: "APPLICATION"
            },

            {
                id: "damage-evidence",
                title: "Additional Damage-Related Evidence",
                description:
                    "Prepare any additional evidence requested " +
                    "by the responsible office.",
                tag: "IF APPLICABLE"
            }

        ]

    },


    "minor": {

        title: "Passport for Minors / Children",

        description:
            "Prepare the child's documents and applicable " +
            "parent or guardian supporting documents.",

        documents: [

            {
                id: "child-birth-certificate",
                title: "Child's Birth Certificate",
                description:
                    "Prepare the child's relevant birth certificate.",
                tag: "IDENTITY"
            },

            {
                id: "parent-national-id",
                title: "Parent or Guardian Identity Documents",
                description:
                    "Prepare applicable parent or guardian " +
                    "identity documentation.",
                tag: "GUARDIAN"
            },

            {
                id: "minor-application-form",
                title: "Minor Application Form",
                description:
                    "Prepare the form applicable to a child's " +
                    "passport application.",
                tag: "APPLICATION"
            },

            {
                id: "parent-consent",
                title: "Parent or Guardian Consent",
                description:
                    "Check and prepare any required consent " +
                    "or authorization documentation.",
                tag: "IF REQUIRED"
            },

            {
                id: "existing-child-passport",
                title: "Existing Child Passport",
                description:
                    "Prepare the existing passport if the child " +
                    "already holds one.",
                tag: "IF APPLICABLE"
            },

            {
                id: "minor-supporting",
                title: "Additional Supporting Documents",
                description:
                    "Prepare any documents requested for the " +
                    "child's individual circumstances.",
                tag: "IF APPLICABLE"
            }

        ]

    },


    "changes": {

        title: "Passport Information Changes",

        description:
            "Prepare your existing passport and documents " +
            "supporting the requested information change.",

        documents: [

            {
                id: "existing-passport",
                title: "Existing Passport",
                description:
                    "Keep the current passport available.",
                tag: "IMPORTANT"
            },

            {
                id: "national-id",
                title: "National Identity Card",
                description:
                    "Prepare the applicable identity document.",
                tag: "IDENTITY"
            },

            {
                id: "birth-certificate",
                title: "Birth Certificate",
                description:
                    "Prepare birth documentation if relevant " +
                    "to the requested change.",
                tag: "IF REQUIRED"
            },

            {
                id: "legal-evidence",
                title: "Supporting Legal Documents",
                description:
                    "Prepare documentary evidence supporting " +
                    "the requested correction or change.",
                tag: "IMPORTANT"
            },

            {
                id: "application-form",
                title: "Applicable Application Form",
                description:
                    "Prepare the form required for the specific " +
                    "information change.",
                tag: "APPLICATION"
            },

            {
                id: "additional-documents",
                title: "Additional Supporting Documents",
                description:
                    "Prepare any additional evidence requested " +
                    "for your case.",
                tag: "IF APPLICABLE"
            }

        ]

    }

};


/* =========================================================
   04. DOM ELEMENTS
========================================================= */

const PassportDOM = {

    root: null,

    serviceGrid: null,

    modal: null,

    modalDialog: null,

    modalTitle: null,

    modalDescription: null,

    modalIcon: null,

    modalPoints: null,

    modalDocuments: null,

    modalNotice: null,

    modalChecklistButton: null,

    documentServiceSelect: null,

    documentListTitle: null,

    documentListDescription: null,

    documentChecklist: null,

    completedCount: null,

    totalCount: null,

    progressFill: null,

    progressPercent: null,

    completionMessage: null,

    resetChecklistButton: null,

    faqList: null,

    backToTop: null

};


/* =========================================================
   05. UTILITY FUNCTIONS
========================================================= */

function getPassportElement(selector) {

    if (!PassportDOM.root) {

        return null;

    }

    return PassportDOM.root.querySelector(selector);

}


function getPassportStorageKey(serviceId) {

    return `${PassportApp.storagePrefix}_${serviceId}`;

}


function escapeHTML(value) {

    const element = document.createElement("div");

    element.textContent = String(value);

    return element.innerHTML;

}


function isValidService(serviceId) {

    return Object.prototype.hasOwnProperty.call(
        passportServices,
        serviceId
    );

}


function getCurrentDocumentService() {

    return PassportDOM.documentServiceSelect
        ? PassportDOM.documentServiceSelect.value
        : PassportApp.defaultService;

}


function safeLocalStorageGet(key) {

    try {

        return localStorage.getItem(key);

    } catch (error) {

        console.warn(
            "Passport localStorage read failed:",
            error
        );

        return null;

    }

}


function safeLocalStorageSet(key, value) {

    try {

        localStorage.setItem(key, value);

        return true;

    } catch (error) {

        console.warn(
            "Passport localStorage save failed:",
            error
        );

        return false;

    }

}


function safeLocalStorageRemove(key) {

    try {

        localStorage.removeItem(key);

        return true;

    } catch (error) {

        console.warn(
            "Passport localStorage removal failed:",
            error
        );

        return false;

    }

}


/* =========================================================
   06. SERVICE DETAILS MODAL
========================================================= */

function initializeServiceCards() {

    if (!PassportDOM.serviceGrid) {

        return;

    }

    PassportDOM.serviceGrid.addEventListener(
        "click",
        function (event) {

            const button = event.target.closest(
                "[data-service]"
            );

            if (!button) {

                return;

            }

            const serviceId = button.dataset.service;

            openServiceModal(serviceId, button);

        }
    );

}


function openServiceModal(serviceId, triggerElement = null) {

    if (!isValidService(serviceId)) {

        console.warn(
            "Invalid passport service:",
            serviceId
        );

        return;

    }

    const service = passportServices[serviceId];

    if (!PassportDOM.modal) {

        return;

    }

    PassportApp.currentService = serviceId;

    PassportApp.previousFocusedElement =
        triggerElement || document.activeElement;


    /* Modal Title */

    if (PassportDOM.modalTitle) {

        PassportDOM.modalTitle.textContent = service.title;

    }


    /* Modal Description */

    if (PassportDOM.modalDescription) {

        PassportDOM.modalDescription.textContent =
            service.description;

    }


    /* Modal Icon */

    if (PassportDOM.modalIcon) {

        PassportDOM.modalIcon.innerHTML = `
            <i class="${escapeHTML(service.icon)}"
               aria-hidden="true"></i>
        `;

    }


    /* Service Information */

    if (PassportDOM.modalPoints) {

        PassportDOM.modalPoints.innerHTML =
            service.points.map(function (point) {

                return `
                    <li>${escapeHTML(point)}</li>
                `;

            }).join("");

    }


    /* Service Documents */

    if (PassportDOM.modalDocuments) {

        PassportDOM.modalDocuments.innerHTML =
            service.documents.map(function (document) {

                return `
                    <li>${escapeHTML(document)}</li>
                `;

            }).join("");

    }


    /* Important Notice */

    if (PassportDOM.modalNotice) {

        PassportDOM.modalNotice.textContent =
            service.notice;

    }


    /* Open Modal */

    PassportDOM.modal.classList.add("active");

    PassportDOM.modal.setAttribute(
        "aria-hidden",
        "false"
    );

    document.body.style.overflow = "hidden";

    PassportApp.isModalOpen = true;


    /* Focus Management */

    requestAnimationFrame(function () {

        const closeButton = getPassportElement(
            ".passport-modal-close"
        );

        if (closeButton) {

            closeButton.focus();

        } else if (PassportDOM.modalDialog) {

            PassportDOM.modalDialog.focus();

        }

    });

}


function closeServiceModal() {

    if (!PassportDOM.modal) {

        return;

    }

    if (!PassportApp.isModalOpen) {

        return;

    }

    PassportDOM.modal.classList.remove("active");

    PassportDOM.modal.setAttribute(
        "aria-hidden",
        "true"
    );

    document.body.style.overflow = "";

    PassportApp.isModalOpen = false;


    /* Restore Previous Focus */

    if (
        PassportApp.previousFocusedElement &&
        typeof PassportApp.previousFocusedElement.focus === "function"
    ) {

        PassportApp.previousFocusedElement.focus();

    }

    PassportApp.previousFocusedElement = null;

}


function initializeModalEvents() {

    if (!PassportDOM.modal) {

        return;

    }


    /* Close Buttons */

    PassportDOM.modal.addEventListener(
        "click",
        function (event) {

            const closeButton = event.target.closest(
                "[data-modal-close]"
            );

            if (closeButton) {

                closeServiceModal();

            }

        }
    );


    /* ESC and Focus Trap */

    document.addEventListener(
        "keydown",
        function (event) {

            if (!PassportApp.isModalOpen) {

                return;

            }


            if (event.key === "Escape") {

                closeServiceModal();

                return;

            }


            if (event.key === "Tab") {

                trapModalFocus(event);

            }

        }
    );


    /* View Checklist */

    if (PassportDOM.modalChecklistButton) {

        PassportDOM.modalChecklistButton.addEventListener(
            "click",
            function () {

                const serviceId = PassportApp.currentService;

                closeServiceModal();

                if (
                    isValidService(serviceId) &&
                    PassportDOM.documentServiceSelect
                ) {

                    PassportDOM.documentServiceSelect.value =
                        serviceId;

                    renderDocumentChecklist(serviceId);

                    scrollToSection("required-documents");

                }

            }
        );

    }

}


function trapModalFocus(event) {

    if (!PassportDOM.modalDialog) {

        return;

    }

    const focusableElements =
        PassportDOM.modalDialog.querySelectorAll(
            'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );

    const focusable = Array.from(focusableElements);

    if (!focusable.length) {

        event.preventDefault();

        PassportDOM.modalDialog.focus();

        return;

    }

    const firstElement = focusable[0];

    const lastElement = focusable[focusable.length - 1];


    if (
        event.shiftKey &&
        document.activeElement === firstElement
    ) {

        event.preventDefault();

        lastElement.focus();

    } else if (
        !event.shiftKey &&
        document.activeElement === lastElement
    ) {

        event.preventDefault();

        firstElement.focus();

    }

}


/* =========================================================
   07. DOCUMENT CHECKLIST
========================================================= */

function initializeDocumentChecklist() {

    if (!PassportDOM.documentServiceSelect) {

        return;

    }


    PassportDOM.documentServiceSelect.addEventListener(
        "change",
        function () {

            const selectedService = this.value;

            if (!isValidService(selectedService)) {

                return;

            }

            renderDocumentChecklist(selectedService);

        }
    );


    if (PassportDOM.resetChecklistButton) {

        PassportDOM.resetChecklistButton.addEventListener(
            "click",
            resetDocumentChecklist
        );

    }


    renderDocumentChecklist(
        PassportDOM.documentServiceSelect.value ||
        PassportApp.defaultService
    );

}


function renderDocumentChecklist(serviceId) {

    if (!PassportDOM.documentChecklist) {

        return;

    }

    const service = passportDocuments[serviceId];

    if (!service) {

        console.warn(
            "Document checklist not found:",
            serviceId
        );

        PassportDOM.documentChecklist.innerHTML = `
            <div class="document-empty-state">
                <p>Document information is currently unavailable.</p>
            </div>
        `;

        return;

    }


    PassportApp.currentService = serviceId;


    /* Update Heading */

    if (PassportDOM.documentListTitle) {

        PassportDOM.documentListTitle.textContent =
            service.title;

    }


    /* Update Description */

    if (PassportDOM.documentListDescription) {

        PassportDOM.documentListDescription.textContent =
            service.description;

    }


    /* Load Saved Checklist */

    const savedItems = getSavedChecklist(serviceId);


    /* Generate Checklist */

    PassportDOM.documentChecklist.innerHTML =
        service.documents.map(function (document) {

            const isChecked = Boolean(
                savedItems[document.id]
            );

            const checkedAttribute = isChecked
                ? "checked"
                : "";

            const checkedClass = isChecked
                ? "is-checked"
                : "";

            const documentId = escapeHTML(document.id);

            return `

                <div class="document-check-item ${checkedClass}">

                    <input
                        type="checkbox"
                        class="document-checkbox"
                        id="passport-document-${documentId}"
                        data-document-id="${documentId}"
                        ${checkedAttribute}
                    >

                    <label
                        class="document-check-label"
                        for="passport-document-${documentId}"
                    >

                        <strong>
                            ${escapeHTML(document.title)}
                        </strong>

                        <span>
                            ${escapeHTML(document.description)}
                        </span>

                    </label>

                    <span class="document-item-tag">
                        ${escapeHTML(document.tag)}
                    </span>

                </div>

            `;

        }).join("");


    /* Attach Checklist Events */

    PassportDOM.documentChecklist.addEventListener(
        "change",
        handleDocumentCheckboxChange
    );


    updateChecklistProgress(serviceId);

}


function handleDocumentCheckboxChange(event) {

    const checkbox = event.target.closest(
        ".document-checkbox"
    );

    if (!checkbox) {

        return;

    }

    const serviceId = getCurrentDocumentService();

    const documentId = checkbox.dataset.documentId;

    const item = checkbox.closest(
        ".document-check-item"
    );

    if (!item) {

        return;

    }


    /* Update Visual State */

    item.classList.toggle(
        "is-checked",
        checkbox.checked
    );


    /* Save Checklist */

    const savedItems = getSavedChecklist(serviceId);

    savedItems[documentId] = checkbox.checked;

    saveChecklist(serviceId, savedItems);


    /* Update Progress */

    updateChecklistProgress(serviceId);

}


function getSavedChecklist(serviceId) {

    const storageKey = getPassportStorageKey(serviceId);

    const storedData = safeLocalStorageGet(storageKey);

    if (!storedData) {

        return {};

    }

    try {

        const parsedData = JSON.parse(storedData);

        if (
            parsedData &&
            typeof parsedData === "object" &&
            !Array.isArray(parsedData)
        ) {

            return parsedData;

        }

    } catch (error) {

        console.warn(
            "Invalid saved checklist data:",
            error
        );

    }

    return {};

}


function saveChecklist(serviceId, checklist) {

    const storageKey = getPassportStorageKey(serviceId);

    safeLocalStorageSet(
        storageKey,
        JSON.stringify(checklist)
    );

}


/* =========================================================
   08. LOCAL STORAGE
========================================================= */

function resetDocumentChecklist() {

    const serviceId = getCurrentDocumentService();

    if (!passportDocuments[serviceId]) {

        return;

    }


    const confirmed = window.confirm(
        "Are you sure you want to reset the document checklist " +
        "for this passport service?"
    );

    if (!confirmed) {

        return;

    }


    /* Remove Saved Data */

    safeLocalStorageRemove(
        getPassportStorageKey(serviceId)
    );


    /* Re-render Checklist */

    renderDocumentChecklist(serviceId);


    /* Announce Reset */

    announceChecklistStatus(
        "Document checklist has been reset."
    );

}


/* =========================================================
   09. CHECKLIST PROGRESS
========================================================= */

function updateChecklistProgress(serviceId) {

    if (!passportDocuments[serviceId]) {

        return;

    }

    const documents =
        passportDocuments[serviceId].documents;

    const savedItems = getSavedChecklist(serviceId);


    const total = documents.length;

    let completed = 0;


    documents.forEach(function (document) {

        if (savedItems[document.id] === true) {

            completed++;

        }

    });


    const percentage = total > 0
        ? Math.round((completed / total) * 100)
        : 0;


    /* Completed Count */

    if (PassportDOM.completedCount) {

        PassportDOM.completedCount.textContent =
            completed;

    }


    /* Total Count */

    if (PassportDOM.totalCount) {

        PassportDOM.totalCount.textContent =
            total;

    }


    /* Progress Percentage */

    if (PassportDOM.progressPercent) {

        PassportDOM.progressPercent.textContent =
            `${percentage}%`;

    }


    /* Progress Bar */

    if (PassportDOM.progressFill) {

        PassportDOM.progressFill.style.width =
            `${percentage}%`;

        PassportDOM.progressFill.setAttribute(
            "role",
            "progressbar"
        );

        PassportDOM.progressFill.setAttribute(
            "aria-valuenow",
            percentage
        );

        PassportDOM.progressFill.setAttribute(
            "aria-valuemin",
            "0"
        );

        PassportDOM.progressFill.setAttribute(
            "aria-valuemax",
            "100"
        );

    }


    /* Completion Message */

    if (PassportDOM.completionMessage) {

        const isComplete =
            total > 0 && completed === total;

        PassportDOM.completionMessage.hidden =
            !isComplete;

    }


    /* Accessibility Announcement */

    if (total > 0 && completed === total) {

        announceChecklistStatus(
            "All listed document preparation items have been marked as ready."
        );

    }

}


function announceChecklistStatus(message) {

    let announcement = getPassportElement(
        "#passport-live-announcement"
    );

    if (!announcement) {

        announcement = document.createElement("div");

        announcement.id = "passport-live-announcement";

        announcement.setAttribute(
            "role",
            "status"
        );

        announcement.setAttribute(
            "aria-live",
            "polite"
        );

        announcement.setAttribute(
            "aria-atomic",
            "true"
        );

        announcement.style.position = "absolute";

        announcement.style.width = "1px";

        announcement.style.height = "1px";

        announcement.style.padding = "0";

        announcement.style.margin = "-1px";

        announcement.style.overflow = "hidden";

        announcement.style.clip = "rect(0, 0, 0, 0)";

        announcement.style.whiteSpace = "nowrap";

        announcement.style.border = "0";

        PassportDOM.root.appendChild(announcement);

    }

    announcement.textContent = message;

}


/* =========================================================
   10. FAQ ACCORDION
========================================================= */

function initializeFAQ() {

    if (!PassportDOM.faqList) {

        return;

    }

    PassportDOM.faqList.addEventListener(
        "click",
        function (event) {

            const button = event.target.closest(
                ".faq-question"
            );

            if (!button) {

                return;

            }

            toggleFAQ(button);

        }
    );

}


function toggleFAQ(button) {

    const currentItem = button.closest(".faq-item");

    if (!currentItem) {

        return;

    }

    const isCurrentlyOpen =
        button.getAttribute("aria-expanded") === "true";


    /* Close All FAQ Items */

    const allFAQItems =
        PassportDOM.faqList.querySelectorAll(".faq-item");

    allFAQItems.forEach(function (item) {

        const question = item.querySelector(
            ".faq-question"
        );

        const answer = item.querySelector(
            ".faq-answer"
        );

        item.classList.remove("active");

        if (question) {

            question.setAttribute(
                "aria-expanded",
                "false"
            );

        }

        if (answer) {

            answer.hidden = true;

        }

    });


    /* Open Selected Item */

    if (!isCurrentlyOpen) {

        const answer = currentItem.querySelector(
            ".faq-answer"
        );

        currentItem.classList.add("active");

        button.setAttribute(
            "aria-expanded",
            "true"
        );

        if (answer) {

            answer.hidden = false;

        }

    }

}


/* =========================================================
   11. SMOOTH SCROLLING
========================================================= */

function initializeSmoothScrolling() {

    if (!PassportDOM.root) {

        return;

    }

    PassportDOM.root.addEventListener(
        "click",
        function (event) {

            const link = event.target.closest(
                'a[href^="#"]'
            );

            if (!link) {

                return;

            }

            const href = link.getAttribute("href");

            if (
                !href ||
                href === "#"
            ) {

                return;

            }

            const target = document.getElementById(
                href.substring(1)
            );

            if (!target) {

                return;

            }

            event.preventDefault();

            scrollToElement(target);

        }
    );

}


function scrollToSection(sectionId) {

    const section = document.getElementById(sectionId);

    if (!section) {

        return;

    }

    scrollToElement(section);

}


function scrollToElement(element) {

    if (!element) {

        return;

    }

    const reducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
    ).matches;

    element.scrollIntoView({

        behavior: reducedMotion ? "auto" : "smooth",

        block: "start"

    });

}


/* =========================================================
   12. BACK TO TOP
========================================================= */

function initializeBackToTop() {

    if (!PassportDOM.backToTop) {

        return;

    }


    /* Scroll Event */

    window.addEventListener(
        "scroll",
        handleBackToTopVisibility,
        { passive: true }
    );


    /* Button Click */

    PassportDOM.backToTop.addEventListener(
        "click",
        function () {

            window.scrollTo({

                top: 0,

                behavior: window.matchMedia(
                    "(prefers-reduced-motion: reduce)"
                ).matches
                    ? "auto"
                    : "smooth"

            });

        }
    );


    handleBackToTopVisibility();

}


function handleBackToTopVisibility() {

    if (!PassportDOM.backToTop) {

        return;

    }

    const shouldShow =
        window.scrollY > PassportApp.scrollThreshold;

    PassportDOM.backToTop.classList.toggle(
        "visible",
        shouldShow
    );

    PassportDOM.backToTop.setAttribute(
        "aria-hidden",
        String(!shouldShow)
    );

    PassportDOM.backToTop.tabIndex =
        shouldShow ? 0 : -1;

}


/* =========================================================
   13. OPTIONAL SECTION NAVIGATION
========================================================= */

/*
   This functionality updates the active state of navigation
   links if the existing website or this page contains
   elements using data-passport-nav.

   It does not create a new navigation system.
*/

function initializeSectionNavigation() {

    const navigationLinks = document.querySelectorAll(
        "[data-passport-nav]"
    );

    if (!navigationLinks.length) {

        return;

    }

    const sections = [];

    navigationLinks.forEach(function (link) {

        const sectionId = link.dataset.passportNav;

        const section = document.getElementById(sectionId);

        if (section) {

            sections.push({

                section: section,

                link: link

            });

        }

    });


    if (!sections.length) {

        return;

    }


    const observer = new IntersectionObserver(
        function (entries) {

            entries.forEach(function (entry) {

                if (!entry.isIntersecting) {

                    return;

                }

                sections.forEach(function (item) {

                    const isActive =
                        item.section === entry.target;

                    item.link.classList.toggle(
                        "active",
                        isActive
                    );

                    if (isActive) {

                        item.link.setAttribute(
                            "aria-current",
                            "location"
                        );

                    } else {

                        item.link.removeAttribute(
                            "aria-current"
                        );

                    }

                });

            });

        },
        {

            root: null,

            rootMargin: "-20% 0px -65% 0px",

            threshold: 0

        }
    );


    sections.forEach(function (item) {

        observer.observe(item.section);

    });

}


/* =========================================================
   14. SHARED COMPONENT INTEGRATION
========================================================= */

/*
   Hari Maga already has shared header/footer components.

   This function intentionally does not recreate them.

   If the existing component loader is already loaded,
   the existing global component system remains responsible
   for rendering the header and footer.

   If the page uses header-container/footer-container,
   the existing component loader should be included in HTML
   before passport.js.
*/

function initializeSharedComponents() {

    const headerContainer = document.getElementById(
        "header-container"
    );

    const footerContainer = document.getElementById(
        "footer-container"
    );


    if (
        headerContainer &&
        headerContainer.children.length === 0
    ) {

        console.info(
            "Hari Maga shared header container is waiting " +
            "for the existing component loader."
        );

    }


    if (
        footerContainer &&
        footerContainer.children.length === 0
    ) {

        console.info(
            "Hari Maga shared footer container is waiting " +
            "for the existing component loader."
        );

    }

}


/* =========================================================
   15. DOM ELEMENT INITIALIZATION
========================================================= */

function cachePassportElements() {

    PassportDOM.root = document.getElementById(
        "passport-page"
    );

    if (!PassportDOM.root) {

        console.error(
            "Passport page root element was not found."
        );

        return false;

    }


    PassportDOM.serviceGrid =
        getPassportElement("#passport-service-grid");


    PassportDOM.modal =
        getPassportElement("#passport-service-modal");


    PassportDOM.modalDialog =
        getPassportElement(".passport-modal-dialog");


    PassportDOM.modalTitle =
        getPassportElement("#modal-service-title");


    PassportDOM.modalDescription =
        getPassportElement("#modal-service-description");


    PassportDOM.modalIcon =
        getPassportElement("#modal-service-icon");


    PassportDOM.modalPoints =
        getPassportElement("#modal-service-points");


    PassportDOM.modalDocuments =
        getPassportElement("#modal-service-documents");


    PassportDOM.modalNotice =
        getPassportElement("#modal-service-notice");


    PassportDOM.modalChecklistButton =
        getPassportElement("#modal-checklist-btn");


    PassportDOM.documentServiceSelect =
        getPassportElement("#document-service-select");


    PassportDOM.documentListTitle =
        getPassportElement("#document-list-title");


    PassportDOM.documentListDescription =
        getPassportElement("#document-list-description");


    PassportDOM.documentChecklist =
        getPassportElement("#document-checklist");


    PassportDOM.completedCount =
        getPassportElement("#document-completed-count");


    PassportDOM.totalCount =
        getPassportElement("#document-total-count");


    PassportDOM.progressFill =
        getPassportElement("#document-progress-fill");


    PassportDOM.progressPercent =
        getPassportElement("#document-progress-percent");


    PassportDOM.completionMessage =
        getPassportElement("#document-completion-message");


    PassportDOM.resetChecklistButton =
        getPassportElement("#reset-document-checklist");


    PassportDOM.faqList =
        getPassportElement("#passport-faq-list");


    PassportDOM.backToTop =
        getPassportElement("#passport-back-to-top");


    return true;

}


/* =========================================================
   16. APPLICATION INITIALIZATION
========================================================= */

function initializePassportPage() {

    if (!cachePassportElements()) {

        return;

    }


    console.info(
        "Hari Maga Physical Passport Service: Initializing..."
    );


    /* Shared Components */

    initializeSharedComponents();


    /* Service Cards */

    initializeServiceCards();


    /* Modal */

    initializeModalEvents();


    /* Document Checklist */

    initializeDocumentChecklist();


    /* FAQ */

    initializeFAQ();


    /* Smooth Scrolling */

    initializeSmoothScrolling();


    /* Back to Top */

    initializeBackToTop();


    /* Optional Section Navigation */

    initializeSectionNavigation();


    console.info(
        "Hari Maga Physical Passport Service: Initialized successfully."
    );

}


/* =========================================================
   17. DOM READY
========================================================= */

if (document.readyState === "loading") {

    document.addEventListener(
        "DOMContentLoaded",
        initializePassportPage,
        { once: true }
    );

} else {

    initializePassportPage();

}


/* =========================================================
   END OF PASSPORT.JS
========================================================= */