/**
 * හරිMaga Citizen Portal
 * Sri Lankan Passport Services Interactive Logic
 */

function toggleQueueModal() {
  const modal = document.getElementById('queue-modal');
  if (modal) {
    modal.classList.toggle('hidden');
  }
}

function sendPrompt(question) {
  alert("හරිMaga AI Assistance: '" + question + "'\n\nOfficial guideline retrieved: All appointments can be rescheduled without penalty up to 48 hours in advance through the online portal. Birth certificates must have intact registration stamps and numbers; certified extracts are issued by your local Divisional Secretariat.");
}
