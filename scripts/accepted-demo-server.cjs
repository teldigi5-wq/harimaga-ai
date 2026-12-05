"use strict";
// Isolated local review server. Not the hosted gateway or the 12C rehearsal launcher.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const HOST = '127.0.0.1';
const ROOT = path.resolve(__dirname, '../Frontend');
const FILES = Object.freeze({
  "ai-assistance/ai-assistance.html": "452461471a4af9bdf8575e1fbd15e82a1c6138722e0192075f30aee911af7de4",
  "assets/images/hero/hero-1.png": "dbf84f3c3c600b9444e614d1921e2baf27f7945dc0f04148eda8cc82c5a5a24b",
  "assets/images/hero/hero-2.png": "f34846c4d3fe7848d3b10e7e48a6860c6c4b46ce072bc6b4445590636b113c08",
  "assets/images/hero/hero-3.png": "a54ca8a9cf757a51368b13d84968c86deef5d2f14c54689a8f757350aae0af2f",
  "assets/images/hero/hero-4.png": "7f248371bfc8c90669740a7c79d001cf5e24dad66e55422bbeb7235d72c73e47",
  "assets/images/logo/header.png": "d58d82a7e2c2180f4cf4b85a25bb320bca8b6b7f0a59018c7f77695445f05144",
  "components/accessibility-panel.html": "3aac90e5b7e38c6887589c087ff0e2329d9ba537670098dfd013d9d892c1044d",
  "components/footer.html": "40da6d206c973da9744139441330b47cf4e8550472ffd133c95f269b403b0000",
  "components/header.html": "19a0e19d1dfab8889b2798f795df68b79d059156a095cb6d4af4851aded27caa",
  "components/notification-panel.html": "7fa874bde22ea798ea0c4d2283bc62fef3b28008bda84cdfc4e4afab4f0a1e1f",
  "css/portal.css": "84fb331d8033db41e41bd09f9b86a070dc58028351e65d3f8aa8fba21322b912",
  "home.html": "1602a3fb7c45fbe9fe751c2e52d796e5dcd5f5b48767d1a01e3dd989d22926f3",
  "index.html": "d11c8d2aa2b9c8bdc36fe3a8beb23169e5d543b8aec13aefb51462fb6245739a",
  "js/integration/account-actions.mjs": "1b85e0ae64c508698011a378ee3ea2f96457cb12b194d71b0dd358343449a78a",
  "js/integration/application-tracking.mjs": "3de0093d60d471d7c14734d1575484407cfed83a9ce9e9854d4513a1e61b49dc",
  "js/integration/harimaga-client.mjs": "bdcc23fe29cac4d09ea8df2c261d5b19d63cae2efd428f834ed663e3c10733ce",
  "js/integration/harimaga-hosted-client.mjs": "0129b200b1e6947e71f20e7db5e16d318caa1ec7b62bf582c2c56eef9aed0670",
  "js/integration/hosted-lifepath-ui.mjs": "c8c5eec397184e0235de0ba83a1094aa01358856345581baf849ffae17c9b9a4",
  "js/integration/lifepath-ui.mjs": "d4209636a3bd7f0ff4eb9bed04c1442a951f9c8f02e591c784a46f42a30623ba",
  "js/integration/officer-queue.mjs": "06e6df7da5d60330179f233a9f82dd8d61ef504439d19a2e475d54dd8a8dc3e3",
  "js/integration/officer-review.mjs": "25f7b682fbc08b77f756d0ecd8528ca0eb66ee0cc7d54f58a2523c9f9415dd59",
  "js/integration/page-bootstrap.mjs": "6bbbc4bbbaf7af600b09b899d2eb056df324273a021e91554aa0a3ed9346c0cf",
  "js/integration/page-environment.mjs": "119a4a45d3ac2ae6787a2a4e0c6f8432af357ac023eb3b373c66978a1469c59c",
  "js/integration/role-navigation.mjs": "3b310f9203a5ca5e9d41cb635380c48ef21264a22208b138558d2ab21d23c45b",
  "js/integration/service-catalog.mjs": "1575fedfe95a9ad928ac16d1425a8b69dd0d34a99bc0a032fa3186b09fa2b127",
  "js/integration/signin-page.mjs": "c381c3fcafba2b6c337c07a7dea4000b62a4313c5f0d1a957e48aa366eb81d63",
  "js/integration/smart-access.mjs": "76ce67029fd9d8bdc5e1abcd99e6bce6474244a8869520bceac5b169562d0afe",
  "js/integration/staff-portal.mjs": "ae9114e3cd771a8501992eea7e2780529a51c1e3bc4a02512b70710d6ccfebd8",
  "js/integration/synthetic-document.mjs": "c8086d953c846734e09c0cef11247e2bf2fb4a8650006436498edee57266b8a5",
  "locales/en.json": "1a0bf253cc3e64f534f1268e0be2355e04230dc986154971a668ddb77f1391e3",
  "locales/si.json": "3a8687bab968f3be3b8466b407608935519e5a6d74402a0d3941e6a93af5591a",
  "locales/ta.json": "65e4336ffd526f4a5a3974721fd370b0dd32c0ab88d782fb13afdab9885f9753",
  "pages/ai-assistance/index.html": "007c0d065b39e399e52ffd63de7909f55db515c15d876840662d2339967ee82a",
  "pages/applications/index.html": "2a645d7cba25d06a601dc2d9132d7e6024b5e38c573bca9e9c71f2292ac00992",
  "pages/appointments/index.html": "9d19999fe16b10ff446423f2bd80cac2164e41d930aef58c1cd43c5654641e6b",
  "pages/authentication/forgot-password.html": "7a9bf99c4523d3d8b5c55d355f11ccd26e1381e15acafa8fc1d457fcc4de516d",
  "pages/authentication/register.html": "85d54b30736b1699058e5706213ed12e0a32858ae85e319fe580ab57d3e817e3",
  "pages/authentication/security.html": "de1084270fc74c127e3c43e5c154191366acf0239e87e1203b90131ac9cbc595",
  "pages/authentication/signin.html": "220a72fc4d1db617c4938dc6082c176554ec061601427582b9b321b9eca95ca3",
  "pages/dashboard/index.html": "8d3df1a2e9ab92bbed5c26c060cb136731e022b3b3473c98f368b7751d336f73",
  "pages/digital-profile.html": "8cd2d2513f91b885d8f248009cafa020f0d1d5ad4454a614c94578bfed8f7e4e",
  "pages/digital-wallet.html": "e54df2a70d997b3a9103939cdde3a62cdd24dddd68bbfa5eda43c535db68c778",
  "pages/emergency/index.html": "b2acf57301533608ab3edb6b01a1335ecab00f21513cc98d0da3eeb5bf3ffd63",
  "pages/feedback/index.html": "e05a38d1fc07297b8ac21f64e1eb1fd09035adbecdd404f3f29406ebaa78f5ab",
  "pages/info/index.html": "a10f637f9e877caaf0f3bcf3837762005d47c56d8de283af5bbfae03073adadf",
  "pages/notifications/index.html": "4dba69c8c2640cd987731c9d66c1d6eb08dda552ef4fcbd765397ff75e313d4a",
  "pages/payments/index.html": "175a2ec66f64a85070c76ab6d1accff6ac597cc91a97650450211fe6f87a85e6",
  "pages/portal/citizen.html": "2ba6b20fbf6070c4acf81b37de2daae1a3bef80b6f4bf3ce9cfc98366805ed96",
  "pages/portal/officer.html": "b85014e44e73de76f6936435f1f34486bf62a7cb015acd51301c7f7bda569c4a",
  "pages/portal/staff.html": "99ad6f53a5184c87dbe7c2fcf756deaa99c807a0f172b402c728b3373ae47d89",
  "pages/services/index.html": "f6ae73ec565266dee1f38a78e1b22ad8482346f3cf7f108f3b45d29193694770",
  "pages/services/online/detail.html": "be041521013b3e53b510ef75f7cfc5fe033e673580aea915059d6734cc56fdbc",
  "pages/services/online/index.html": "956a08f061045c42db34e41756f850da3829bd5f0aebbff82d0c7454ee7c88ea",
  "pages/services/physical/detail.html": "2109bee4e7436137d0cefd36f9cc522dbef35590f3c79e7ae32349fbc4c2ad9c",
  "pages/services/physical/index.html": "1ec60969bd4993df205409f4292586f8d7fe504e37d93abb53459b9a3a55e4db",
  "pages/services/physical/office-profile.html": "1c7025e1f33b4beb7a92603780508a0c9ce4b99fe82eb9465b4e3085d14b08f7",
  "pages/services/physical/passport.html": "ef6eca36462362275c7df5dca415ae7c5106b79e419ce7256e22bcde99e3ce2c",
  "scripts/ai/ai-assistant.js": "f087f559cc791c65f1e939466f87f771dc546ebddf9b5ec34226047b7d89d684",
  "scripts/applications/applications.js": "383bca4493a8d7dca5cb6ce3d67b056fe8614249a1874f9165ad71f7d5cdf8fb",
  "scripts/components/footer.js": "b633de66e0f4ab1bc5c6fdd83cfe04e6b6b708c87901cbe02cf29e37db090bc7",
  "scripts/components/header.js": "eb83880cf10019fd9af8a6c6fd06308afb1e8d877f19664810b9b58add0885af",
  "scripts/components/notifications.js": "4f4639d6ce9fc6a2d8a4b8a53dc053432637f6272bcb37dd439d349e80833646",
  "scripts/core/accessibility.js": "36b5c5b738c9ff986f5a5bf82ef5e8a75ed96b8be8c0497aa4488404dd4b04a8",
  "scripts/core/app.js": "c7f7eabd581f35f35d59bacb744cdd6cfa84a8f5b8de7efa31470344508174d0",
  "scripts/core/component-loader.js": "4a84044bb6f351293711ab9f8ad4f4d518f26c39807fa06573d6b65b87a59747",
  "scripts/core/config.js": "ca4ec455c27e36e681adbb7f29d58784a25f25d959caa0e287dbd4c3507080f6",
  "scripts/core/i18n.js": "2e2fa2dce311d0f1f8d58611b5a1593ee0568b4f21e94d7eeaaaa7e41cdc1d6f",
  "scripts/core/theme.js": "3e9571ccef5deac853e63791de1f2db0c602d1a1c76873ef67bce2d979ba9348",
  "scripts/pages/appointments.js": "383bca4493a8d7dca5cb6ce3d67b056fe8614249a1874f9165ad71f7d5cdf8fb",
  "scripts/pages/authentication.js": "5e418d1f3930b3330dc8af12c3ad41666be31366b01285cf0133af4e8b26525f",
  "scripts/pages/dashboard.js": "383bca4493a8d7dca5cb6ce3d67b056fe8614249a1874f9165ad71f7d5cdf8fb",
  "scripts/pages/digital-profile.js": "78b64f9164b1d4238f6cdfd439e198f0c169c3615cd76945fe1052c7eabb5ebb",
  "scripts/pages/digital-wallet.js": "f340dc309b03df53f45e5179aae99c4b38a9cc13e9247e2641f5a34a449b3738",
  "scripts/pages/emergency.js": "17a6756cbf0049cc8eaced497e6ed780471dff0776ce554c50e106f7ae228ea4",
  "scripts/pages/feedback.js": "17a6756cbf0049cc8eaced497e6ed780471dff0776ce554c50e106f7ae228ea4",
  "scripts/pages/home.js": "2c75c6a1a726803011e5a2b98ff5abbc9f236be952b339ec105aa80e8ff1e594",
  "scripts/pages/info.js": "17a6756cbf0049cc8eaced497e6ed780471dff0776ce554c50e106f7ae228ea4",
  "scripts/pages/notifications.js": "4630a144a2719ce65f080dadee59f520b2c45c1956476ac02ea459926d035623",
  "scripts/pages/payments.js": "17a6756cbf0049cc8eaced497e6ed780471dff0776ce554c50e106f7ae228ea4",
  "scripts/services/services-catalog.js": "efdb430f7dc86f3d55ffa7013b624bb16317e4f86840a367036330d890584809",
  "scripts/utils/dom.js": "e72842e52fcc712db5012b309c3992607c2801d69513d38ebfba70892e68a719",
  "scripts/utils/storage.js": "a5fade12c1409ff62184570931de5b2fb9951e59cceb1e8e245fa36b212c9973",
  "styles/base/global.css": "c2f8bc3590de3ec6d52e9fd41011d93edf4cbf00c07d080ce257b32bd8d2ff05",
  "styles/base/reset.css": "25aea9f48feeceef2a2f5eed7cfd5c47e53a9520aefcabd7a7890618bd33e441",
  "styles/base/typography.css": "7f74412fe39b2412f69c62913d56b827d23919eeb6d5a1b980facd77d159ab06",
  "styles/base/utilities.css": "8a82988049eeb60c09320b4918eab6e5e851a28cef0b5a2ebade856e962c6579",
  "styles/base/variables.css": "e187cdbb8683533ab0231f88cbe36ffbf9d36505bbc62a4968d250843a45ae35",
  "styles/components/accessibility.css": "2441c2962bd191a4c73fc9cd9b1f1f75aa2ab07839dcc4658fdeed75667d245d",
  "styles/components/accordions.css": "cefd888359df1feefce3d4a7d67f46fcd56f462d02a1600a83b685564c28c580",
  "styles/components/alerts.css": "26708f8f61e542255a7be0aa799d483294ad6ec316fcd2b9fda79bef0e5d15f1",
  "styles/components/badges.css": "23cbe89e9e77500baa84e1f7d360bf7a334ca2d037cb3f7fd7cbc8f1d87b46f1",
  "styles/components/breadcrumbs.css": "d53311f294b323de9f9fe28adf71f8a72c3f8644fe391fbb73076c4a3eea1d06",
  "styles/components/buttons.css": "5a7faea012a37943ac83cccc365b04f0357ebec0484b2d18c7f9c91c898d3f68",
  "styles/components/cards.css": "b4ebbf55e33527325b54140c5596534cda8e84fdfa1f921167718cb2ee22a016",
  "styles/components/dropdowns.css": "941c6f95097b1cbe8257db253ec8d692b012ca6f0f1c1fb24105911104da98cd",
  "styles/components/footer.css": "4341c3bea02852e98d9496e3c2e0a68ef747ff171b8f85c59c58a17e312ec78a",
  "styles/components/forms.css": "5dfc873881788b1b2e23ddc85e626ebd3e383d11b8f71e462bee127af2895c0c",
  "styles/components/header.css": "c884c87eb309e136b7e7b6a28b4ed1f9a1a192664c47360020aba41d2020fe2a",
  "styles/components/loaders.css": "8919e6e22fc826990280072bbb2eb167bc4c817a33fe491ce8520c1517bc896c",
  "styles/components/modals.css": "2280fad570cd8d417ef9fbb26b3082c1144b89411557395ccc3583b3787fe239",
  "styles/components/modules.css": "36be639d6ebcb1f5b3112262b8e1e25d6970e95a4e4d658d6555b29ac0e885d8",
  "styles/components/notifications.css": "ea031e7ef768ba98d64674bf62ce8f7b6cac6a522f174103b07c80ec7bd7ad10",
  "styles/components/pagination.css": "428f860432f2db30bfb51463da5483e2e08837c7f9e5eeddc5728bc2bd41851a",
  "styles/components/progress.css": "1e59e6f56185ece28a114227f47abd5ef59effd94147042410a39fad296fedb8",
  "styles/components/search.css": "80e3d7acd3d5267c7442492046b1ee11b2e27e0ab7856c31d0b768416a242729",
  "styles/components/tabs.css": "f8582c93872b2d3be794acd337786bb578326016bc47d9dcdc0b8c22f5063b4a",
  "styles/components/tooltips.css": "25f9ebe2a61507a081e78bb076931466aa315872ba10480bc880ffac54afb6ec",
  "styles/layouts/dashboard.css": "f39ff70d58d4fe3b7d19fdc9c1b5a0971272cf88440270e952728d2fcf960268",
  "styles/layouts/service-detail.css": "bd8159cfd4c8d013256ef2bd754ed0a4330c89ea5af336604c80003d21e82d74",
  "styles/main.css": "268c68b481195a60fedefbe48cf34ab314703f51908334e17506deb3a4ea23b1",
  "styles/pages/ai-assistance.css": "f6e0f45a35ec0a0fa4862f848cad35b82497107101778723519020fa77ab9a86",
  "styles/pages/authentication.css": "ca7675c501a0575f95c7cff2118ce7edd247ff46149ca4bd8f704edbd1b68a93",
  "styles/pages/home.css": "d2293c45d6bce01f5f662666434c7759de971adb7471fcbebdd3385db9831349",
  "styles/pages/services.css": "8e13cb1e0ee118966a033d63b1abafd48544ec95d93a4f2275aa2d4201636ea0",
  "styles/themes/themes.css": "9dc826ef4237be1894a32b7031bca6203645999e080ed4bce3665ca788cbce81"
});
const MIME = Object.freeze({'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png'});
const CSP = "default-src 'none'; script-src 'self' https://www.gstatic.com/firebasejs/13.4.0/; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' http://127.0.0.1:9099 http://127.0.0.1:5001; media-src 'none'; object-src 'none'; frame-src 'none'; worker-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'";
const HEADERS = Object.freeze({'Content-Security-Policy':CSP,'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Permissions-Policy':'camera=(), microphone=(), geolocation=(), payment=()','Cache-Control':'no-store','Cross-Origin-Resource-Policy':'same-origin'});
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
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
    if(!type||data.length!==stat.size||sha(data)!==expected) throw Error('Accepted file integrity mismatch: '+name);
    files.set('/'+name,{data,type});
  }
  if(files.size!==115) throw Error('Unexpected allowlist count');
  files.set('/',files.get('/index.html')); return files;
}
function createAcceptedDemoServer(root=ROOT) {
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
module.exports={createAcceptedDemoServer,FILES,MIME};
// Only explicit local review mode. No Firebase startup, hosted API or deployment.
if(require.main===module){
  if(process.argv.length!==3||process.argv[2]!=='--local-review') throw Error('Explicit --local-review required');
  const server=createAcceptedDemoServer(); server.listen(8768,HOST,()=>console.log('Local source review only: http://127.0.0.1:8768/'));
}
