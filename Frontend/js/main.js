/**
 * හරිMaga Citizen Services Information Portal
 * Global Navigation & Shared Site Scripts
 */

document.addEventListener('DOMContentLoaded', function () {
  // 1. Language selector simulation
  const langButtons = document.querySelectorAll('.lang-selector .lang-btn');
  langButtons.forEach(btn => {
    btn.addEventListener('click', function () {
      langButtons.forEach(b => b.classList.remove('active'));
      this.classList.add('active');
    });
  });

  // 2. Floating AI Assistant Quick Trigger
  const floatingAiBtn = document.querySelector('.floating-ai-btn');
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
  const navLinks = document.querySelectorAll('.main-nav .nav-link');
  navLinks.forEach(link => {
    const dataPath = link.getAttribute('data-path');
    let isCurrent = false;
    if ((currentPath === '' || currentPath.includes('homepage')) && dataPath === 'home') {
      isCurrent = true;
    }

    if (isCurrent) {
      link.classList.add('active');
      link.setAttribute('aria-current', 'page');
    }
  });
});
