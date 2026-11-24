/**
 * හරිMaga Citizen Portal
 * Birth Certificate Procedures Interactive Logic
 */

document.addEventListener('DOMContentLoaded', function () {
  // Interactive Document Checklist
  const checkboxes = document.querySelectorAll('.checklist-cb');
  const counter = document.getElementById('checklist-counter');
  const progress = document.getElementById('checklist-progress');

  function updateChecklist() {
    const total = checkboxes.length;
    const checked = Array.from(checkboxes).filter(cb => cb.checked).length;
    if (counter) counter.textContent = checked + ' / ' + total + ' Ready';
    if (progress) progress.style.width = Math.round((checked / total) * 100) + '%';
  }

  checkboxes.forEach(cb => cb.addEventListener('change', updateChecklist));

  // Divisional Secretariat Finder
  const districtSelect = document.getElementById('district-select');
  const dsList = document.getElementById('ds-office-list');
  const dsData = {
    colombo: [
      { name: 'Colombo Divisional Secretariat', info: 'Dam Street, Colombo 12 • Mon–Fri 8:30 AM – 4:15 PM' },
      { name: 'Thimbirigasyaya Divisional Secretariat', info: 'Narahenpita, Colombo 05 • Mon–Fri 8:30 AM – 4:15 PM' }
    ],
    kandy: [
      { name: 'Kandy Four Gravets & Gangawata Korale DS', info: 'Yatinuwara Veediya, Kandy • Mon–Fri 8:30 AM – 4:15 PM' },
      { name: 'Kundasale Divisional Secretariat', info: 'Menikhinna, Kandy • Mon–Fri 8:30 AM – 4:15 PM' }
    ],
    gampaha: [
      { name: 'Gampaha Divisional Secretariat', info: 'Kachcheri Complex, Gampaha • Mon–Fri 8:30 AM – 4:15 PM' },
      { name: 'Negombo Divisional Secretariat', info: 'Main Street, Negombo • Mon–Fri 8:30 AM – 4:15 PM' }
    ]
  };

  if (districtSelect && dsList) {
    districtSelect.addEventListener('change', function () {
      const items = dsData[this.value] || dsData.colombo;
      dsList.innerHTML = items.map(item =>
        '<div class="p-3 rounded-lg bg-surface-container-low">' +
          '<p class="font-label-lg text-label-lg text-on-surface font-semibold">' + item.name + '</p>' +
          '<p class="font-body-sm text-body-sm text-on-surface-variant">' + item.info + '</p>' +
        '</div>'
      ).join('');
    });
  }
});
