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
    tabSignInBtn.classList.add('active');
    tabRegisterBtn.classList.remove('active');
  } else {
    signInView.classList.add('hidden');
    registerView.classList.remove('hidden');
    tabSignInBtn.classList.remove('active');
    tabRegisterBtn.classList.add('active');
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
    if (b) b.classList.remove('active');
  });

  if (method === 'nic') {
    if (btnNic) btnNic.classList.add('active');
    fieldLabel.innerHTML = 'National Identity Card (NIC) / ජාතික හැඳුනුම්පත් අංකය <span class="required-star">*</span>';
    fieldIcon.innerText = 'contact_emergency';
    fieldInput.type = 'text';
    fieldInput.placeholder = 'e.g. 199512345678 or 851234567V';
    fieldHelper.innerHTML = '<span class="material-symbols-outlined">info</span> Enter 9-digit with suffix V/X or modern 12-digit Smart ID.';
    passGroup.style.display = 'block';
    submitBtn.innerHTML = '<span class="material-symbols-outlined">verified_user</span><span>Sign In to හරිMaga / පිවිසෙන්න</span><span class="material-symbols-outlined">arrow_forward</span>';
  } else if (method === 'mobile') {
    if (btnMobile) btnMobile.classList.add('active');
    fieldLabel.innerHTML = 'Registered Sri Lankan Mobile Number / ජංගම දුරකථන අංකය <span class="required-star">*</span>';
    fieldIcon.innerText = 'phone_android';
    fieldInput.type = 'tel';
    fieldInput.placeholder = '07X XXX XXXX (e.g. 0771234567)';
    fieldHelper.innerHTML = '<span class="material-symbols-outlined">bolt</span> We will send a secure single-use 6-digit passcode.';
    passGroup.style.display = 'none';
    submitBtn.innerHTML = '<span class="material-symbols-outlined">send_to_mobile</span><span>Request Secure OTP / කේතය ලබාගන්න</span><span class="material-symbols-outlined">arrow_forward</span>';
  } else if (method === 'email') {
    if (btnEmail) btnEmail.classList.add('active');
    fieldLabel.innerHTML = 'Registered Email Address / විද්‍යුත් තැපෑල <span class="required-star">*</span>';
    fieldIcon.innerText = 'mail';
    fieldInput.type = 'email';
    fieldInput.placeholder = 'citizen@example.gov.lk or name@mail.com';
    fieldHelper.innerHTML = '<span class="material-symbols-outlined">shield</span> Official notification address registered in your profile.';
    passGroup.style.display = 'block';
    submitBtn.innerHTML = '<span class="material-symbols-outlined">login</span><span>Sign In with Email / පිවිසෙන්න</span><span class="material-symbols-outlined">arrow_forward</span>';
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
    btn.innerHTML = '<span class="material-symbols-outlined animate-spin">refresh</span><span>Connecting to GovLK DRP Gateway...</span>';
    btn.disabled = true;
    setTimeout(() => {
      btn.innerHTML = '<span class="material-symbols-outlined" style="color: var(--success);">verified</span><span>Authenticated Successfully!</span>';
      setTimeout(() => {
        btn.innerHTML = originalText;
        btn.disabled = false;
      }, 1800);
    }, 1200);
  });
}
