"use strict";
// Competition candidate local review server. Git blob identities pinned; original SHA-256 server unchanged.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const HOST = '127.0.0.1';
const ROOT = path.resolve(__dirname, '../Frontend');
const FILES = Object.freeze({
  "ai-assistance/ai-assistance.html": "b053ed695d877e15e66c02dcc6b7cd5824bb6dbd",
  "assets/images/hero/hero-1.png": "c1a137b2e44a772b9cef39686db4a3509219ab65",
  "assets/images/hero/hero-2.png": "774cf1e644c407409d8c7f7748d20f34e67528a1",
  "assets/images/hero/hero-3.png": "ac901cfbe13aba10c4a3ee721db1381f56a55a2c",
  "assets/images/hero/hero-4.png": "403137e3c7e7c01b365a5623d16ee343a9273c5d",
  "assets/images/logo/header.png": "198e9ca61fbd85706a07e9048ece58f89503f0c5",
  "components/accessibility-panel.html": "dfee1be63f02bc41ace4caaab844b5cf816cedcb",
  "components/footer.html": "8c37db7b5c97da5acae64db2dcb385987143e5d8",
  "components/header.html": "c574289da4c9d276a9af99d462401c9d7324b830",
  "components/notification-panel.html": "92c89124f9848d7165dbf88fb3838c97e6304814",
  "css/portal.css": "88ca532c6051b3bebd91be9f1ff9727af4039493",
  "home.html": "cd1b8164eee524814c9beb0056890499de0f1d7f",
  "index.html": "b850ec70abaa265c0014d359fb33847e88f126b2",
  "js/integration/account-actions.mjs": "6fe481c9a9ab2ea5b4ae00e07ae124b6c3bab1df",
  "js/integration/application-tracking.mjs": "37be226c844110307f2a8c542a184f5588446460",
  "js/integration/harimaga-client.mjs": "bde9e55945e65bd39a025656b13101c40569cf70",
  "js/integration/harimaga-hosted-client.mjs": "ddef28556f22eec40fe7103a15487aaab5806025",
  "js/integration/hosted-lifepath-ui.mjs": "a21cc27250b9275448060f348ba6b39bd0ba24fa",
  "js/integration/lifepath-ui.mjs": "f058594c6649b0f0edd3bb89d004454a740611fa",
  "js/integration/officer-queue.mjs": "f25153ffed05dc949da8167c305df7c75315e1d5",
  "js/integration/officer-review.mjs": "d2928a00f2934285a25d1e4a12c5c649ecc282ac",
  "js/integration/page-bootstrap.mjs": "f74e4beca45b34e910966b7eca4a3e8a6c714e12",
  "js/integration/page-environment.mjs": "63ca39a43b386da04b6b7d1b7ec4d53703c96efa",
  "js/integration/role-navigation.mjs": "e2071e92de2a5cefe211ae3412c4e8c10f197da6",
  "js/integration/service-catalog.mjs": "c06bc81471bc44ef69ddf1167ff6f45b34561022",
  "js/integration/signin-page.mjs": "7e3670a215b83c33994cf64883b6fa2226245f0f",
  "js/integration/smart-access.mjs": "3c8467dffab1386a88072436775c10d013de2615",
  "js/integration/staff-portal.mjs": "49296d2d043f14c46b170957e11aca4157f8314f",
  "js/integration/synthetic-document.mjs": "6202f36ff069797105ca2b243b3fe61a837fed37",
  "locales/en.json": "7300c4ae1395d2d5b236a894af0bb7c098c20412",
  "locales/si.json": "a64eb0500f000cb1ee31b0bd59e16622257137a3",
  "locales/ta.json": "bd2393e53586f462b3b6578b4273078ef9214ec2",
  "pages/ai-assistance/index.html": "58c06cf78604dae1cbe8da60f099e050b14d518b",
  "pages/applications/index.html": "2d547e20b11ef6fa20d9f12a7818090b86ec500b",
  "pages/appointments/index.html": "a0a94833820a782f5ad3f42c3b49b98632aaf6a6",
  "pages/authentication/forgot-password.html": "42e470017105b9723c6cbad209687ff4d860135c",
  "pages/authentication/register.html": "99cbe1bab223f671d46e4c8f52e6494098b0f118",
  "pages/authentication/security.html": "36c47eff2114149fbca0547daed011468399ff88",
  "pages/authentication/signin.html": "3d7b1018486a228ccf5fb68809e9b0466ad327d8",
  "pages/dashboard/index.html": "35172a774e89fc45531ed22d6646cf69df07ba20",
  "pages/digital-profile.html": "582ccdc1488f3378f62a91f7abf0324dd8ce16db",
  "pages/digital-wallet.html": "71fabb67d981b4b2452bcd553439804686a69fb4",
  "pages/emergency/index.html": "d819af7e5ba7367214f19ef666b9f6fbb6c44c6a",
  "pages/feedback/index.html": "a33921e14e9a56109d861be594fcad34a2c23311",
  "pages/info/index.html": "0f46b0c86d2f67e7b3b3518c2071870e2c53ec32",
  "pages/notifications/index.html": "bbc9a4aa334291656409dd58cb3eb770ea3b55bd",
  "pages/payments/index.html": "04c7c8a92b3d355a7daa39b9d7f072905b9cc854",
  "pages/portal/citizen.html": "8ac99920a98a4bfc9200a7c2c98faccf63e0810f",
  "pages/portal/officer.html": "2b857fb3e9c75553884254a68516e4276086f586",
  "pages/portal/staff.html": "b3f8ccb26e5bbcfded7c4f60481c9117db3df05b",
  "pages/services/index.html": "286b4c55cf88ecea54629d3be0a948cf1d598039",
  "pages/services/online/detail.html": "0bd46733acd2071b1facd7b66fe34a07e91d1121",
  "pages/services/online/index.html": "c940eb11a12ea8d37e52bbd52d058ea25e7fc87b",
  "pages/services/physical/detail.html": "7ad0af5d985710a805fc10f3b1212d293a70c55b",
  "pages/services/physical/index.html": "0ae4137384c6eee2307cca317c5d112b7fff1af9",
  "pages/services/physical/office-profile.html": "afbd05179151d281b6ac40f6788ee3b4a33a49d2",
  "pages/services/physical/passport.html": "29d23923246dd50a5da447ab56c5d19be738b88c",
  "scripts/ai/ai-assistant.js": "704e53ba034df4a49a9c267a48867b55c35c146f",
  "scripts/applications/applications.js": "d6888f8e2efb4513ef9326cf17da4140d5929f02",
  "scripts/components/footer.js": "0581f1244c9e11de0c2ff87d342cc193e53940c4",
  "scripts/components/header.js": "2ecb992673fa9665e225567cc520e5896552520a",
  "scripts/components/notifications.js": "83da7e8e4f6254310096fa7b283b40148d2355bd",
  "scripts/core/accessibility.js": "2baf0c575a243d2685c7d832fbcc1e9cad404cb0",
  "scripts/core/app.js": "a98e8730b2fbde911521944d7f11ba82e2c62df2",
  "scripts/core/component-loader.js": "7ea07a7761350acbcfdc57bef2358282e351b5f4",
  "scripts/core/config.js": "353154da6b5d75769e5251645fc04b90abb3228a",
  "scripts/core/i18n.js": "9aa7f9fe63a8b7fbb569ee32fc39683ff2a35778",
  "scripts/core/theme.js": "0d2e41a46d918be6d9f27c575c503d622b1f1c32",
  "scripts/pages/appointments.js": "d6888f8e2efb4513ef9326cf17da4140d5929f02",
  "scripts/pages/authentication.js": "cd6f4a791fd125238ea87693fb9c5b9cc25cdeea",
  "scripts/pages/dashboard.js": "d6888f8e2efb4513ef9326cf17da4140d5929f02",
  "scripts/pages/digital-profile.js": "76b2dda5ea308ff5a99c46fd50f93ad7d2f8697c",
  "scripts/pages/digital-wallet.js": "2611bac15b200a5eb2f6f996933bc95f21f565d0",
  "scripts/pages/emergency.js": "4d3a081c8cc9dae731d1a29390dc73940044e125",
  "scripts/pages/feedback.js": "4d3a081c8cc9dae731d1a29390dc73940044e125",
  "scripts/pages/home.js": "417f6def290fd80fa62c683fcd9b120ff711bd79",
  "scripts/pages/info.js": "4d3a081c8cc9dae731d1a29390dc73940044e125",
  "scripts/pages/notifications.js": "2ce06a4177e1c5002f01ab9bd2c3928ef4629f45",
  "scripts/pages/payments.js": "4d3a081c8cc9dae731d1a29390dc73940044e125",
  "scripts/services/services-catalog.js": "2b00e6eecce8e6adfc29923cb82b84bedb925b78",
  "scripts/utils/dom.js": "518376a8a2e1ac90e027540e7c15dc71e85cc721",
  "scripts/utils/storage.js": "c0ad021e7ad4cc823e710c3e78b543a2eb2b267a",
  "styles/base/global.css": "06bafb4a11a716a7e3ee1c9a22171335a97e3434",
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
  "styles/components/footer.css": "2a4a6758bf1ace4fbebc30edb077278ccb5a7dde",
  "styles/components/forms.css": "4001fceaa1938e19d7205768a56c55695fbf3538",
  "styles/components/header.css": "cbdfe4cfcaaacf2ae7f138dcc274ad39b53979b9",
  "styles/components/loaders.css": "6cfdb168f3e116c95bffc8d783f91bdf7f36e6c5",
  "styles/components/modals.css": "8b70325c6198bd1136811464f6c36906aa3a04b0",
  "styles/components/modules.css": "6a74fde3a4f5f0bba3e4cc3e4bb60d1de48d9948",
  "styles/components/notifications.css": "12fba7ed52f99d5890e05ce8623692d7e587630d",
  "styles/components/pagination.css": "a48901a1e1bdf30e8c96bc47a691e7357cfe2536",
  "styles/components/progress.css": "bbb4b9c304bfc476a115ecf9c7337355fe86230e",
  "styles/components/search.css": "5edac65a3100dfa32a83c0d71b9d62cc638cea59",
  "styles/components/tabs.css": "8265da8ed49889afb7b7c9087b1e114afcf5e4c0",
  "styles/components/tooltips.css": "79e000f90f8a4754b9c2fdb6b38a3695b84d4e43",
  "styles/layouts/dashboard.css": "fda62e22df1e0d053d11861b90f6cae921b419b5",
  "styles/layouts/service-detail.css": "01c9d93b1668066a3715d89c30d851bc08b392b5",
  "styles/main.css": "7506d220cdd444adc71ca43acf6b65593bd2cacc",
  "styles/pages/ai-assistance.css": "eaa5143d24bab13ac985110826e3113b7310fac6",
  "styles/pages/authentication.css": "e043575d8dd8f8b78ec29e05196b427a663afb88",
  "styles/pages/home.css": "654c8afc923c14890a4529573c190ccbaa991876",
  "styles/pages/services.css": "73d8e9bfbe3c8f9da4ff228d6edca6f352657f91",
  "styles/themes/themes.css": "fcd44f167299b99c584aaf1dc239124f99d89f8c"
});
const MIME = Object.freeze({'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png'});
const CSP = "default-src 'none'; script-src 'self' https://www.gstatic.com/firebasejs/13.4.0/; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' http://127.0.0.1:9099 http://127.0.0.1:5001; media-src 'none'; object-src 'none'; frame-src 'none'; worker-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'";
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
  if(files.size!==115) throw Error('Unexpected allowlist count');
  files.set('/',files.get('/index.html')); return files;
}
function createCompetitionDemoServer(root=ROOT) {
  const files=loadFiles(root);
  const server=http.createServer({maxHeaderSize:16384,requestTimeout:10000,headersTimeout:5000,keepAliveTimeout:1000},(req,res)=>{
    const send=(status,data,type='text/plain; charset=utf-8',extra={})=>{res.writeHead(status,{...HEADERS,...extra,'Content-Type':type,'Content-Length':data.length,'Connection':'close'});res.end(req.method==='HEAD'?undefined:data);};
    const fail=(status,msg,extra)=>send(status,Buffer.from(msg+'\n'),'text/plain; charset=utf-8',extra);
    const expected=HOST+':'+req.socket.localPort;
    const hosts=req.rawHeaders.filter((_,i)=>i%2===0).filter(x=>x.toLowerCase()==='host');
    if(req.socket.remoteAddress!==HOST||hosts.length!==1||req.headers.host!==expected||(req.headers.origin!==undefined&&req.headers.origin!=='http://'+expected)) return fail(403,'Forbidden');
    if(!['GET','HEAD'].includes(req.method)) return fail(405,'Method not allowed',{Allow:'GET, HEAD'});
    if(req.headers['transfer-encoding']!==undefined||(req.headers['content-length']!==undefined&&req.headers['content-length']!=='0')) return fail(400,'Request body not allowed');
    // Exact raw URL match: no decoding, path normalization, query or wildcard routing.
    const file=files.get(req.url); if(!file) return fail(404,'Not found');
    return send(200,file.data,file.type);
  });
  server.on('connect',(_,socket)=>socket.destroy()); server.on('upgrade',(_,socket)=>socket.destroy());
  return server;
}
module.exports={createCompetitionDemoServer,FILES,MIME};
// Only explicit local review mode. No Firebase startup, hosted API or deployment.
if(require.main===module){
  if(process.argv.length!==3||process.argv[2]!=='--local-review') throw Error('Explicit --local-review required');
  const server=createCompetitionDemoServer(); server.listen(8768,HOST,()=>console.log('Competition candidate local review only: http://127.0.0.1:8768/'));
}
