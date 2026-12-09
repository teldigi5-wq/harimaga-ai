import { bootPlatform } from "../core/app.js";
import { fetchJson, resolveRootUrl } from "../core/config.js";
import { createEl } from "../utils/dom.js";
import { validatePage } from "../../js/integration/application-tracking.mjs";
import { validateBooking } from "../../js/integration/smart-access.mjs";
import { sameSession, validSampleRequestDetails } from "../../js/integration/role-navigation.mjs";
const get=id=>document.getElementById(id);
const set=(id,value)=>{const n=get(id);if(n)n.textContent=value;};
let disposed=false,client,session,remoteWords,remoteRows=null,remoteCatalog=null,remoteState="dashSignin";
// Dashboard translations are independent of remote-request status rendering.
// Keep original state values so a language change never resets an authenticated session.
const dashboardWords = {
  "s0": [
    "Dashboard Overview",
    "පුවරුවේ සාරාංශය",
    "டாஷ்போர்டு சுருக்கம்"
  ],
  "s1": [
    "Digital Profile",
    "ඩිජිටල් පැතිකඩ",
    "டிஜிட்டல் சுயவிவரம்"
  ],
  "s2": [
    "Digital Wallet",
    "ඩිජිටල් පසුම්බිය",
    "டிஜிட்டல் பணப்பை"
  ],
  "s3": [
    "Applications",
    "අයදුම්පත්",
    "விண்ணப்பங்கள்"
  ],
  "s4": [
    "Appointments",
    "හමුවීම්",
    "சந்திப்புகள்"
  ],
  "s5": [
    "Payments",
    "ගෙවීම්",
    "கொடுப்பனவுகள்"
  ],
  "s6": [
    "Notifications",
    "දැනුම්දීම්",
    "அறிவிப்புகள்"
  ],
  "s7": [
    "Account Security",
    "ගිණුම් ආරක්ෂාව",
    "கணக்கு பாதுகாப்பு"
  ],
  "s8": [
    "Sign In",
    "පිවිසෙන්න",
    "உள்நுழைக"
  ],
  "s9": [
    "Sign Out",
    "ඉවත් වන්න",
    "வெளியேறு"
  ],
  "s10": [
    "Browse Services",
    "සේවා බලන්න",
    "சேவைகளைப் பாருங்கள்"
  ],
  "s11": [
    "Citizen Portal Dashboard",
    "පුරවැසි සේවා පුවරුව",
    "குடிமக்கள் சேவை டாஷ்போர்டு"
  ],
  "s12": [
    "Central overview of your citizen profile, security posture, applications, wallet documents, payments, and appointments.",
    "ඔබගේ පැතිකඩ, ගිණුම් ආරක්ෂාව, අයදුම්පත්, පසුම්බියේ ලේඛන, ගෙවීම් සහ හමුවීම් එකම තැනකින් බලන්න.",
    "உங்கள் சுயவிவரம், கணக்கு பாதுகாப்பு, விண்ணப்பங்கள், பணப்பை ஆவணங்கள், கொடுப்பனவுகள் மற்றும் சந்திப்புகளை ஒரே இடத்தில் பாருங்கள்."
  ],
  "s13": [
    "Find a Service",
    "සේවාවක් සොයන්න",
    "சேவையைத் தேடுங்கள்"
  ],
  "s14": [
    "Emergency Services",
    "හදිසි සේවා",
    "அவசர சேவைகள்"
  ],
  "s15": [
    "Independent student prototype",
    "ස්වාධීන ශිෂ්‍ය මූලාකෘතිය",
    "சுயாதீன மாணவர் முன்மாதிரி"
  ],
  "s16": [
    "Active Applications",
    "සක්‍රීය අයදුම්පත්",
    "செயலில் உள்ள விண்ணப்பங்கள்"
  ],
  "s17": [
    "Wallet Documents",
    "පසුම්බියේ ලේඛන",
    "பணப்பை ஆவணங்கள்"
  ],
  "s18": [
    "Upcoming Appointments",
    "ඉදිරි හමුවීම්",
    "வரவிருக்கும் சந்திப்புகள்"
  ],
  "s19": [
    "Unread Notifications",
    "නොකියවූ දැනුම්දීම්",
    "படிக்காத அறிவிப்புகள்"
  ],
  "s20": [
    "Profile Overview",
    "පැතිකඩ සාරාංශය",
    "சுயவிவரச் சுருக்கம்"
  ],
  "s21": [
    "Open Profile Screen",
    "පැතිකඩ බලන්න",
    "சுயவிவரத்தைத் திறக்கவும்"
  ],
  "s22": [
    "Sign In Screen",
    "පිවිසීමේ පිටුව",
    "உள்நுழைவுப் பக்கம்"
  ],
  "s23": [
    "Account Security Overview",
    "ගිණුම් ආරක්ෂාව පිළිබඳ සාරාංශය",
    "கணக்கு பாதுகாப்புச் சுருக்கம்"
  ],
  "s24": [
    "MFA Unavailable",
    "බහු සාධක සත්‍යාපනය නොමැත",
    "பல காரணி அங்கீகாரம் கிடைக்கவில்லை"
  ],
  "s25": [
    "Multi-Factor Authentication",
    "බහු සාධක සත්‍යාපනය",
    "பல காரணி அங்கீகாரம்"
  ],
  "s26": [
    "Not Configured",
    "සකසා නොමැත",
    "அமைக்கப்படவில்லை"
  ],
  "s27": [
    "Active Sessions & Devices",
    "සක්‍රීය සැසි සහ උපාංග",
    "செயலில் உள்ள அமர்வுகள் மற்றும் சாதனங்கள்"
  ],
  "s28": [
    "Suspicious Login Alerts",
    "සැක සහිත පිවිසීම් පිළිබඳ ඇඟවීම්",
    "சந்தேகத்திற்குரிய உள்நுழைவு எச்சரிக்கைகள்"
  ],
  "s29": [
    "Unavailable",
    "ලබාගත නොහැක",
    "கிடைக்கவில்லை"
  ],
  "s30": [
    "Manage Account Security",
    "ගිණුම් ආරක්ෂාව කළමනාකරණය",
    "கணக்கு பாதுகாப்பை நிர்வகிக்கவும்"
  ],
  "s31": [
    "Government Service Shortcuts",
    "රාජ්‍ය සේවා කෙටි මාර්ග",
    "அரசு சேவைக் குறுக்குவழிகள்"
  ],
  "s32": [
    "All Services",
    "සියලු සේවා",
    "அனைத்து சேவைகள்"
  ],
  "s33": [
    "Application Overview",
    "අයදුම්පත් සාරාංශය",
    "விண்ணப்பச் சுருக்கம்"
  ],
  "s34": [
    "Open Tracker",
    "තත්ත්වය බලන්න",
    "நிலையைக் காணவும்"
  ],
  "s35": [
    "Go to Applications",
    "අයදුම්පත් වෙත යන්න",
    "விண்ணப்பங்களுக்குச் செல்லவும்"
  ],
  "s36": [
    "Document Wallet Access",
    "ලේඛන පසුම්බිය",
    "ஆவணப் பணப்பை"
  ],
  "s37": [
    "Open Wallet",
    "පසුම්බිය විවෘත කරන්න",
    "பணப்பையைத் திறக்கவும்"
  ],
  "s38": [
    "Officially issued documents are not connected. Use the document workspace for supported project documents.",
    "නිල වශයෙන් නිකුත් කළ ලේඛන සම්බන්ධ කර නොමැත. සහාය දක්වන ව්‍යාපෘති ලේඛන සඳහා ලේඛන වැඩපිටුව භාවිත කරන්න.",
    "அதிகாரப்பூர்வமாக வழங்கப்பட்ட ஆவணங்கள் இணைக்கப்படவில்லை. ஆதரிக்கப்படும் திட்ட ஆவணங்களுக்கு ஆவணப் பணியிடத்தைப் பயன்படுத்தவும்."
  ],
  "s39": [
    "Open Digital Wallet",
    "ඩිජිටල් පසුම්බිය විවෘත කරන්න",
    "டிஜிட்டல் பணப்பையைத் திறக்கவும்"
  ],
  "s40": [
    "Payment History Access",
    "ගෙවීම් ඉතිහාසය",
    "கொடுப்பனவு வரலாறு"
  ],
  "s41": [
    "Open Payments",
    "ගෙවීම් බලන්න",
    "கொடுப்பனவுகளைக் காணவும்"
  ],
  "s42": [
    "Payment Management",
    "ගෙවීම් කළමනාකරණය",
    "கொடுப்பனவு மேலாண்மை"
  ],
  "s43": [
    "Appointment Overview",
    "හමුවීම් සාරාංශය",
    "சந்திப்புச் சுருக்கம்"
  ],
  "s44": [
    "Manage Queue",
    "පෝලිම කළමනාකරණය",
    "வரிசையை நிர்வகிக்கவும்"
  ],
  "s45": [
    "Open Appointments",
    "හමුවීම් බලන්න",
    "சந்திப்புகளைக் காணவும்"
  ],
  "s46": [
    "Notification Center",
    "දැනුම්දීම් මධ්‍යස්ථානය",
    "அறிவிப்பு மையம்"
  ],
  "s47": [
    "All Notifications",
    "සියලු දැනුම්දීම්",
    "அனைத்து அறிவிப்புகள்"
  ],
  "s48": [
    "Open the Notification Center. External delivery and unread totals are not available.",
    "දැනුම්දීම් මධ්‍යස්ථානය විවෘත කරන්න. බාහිර දැනුම්දීම් යැවීම සහ නොකියවූ ගණන ලබාගත නොහැක.",
    "அறிவிப்பு மையத்தைத் திறக்கவும். வெளிப்புற அறிவிப்பு விநியோகமும் படிக்காத அறிவிப்புகளின் எண்ணிக்கையும் கிடைக்கவில்லை."
  ],
  "s49": [
    "Recent Activities",
    "මෑත ක්‍රියාකාරකම්",
    "சமீபத்திய செயல்பாடுகள்"
  ],
  "s50": [
    "Feedback & Complaints",
    "ප්‍රතිචාර සහ පැමිණිලි",
    "கருத்துகள் மற்றும் புகார்கள்"
  ],
  "s51": [
    "No citizen portal activity events recorded in this session.",
    "මෙම සැසියේ පුරවැසි ද්වාර ක්‍රියාකාරකම් වාර්තා වී නොමැත.",
    "இந்த அமர்வில் குடிமக்கள் தளச் செயல்பாடுகள் பதிவு செய்யப்படவில்லை."
  ],
  "Checking account…": [
    "Checking account…",
    "ගිණුම පරීක්ෂා කරමින්…",
    "கணக்கைச் சரிபார்க்கிறது…"
  ],
  "Checking your project account. No official transactions or real personal data.": [
    "Checking your project account. No official transactions or real personal data.",
    "ව්‍යාපෘති ගිණුම පරීක්ෂා කරමින්. නිල ගනුදෙනු හෝ සැබෑ පුද්ගලික දත්ත නොමැත.",
    "திட்டக் கணக்கைச் சரிபார்க்கிறது. அதிகாரப்பூர்வ பரிவர்த்தனைகளோ உண்மையான தனிப்பட்ட தரவுகளோ இல்லை."
  ],
  "Not verified": [
    "Not verified",
    "තහවුරු කර නොමැත",
    "சரிபார்க்கப்படவில்லை"
  ],
  "Your project account is separate from any government identity record.": [
    "Your project account is separate from any government identity record.",
    "ව්‍යාපෘති ගිණුම රාජ්‍ය අනන්‍යතා වාර්තාවලින් වෙන්ව පවතී.",
    "திட்டக் கணக்கு அரசு அடையாளப் பதிவுகளிலிருந்து தனியானது."
  ],
  "Sign in to view sample payments.": [
    "Sign in to view sample payments.",
    "ආදර්ශ ගෙවීම් බැලීමට පිවිසෙන්න.",
    "மாதிரிக் கொடுப்பனவுகளைக் காண உள்நுழையவும்."
  ],
  "Sign in required": [
    "Sign in required",
    "පිවිසීම අවශ්‍යයි",
    "உள்நுழைவு தேவை"
  ],
  "No citizen session": [
    "No citizen session",
    "පුරවැසි සැසියක් නොමැත",
    "குடிமக்கள் அமர்வு இல்லை"
  ],
  "Sign in with a dedicated project account.": [
    "Sign in with a dedicated project account.",
    "ව්‍යාපෘතිය සඳහා වෙන් කළ ගිණුමකින් පිවිසෙන්න.",
    "திட்டத்திற்கான தனிக் கணக்கில் உள்நுழையவும்."
  ],
  "Sign in to load your internal applications.": [
    "Sign in to load your internal applications.",
    "අභ්‍යන්තර අයදුම්පත් බැලීමට පිවිසෙන්න.",
    "உள்ளக விண்ணப்பங்களைக் காண உள்நுழையவும்."
  ],
  "Sign in to check your demo appointment.": [
    "Sign in to check your demo appointment.",
    "ආදර්ශ හමුවීම බැලීමට පිවිසෙන්න.",
    "மாதிரிச் சந்திப்பைக் காண உள்நுழையவும்."
  ],
  "Sign in with a citizen project account to continue.": [
    "Sign in with a citizen project account to continue.",
    "ඉදිරියට යාමට පුරවැසි ව්‍යාපෘති ගිණුමකින් පිවිසෙන්න.",
    "தொடர குடிமக்கள் திட்டக் கணக்கில் உள்நுழையவும்."
  ],
  "Citizen account connected": [
    "Citizen account connected",
    "පුරවැසි ගිණුම සම්බන්ධයි",
    "குடிமக்கள் கணக்கு இணைக்கப்பட்டுள்ளது"
  ],
  "Project account verified": [
    "Project account verified",
    "ව්‍යාපෘති ගිණුම තහවුරු කර ඇත",
    "திட்டக் கணக்கு சரிபார்க்கப்பட்டது"
  ],
  "Signed in": [
    "Signed in",
    "පිවිසී ඇත",
    "உள்நுழைந்துள்ளீர்கள்"
  ],
  "Your project account is verified. Government identity records are not connected.": [
    "Your project account is verified. Government identity records are not connected.",
    "ව්‍යාපෘති ගිණුම තහවුරු කර ඇත. රාජ්‍ය අනන්‍යතා වාර්තා සම්බන්ධ කර නොමැත.",
    "திட்டக் கணக்கு சரிபார்க்கப்பட்டது. அரசு அடையாளப் பதிவுகள் இணைக்கப்படவில்லை."
  ],
  "1 current session": [
    "1 current session",
    "වත්මන් සැසිය 1",
    "தற்போதைய அமர்வு 1"
  ],
  "Signed in. Independent student prototype — fictional records only.": [
    "Signed in. Independent student prototype — fictional records only.",
    "පිවිසී ඇත. ස්වාධීන ශිෂ්‍ය මූලාකෘතියකි — කල්පිත වාර්තා පමණි.",
    "உள்நுழைந்துள்ளீர்கள். சுயாதீன மாணவர் முன்மாதிரி — கற்பனைப் பதிவுகள் மட்டுமே."
  ],
  "Sign-out not confirmed. Reload before continuing.": [
    "Sign-out not confirmed. Reload before continuing.",
    "ඉවත් වීම තහවුරු නොවීය. ඉදිරියට යාමට පෙර නැවත පූරණය කරන්න.",
    "வெளியேறுதல் உறுதிப்படுத்தப்படவில்லை. தொடர்வதற்கு முன் மீண்டும் ஏற்றவும்."
  ],
  "Sample payment status unavailable.": [
    "Sample payment status unavailable.",
    "ආදර්ශ ගෙවීම් තත්ත්වය ලබාගත නොහැක.",
    "மாதிரிக் கொடுப்பனவு நிலை கிடைக்கவில்லை."
  ],
  "Service list unavailable.": [
    "Service list unavailable.",
    "සේවා ලැයිස්තුව ලබාගත නොහැක.",
    "சேவைப் பட்டியல் கிடைக்கவில்லை."
  ],
  "Your applications are available in the tracker.": [
    "Your applications are available in the tracker.",
    "ඔබගේ අයදුම්පත් තත්ත්වය පරීක්ෂා කළ හැක.",
    "உங்கள் விண்ணப்பங்களை நிலைக் கண்காணிப்பில் காணலாம்."
  ],
  "No internal applications recorded.": [
    "No internal applications recorded.",
    "අභ්‍යන්තර අයදුම්පත් වාර්තා වී නොමැත.",
    "உள்ளக விண்ணப்பங்கள் பதிவு செய்யப்படவில்லை."
  ],
  "Application status unavailable.": [
    "Application status unavailable.",
    "අයදුම්පත් තත්ත්වය ලබාගත නොහැක.",
    "விண்ணப்ப நிலை கிடைக்கவில்லை."
  ],
  "Your demo appointment is reserved.": [
    "Your demo appointment is reserved.",
    "ඔබගේ ආදර්ශ හමුවීම වෙන් කර ඇත.",
    "உங்கள் மாதிரிச் சந்திப்பு முன்பதிவு செய்யப்பட்டுள்ளது."
  ],
  "No active demo appointment.": [
    "No active demo appointment.",
    "සක්‍රීය ආදර්ශ හමුවීමක් නොමැත.",
    "செயலில் உள்ள மாதிரிச் சந்திப்பு இல்லை."
  ],
  "Appointment status unavailable.": [
    "Appointment status unavailable.",
    "හමුවීමේ තත්ත්වය ලබාගත නොහැක.",
    "சந்திப்பு நிலை கிடைக்கவில்லை."
  ],
  "Account service unavailable. Reload or sign in again.": [
    "Account service unavailable. Reload or sign in again.",
    "ගිණුම් සේවාව ලබාගත නොහැක. නැවත පූරණය කරන්න හෝ පිවිසෙන්න.",
    "கணக்குச் சேவை கிடைக்கவில்லை. மீண்டும் ஏற்றவும் அல்லது உள்நுழையவும்."
  ],
  "No government payment transactions recorded. Official payment gateway connection is required for real receipts and refunds.": [
    "No government payment transactions recorded. Official payment gateway connection is required for real receipts and refunds.",
    "රාජ්‍ය ගෙවීම් ගනුදෙනු වාර්තා වී නොමැත. සැබෑ රිසිට්පත් සහ ආපසු ගෙවීම් සඳහා නිල ගෙවීම් පද්ධතියක් අවශ්‍යයි.",
    "அரசு கொடுப்பனவுகள் பதிவு செய்யப்படவில்லை. உண்மையான ரசீதுகள் மற்றும் பணத்திருப்புகளுக்கு அதிகாரப்பூர்வ கொடுப்பனவு இணைப்பு தேவை."
  ],
  "Official verification required": [
    "Official verification required",
    "නිල තහවුරු කිරීම අවශ්‍යයි",
    "அதிகாரப்பூர்வ சரிபார்ப்பு தேவை"
  ],
  "Official online guidance": [
    "Official online guidance",
    "නිල මාර්ගගත මාර්ගෝපදේශය",
    "அதிகாரப்பூர்வ இணைய வழிகாட்டுதல்"
  ]
};
const dashboardState = new Map();
let shortcutRows = [];
function dashboardText(key){
  const lang=document.documentElement.lang;
  const index=lang==="si"?1:lang==="ta"?2:0;
  const row=dashboardWords[key];
  if(row)return row[index];
  const payment=/^(\d+) sample payments completed\. View demonstration receipts in Payments\.$/.exec(key);
  if(payment&&index===1)return payment[1]+" ආදර්ශ ගෙවීම් සම්පූර්ණයි. ගෙවීම් පිටුවේ ආදර්ශ රිසිට්පත් බලන්න.";
  if(payment&&index===2)return payment[1]+" மாதிரிக் கொடுப்பனவுகள் நிறைவடைந்தன. கொடுப்பனவுப் பக்கத்தில் மாதிரி ரசீதுகளைக் காணவும்.";
  return key;
}
function setLocalized(id,value){
  dashboardState.set(id,value);
  set(id,dashboardText(value));
}
function renderShortcuts(){
  const target=get("dashServiceShortcuts");
  if(!target)return;
  if(dashboardState.has("dashServiceShortcuts")){
    target.textContent=dashboardText(dashboardState.get("dashServiceShortcuts"));
    return;
  }
  const lang=document.documentElement.lang;
  target.replaceChildren(...shortcutRows.map(s=>{
    const translated=s.translations?.[lang];
    return createEl("a",{href:resolveRootUrl("pages/services/online/detail.html?id="+encodeURIComponent(s.id)),className:"surface-card flex flex-col gap-2"},[
      createEl("span",{className:"svc-pill"},[dashboardText(s.guidance.mode==="hybrid"?"Official verification required":"Official online guidance")]),
      createEl("strong",{},[translated?.title||s.title]),
      createEl("small",{className:"text-muted"},[translated?.summary||s.summary])
    ]);
  }));
}
function renderDashboardLanguage(){
  document.querySelectorAll("[data-dash-text]").forEach(node=>{node.textContent=dashboardText(node.dataset.dashText);});
  for(const [id,value] of dashboardState)set(id,dashboardText(value));
  renderShortcuts();
}

const active=()=>!disposed&&session?.role==="citizen"&&sameSession(session,client?.getSession());
const remoteIds=["birth-certificate","marriage-certificate","death-certificate","land-deed-copy","police-clearance","tin-registration","vehicle-revenue-licence","income-certificate","trade-licence","national-id","driving-licence","birth-registration","vehicle-transfer","land-transfer","statutory-declarations","residence-certificate","business-name-registration","nic-endorsement","street-building-line","building-plan-approval","certificate-of-conformity","disability-assistance","educational-assistance","cemetery-permission","lost-passport","passport-amendment","driving-licence-duplicate","marriage-registration","marriage-certificate-correction","medical-appointments","civic-maintenance-report"];
const localDemo=location.protocol==="http:"&&["127.0.0.1","localhost"].includes(location.hostname);
function clear(){
  remoteRows=null;remoteCatalog=null;remoteState="dashSignin";renderRemote();setLocalized("dashPaymentSummary","Sign in to view sample payments.");
  if(get("dashRemotePanel"))get("dashRemotePanel").hidden=!localDemo;
  for(const id of ["dashApplicationsCount","dashWalletCount","dashAppointmentsCount","dashNotificationsCount"])set(id,"—");
  setLocalized("dashSessionCount","—");
  setLocalized("dashAccountState","Sign in required");setLocalized("dashProfileState","Not verified");setLocalized("dashProfileTitle","No citizen session");
  setLocalized("dashProfileMessage","Sign in with a dedicated project account.");
  setLocalized("dashApplicationSummary","Sign in to load your internal applications.");setLocalized("dashAppointmentSummary","Sign in to check your demo appointment.");
  shortcutRows=[];dashboardState.delete("dashServiceShortcuts");renderShortcuts();get("dashSignOut").disabled=true;get("dashSignOut").hidden=true;get("dashSignIn").hidden=false;
}
function renderRemote(){
 const lang=document.documentElement.lang,t=remoteWords?.[lang]||remoteWords?.en;
 if(!t){get("dashRemoteRequests")?.replaceChildren();set("dashRemoteStatus","Sign in to see sample requests.");return;}
 set("dashRemoteHeadingText",t.dashHeading);set("dashRemoteLink",t.dashLink);set("dashRemoteDisclaimer",t.dashDisclaimer);
 const rows=active()&&remoteRows?remoteRows:[];
 const cards=rows.map(r=>{
  const svc=remoteCatalog.find(s=>s.id===r.service);
  return createEl("article",{className:"surface-card flex flex-col gap-2",dataset:{remoteService:r.service}},[createEl("strong",{},[svc.translations?.[lang]?.title||svc.title]),createEl("span",{className:"svc-pill"},[t[r.status]]),createEl("small",{className:"text-muted"},[r.reference]),createEl("small",{},[r.sampleRecord+" · "+t[r.delivery]]),createEl("a",{className:"btn btn-outline btn-sm",href:resolveRootUrl("pages/services/online/detail.html?id="+encodeURIComponent(r.service))},[t.dashView])]);
 });
 get("dashRemoteRequests").replaceChildren(...cards);
 set("dashRemoteStatus",rows.length?t.dashCount.replace("{n}",String(rows.length)).replace("{pending}",String(rows.filter(r=>["received","in_review","correction_requested","awaiting_payment"].includes(r.status)).length)):t[active()?remoteState:"dashSignin"]);
}
async function init(){
  setLocalized("dashSessionStatus","Checking your project account. No official transactions or real personal data.");
  clear();renderDashboardLanguage();void bootPlatform().catch(()=>{});
  addEventListener("hm:languagechange",()=>{renderDashboardLanguage();renderRemote();});
  // Public static data: share one request between localization and authenticated dashboard rendering.
  const catalogue=fetchJson("data/services.json");
  void catalogue.catch(()=>{});
  if(localDemo)void catalogue.then(d=>{if(!disposed){remoteWords=d.remoteUi;renderRemote();}}).catch(()=>{});
  addEventListener("pagehide",()=>{disposed=true;session=null;clear();});
  addEventListener("pageshow",e=>{if(e.persisted)location.reload();});
  try{
    client=(await import("../../js/integration/page-bootstrap.mjs")).client;
    session=await client.restoreSession();
    if(!active()){clear();setLocalized("dashSessionStatus","Sign in with a citizen project account to continue.");return;}
    setLocalized("dashAccountState","Citizen account connected");setLocalized("dashProfileState","Project account verified");setLocalized("dashProfileTitle","Signed in");
    setLocalized("dashProfileMessage","Your project account is verified. Government identity records are not connected.");
    setLocalized("dashSessionCount","1 current session");setLocalized("dashSessionStatus","Signed in. Independent student prototype — fictional records only.");
    get("dashSignIn").hidden=true;get("dashSignOut").hidden=false;get("dashSignOut").disabled=false;
    get("dashSignOut").addEventListener("click",async()=>{
      if(!active())return;session=null;clear();
      try{await client.signOut();if(!client.getSession())location.replace("../authentication/signin.html");else throw Error();}catch{setLocalized("dashSessionStatus","Sign-out not confirmed. Reload before continuing.");}
    });
    const results=await Promise.allSettled([catalogue,client.call("listMyApplications",{limit:10,cursor:null}),client.call("getMyAppointment",{}),localDemo?client.call("manageRemoteDemoRequest",{action:"list"}):Promise.resolve(null),localDemo?client.call("manageRemoteDemoRequest",{action:"payment_list"}):Promise.resolve(null)]);
    if(!active())return;
    if(localDemo){try{
      if(results[4].status!=="fulfilled")throw Error();
      const {validateDemoPayments}=await import("./payments.js");
      if(!active())return;
      const paid=validateDemoPayments(results[4].value).filter(v=>v.status==="demo_paid");
      setLocalized("dashPaymentSummary",paid.length+" sample payments completed. View demonstration receipts in Payments.");
    }catch{if(active())setLocalized("dashPaymentSummary","Sample payment status unavailable.");}}
    try{
      if(results[0].status!=="fulfilled")throw Error();
      const rows=results[0].value.services.filter(s=>s.popular&&s.guidance);
      shortcutRows=rows.slice(0,4);dashboardState.delete("dashServiceShortcuts");renderShortcuts();
    }catch{setLocalized("dashServiceShortcuts","Service list unavailable.");}
    try{
      if(results[1].status!=="fulfilled")throw Error();
      const page=validatePage(results[1].value,null);
      const count=page.items.filter(x=>x.status==="submitted_for_review"||x.status==="under_review").length;
      set("dashApplicationsCount",page.nextCursor===null?String(count):count+"+");
      const documents=new Set(page.items.flatMap(a=>a.documents.map(d=>d.documentId+":"+d.version)));
      set("dashWalletCount",String(documents.size)+(page.nextCursor===null?"":"+"));
      setLocalized("dashApplicationSummary",page.items.length?"Your applications are available in the tracker.":"No internal applications recorded.");
    }catch{setLocalized("dashApplicationSummary","Application status unavailable.");}
    if(localDemo){
      try{
        if(results[3].status!=="fulfilled"||results[0].status!=="fulfilled")throw Error();
        const result=results[3].value,rows=result?.records;
        if(result?.prototype!==true||Object.keys(result).length!==2||!Array.isArray(rows)||rows.length>remoteIds.length||new Set(rows.map(r=>r?.service)).size!==rows.length)throw Error();
        const kinds={"police-clearance":"clearance","tin-registration":"tax_registration","vehicle-revenue-licence":"revenue_renewal","income-certificate":"income_precheck","trade-licence":"trade_precheck","national-id":"attendance_precheck","driving-licence":"attendance_precheck","birth-registration":"attendance_precheck","vehicle-transfer":"attendance_precheck","land-transfer":"attendance_precheck","statutory-declarations":"attendance_precheck","residence-certificate":"attendance_precheck","business-name-registration":"attendance_precheck","nic-endorsement":"attendance_precheck","street-building-line":"attendance_precheck","building-plan-approval":"attendance_precheck","certificate-of-conformity":"attendance_precheck","disability-assistance":"attendance_precheck","educational-assistance":"attendance_precheck","cemetery-permission":"attendance_precheck","lost-passport":"attendance_precheck","passport-amendment":"attendance_precheck","driving-licence-duplicate":"attendance_precheck","marriage-registration":"attendance_precheck","marriage-certificate-correction":"attendance_precheck","medical-appointments":"appointment_request","civic-maintenance-report":"maintenance_report"};
        const catalog=results[0].value.services;
        for(const r of rows){
          const single=kinds[r?.service];
          if(!r||Object.keys(r).length!==9||!validSampleRequestDetails(r)||!Number.isInteger(r.revision)||r.revision<0||r.revision>100||r.prototype!==true||!remoteIds.includes(r.service)||!/^DEMO-[a-f0-9-]{36}$/.test(r.reference)||![1,2,3].includes(r.copies)||!(single?r.kind===single&&r.copies===1:r.service==="land-deed-copy"?["deed","extract"].includes(r.kind):r.kind==="certificate")||!["received","in_review","correction_requested","awaiting_payment","demo_completed","cancelled"].includes(r.status))throw Error();
          const svc=catalog.find(s=>s.id===r.service);if(!svc)throw Error();
        }
        remoteWords=results[0].value.remoteUi;remoteRows=rows;remoteCatalog=catalog;remoteState="dashEmpty";renderRemote();
      }catch{remoteRows=null;remoteCatalog=null;remoteState="dashError";renderRemote();}
    }
    try{
      if(results[2].status!=="fulfilled")throw Error();
      const b=validateBooking(results[2].value);
      set("dashAppointmentsCount",b?.status==="reserved"?"1":"0");
      setLocalized("dashAppointmentSummary",b?.status==="reserved"?"Your demo appointment is reserved.":"No active demo appointment.");
    }catch{setLocalized("dashAppointmentSummary","Appointment status unavailable.");}
  }catch{if(!disposed){clear();setLocalized("dashSessionStatus","Account service unavailable. Reload or sign in again.");}}
}
void init();
