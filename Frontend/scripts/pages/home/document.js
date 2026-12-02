/* =========================================================
   HARI MAGA - GOVERNMENT DOCUMENT CENTRE
   Document Library Controller

   Features:
   - Document Categories
   - Category Search
   - Document Search
   - Language Filtering
   - PDF Preview
   - Download Documents
   - Share Documents
   - PDF Zoom
   - PDF Print
   - Fullscreen Preview
========================================================= */

"use strict";


/* =========================================================
   01. DOCUMENT CATEGORY DATA
========================================================= */

const documentCategories = [

    {
        id: "identity",
        name: "National Identity",
        icon: "fa-id-card",
        description: "Identity-related government documents."
    },

    {
        id: "birth",
        name: "Birth Certificates",
        icon: "fa-file-circle-check",
        description: "Birth registration and certificate documents."
    },

    {
        id: "marriage",
        name: "Marriage Certificates",
        icon: "fa-ring",
        description: "Marriage registration and certificate documents."
    },

    {
        id: "passport",
        name: "Passports",
        icon: "fa-passport",
        description: "Passport applications and related documents."
    },

    {
        id: "driving",
        name: "Driving Licences",
        icon: "fa-car",
        description: "Driving licence applications and information."
    },

    {
        id: "police",
        name: "Police Certificates",
        icon: "fa-shield-halved",
        description: "Police clearance and related documents."
    },

    {
        id: "tax",
        name: "Tax & Revenue",
        icon: "fa-file-invoice-dollar",
        description: "Tax registration and revenue-related documents."
    },

    {
        id: "vehicle",
        name: "Vehicle Registration",
        icon: "fa-car-side",
        description: "Vehicle registration and ownership documents."
    },

    {
        id: "other",
        name: "Other Government Forms",
        icon: "fa-folder-open",
        description: "Other public-sector documents and forms."
    }

];


/* =========================================================
   02. GOVERNMENT DOCUMENT DATA

   Add government PDF documents here.

   IMPORTANT:
   - Every document must have a unique ID.
   - PDF paths must be correct.
   - PDF files must exist in the specified location.
   - Only set verified: true after checking the document.
========================================================= */

const governmentDocuments = [

    {
        id: "nic-application-001",

        title: "National Identity Card Application",

        category: "identity",

        language: "en",

        issuer: "Department for Registration of Persons",

        description: "Application form for a National Identity Card.",

        pdfUrl: "assets/documents/identity/nic-application.pdf",

        size: "250 KB",

        updated: "2026-11-30",

        officialSourceUrl: "",

        verified: false

    },

    {
        id: "nic-example-002",

        title: "Example Application",

        category: "identity",

        language: "en",

        issuer: "Department for Registration of Persons",

        description: "Example National Identity Card application document.",

        pdfUrl: "assets/documents/identity/example-application.pdf",

        size: "250 KB",

        updated: "2026-11-30",

        officialSourceUrl: "",

        verified: false

    }

];


/* =========================================================
   03. LANGUAGE LABELS
========================================================= */

const languageNames = {

    si: "Sinhala",

    en: "English",

    ta: "Tamil"

};


/* =========================================================
   04. APPLICATION STATE
========================================================= */

let selectedCategory =
    documentCategories[0]?.id || null;

let selectedDocument = null;

let currentZoom = 100;

let previewLoadTimer = null;

let shareResetTimer = null;


const MIN_ZOOM = 50;

const MAX_ZOOM = 200;

const ZOOM_STEP = 10;

const PREVIEW_TIMEOUT = 15000;


/* =========================================================
   05. DOM ELEMENTS
========================================================= */

const elements = {

    /* CATEGORY ELEMENTS */

    categoryList:
        document.getElementById("documentCategoryList"),

    categorySearch:
        document.getElementById("categorySearch"),

    categoryCount:
        document.getElementById("categoryCount"),


    /* DOCUMENT ELEMENTS */

    documentSearch:
        document.getElementById("documentSearch"),

    languageFilter:
        document.getElementById("documentLanguage"),

    documentList:
        document.getElementById("documentList"),

    documentCount:
        document.getElementById("documentCount"),


    /* CATEGORY INFORMATION */

    categoryTitle:
        document.getElementById("selectedCategoryTitle"),

    categoryDescription:
        document.getElementById("selectedCategoryDescription"),


    /* PDF PREVIEW */

    pdfViewer:
        document.getElementById("pdfViewer"),

    pdfEmptyState:
        document.getElementById("pdfEmptyState"),

    previewStatus:
        document.getElementById("previewStatus"),

    previewContainer:
        document.getElementById("pdfViewerContainer"),


    /* DOCUMENT DETAILS */

    selectedDetails:
        document.getElementById("selectedDocumentDetails"),

    previewTitle:
        document.getElementById("previewDocumentTitle"),

    previewIssuer:
        document.getElementById("previewDocumentIssuer"),

    previewLanguage:
        document.getElementById("previewDocumentLanguage"),

    previewSize:
        document.getElementById("previewDocumentSize"),

    previewUpdated:
        document.getElementById("previewDocumentUpdated"),

    previewDescription:
        document.getElementById("previewDocumentDescription"),


    /* DOCUMENT ACTIONS */

    downloadButton:
        document.getElementById("documentDownload"),

    shareButton:
        document.getElementById("documentShare"),

    officialSource:
        document.getElementById("officialSourceLink"),

    verificationNote:
        document.getElementById("documentVerificationNote"),


    /* PDF CONTROLS */

    zoomIn:
        document.getElementById("pdfZoomIn"),

    zoomOut:
        document.getElementById("pdfZoomOut"),

    zoomLevel:
        document.getElementById("pdfZoomLevel"),

    print:
        document.getElementById("pdfPrint"),

    fullscreen:
        document.getElementById("pdfFullscreen")

};


/* =========================================================
   06. SAFETY HELPERS
========================================================= */

/* Escape HTML characters */

function escapeHTML(value) {

    return String(value ?? "").replace(
        /[&<>"']/g,

        character => ({

            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"

        })[character]
    );

}


/* Get category by ID */

function getCategory(categoryId) {

    return documentCategories.find(
        category => category.id === categoryId
    );

}


/* Get document by ID */

function getDocument(documentId) {

    return governmentDocuments.find(
        item => item.id === documentId
    );

}


/* Get language name */

function getLanguageName(language) {

    return languageNames[language] || "Not specified";

}


/* Format document date */

function getFormattedDate(dateValue) {

    if (!dateValue) {

        return "Not provided";

    }

    const date = new Date(`${dateValue}T00:00:00`);

    if (Number.isNaN(date.getTime())) {

        return "Not provided";

    }

    return new Intl.DateTimeFormat("en-GB", {

        day: "2-digit",

        month: "short",

        year: "numeric"

    }).format(date);

}


/* Get PDF file name */

function getFileName(url) {

    try {

        const parsedUrl = new URL(
            url,
            window.location.href
        );

        const fileName =
            parsedUrl.pathname.split("/").pop();

        return decodeURIComponent(fileName) || "document.pdf";

    } catch {

        return "document.pdf";

    }

}


/* Validate HTTP / HTTPS URL */

function isValidHttpUrl(value) {

    if (!value || typeof value !== "string") {

        return false;

    }

    try {

        const url = new URL(
            value,
            window.location.href
        );

        return (

            url.protocol === "https:" ||

            url.protocol === "http:"

        );

    } catch {

        return false;

    }

}


/* Validate PDF URL */

function isValidPdfPath(value) {

    if (
        typeof value !== "string" ||
        !value.trim()
    ) {

        return false;

    }

    try {

        const url = new URL(
            value,
            window.location.href
        );

        return (

            ["http:", "https:"].includes(url.protocol) &&

            url.pathname.toLowerCase().endsWith(".pdf")

        );

    } catch {

        return false;

    }

}


/* Generate PDF URL with zoom settings */

function getPdfUrl(documentData, zoom = 100) {

    const url = new URL(
        documentData.pdfUrl,
        window.location.href
    );

    url.hash =
        `toolbar=1&navpanes=0&zoom=${zoom}`;

    return url.href;

}


/* Clear preview timeout */

function clearPreviewTimer() {

    if (previewLoadTimer !== null) {

        clearTimeout(previewLoadTimer);

        previewLoadTimer = null;

    }

}


/* Clear share timeout */

function clearShareTimer() {

    if (shareResetTimer !== null) {

        clearTimeout(shareResetTimer);

        shareResetTimer = null;

    }

}


/* =========================================================
   07. PREVIEW STATUS
========================================================= */

function setPreviewStatus(message, state = "") {

    if (!elements.previewStatus) {

        return;

    }

    elements.previewStatus.innerHTML = `

        <i class="fa-solid fa-circle"></i>

        ${escapeHTML(message)}

    `;

    elements.previewStatus.className =
        `preview-status ${state}`.trim();

}


/* =========================================================
   08. INITIALIZE APPLICATION
========================================================= */

function initializeDocumentCentre() {

    const requiredElements = [

        elements.categoryList,

        elements.categorySearch,

        elements.categoryCount,

        elements.documentSearch,

        elements.languageFilter,

        elements.documentList,

        elements.documentCount,

        elements.categoryTitle,

        elements.categoryDescription,

        elements.pdfViewer,

        elements.pdfEmptyState,

        elements.previewContainer,

        elements.previewStatus,

        elements.selectedDetails,

        elements.downloadButton,

        elements.shareButton,

        elements.zoomIn,

        elements.zoomOut,

        elements.zoomLevel,

        elements.print,

        elements.fullscreen

    ];


    const missingElements = requiredElements.some(
        element => !element
    );


    if (missingElements) {

        console.error(
            "Document Centre: Required HTML elements are missing."
        );

        return;

    }


    /* Initial preview state */

    clearPreview();


    /* Render categories */

    renderCategories();


    /* Render documents */

    renderDocuments();


    /* Register events */

    bindEvents();


    console.info(
        "Hari Maga Document Centre initialized successfully."
    );

}


/* =========================================================
   09. RENDER CATEGORIES
========================================================= */

function renderCategories() {

    const searchValue =
        elements.categorySearch.value
            .trim()
            .toLowerCase();


    const filteredCategories =
        documentCategories.filter(category => {

            return category.name
                .toLowerCase()
                .includes(searchValue);

        });


    elements.categoryCount.textContent =
        documentCategories.length;


    if (!filteredCategories.length) {

        elements.categoryList.innerHTML = `

            <div class="document-empty-state">

                <div class="empty-icon">

                    <i class="fa-solid fa-magnifying-glass"></i>

                </div>

                <h4>No categories found</h4>

                <p>Try another category name.</p>

            </div>

        `;

        return;

    }


    elements.categoryList.innerHTML =

        filteredCategories.map(category => {

            const isActive =
                category.id === selectedCategory;


            return `

                <button

                    type="button"

                    class="document-category-button
                    ${isActive ? "active" : ""}"

                    data-category="${escapeHTML(category.id)}"

                    aria-pressed="${isActive}"

                >

                    <span class="category-icon">

                        <i class="fa-solid
                        ${escapeHTML(category.icon)}"></i>

                    </span>


                    <span class="category-name">

                        ${escapeHTML(category.name)}

                    </span>


                    <i class="fa-solid fa-chevron-right
                    category-chevron"></i>

                </button>

            `;

        }).join("");

}


/* =========================================================
   10. FILTER DOCUMENTS
========================================================= */

function getFilteredDocuments() {

    const searchValue =
        elements.documentSearch.value
            .trim()
            .toLowerCase();


    const selectedLanguage =
        elements.languageFilter.value;


    return governmentDocuments.filter(item => {


        /* Category filter */

        const matchesCategory =
            item.category === selectedCategory;


        /* Language filter */

        const matchesLanguage =

            selectedLanguage === "all" ||

            item.language === selectedLanguage;


        /* Search filter */

        const searchableText = [

            item.id,

            item.title,

            item.issuer,

            item.description

        ].join(" ").toLowerCase();


        const matchesSearch =
            searchableText.includes(searchValue);


        return (

            matchesCategory &&

            matchesLanguage &&

            matchesSearch

        );

    });

}


/* =========================================================
   11. RENDER DOCUMENTS
========================================================= */

function renderDocuments() {

    const category =
        getCategory(selectedCategory);


    if (!category) {

        return;

    }


    /* Category information */

    elements.categoryTitle.textContent =
        category.name;

    elements.categoryDescription.textContent =
        category.description;


    /* Get filtered documents */

    const documents =
        getFilteredDocuments();


    elements.documentCount.textContent =
        `${documents.length} Documents`;


    /* Empty document list */

    if (!documents.length) {

        const hasDocumentsInCategory =
            governmentDocuments.some(
                item => item.category === selectedCategory
            );


        const message = hasDocumentsInCategory

            ? "No documents match your current search or language filter."

            : "No documents have been added to this category yet.";


        elements.documentList.innerHTML = `

            <div class="document-empty-state">

                <div class="empty-icon">

                    <i class="fa-solid fa-folder-open"></i>

                </div>

                <h4>No documents available</h4>

                <p>${escapeHTML(message)}</p>

            </div>

        `;


        return;

    }


    /* Render document cards */

    elements.documentList.innerHTML =

        documents.map(item => {

            const isActive =
                selectedDocument?.id === item.id;


            return `

                <article

                    class="document-card
                    ${isActive ? "active" : ""}"

                    data-document="${escapeHTML(item.id)}"

                    tabindex="0"

                    role="button"

                    aria-pressed="${isActive}"

                >

                    <div class="document-card-icon">

                        <i class="fa-solid fa-file-pdf"></i>

                    </div>


                    <div class="document-card-content">

                        <h4>

                            ${escapeHTML(item.title)}

                        </h4>


                        <p>

                            ${escapeHTML(
                                item.issuer ||
                                "Institution not provided"
                            )}

                        </p>


                        <div class="document-card-meta">

                            <span>

                                ${escapeHTML(
                                    getLanguageName(item.language)
                                )}

                            </span>


                            <span>

                                ${escapeHTML(
                                    item.size || "Size unknown"
                                )}

                            </span>

                        </div>

                    </div>


                    <i class="fa-solid fa-chevron-right
                    document-card-arrow"></i>

                </article>

            `;

        }).join("");

}


/* =========================================================
   12. SELECT CATEGORY
========================================================= */

function selectCategory(categoryId) {

    const category =
        getCategory(categoryId);


    if (!category) {

        return;

    }


    selectedCategory = categoryId;

    selectedDocument = null;


    /* Reset PDF preview */

    clearPreview();


    /* Update category list */

    renderCategories();


    /* Update document list */

    renderDocuments();

}


/* =========================================================
   13. SELECT DOCUMENT
========================================================= */

function selectDocument(documentId) {

    const item =
        getDocument(documentId);


    if (!item) {

        return;

    }


    if (item.category !== selectedCategory) {

        return;

    }


    selectedDocument = item;


    /* Update active document card */

    renderDocuments();


    /* Display PDF preview */

    showDocumentPreview(item);

}


/* =========================================================
   14. SHOW PDF PREVIEW
========================================================= */

function showDocumentPreview(item) {

    if (!item) {

        clearPreview();

        return;

    }


    clearPreviewTimer();


    /* Validate PDF path */

    if (!isValidPdfPath(item.pdfUrl)) {

        setPreviewStatus(
            "Invalid PDF file path",
            "error"
        );

        disablePDFControls();

        return;

    }


    /* Reset zoom */

    currentZoom = 100;


    /* IMPORTANT:
       Hide Empty State.
       Show the existing iframe INSIDE the preview container.
    */

    elements.pdfEmptyState.hidden = true;

    elements.pdfViewer.hidden = false;

    elements.pdfViewer.classList.add("is-visible");


    /* =====================================================
       DOCUMENT DETAILS
    ===================================================== */

    elements.selectedDetails.hidden = false;


    elements.previewTitle.textContent =
        item.title || "Untitled Document";


    elements.previewIssuer.textContent =
        item.issuer || "Institution not provided";


    elements.previewLanguage.textContent =
        getLanguageName(item.language);


    elements.previewSize.textContent =
        item.size || "Not provided";


    elements.previewUpdated.textContent =
        getFormattedDate(item.updated);


    elements.previewDescription.textContent =
        item.description ||
        "No additional description provided.";


    /* =====================================================
       DOWNLOAD BUTTON
    ===================================================== */

    elements.downloadButton.href =
        new URL(
            item.pdfUrl,
            window.location.href
        ).href;


    elements.downloadButton.download =
        getFileName(item.pdfUrl);


    /* =====================================================
       OFFICIAL SOURCE
    ===================================================== */

    if (
        elements.officialSource &&
        isValidHttpUrl(item.officialSourceUrl)
    ) {

        elements.officialSource.href =
            item.officialSourceUrl;

        elements.officialSource.hidden = false;

    } else if (elements.officialSource) {

        elements.officialSource.hidden = true;

        elements.officialSource.removeAttribute("href");

    }


    /* =====================================================
       DOCUMENT VERIFICATION
    ===================================================== */

    if (elements.verificationNote) {

        if (item.verified === true) {

            elements.verificationNote.innerHTML = `

                <i class="fa-solid fa-circle-check"></i>

                <span>

                    Document source and details have been checked.
                    Always confirm the latest requirements with the institution.

                </span>

            `;

        } else {

            elements.verificationNote.innerHTML = `

                <i class="fa-solid fa-circle-info"></i>

                <span>

                    Document information has not been independently verified.
                    Please confirm details with the relevant institution.

                </span>

            `;

        }

    }


    /* =====================================================
       PDF STATUS
    ===================================================== */

    setPreviewStatus("Loading PDF", "loading");


    enablePDFControls();

    updateZoomDisplay();


    /* =====================================================
       PDF IFRAME EVENTS
    ===================================================== */

    elements.pdfViewer.onload = () => {

        clearPreviewTimer();


        /* Prevent outdated document events */

        if (
            !selectedDocument ||
            selectedDocument.id !== item.id
        ) {

            return;

        }


        setPreviewStatus(
            "Preview loaded",
            "ready"
        );

    };


    elements.pdfViewer.onerror = () => {

        if (
            !selectedDocument ||
            selectedDocument.id !== item.id
        ) {

            return;

        }


        setPreviewStatus(
            "Preview unavailable",
            "error"
        );

    };


    /* =====================================================
       LOAD PDF INSIDE THE PREVIEW BOX
    ===================================================== */

    elements.pdfViewer.src =
        getPdfUrl(item, currentZoom);


    /*
       NOTE:

       Browser iframe onerror does not reliably detect
       every PDF loading error.

       This timeout only changes the status message.
       It does not claim that the PDF definitely failed.
    */

    previewLoadTimer = setTimeout(() => {

        if (
            selectedDocument?.id === item.id &&
            elements.previewStatus.classList.contains("loading")
        ) {

            setPreviewStatus(
                "Preview is taking longer than expected",
                "loading"
            );

        }

        previewLoadTimer = null;

    }, PREVIEW_TIMEOUT);

}


/* =========================================================
   15. CLEAR PDF PREVIEW
========================================================= */

function clearPreview() {

    clearPreviewTimer();

    clearShareTimer();


    /* Reset selected document */

    selectedDocument = null;


    /* Reset zoom */

    currentZoom = 100;


    /* =====================================================
       STOP PREVIOUS PDF
    ===================================================== */

    elements.pdfViewer.onload = null;

    elements.pdfViewer.onerror = null;


    elements.pdfViewer.src = "about:blank";

    elements.pdfViewer.classList.remove("is-visible");

    elements.pdfViewer.hidden = true;


    /* =====================================================
       SHOW ORIGINAL EMPTY STATE

       IMPORTANT:
       Do not replace innerHTML here.
       This preserves the Hari Maga logo and original HTML.
    ===================================================== */

    elements.pdfEmptyState.hidden = false;


    /* =====================================================
       HIDE DOCUMENT DETAILS
    ===================================================== */

    elements.selectedDetails.hidden = true;


    /* =====================================================
       RESET DOWNLOAD BUTTON
    ===================================================== */

    elements.downloadButton.removeAttribute("href");

    elements.downloadButton.removeAttribute("download");


    /* =====================================================
       RESET OFFICIAL SOURCE
    ===================================================== */

    if (elements.officialSource) {

        elements.officialSource.hidden = true;

        elements.officialSource.removeAttribute("href");

    }


    /* =====================================================
       RESET SHARE BUTTON
    ===================================================== */

    elements.shareButton.innerHTML = `

        <i class="fa-solid fa-share-nodes"></i>

        Share

    `;


    /* =====================================================
       RESET STATUS
    ===================================================== */

    setPreviewStatus("Waiting", "");


    /* =====================================================
       DISABLE PDF CONTROLS
    ===================================================== */

    disablePDFControls();

}


/* =========================================================
   16. PDF CONTROL MANAGEMENT
========================================================= */

function enablePDFControls() {

    elements.zoomIn.disabled = false;

    elements.zoomOut.disabled = false;

    elements.print.disabled = false;

    elements.fullscreen.disabled = false;

}


function disablePDFControls() {

    elements.zoomIn.disabled = true;

    elements.zoomOut.disabled = true;

    elements.print.disabled = true;

    elements.fullscreen.disabled = true;


    updateZoomDisplay();

}


/* =========================================================
   17. PDF ZOOM
========================================================= */

function updateZoomDisplay() {

    elements.zoomLevel.textContent =
        `${currentZoom}%`;

}


function updateZoom() {

    if (!selectedDocument) {

        return;

    }


    currentZoom = Math.min(

        MAX_ZOOM,

        Math.max(MIN_ZOOM, currentZoom)

    );


    updateZoomDisplay();


    /*
       Native browser PDF viewer zoom:

       Changing the PDF URL fragment may reload
       the PDF inside the iframe.

       PDF.js is required for smoother custom zoom
       without reloading the PDF.
    */

    clearPreviewTimer();


    setPreviewStatus(
        "Updating zoom",
        "loading"
    );


    elements.pdfViewer.src =
        getPdfUrl(selectedDocument, currentZoom);


    previewLoadTimer = setTimeout(() => {

        if (
            selectedDocument &&
            elements.previewStatus.classList.contains("loading")
        ) {

            setPreviewStatus(
                "Preview is taking longer than expected",
                "loading"
            );

        }

        previewLoadTimer = null;

    }, PREVIEW_TIMEOUT);

}


function changeZoom(amount) {

    if (!selectedDocument) {

        return;

    }


    const newZoom = Math.min(

        MAX_ZOOM,

        Math.max(
            MIN_ZOOM,
            currentZoom + amount
        )

    );


    if (newZoom === currentZoom) {

        return;

    }


    currentZoom = newZoom;

    updateZoom();

}


/* =========================================================
   18. PRINT PDF
========================================================= */

function printDocument() {

    if (!selectedDocument) {

        return;

    }


    if (!isValidPdfPath(selectedDocument.pdfUrl)) {

        return;

    }


    const pdfUrl = new URL(

        selectedDocument.pdfUrl,

        window.location.href

    ).href;


    const printWindow = window.open(

        pdfUrl,

        "_blank"

    );


    if (!printWindow) {

        alert(
            "Please allow pop-ups to open the PDF for printing."
        );

    }

}


/* =========================================================
   19. FULLSCREEN PDF
========================================================= */

async function toggleFullscreen() {

    if (!selectedDocument) {

        return;

    }


    const container =
        elements.previewContainer;


    try {

        if (!document.fullscreenElement) {

            await container.requestFullscreen();

        } else {

            await document.exitFullscreen();

        }

    } catch (error) {

        console.error(
            "Fullscreen error:",
            error
        );

    }

}


/* =========================================================
   20. SHARE DOCUMENT
========================================================= */

async function shareDocument() {

    if (!selectedDocument) {

        return;

    }


    const item = selectedDocument;


    const shareUrl = new URL(

        item.pdfUrl,

        window.location.href

    ).href;


    const shareData = {

        title: item.title,

        text: `Government document: ${item.title}`,

        url: shareUrl

    };


    /* Native Share API */

    if (navigator.share) {

        try {

            await navigator.share(shareData);

            return;

        } catch (error) {

            if (error.name === "AbortError") {

                return;

            }

            console.warn(
                "Native sharing unavailable:",
                error
            );

        }

    }


    /* Clipboard fallback */

    try {

        if (!navigator.clipboard) {

            throw new Error(
                "Clipboard API unavailable."
            );

        }


        await navigator.clipboard.writeText(shareUrl);


        elements.shareButton.innerHTML = `

            <i class="fa-solid fa-check"></i>

            Link copied

        `;


        clearShareTimer();


        shareResetTimer = setTimeout(() => {

            elements.shareButton.innerHTML = `

                <i class="fa-solid fa-share-nodes"></i>

                Share

            `;

            shareResetTimer = null;

        }, 2000);


    } catch (error) {

        console.error(
            "Clipboard error:",
            error
        );


        alert(
            "Sharing is unavailable. Please copy the PDF address manually."
        );

    }

}


/* =========================================================
   21. DOCUMENT SEARCH AND FILTER
========================================================= */

function handleDocumentFiltering() {

    const visibleDocuments =
        getFilteredDocuments();


    /* Check selected document */

    if (selectedDocument) {

        const stillVisible =
            visibleDocuments.some(
                item => item.id === selectedDocument.id
            );


        if (!stillVisible) {

            clearPreview();

        }

    }


    /* Update document list */

    renderDocuments();

}


/* =========================================================
   22. EVENT LISTENERS
========================================================= */

function bindEvents() {


    /* =====================================================
       CATEGORY SEARCH
    ===================================================== */

    elements.categorySearch.addEventListener(
        "input",
        renderCategories
    );


    /* =====================================================
       DOCUMENT SEARCH
    ===================================================== */

    elements.documentSearch.addEventListener(
        "input",
        handleDocumentFiltering
    );


    /* =====================================================
       LANGUAGE FILTER
    ===================================================== */

    elements.languageFilter.addEventListener(
        "change",
        handleDocumentFiltering
    );


    /* =====================================================
       CATEGORY SELECTION
    ===================================================== */

    elements.categoryList.addEventListener(
        "click",

        event => {

            const button = event.target.closest(
                "[data-category]"
            );


            if (!button) {

                return;

            }


            selectCategory(
                button.dataset.category
            );

        }

    );


    /* =====================================================
       DOCUMENT SELECTION
    ===================================================== */

    elements.documentList.addEventListener(
        "click",

        event => {

            const card = event.target.closest(
                "[data-document]"
            );


            if (!card) {

                return;

            }


            selectDocument(
                card.dataset.document
            );

        }

    );


    /* =====================================================
       DOCUMENT KEYBOARD ACCESSIBILITY
    ===================================================== */

    elements.documentList.addEventListener(
        "keydown",

        event => {

            if (

                event.key !== "Enter" &&

                event.key !== " "

            ) {

                return;

            }


            const card = event.target.closest(
                "[data-document]"
            );


            if (!card) {

                return;

            }


            event.preventDefault();


            selectDocument(
                card.dataset.document
            );

        }

    );


    /* =====================================================
       ZOOM IN
    ===================================================== */

    elements.zoomIn.addEventListener(
        "click",

        () => {

            changeZoom(ZOOM_STEP);

        }

    );


    /* =====================================================
       ZOOM OUT
    ===================================================== */

    elements.zoomOut.addEventListener(
        "click",

        () => {

            changeZoom(-ZOOM_STEP);

        }

    );


    /* =====================================================
       PRINT
    ===================================================== */

    elements.print.addEventListener(
        "click",
        printDocument
    );


    /* =====================================================
       FULLSCREEN
    ===================================================== */

    elements.fullscreen.addEventListener(
        "click",
        toggleFullscreen
    );


    /* =====================================================
       SHARE
    ===================================================== */

    elements.shareButton.addEventListener(
        "click",
        shareDocument
    );

}


/* =========================================================
   23. START APPLICATION
========================================================= */

if (document.readyState === "loading") {

    document.addEventListener(

        "DOMContentLoaded",

        initializeDocumentCentre,

        { once: true }

    );

} else {

    initializeDocumentCentre();

}