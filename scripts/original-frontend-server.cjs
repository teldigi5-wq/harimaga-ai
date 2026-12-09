"use strict";
// Competition candidate local review server. Git blob identities pinned; original SHA-256 server unchanged.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const HOST = '127.0.0.1';
const ROOT = path.resolve(__dirname, '../Frontend');
const FILES = Object.freeze({
  "assets/images/services/assessment-tax-illustration.svg": "d02324694903c6736c1bb5a5ad79c82fafd8b83e",
  "assets/images/services/birth-registration-illustration.svg": "289e33e3df10e64b32cdcde776e8e7ff54a3ac49",
  "assets/images/services/building-plan-approval-illustration.svg": "92c38f219ba163e6d1d1ae04cc77de4a9b5d4b0f",
  "assets/images/services/business-name-registration-illustration.svg": "37c213e2e8300faf4e84bbef5211e5ef97969070",
  "assets/images/services/cemetery-permission-illustration.svg": "a5e8fc82f13e909212c7d9e673aad18a3f2c2852",
  "assets/images/services/certificate-of-conformity-illustration.svg": "43fbbd83541bb352940ed548cabf989f435f0bf6",
  "assets/images/services/civic-maintenance-report-illustration.svg": "96707e60d741531576d81c15e754479e8a4be8ad",
  "assets/images/services/death-certificate-illustration.svg": "4aeb8fa75d5e89730fcf752d5cf4dd68af2a22aa",
  "assets/images/services/disability-assistance-illustration.svg": "a2992da94d5c91a1f580a55e5286ea39fce03089",
  "assets/images/services/driving-licence-duplicate-illustration.svg": "5385054e80b3fe2a41fe16308ab3b1e163e2beeb",
  "assets/images/services/educational-assistance-illustration.svg": "f7d724210e4f7644a294d92140757987400c3d90",
  "assets/images/services/income-certificate-illustration.svg": "247546ff7e1333c571fe150b85650a58e0e9044c",
  "assets/images/services/land-deed-copy-illustration.svg": "3e0b5b20664463131f7178dfb298191d623059b0",
  "assets/images/services/land-transfer-illustration.svg": "7e62389db1854be6ae6cbb074cbcb47862a602a9",
  "assets/images/services/lost-passport-illustration.svg": "5745090b94c8ffe93db7124683a729ab013a10fa",
  "assets/images/services/marriage-certificate-correction-illustration.svg": "89b851b4bcc8aface7a0244c9df2fd63017d9352",
  "assets/images/services/marriage-registration-illustration.svg": "f6e766fb5ce167d40f28910fdc5ec9a7f4917970",
  "assets/images/services/medical-appointments-illustration.svg": "01108c7a8ee4bac03b87db0afb1838fd9c6e2906",
  "assets/images/services/nic-endorsement-illustration.svg": "b1565253ecae0f7ccec46184b5b5552fb19c3c68",
  "assets/images/services/passport-amendment-illustration.svg": "0b1a4ddc86ff3dfa2b03f8455a07a09e2a9ff1ab",
  "assets/images/services/residence-certificate-illustration.svg": "d22b882306527ef979eb449516ec7dd832e3f6d7",
  "assets/images/services/statutory-declarations-illustration.svg": "6ba9657d2d5308976cd09bf244acc8964ffe809a",
  "assets/images/services/street-building-line-illustration.svg": "0cdba1b72d908b39064d6a801399aa8f235a78bc",
  "assets/images/services/trade-licence-illustration.svg": "a26faa677dbdb07cfb48e64d05f13302f2353e2e",
  "assets/images/services/traffic-fines-illustration.svg": "7b95d2a4d5a411d46a8e1c39321d87635f7b110c",
  "assets/images/services/vehicle-transfer-illustration.svg": "2d25537261d1d9964598deca181d9c41c505863f",
  "assets/images/services/waste-collection-illustration.svg": "ce207341bcc885ae2c8dab522a595917692bf3c5",
  "assets/documents/identity/nic-application.pdf": "35257a2e2d5f3c13a7ca5e81b1e1f2862eb3cfad",
  "assets/documents/passport/passport-application.pdf": "4e64903e562626447e6dee7234694bf09ff5d9cf",
  "assets/images/footer/footer-banner.jpeg": "d427a57a3c57352f58517ae686a3fa6dac6b6ff4",
  "assets/images/hero/hero-1.jpg": "f2a166548b68ee1e49ac791acb8f88028e3849e7",
  "assets/images/hero/hero-2.jpg": "80ad49ef2533f7f5a5e676323718f4ba62bccced",
  "assets/images/hero/hero-3.jpg": "f8f8b890058ce4c33f2f53150ab388822eed54a7",
  "assets/images/hero/hero-4.jpg": "4c1c73681c0475d2cda8bfc4218ded6568c5fa48",
  "assets/images/logo/header.jpeg": "8c3342440006e91c8a0dc79d0e9c3c63436b117d",
  "assets/images/services/birth-certificate.jpeg": "cc3645f4dd14ff0b35cd8c4cfb1ae3db19daba8c",
  "assets/images/services/driving-licence.png": "8acc5e8d463a09793d33d6b875d1a10cb1e00af6",
  "assets/images/services/marriage-certificate.png": "9ba6c2ee37c35072cff322d19f3d0ea9e812a47c",
  "assets/images/services/national-id.jpeg": "c23153b243ae0d45269e5d15b00aa8c88c937324",
  "assets/images/services/passport.png": "53c51f062a35664f53f28bbd482a019fd05e8eef",
  "assets/images/services/police-clearance.png": "85cea4c384f4c22438645383da5d0f623f08d799",
  "assets/images/services/tin-registration.jpg": "af93f334e61785307e4c8bbbc3913f8554d1ed16",
  "assets/images/services/vehicle-registration.jpeg": "c4e9db68433088a4e121142dab2469e098c98b44",
  "assets/models/ai-robot.glb": "c38630156833d5708499626982eba39ad41c58ee",
  "components/accessibility-panel.html": "dfee1be63f02bc41ace4caaab844b5cf816cedcb",
  "components/footer.html": "25c8419aa30b1a4fe8a8f48d4bad2a148793b99a",
  "components/header.html": "0cb07874ab798d0a3537813a72d513a658616395",
  "components/notification-panel.html": "92c89124f9848d7165dbf88fb3838c97e6304814",
  "data/documents.json": "323a9ad73410dd2704606b8c178a21d046f30a36",
  "data/offices.json": "91fc3dbf60a80712f7735bf43130800004cb3090",
  "data/services.json": "ef75e669fd96834edd87648081e3a676fe1772bb",
  "home.html": "79037364700b1bfacefe97dbca2a7af068382651",
  "index.html": "2b98ad04162c3f2e8bfc3ff9a9e9d0ba9201f07d",
  "js/integration/account-actions.mjs": "6fe481c9a9ab2ea5b4ae00e07ae124b6c3bab1df",
  "js/integration/application-tracking.mjs": "37be226c844110307f2a8c542a184f5588446460",
  "js/integration/browser-bootstrap.mjs": "64dbbcdd48b288febb48330c29b12fe77f59322c",
  "js/integration/harimaga-client.mjs": "f00e49443601714e6a381c6598d3acff76a2f5f4",
  "js/integration/harimaga-hosted-client.mjs": "51ccd546f6d7c4e8e5df2188535a6dd4c6337130",
  "js/integration/hosted-lifepath-ui.mjs": "a21cc27250b9275448060f348ba6b39bd0ba24fa",
  "js/integration/lifepath-ui.mjs": "216bcccc3ee8fec7cc91748382cab8b10abaf8f2",
  "js/integration/lifepath-view.mjs": "c2ed851f2cd359b66bd7fb7d7eac6da3c118c737",
  "js/integration/officer-queue.mjs": "f25153ffed05dc949da8167c305df7c75315e1d5",
  "js/integration/officer-review.mjs": "d2928a00f2934285a25d1e4a12c5c649ecc282ac",
  "js/integration/page-bootstrap.mjs": "1d169afa7ef9563b7459bc5b5d0e00de220589a6",
  "js/integration/page-environment.mjs": "0554a81ca89e6cce9cda62f1ac924d231632267f",
  "js/integration/role-navigation.mjs": "a53ef9329ccd2c864402d41e007a9d9ee546c4cb",
  "js/integration/service-catalog.mjs": "e6b21d2ec0e4aa484797b91bbcc279d47965a837",
  "js/integration/signin-page.mjs": "e4aa809cd2bc478ff1274abc37b48c440ced97e2",
  "js/integration/smart-access.mjs": "3c8467dffab1386a88072436775c10d013de2615",
  "js/integration/staff-portal.mjs": "49296d2d043f14c46b170957e11aca4157f8314f",
  "js/integration/synthetic-document.mjs": "6202f36ff069797105ca2b243b3fe61a837fed37",
  "locales/en.json": "b390ed1ca82ac87fcf790cdef1197aabc8c1d7dd",
  "locales/si.json": "50b11fbc8bbf2aa3468e346444eed94a6cc06c99",
  "locales/ta.json": "82d276a68873f8b3b59203254b35bea2a757f1ec",
  "pages/ai-assistance/index.html": "42800d0118fdd3549855f1735a8ae95c98619110",
  "pages/applications/index.html": "6c2380b35b1955f8640883cfdcec26956bdd7620",
  "pages/appointments/index.html": "c38ae7acaa1a7f35ef9c832baa1a45bd8a4f2e54",
  "pages/authentication/forgot-password.html": "f4fee931f974a2395372c21d3da632ee22bde376",
  "pages/authentication/register.html": "c98066b8dc0ddd215bf36815e511369f1bbd035a",
  "pages/authentication/security.html": "eb9699696c4ac787670714f1880fca263ab819a3",
  "pages/authentication/signin.html": "7c7cb2b56e1235238b8eb292b901e2219ea53bb5",
  "pages/dashboard/index.html": "a4c04eeaff8fb3c2bb3c01581aa8dfefb22ef538",
  "pages/digital-profile.html": "68951d63f48a75c34d7e8896cb87745783fafda5",
  "pages/digital-wallet.html": "433f5d5effd252101c44f62a730cd707dcdace23",
  "pages/emergency/index.html": "eaf854c6caa9cf2d9f75dd8e6964a4bce7c0b101",
  "pages/feedback/index.html": "e3abfe79bdd47a8debc23411372ee286e4c7340b",
  "pages/info/index.html": "4a4e9da6f52ece174940c744e5b9850e520d90f3",
  "pages/info/privacy-policy.html": "ffe254e65d62e4959c0c1871b2d1c93884d24946",
  "pages/info/terms-and-conditions.html": "328f1acd3eab39fdfebf444a486f31aeb1773d65",
  "pages/notifications/index.html": "ef96b52d86542c0a06fafaa98f9ddfbd15ad3e60",
  "pages/payments/index.html": "5bef854d98a956d77aecafa1b463f6a486daab72",
  "pages/portal/officer.html": "5801f3af232c15cfc18de6983cf6a0597d8d7b49",
  "pages/portal/staff.html": "b3f8ccb26e5bbcfded7c4f60481c9117db3df05b",
  "pages/services/index.html": "10d8dd4922a2e430127e75f784a4231deb338de1",
  "pages/services/online/detail.html": "2dde527165db79f062b852d3e60a90ac3268900a",
  "pages/services/online/index.html": "2d5e7d76d9e2f3650b6cb9bf842b710234138972",
  "pages/services/physical/detail.html": "e7a686f433daef0762f2b54580012bf89e765873",
  "pages/services/physical/index.html": "4a7ae34dc14a3be152e86cbbc1728824d61065e9",
  "pages/services/physical/office-profile.html": "a588529e533020b402870fa409bec310bf71b9f1",
  "pages/services/physical/passport.html": "590d7c8c815470ec639d5af85d5938979d5a28e9",
  "scripts/ai/ai-assistant.js": "2b7987be798ba74123bb1edfa6fd2873b75bdf6e",
  "scripts/applications/applications.js": "4b2867dd644b98fd2d557c78b8f8fb513654d93a",
  "scripts/components/footer.js": "0581f1244c9e11de0c2ff87d342cc193e53940c4",
  "scripts/components/header.js": "d380e225cc0c79d6b15b6b4368674dffef557eae",
  "scripts/components/notifications.js": "4c27129dfe493476f2289731857afdfe15863e26",
  "scripts/core/accessibility.js": "038facc1cf9eb55242540f98759a979b57794946",
  "scripts/core/app.js": "d4e2c19e43ea754ae4d4d865cf1eb681bc4333ef",
  "scripts/core/component-loader.js": "223eeb3b17baa505431ea74b9e88c551ba086da7",
  "scripts/core/config.js": "ee742ba479af6fcb59a6aedcf490094ee8ebb846",
  "scripts/core/i18n.js": "7e40367af84c67ef26c572a933fc57690a2ae112",
  "scripts/core/prepaint.js": "5c93f9f25d7ec4e53be14429b84fca4479c39202",
  "scripts/core/theme.js": "d90e0cba0d4fb07a2cc7088db2d462f656d9a201",
  "scripts/modules/ai-assistance/robot-3d.js": "8453a7eaec2a79cdf8a4a24c4048d24318808f0d",
  "scripts/pages/appointments.js": "ba672206ba041ac503ddeb2aa4f3b1707341bc41",
  "scripts/pages/authentication.js": "bbd3824fcc596eda37b91c0480e135f3f76818e7",
  "scripts/pages/dashboard.js": "5958c726546e7656169d84195cefc2bac4be307d",
  "scripts/pages/digital-profile.js": "607e3dcaf6939f7ecf0166fdd882e4125c3b2048",
  "scripts/pages/digital-wallet.js": "68a3463d3450bab8805601d34a84c808497157aa",
  "scripts/pages/emergency.js": "bda86af6d0aada0cf4c79619acd7f1ee72b31a9f",
  "scripts/pages/feedback.js": "45a584a3eb50a27e24aaa65564d9bc89a748614f",
  "scripts/pages/home.js": "30bd2bdad41ef74c1592a5e125357bd61e949daf",
  "scripts/pages/info.js": "f83b277d9551ecff4cbcde622c3a8d59a0335c51",
  "scripts/pages/legal.js": "70ac7d7bb36e6926abb307a9ef0f2c83da1fbe26",
  "scripts/pages/notifications.js": "ffa05dd075809fe25ac1353880b633a3ebc984aa",
  "scripts/pages/payments.js": "637f91443aedabbc3bfc573c36097653d0502857",
  "scripts/pages/signin.js": "e809083f1f8e7dd5ecbfc7ba7d95cad4768a53ef",
  "scripts/services/map-service.js": "71c9c5c42635df3bb5c893b5a35f40f3676a95c1",
  "scripts/services/office-profile.js": "b1dac4d29fe24ae61c86e191910f48acbe990f4f",
  "scripts/services/online-service.js": "e7730b4360aaeb0221af1b81897a2d4925ac96bc",
  "scripts/services/physical-service.js": "8119880276ec4b0915cb6c38a9417fe1ab66906e",
  "scripts/services/physical/passport.js": "235f316273518135a953324edb9b7d1af1039871",
  "scripts/services/services-catalog.js": "be53b8e1744aa22e3f46ddd66f8db32b4c5dc1ea",
  "scripts/utils/dom.js": "518376a8a2e1ac90e027540e7c15dc71e85cc721",
  "scripts/utils/formatters.js": "42cc3e8a545f6fdca18bef74356e7327a9e16179",
  "scripts/utils/storage.js": "e5ca58b3ae9d8c72c52feb2b10f10a2681a8ba5e",
  "scripts/utils/validation.js": "dbb06a87af43e5f8017523c4bd4e356d74de571e",
  "styles/base/global.css": "155d8fa8222b69ac46ab6c0c48fbc850f3f9c49c",
  "styles/base/reset.css": "fbf76154478b105c7047a42a7520179ba856be00",
  "styles/base/typography.css": "90eb15a9e44611a1057624a014c7535ef57edc06",
  "styles/base/utilities.css": "35cb6a8a66d9aec45db12e97670bc09f2cac4a89",
  "styles/base/variables.css": "18cdbea86f82a37d30996b1bb790b1f761f73752",
  "styles/components/accessibility.css": "fd4a75126f8099cc1696efac5868c648e6454dd1",
  "styles/components/accordions.css": "96765267dcaa79f7f75a07f5e21252d265766c03",
  "styles/components/alerts.css": "0ec03ecf99c83f0bf2e2ad6d1384ab9e0788662d",
  "styles/components/badges.css": "a1023f213e791f6a2b5745ac2d46bc100189fccb",
  "styles/components/breadcrumbs.css": "46305874ca5af393591315d04ee6ae875578c77b",
  "styles/components/buttons.css": "8f9e2d80ca79be720c2824933fdc0357fe35ebeb",
  "styles/components/cards.css": "08bbb54659deb3aa7dbdf7766c64f23b05b76201",
  "styles/components/dropdowns.css": "2867d0fa54e51dec5efa762340d2dbda0743b22d",
  "styles/components/footer.css": "2ce0d0ba2ac23b1ab9cd40e88cef3615c4b334b7",
  "styles/components/forms.css": "4001fceaa1938e19d7205768a56c55695fbf3538",
  "styles/components/header.css": "0180aeeeae6cd7e34cdc6829f39d3fcd0c2895d8",
  "styles/components/loaders.css": "0c8b36ddd731928ba8a78c2067a8a3eb5a073320",
  "styles/components/modals.css": "8b70325c6198bd1136811464f6c36906aa3a04b0",
  "styles/components/modules.css": "6a74fde3a4f5f0bba3e4cc3e4bb60d1de48d9948",
  "styles/components/notifications.css": "b18ce55934a056d6633fe60d9270c65f093bb9b3",
  "styles/components/pagination.css": "20ba9a7dcc39abb7705e8cfc3e04f822d8f74391",
  "styles/components/progress.css": "e6aa5ec028b4b8b885edc32af2428315f2d386a8",
  "styles/components/search.css": "5edac65a3100dfa32a83c0d71b9d62cc638cea59",
  "styles/components/tabs.css": "ffbafc209693fe1d44919db04ccb883afce1ed77",
  "styles/components/tooltips.css": "79e000f90f8a4754b9c2fdb6b38a3695b84d4e43",
  "styles/layouts/dashboard.css": "be0d06914662f878c41ed7597fad91f8102809bc",
  "styles/layouts/service-detail.css": "01c9d93b1668066a3715d89c30d851bc08b392b5",
  "styles/main.css": "78133fdc24ab906039de43ca9a6a6b4399f05dd9",
  "styles/pages/ai-assistance.css": "73eb89b6046425bab4b573b8fab447a075140106",
  "styles/pages/applications.css": "86aaa0a7318cc4e237ab587ce0b71e8e19bd0fd8",
  "styles/pages/authentication.css": "75a13a1a1e862b7668a8f12bc17ee2735a73216d",
  "styles/pages/digital-profile.css": "3b5484e29213d9b97a90ab8f446836bb7dd2cff1",
  "styles/pages/digital-wallet.css": "bb9c1bcf6e2bc6b73ed18c02c930023971cf8b1c",
  "styles/pages/home.css": "963a31c16db55e53a856c3e66b080b681f4ad2d1",
  "styles/pages/legal.css": "7a0dc0f751f290a865794c9ad0b69d35b1065daa",
  "styles/pages/services.css": "ef759a2ae0451bda142ed1527d3c84f2b335cc1b",
  "styles/pages/services/physical/passport.css": "742b59a3b9c3bd8ffcce203eadfd8efa41862875",
  "styles/themes/themes.css": "f7723806fa1aa7f395c85db3632fc347565436e7"
});
const MIME = Object.freeze({'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.glb':'model/gltf-binary','.pdf':'application/pdf'});
const CSP = "default-src 'none'; script-src 'self' https://www.gstatic.com/firebasejs/13.4.0/; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.7.2/; img-src 'self' data: blob:; font-src 'self' https://fonts.gstatic.com https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.7.2/; connect-src 'self' http://127.0.0.1:9099 http://127.0.0.1:5001; media-src 'none'; object-src 'none'; frame-src 'none'; worker-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'";
const HEADERS = Object.freeze({'Content-Security-Policy':CSP,'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Permissions-Policy':'camera=(), microphone=(), geolocation=(), payment=()','Cache-Control':'no-store','Cross-Origin-Resource-Policy':'same-origin'});
const sha = bytes => createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
function loadFiles(root) {
  const resolved=path.resolve(root), canonical=fs.realpathSync.native(resolved);
  if(path.relative(resolved,canonical)||!fs.lstatSync(resolved).isDirectory()) throw Error('Invalid frontend root');
  const files=new Map(); let total=0;
  for(const [name,expected] of Object.entries(FILES)) {
    const file=path.join(canonical,...name.split('/'));
    const stat=fs.lstatSync(file);
    if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1||path.relative(file,fs.realpathSync.native(file))||stat.size<1||stat.size>32*1024*1024) throw Error('Invalid allowlisted file: '+name);
    total+=stat.size; if(total>128*1024*1024) throw Error('Asset budget exceeded');
    const data=fs.readFileSync(file), type=MIME[path.extname(name)];
    if(!type||data.length!==stat.size||sha(data)!==expected) throw Error('Candidate file integrity mismatch: '+name);
    files.set('/'+name,{data,type});
  }
  if(files.size!==174) throw Error('Unexpected allowlist count');
  files.set('/',files.get('/index.html')); return files;
}
function routeFile(raw){
  if(typeof raw!=="string"||raw.length>2048)return null;
  const q=raw.indexOf("?"),name=q<0?raw:raw.slice(0,q);
  if(name!=="/"&&!Object.hasOwn(FILES,name.slice(1)))return null;
  if(q<0)return name;
  if(!/^\/pages\/(?:services\/(?:index\.html|(?:online|physical)\/(?:index|detail|office-profile)\.html)|ai-assistance\/index\.html)$/.test(name))return null;
  if(!/^[A-Za-z0-9_%+&=.-]{1,1024}$/.test(raw.slice(q+1)))return null;
  const params=new URLSearchParams(raw.slice(q+1));
  const seen=new Set();
  for(const [k,value] of params){if(!["id","category","q","search","mode","service","office"].includes(k)||seen.has(k)||value.length>240||/[\r\n\0]/.test(value))return null;seen.add(k);}
  return name;
}
function createCompetitionDemoServer(root=ROOT) {
  const files=loadFiles(root);
  // Only pinned import-map data is authorized inline; no arbitrary inline scripts.
  const inlineHashes=[];
  for(const [name,entry] of files){if(!name.endsWith(".html"))continue;for(const match of entry.data.toString("utf8").matchAll(/<script\s+type=["']importmap["']\s*>([\s\S]*?)<\/script>/g))inlineHashes.push("'sha256-"+createHash("sha256").update(match[1]).digest("base64")+"'");}
  const headers={...HEADERS,"X-Robots-Tag":"noindex, nofollow","Content-Security-Policy":CSP.replace("script-src 'self'","script-src 'self' "+[...new Set(inlineHashes)].join(" "))};
  const server=http.createServer({maxHeaderSize:16384,requestTimeout:10000,headersTimeout:5000,keepAliveTimeout:1000},(req,res)=>{
    const send=(status,data,type='text/plain; charset=utf-8',extra={})=>{res.writeHead(status,{...headers,...extra,'Content-Type':type,'Content-Length':data.length,'Connection':'close'});res.end(req.method==='HEAD'?undefined:data);};
    const fail=(status,msg,extra)=>send(status,Buffer.from(msg+'\n'),'text/plain; charset=utf-8',extra);
    const expected=HOST+':'+req.socket.localPort;
    const hosts=req.rawHeaders.filter((_,i)=>i%2===0).filter(x=>x.toLowerCase()==='host');
    if(req.socket.remoteAddress!==HOST||hosts.length!==1||req.headers.host!==expected||(req.headers.origin!==undefined&&req.headers.origin!=='http://'+expected)) return fail(403,'Forbidden');
    if(!['GET','HEAD'].includes(req.method)) return fail(405,'Method not allowed',{Allow:'GET, HEAD'});
    if(req.headers['transfer-encoding']!==undefined||(req.headers['content-length']!==undefined&&req.headers['content-length']!=='0')) return fail(400,'Request body not allowed');
    // Exact raw URL match: no decoding, path normalization, query or wildcard routing.
    const route=routeFile(req.url),file=files.get(route); if(!file) return fail(404,'Not found');
    const voice=route==="/pages/ai-assistance/index.html"&&process.env.HARIMAGA_VOICE_LIVE==="true"&&process.env.HARIMAGA_VOICE_CONSENT==="fictional-audio-only"&&!process.env.CI&&!process.env.GITHUB_ACTIONS;
    const extra=voice?{"Permissions-Policy":"camera=(), microphone=(self), geolocation=(), payment=()","Content-Security-Policy":headers["Content-Security-Policy"].replace("http://127.0.0.1:5001;","http://127.0.0.1:5001 wss://generativelanguage.googleapis.com;")}:{};
    return send(200,file.data,file.type,extra);
  });
  server.on('connect',(_,socket)=>socket.destroy()); server.on('upgrade',(_,socket)=>socket.destroy());
  return server;
}
module.exports={createCompetitionDemoServer,FILES,MIME,routeFile};
// Only explicit local review mode. No Firebase startup, hosted API or deployment.
if(require.main===module){
  if(process.argv.length!==3||process.argv[2]!=='--local-review') throw Error('Explicit --local-review required');
  const server=createCompetitionDemoServer(); server.listen(8768,HOST,()=>console.log('Competition candidate local review only: http://127.0.0.1:8768/'));
}
