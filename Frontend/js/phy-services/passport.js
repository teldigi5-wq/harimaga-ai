(() => {
  "use strict";

  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];

  // TOAST NOTIFICATION

  const toast = (message) => {
    const el = $("#toast");

    if (!el) return;

    el.textContent = message;
    el.classList.add("show");

    clearTimeout(toast.timer);

    toast.timer = setTimeout(() => {
      el.classList.remove("show");
    }, 2800);
  };


  // APPLICATION TYPE GUIDANCE

  const guidance = {

    new: [
      "First-time application",
      "Prepare the completed Form K-35A and supporting originals/copies. You must attend in person for the required identity and biometric process. Check the current document list before travelling."
    ],

    renew: [
      "Renewal / replacement",
      "Bring your current or expired passport and a photocopy of its bio-data page, together with the core documents and photo studio acknowledgement. Confirm any additional requirements for your particular case."
    ],

    lost: [
      "Lost passport",
      "A lost passport requires additional steps, such as reporting the loss to the Police and submitting the relevant declaration/supporting documents. Fines may apply depending on the circumstances. Confirm the Department's current lost-passport procedure before visiting."
    ],

    damaged: [
      "Damaged passport",
      "Bring the damaged passport if it is available, its bio-data page copy if possible, and the core supporting documents. The Department may need to assess the damage and request further evidence."
    ]

  };


  $$(".type-card").forEach(card => {

    card.addEventListener("click", () => {

      $$(".type-card").forEach(c => {
        c.classList.remove("selected");
      });

      card.classList.add("selected");

      const [title, body] = guidance[card.dataset.type];

      $("#typeGuidance").innerHTML = `
        <b>${title}</b>
        <p>${body}</p>
      `;

      const category = $("#passportForm [name=category]");

      if (category) {

        category.value = ({
          new: "New passport",
          renew: "Renewal / replacement",
          lost: "Lost passport",
          damaged: "Damaged passport"
        })[card.dataset.type];

      }

    });

  });


  // DOCUMENT CHECKLIST PROGRESS

  const docChecks = $$(".doc-check");

  function updateDocProgress() {

    const count = docChecks.filter(c => c.checked).length;

    $("#docProgress").style.width =
      `${count / docChecks.length * 100}%`;

    $("#docProgressText").textContent =
      `${count} / ${docChecks.length} ready`;

  }

  docChecks.forEach(c => {
    c.addEventListener("change", updateDocProgress);
  });

  updateDocProgress();


  // APPLICATION FORM LIVE PREVIEW

  const form = $("#passportForm");

  const map = {

    fullName: "#pName",
    nic: "#pNic",
    dob: "#pDob",
    address: "#pAddress",
    phone: "#pPhone",
    category: "#pCategory",
    service: "#pService",
    office: "#pOffice"

  };


  function updatePreview() {

    const data = new FormData(form);

    Object.entries(map).forEach(([name, selector]) => {

      const target = $(selector);

      if (!target) return;

      let value = (data.get(name) || "").toString().trim();

      if (name === "dob" && value) {

        value = new Date(`${value}T00:00:00`)
          .toLocaleDateString();

      }

      target.textContent =
        value || (name === "fullName" ? "Not entered yet" : "—");

    });

  }


  form.addEventListener("input", updatePreview);

  form.addEventListener("change", updatePreview);

  form.addEventListener("reset", () => {

    setTimeout(updatePreview, 0);

  });


  form.addEventListener("submit", e => {

    e.preventDefault();

    if (!form.reportValidity()) {

      $("#formFeedback").textContent =
        "Please complete the required fields marked with *.";

      return;

    }

    $("#formFeedback").textContent =
      "Preview updated. This information has not been submitted to any government system.";

    updatePreview();

    toast("Your private preview has been updated.");

  });


  // PRINT APPLICATION PREVIEW

  $("#printPreviewBtn").addEventListener("click", () => {

    window.print();

  });


  // COMPLETED SAMPLE MODAL

  const modal = $("#sampleModal");


  const openModal = () => {

    modal.classList.add("open");

    modal.setAttribute("aria-hidden", "false");

    document.body.style.overflow = "hidden";

  };


  const closeModal = () => {

    modal.classList.remove("open");

    modal.setAttribute("aria-hidden", "true");

    document.body.style.overflow = "";

  };


  $("#showSampleBtn").addEventListener("click", openModal);

  $("#showSampleBtn2").addEventListener("click", openModal);


  $$("[data-close=true]").forEach(el => {

    el.addEventListener("click", closeModal);

  });


  document.addEventListener("keydown", e => {

    if (
      e.key === "Escape" &&
      modal.classList.contains("open")
    ) {

      closeModal();

    }

  });


  // PRINT COMPLETED SAMPLE

  $("#printSampleBtn").addEventListener("click", () => {

    modal.classList.add("print-mode");

    const style = document.createElement("style");

    style.id = "sample-print-style";

    style.textContent = `
      @media print {

        body>*:not(#sampleModal) {
          display:none!important;
        }

        #sampleModal {
          display:block!important;
          position:absolute;
          inset:0;
          padding:0;
        }

        #sampleModal .modal-backdrop,
        #sampleModal .modal-header,
        #sampleModal .sample-alert,
        #sampleModal .modal-footer {
          display:none!important;
        }

        #sampleModal .modal-card {
          box-shadow:none;
          border:0;
          max-height:none;
          overflow:visible;
          width:100%;
        }

      }
    `;

    document.head.appendChild(style);

    window.print();

    style.remove();

    modal.classList.remove("print-mode");

  });

})();

  // FILE UPLOAD AND BASIC QUALITY CHECKS

  const input = $("#applicationFile");

  const zone = $("#dropZone");


  $("#chooseFileBtn").addEventListener("click", () => {

    input.click();

  });


  input.addEventListener("change", () => {

    if (input.files[0]) {

      inspectFile(input.files[0]);

    }

  });


  // DRAG AND DROP EVENTS

  ["dragenter", "dragover"].forEach(type => {

    zone.addEventListener(type, e => {

      e.preventDefault();

      zone.classList.add("dragover");

    });

  });


  ["dragleave", "drop"].forEach(type => {

    zone.addEventListener(type, e => {

      e.preventDefault();

      zone.classList.remove("dragover");

    });

  });


  zone.addEventListener("drop", e => {

    const file = e.dataTransfer.files[0];

    if (file) {

      inspectFile(file);

    }

  });


  // REVIEW RESULT COMPONENT

  function result(kind, title, detail) {

    const icon = kind === "ok" ? "✓" : "!";

    return `
      <div class="result-row result-${kind}">

        <span class="result-icon">${icon}</span>

        <div>

          <b>${title}</b>

          <small>${detail}</small>

        </div>

      </div>
    `;

  }


  // DISPLAY REVIEW RESULTS

  function showResults(rows, status, title) {

    $("#reviewResults").innerHTML = rows.join("");

    $("#reviewStatus").textContent = status;

    $("#reviewTitle").textContent = title;

  }


  // INSPECT UPLOADED FILE

  function inspectFile(file) {

    const maxBytes = 12 * 1024 * 1024;

    const allowed = [

      "image/jpeg",
      "image/png",
      "image/webp",
      "application/pdf"

    ];


    // CHECK FILE TYPE

    if (!allowed.includes(file.type)) {

      showResults(

        [
          result(
            "warn",
            "Unsupported file type",
            "Choose a JPG, PNG, WEBP or PDF file."
          )
        ],

        "Needs attention",

        "File not accepted"

      );

      return;

    }


    // CHECK FILE SIZE

    if (file.size > maxBytes) {

      showResults(

        [
          result(
            "warn",
            "File is too large",
            "Maximum supported file size is 12 MB. Compress or resize it and try again."
          )
        ],

        "Needs attention",

        "File too large"

      );

      return;

    }


    const sizeMB = (
      file.size / (1024 * 1024)
    ).toFixed(2);


    const rows = [

      result(
        "ok",
        "File type accepted",
        `${file.type || "Document"} · ${sizeMB} MB`
      ),

      result(
        "ok",
        "File size is within limit",
        "The file is smaller than 12 MB."
      )

    ];


    // PDF FILE CHECK

    if (file.type === "application/pdf") {

      $("#filePreview").innerHTML = `

        <div class="file-placeholder">

          PDF

          <span>
            ${escapeHtml(file.name)}
            <br>
            Preview is not rendered in this demo.
          </span>

        </div>

      `;


      rows.push(

        result(
          "warn",
          "PDF content not inspected",
          "This demo checks the PDF file only. Open it and visually confirm every page is readable, complete and correctly oriented."
        )

      );

    }


    // IMAGE FILE CHECK

    else {

      const url = URL.createObjectURL(file);

      const img = new Image();


      img.onload = () => {

        $("#filePreview").innerHTML = "";

        $("#filePreview").appendChild(img);


        const pixels =
          img.naturalWidth * img.naturalHeight;


        // IMAGE DIMENSIONS

        if (
          img.naturalWidth >= 1200 &&
          img.naturalHeight >= 1600
        ) {

          rows.push(

            result(
              "ok",
              "Image dimensions look suitable",
              `${img.naturalWidth} × ${img.naturalHeight} pixels.`
            )

          );

        } else {

          rows.push(

            result(
              "warn",
              "Image may be too small",
              `${img.naturalWidth} × ${img.naturalHeight} pixels. Retake or scan at a higher resolution if text looks unclear.`
            )

          );

        }


        // IMAGE ORIENTATION

        if (
          img.naturalWidth < img.naturalHeight
        ) {

          rows.push(

            result(
              "ok",
              "Portrait orientation detected",
              "The image is taller than it is wide. Confirm the page is not tilted or cropped."
            )

          );

        } else {

          rows.push(

            result(
              "warn",
              "Landscape image detected",
              "If this is a single application page, check whether it has been rotated or captured sideways."
            )

          );

        }


        // MANUAL TEXT REVIEW

        rows.push(

          result(
            "warn",
            "Text and field review needed",
            "Zoom in and check handwriting, signatures, dates, crossed-out fields, shadows and cropped page edges manually."
          )

        );


        showResults(

          rows,

          "Basic checks complete",

          "Review your application"

        );


        URL.revokeObjectURL(url);

      };


      img.onerror = () => {

        showResults(

          [
            result(
              "warn",
              "Could not open image",
              "Try exporting or saving the scan as JPG or PNG."
            )
          ],

          "Needs attention",

          "Preview unavailable"

        );

      };


      img.src = url;

    }


    if (file.type === "application/pdf") {

      showResults(

        rows,

        "Basic checks complete",

        "Review your application"

      );

    }

  }


  // HTML ESCAPE FUNCTION

  function escapeHtml(value) {

    return value.replace(/[&<>"']/g, ch => (

      {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"

      }[ch]

    ));

  }
