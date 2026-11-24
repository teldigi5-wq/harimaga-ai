/**
 * හරිMaga Citizen Services Information Portal
 * Homepage Interactive Functions
 */

function fillSearch(query) {
  const searchInput = document.getElementById('hero-service-search');
  if (searchInput) {
    searchInput.value = query;
    searchInput.focus();
  }
}

function handleSearchSubmit() {
  const searchInput = document.getElementById('hero-service-search');
  if (!searchInput || !searchInput.value.trim()) {
    alert('Please enter a service name or document keyword.');
    return;
  }
  alert('Searching official Sri Lankan services for: "' + searchInput.value.trim() + '"...');
}

function selectAiQuery(question) {
  const aiInput = document.getElementById('ai-user-query');
  if (aiInput) {
    aiInput.value = question;
    simulateAiResponse(question);
  }
}

function handleAiSubmit(e) {
  e.preventDefault();
  const aiInput = document.getElementById('ai-user-query');
  if (!aiInput || !aiInput.value.trim()) return;
  simulateAiResponse(aiInput.value.trim());
}

function simulateAiResponse(query) {
  const resBox = document.getElementById('ai-response-box');
  if (!resBox) return;

  resBox.classList.remove('hidden');
  resBox.innerHTML = '<div class="flex items-center gap-2 text-primary font-medium"><span class="material-symbols-outlined animate-spin text-base">progress_activity</span> Consulting Sri Lankan Government Gazette database...</div>';

  setTimeout(() => {
    let answer = "For <strong>" + escapeHtml(query) + "</strong>: Please ensure you bring original certified documents, National Identity Card, and designated revenue stamps. Appointments can be scheduled through your local Divisional Secretariat.";
    const qLower = query.toLowerCase();
    
    if (qLower.includes("passport")) {
      answer = "<strong>Sri Lankan Passport Guidance:</strong><br/>1. Reserve an appointment online at www.immigration.gov.lk.<br/>2. Obtain biometric photo from an authorized studio.<br/>3. Fees: LKR 5,000 (Normal - ~14 days) or LKR 20,000 (Urgent One-Day Service at Battaramulla).";
    } else if (qLower.includes("license")) {
      answer = "<strong>Driving License Renewal:</strong><br/>1. Book medical fitness exam at NTMI (call 1344 or e-channeling).<br/>2. Visit DMT Werahera or District Office with NIC and old card.<br/>3. Fee: Approx LKR 2,300 for 8-year renewal.";
    } else if (qLower.includes("birth")) {
      answer = "<strong>Certified Birth Certificate:</strong><br/>1. Complete Form B available at any Divisional Secretariat.<br/>2. Attach a LKR 100 revenue stamp per copy.<br/>3. Counter issues generally take 1-3 business days.";
    } else if (qLower.includes("nic") || qLower.includes("identity")) {
      answer = "<strong>National Identity Card (NIC):</strong><br/>1. Obtain Certificate of Citizenship/Birth Certificate extract.<br/>2. Form confirmed by Grama Niladhari.<br/>3. Submit to Department for Registration of Persons (DRP). Fee: LKR 250 - 500.";
    }

    resBox.innerHTML = answer;
  }, 700);
}

function handleTrackSubmit(e) {
  e.preventDefault();
  const input = document.getElementById('track-input');
  const resultBox = document.getElementById('track-result');
  if (!input || !input.value.trim()) return;

  resultBox.classList.remove('hidden');
  resultBox.innerHTML = '<div class="p-4 rounded-xl bg-surface-container-lowest border border-outline-variant/40 shadow-sm flex items-center justify-between"><div class="flex items-center gap-3"><span class="material-symbols-outlined text-primary text-2xl">verified</span><div><div class="font-title-md text-title-md text-on-surface font-bold">Reference: ' + escapeHtml(input.value.trim()) + '</div><div class="font-body-sm text-body-sm text-on-surface-variant">Status: <span class="text-emerald-700 font-semibold">Under Technical Review at Battaramulla Dept.</span></div></div></div><span class="px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 font-label-sm text-label-sm font-semibold">In Progress</span></div>';
}

function escapeHtml(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
