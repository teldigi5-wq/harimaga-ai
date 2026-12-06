"use strict";
// Competition candidate local review server. Git blob identities pinned; original SHA-256 server unchanged.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const HOST = '127.0.0.1';
const ROOT = path.resolve(__dirname, '../Frontend');
const FILES = Object.freeze({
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
  "components/header.html": "ccca4365615f0b9140a2800994ceecee097dee35",
  "components/notification-panel.html": "92c89124f9848d7165dbf88fb3838c97e6304814",
  "data/documents.json": "323a9ad73410dd2704606b8c178a21d046f30a36",
  "data/offices.json": "91fc3dbf60a80712f7735bf43130800004cb3090",
  "data/services.json": "b3d5648a5afb22b6f84ff735e0c1f7d8e8a73679",
  "home.html": "79037364700b1bfacefe97dbca2a7af068382651",
  "index.html": "1ce9b22edb03dd59ce10906b8aa172b420986b05",
  "js/integration/account-actions.mjs": "6fe481c9a9ab2ea5b4ae00e07ae124b6c3bab1df",
  "js/integration/application-tracking.mjs": "37be226c844110307f2a8c542a184f5588446460",
  "js/integration/browser-bootstrap.mjs": "64dbbcdd48b288febb48330c29b12fe77f59322c",
  "js/integration/harimaga-client.mjs": "bde9e55945e65bd39a025656b13101c40569cf70",
  "js/integration/harimaga-hosted-client.mjs": "ddef28556f22eec40fe7103a15487aaab5806025",
  "js/integration/hosted-lifepath-ui.mjs": "a21cc27250b9275448060f348ba6b39bd0ba24fa",
  "js/integration/lifepath-ui.mjs": "f058594c6649b0f0edd3bb89d004454a740611fa",
  "js/integration/lifepath-view.mjs": "beee34a198df7c1419c7be3ff973cd13320fafca",
  "js/integration/officer-queue.mjs": "f25153ffed05dc949da8167c305df7c75315e1d5",
  "js/integration/officer-review.mjs": "d2928a00f2934285a25d1e4a12c5c649ecc282ac",
  "js/integration/page-bootstrap.mjs": "f74e4beca45b34e910966b7eca4a3e8a6c714e12",
  "js/integration/page-environment.mjs": "63ca39a43b386da04b6b7d1b7ec4d53703c96efa",
  "js/integration/role-navigation.mjs": "e2071e92de2a5cefe211ae3412c4e8c10f197da6",
  "js/integration/service-catalog.mjs": "e6b21d2ec0e4aa484797b91bbcc279d47965a837",
  "js/integration/signin-page.mjs": "48c0b034dfc8716fc407132865fc14a241b8bfb5",
  "js/integration/smart-access.mjs": "3c8467dffab1386a88072436775c10d013de2615",
  "js/integration/staff-portal.mjs": "49296d2d043f14c46b170957e11aca4157f8314f",
  "js/integration/synthetic-document.mjs": "6202f36ff069797105ca2b243b3fe61a837fed37",
  "locales/en.json": "b390ed1ca82ac87fcf790cdef1197aabc8c1d7dd",
  "locales/si.json": "50b11fbc8bbf2aa3468e346444eed94a6cc06c99",
  "locales/ta.json": "82d276a68873f8b3b59203254b35bea2a757f1ec",
  "pages/ai-assistance/index.html": "a9577045a4038a8021c43e9c40981209c92144ba",
  "pages/applications/index.html": "6c2380b35b1955f8640883cfdcec26956bdd7620",
  "pages/appointments/index.html": "c38ae7acaa1a7f35ef9c832baa1a45bd8a4f2e54",
  "pages/authentication/forgot-password.html": "f4fee931f974a2395372c21d3da632ee22bde376",
  "pages/authentication/register.html": "c98066b8dc0ddd215bf36815e511369f1bbd035a",
  "pages/authentication/security.html": "eb9699696c4ac787670714f1880fca263ab819a3",
  "pages/authentication/signin.html": "a36e760c8f40b2e14ae38ed68b6a03d3b17a8849",
  "pages/dashboard/index.html": "8e40aabba0a18e5b16b45b91a2cbd753732b627b",
  "pages/digital-profile.html": "3a59ca1a16859fc620d38ad366f0e9e94506ed2d",
  "pages/digital-wallet.html": "2be75c41d4e72bee62f4e0af772b90de87e99ec2",
  "pages/emergency/index.html": "eaf854c6caa9cf2d9f75dd8e6964a4bce7c0b101",
  "pages/feedback/index.html": "b2314948c27e7ddc125bc94529b6dfb89a664711",
  "pages/info/index.html": "2b1268abfd1d6ecf06134a6c8d6b3d267e1c1dd0",
  "pages/info/privacy-policy.html": "ffe254e65d62e4959c0c1871b2d1c93884d24946",
  "pages/info/terms-and-conditions.html": "328f1acd3eab39fdfebf444a486f31aeb1773d65",
  "pages/notifications/index.html": "ef96b52d86542c0a06fafaa98f9ddfbd15ad3e60",
  "pages/payments/index.html": "e1d0d21460d835d73f63deefabcb1c21d9a66e03",
  "pages/portal/officer.html": "2b857fb3e9c75553884254a68516e4276086f586",
  "pages/portal/staff.html": "b3f8ccb26e5bbcfded7c4f60481c9117db3df05b",
  "pages/services/index.html": "6a7d3b278177d193265fb10d8e68ed223f84810f",
  "pages/services/online/detail.html": "99da68aeac6cd3012cd9040944da3a056171118a",
  "pages/services/online/index.html": "2d5e7d76d9e2f3650b6cb9bf842b710234138972",
  "pages/services/physical/detail.html": "f22efb56017e2b82f85f932bc0f9aba33ccae778",
  "pages/services/physical/index.html": "4a7ae34dc14a3be152e86cbbc1728824d61065e9",
  "pages/services/physical/office-profile.html": "a588529e533020b402870fa409bec310bf71b9f1",
  "pages/services/physical/passport.html": "37bdce0ce17f7416392c7ff6be903dec0f6f0041",
  "scripts/ai/ai-assistant.js": "47c78a30e09c0e08ac7c8678694f2056f433c955",
  "scripts/applications/applications.js": "4b2867dd644b98fd2d557c78b8f8fb513654d93a",
  "scripts/components/footer.js": "0581f1244c9e11de0c2ff87d342cc193e53940c4",
  "scripts/components/header.js": "3368054870dd7f366ecb14e125712fca808f1412",
  "scripts/components/notifications.js": "4c27129dfe493476f2289731857afdfe15863e26",
  "scripts/core/accessibility.js": "21915171b53e43a4a4d93233946eb4539e91ec5d",
  "scripts/core/app.js": "d4e2c19e43ea754ae4d4d865cf1eb681bc4333ef",
  "scripts/core/component-loader.js": "60383f9743da91a2a680cfbbc4a61f89bf34f5f7",
  "scripts/core/config.js": "ee742ba479af6fcb59a6aedcf490094ee8ebb846",
  "scripts/core/i18n.js": "7e40367af84c67ef26c572a933fc57690a2ae112",
  "scripts/core/prepaint.js": "ea414dde7657a80da4d27821abd4bfbcca0ddc10",
  "scripts/core/theme.js": "d90e0cba0d4fb07a2cc7088db2d462f656d9a201",
  "scripts/modules/ai-assistance/robot-3d.js": "8453a7eaec2a79cdf8a4a24c4048d24318808f0d",
  "scripts/pages/appointments.js": "ba672206ba041ac503ddeb2aa4f3b1707341bc41",
  "scripts/pages/authentication.js": "bbd3824fcc596eda37b91c0480e135f3f76818e7",
  "scripts/pages/dashboard.js": "c860c7aeea6b806c936638c533a2f7fb252c6803",
  "scripts/pages/digital-profile.js": "607e3dcaf6939f7ecf0166fdd882e4125c3b2048",
  "scripts/pages/digital-wallet.js": "b05d3a9aac837145e374b08eb91efcc5dec6b06d",
  "scripts/pages/emergency.js": "bda86af6d0aada0cf4c79619acd7f1ee72b31a9f",
  "scripts/pages/feedback.js": "cc24d1859905ddc1b95a6ad572e992ad8a7688a4",
  "scripts/pages/home.js": "37c86283aec37521ae70ea4f9b449dacffa8a020",
  "scripts/pages/info.js": "7ad442fa292549bd57931800467353452f5a4fc0",
  "scripts/pages/legal.js": "70ac7d7bb36e6926abb307a9ef0f2c83da1fbe26",
  "scripts/pages/notifications.js": "ffa05dd075809fe25ac1353880b633a3ebc984aa",
  "scripts/pages/payments.js": "47a1e43fb0ac268bae76fcbf7d7df89b1586bc03",
  "scripts/pages/signin.js": "e809083f1f8e7dd5ecbfc7ba7d95cad4768a53ef",
  "scripts/services/map-service.js": "71c9c5c42635df3bb5c893b5a35f40f3676a95c1",
  "scripts/services/office-profile.js": "b1dac4d29fe24ae61c86e191910f48acbe990f4f",
  "scripts/services/online-service.js": "a988861b8d2728d3dab2cc6406f9860a76502659",
  "scripts/services/physical-service.js": "1dc69f0b9abcb98fb9c8edf28e38fb5b112e8e61",
  "scripts/services/physical/passport.js": "235f316273518135a953324edb9b7d1af1039871",
  "scripts/services/services-catalog.js": "06f08912b52b90139e8f101083f999f5eb7ac720",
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
  "styles/components/cards.css": "76f6ab2fff092868f4b1c05b790967b76204a4c1",
  "styles/components/dropdowns.css": "2867d0fa54e51dec5efa762340d2dbda0743b22d",
  "styles/components/footer.css": "2ce0d0ba2ac23b1ab9cd40e88cef3615c4b334b7",
  "styles/components/forms.css": "4001fceaa1938e19d7205768a56c55695fbf3538",
  "styles/components/header.css": "cbdfe4cfcaaacf2ae7f138dcc274ad39b53979b9",
  "styles/components/loaders.css": "0c8b36ddd731928ba8a78c2067a8a3eb5a073320",
  "styles/components/modals.css": "8b70325c6198bd1136811464f6c36906aa3a04b0",
  "styles/components/modules.css": "6a74fde3a4f5f0bba3e4cc3e4bb60d1de48d9948",
  "styles/components/notifications.css": "b18ce55934a056d6633fe60d9270c65f093bb9b3",
  "styles/components/pagination.css": "20ba9a7dcc39abb7705e8cfc3e04f822d8f74391",
  "styles/components/progress.css": "e6aa5ec028b4b8b885edc32af2428315f2d386a8",
  "styles/components/search.css": "5edac65a3100dfa32a83c0d71b9d62cc638cea59",
  "styles/components/tabs.css": "ffbafc209693fe1d44919db04ccb883afce1ed77",
  "styles/components/tooltips.css": "79e000f90f8a4754b9c2fdb6b38a3695b84d4e43",
  "styles/layouts/dashboard.css": "352ec1be23e4221d256b90746b938d38a763a169",
  "styles/layouts/service-detail.css": "01c9d93b1668066a3715d89c30d851bc08b392b5",
  "styles/main.css": "78133fdc24ab906039de43ca9a6a6b4399f05dd9",
  "styles/pages/ai-assistance.css": "4d18695961d91ee373f52bff7ba37901bca7dfeb",
  "styles/pages/applications.css": "282efdace2b38a4f0f2be398311d8c5b31ab9c2d",
  "styles/pages/authentication.css": "7868a78a30abeeafdc26ce7f333a85e1a97095fe",
  "styles/pages/digital-profile.css": "3b5484e29213d9b97a90ab8f446836bb7dd2cff1",
  "styles/pages/digital-wallet.css": "bb9c1bcf6e2bc6b73ed18c02c930023971cf8b1c",
  "styles/pages/home.css": "a8e9423a042bd90c85320afc2f06ac89851bb8aa",
  "styles/pages/legal.css": "7a0dc0f751f290a865794c9ad0b69d35b1065daa",
  "styles/pages/services.css": "73d8e9bfbe3c8f9da4ff228d6edca6f352657f91",
  "styles/pages/services/physical/passport.css": "742b59a3b9c3bd8ffcce203eadfd8efa41862875",
  "styles/themes/themes.css": "f7723806fa1aa7f395c85db3632fc347565436e7"
});
const MIME = Object.freeze({'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.glb':'model/gltf-binary','.pdf':'application/pdf'});
const CSP = "default-src 'none'; script-src 'self' https://www.gstatic.com/firebasejs/13.4.0/ https://cdn.jsdelivr.net/npm/three@0.180.0/; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.7.2/; img-src 'self' data: blob:; font-src 'self' https://fonts.gstatic.com https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.7.2/; connect-src 'self' http://127.0.0.1:9099 http://127.0.0.1:5001; media-src 'none'; object-src 'none'; frame-src 'none'; worker-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'";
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
  if(files.size!==147) throw Error('Unexpected allowlist count');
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
    const file=files.get(routeFile(req.url)); if(!file) return fail(404,'Not found');
    return send(200,file.data,file.type);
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
