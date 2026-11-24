/**
 * හරිMaga Citizen Services Information Portal
 * Global Navigation & Shared Site Scripts
 */

document.addEventListener('DOMContentLoaded', function () {
  // 1. Language selector simulation
  const langButtons = document.querySelectorAll('header .gap-space-md button, header .flex.items-center.bg-surface-container-low button');
  langButtons.forEach(btn => {
    btn.addEventListener('click', function () {
      const text = this.textContent.trim();
      if (text === 'සිංහල' || text === 'தமிழ்' || text === 'English') {
        langButtons.forEach(b => {
          b.className = 'px-2.5 py-1 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors';
        });
        this.className = 'px-2.5 py-1 rounded bg-primary text-on-primary font-medium transition-colors';
      }
    });
  });

  // 2. Floating AI Assistant Quick Trigger
  const floatingAiBtn = document.querySelector('.fixed.bottom-6.right-6 button');
  if (floatingAiBtn) {
    floatingAiBtn.addEventListener('click', function () {
      const heroQueryInput = document.getElementById('ai-user-query');
      if (heroQueryInput) {
        heroQueryInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
        heroQueryInput.focus();
      } else {
        alert('හරිMaga AI Civic Assistant:\nHow can we help you navigate Sri Lankan government services today?');
      }
    });
  }

  // 3. Highlight current active navigation link based on URL
  const currentPath = window.location.pathname.split('/').pop().toLowerCase();
  const navLinks = document.querySelectorAll('header nav a');
  navLinks.forEach(link => {
    const dataPath = link.getAttribute('data-path');
    const href = (link.getAttribute('href') || '').toLowerCase();
    
    let isCurrent = false;
    if ((currentPath === '' || currentPath.includes('homepage')) && dataPath === 'home') {
      isCurrent = true;
    }

    if (isCurrent) {
      link.className = 'py-2 transition-colors text-primary font-semibold border-b-2 border-primary';
      link.setAttribute('aria-current', 'page');
    }
  });
});
