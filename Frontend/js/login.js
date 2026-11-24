/**
 * හරිMaga Citizen Portal
 * Citizen Authentication (Sign-In & Registration) Logic
 */

function switchAuthTab(mode) {
  const signInView = document.getElementById('viewSignIn');
  const registerView = document.getElementById('viewRegister');
  const tabSignInBtn = document.getElementById('tabSignInBtn');
  const tabRegisterBtn = document.getElementById('tabRegisterBtn');

  if (mode === 'signin') {
    signInView.classList.remove('hidden');
    registerView.classList.add('hidden');
    
    tabSignInBtn.className = 'py-3 px-6 rounded-lg font-label-lg text-label-lg font-semibold transition-all shadow-sm bg-primary text-on-primary';
    tabRegisterBtn.className = 'py-3 px-6 rounded-lg font-label-lg text-label-lg font-semibold transition-all text-on-surface-variant hover:text-on-surface';
  } else {
    signInView.classList.add('hidden');
    registerView.classList.remove('hidden');

    tabSignInBtn.className = 'py-3 px-6 rounded-lg font-label-lg text-label-lg font-semibold transition-all text-on-surface-variant hover:text-on-surface';
    tabRegisterBtn.className = 'py-3 px-6 rounded-lg font-label-lg text-label-lg font-semibold transition-all shadow-sm bg-primary text-on-primary';
  }
}

function setSignInMethod(method) {
  const btnNic = document.getElementById('btnMethodNic');
  const btnMobile = document.getElementById('btnMethodMobile');
  const btnEmail = document.getElementById('btnMethodEmail');
  const fieldLabel = document.getElementById('credentialFieldLabel');
  const fieldIcon = document.getElementById('credentialIcon');
  const fieldInput = document.getElementById('citizenCredentialInput');
  const fieldHelper = document.getElementById('credentialHelper');
  const passGroup = document.getElementById('passwordInputGroup');
  const submitBtn = document.getElementById('btnSignInSubmit');

  [btnNic, btnMobile, btnEmail].forEach(b => {
    b.className = 'flex-1 min-w-[140px] py-2 px-3 rounded-lg text-center font-label-lg text-label-lg transition-all flex items-center justify-center gap-1.5 bg-surface-container-low text-on-surface-variant hover:text-on-surface hover:bg-surface-container font-medium';
  });

  if (method === 'nic') {
    btnNic.className = 'flex-1 min-w-[140px] py-2 px-3 rounded-lg text-center font-label-lg text-label-lg transition-all flex items-center justify-center gap-1.5 bg-primary-container text-on-primary font-semibold shadow-xs';
    fieldLabel.innerHTML = 'National Identity Card (NIC) / ජාතික හැඳුනුම්පත් අංකය <span class="text-error font-bold">*</span>';
    fieldIcon.innerText = 'contact_emergency';
    fieldInput.type = 'text';
    fieldInput.placeholder = 'e.g. 199512345678 or 851234567V';
    fieldHelper.innerHTML = '<span class="material-symbols-outlined text-sm text-primary">info</span> Enter 9-digit with suffix V/X or modern 12-digit Smart ID.';
    passGroup.style.display = 'block';
    submitBtn.innerHTML = '<span class="material-symbols-outlined text-xl">verified_user</span><span>Sign In to හරිMaga / පිවිසෙන්න</span><span class="material-symbols-outlined text-base">arrow_forward</span>';
  } else if (method === 'mobile') {
    btnMobile.className = 'flex-1 min-w-[140px] py-2 px-3 rounded-lg text-center font-label-lg text-label-lg transition-all flex items-center justify-center gap-1.5 bg-primary-container text-on-primary font-semibold shadow-xs';
    fieldLabel.innerHTML = 'Registered Sri Lankan Mobile Number / ජංගම දුරකථන අංකය <span class="text-error font-bold">*</span>';
    fieldIcon.innerText = 'phone_android';
    fieldInput.type = 'tel';
    fieldInput.placeholder = '07X XXX XXXX (e.g. 0771234567)';
    fieldHelper.innerHTML = '<span class="material-symbols-outlined text-sm text-primary">bolt</span> We will send a secure single-use 6-digit passcode.';
    passGroup.style.display = 'none';
    submitBtn.innerHTML = '<span class="material-symbols-outlined text-xl">send_to_mobile</span><span>Request Secure OTP / කේතය ලබාගන්න</span><span class="material-symbols-outlined text-base">arrow_forward</span>';
  } else if (method === 'email') {
    btnEmail.className = 'flex-1 min-w-[140px] py-2 px-3 rounded-lg text-center font-label-lg text-label-lg transition-all flex items-center justify-center gap-1.5 bg-primary-container text-on-primary font-semibold shadow-xs';
    fieldLabel.innerHTML = 'Registered Email Address / විද්‍යුත් තැපෑල <span class="text-error font-bold">*</span>';
    fieldIcon.innerText = 'mail';
    fieldInput.type = 'email';
    fieldInput.placeholder = 'citizen@example.gov.lk or name@mail.com';
    fieldHelper.innerHTML = '<span class="material-symbols-outlined text-sm text-primary">shield</span> Official notification address registered in your profile.';
    passGroup.style.display = 'block';
    submitBtn.innerHTML = '<span class="material-symbols-outlined text-xl">login</span><span>Sign In with Email / පිවිසෙන්න</span><span class="material-symbols-outlined text-base">arrow_forward</span>';
  }
}

function togglePassVisibility() {
  const passField = document.getElementById('citizenPassword');
  const passIcon = document.getElementById('passToggleIcon');
  if (!passField || !passIcon) return;

  if (passField.type === 'password') {
    passField.type = 'text';
    passIcon.innerText = 'visibility_off';
  } else {
    passField.type = 'password';
    passIcon.innerText = 'visibility';
  }
}

function triggerAuthSim() {
  const submitBtns = document.querySelectorAll('button[type="submit"]');
  submitBtns.forEach(btn => {
    const originalText = btn.innerHTML;
    btn.innerHTML = '<span class="material-symbols-outlined text-xl animate-spin">refresh</span><span>Connecting to GovLK DRP Gateway...</span>';
    btn.disabled = true;
    setTimeout(() => {
      btn.innerHTML = '<span class="material-symbols-outlined text-xl text-emerald-300">verified</span><span>Authenticated Successfully!</span>';
      setTimeout(() => {
        btn.innerHTML = originalText;
        btn.disabled = false;
      }, 1800);
    }, 1200);
  });
}
