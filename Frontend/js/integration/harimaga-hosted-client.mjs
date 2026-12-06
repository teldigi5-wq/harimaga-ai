import { pageMode } from './page-environment.mjs';
// Hosted-only transport. Firebase Auth is the sole credential store.
// Token claims select a route; only the server's verified context grants a session.
const PROJECT = 'harimaga-ai-2026';
const APP = 'harimaga-hosted-integration';
const APP_ID = '1:264621065156:web:1c87e71e5b25a9246f9a91';
// Only routine citizen discovery and context reads use reusable tokens.
const REUSABLE_PATHS = new Set(["/api/call/verifyBackendAccess","/api/call/getAccessContext","/api/call/listServices","/api/call/getServiceCategories","/api/call/getServiceRequirements","/api/call/listAppointmentSlots"]);
export function requiresLimitedUseToken(path){return !REUSABLE_PATHS.has(path);}
const MARKER = 'harimaga:hosted-restore-permitted:v1';
const CITIZEN = new Set(['verifyBackendAccess','getAccessContext','createAssessment','listServices','getServiceCategories','getServiceRequirements','evaluateServiceRequirements','uploadDocument','replaceDocument','getDocument','verifyDocumentConsistency','assessApplicationReadiness','submitApplication','listMyApplications','getMyApplicationStatus','getMyApplicationNotifications','listAppointmentSlots','reserveAppointment','getMyAppointment','cancelAppointment','getMyAppointmentQueue','planLifePath','acceptStaffInvitation']);
const OFFICER = new Set(['getAccessContext','claimApplicationReview','getApplicationReviewEvidence','completeApplicationReview','listDepartmentApplications','getDepartmentAppointmentQueue','advanceAppointmentQueue']);
const ADMIN = new Set(['getAccessContext','inviteStaff','approveStaff','activateStaff','revokeStaff','revokeBootstrapAdministrator']);
const DEPARTMENTS = new Set(['department_immigration_emigration','department_registrar_general','department_motor_traffic']);
const FIXTURES = new Set(['en_nic_loss','en_birth_missing','en_ambiguous','si_nic_loss','ta_passport_renew','en_injection']);
const ERRORS = new Map([['INVALID_ARGUMENT',[400,405,413]],['UNAUTHENTICATED',[401]],['PERMISSION_DENIED',[403]],['NOT_FOUND',[404]],['ALREADY_EXISTS',[409]],['ABORTED',[409]],['FAILED_PRECONDITION',[400,503]],['RESOURCE_EXHAUSTED',[429]],['DEADLINE_EXCEEDED',[408,504]],['UNAVAILABLE',[503]],['DATA_LOSS',[500]],['INTERNAL',[500]]]);
const AUTH_CODES = new Set(['auth/invalid-credential','auth/wrong-password','auth/user-not-found','auth/user-disabled','auth/invalid-email','auth/email-already-in-use','auth/weak-password','auth/network-request-failed','auth/too-many-requests','auth/user-token-expired','auth/invalid-user-token']);
const LOCAL_CODES = new Set(['client/environment-denied','client/invalid-config','client/invalid-persistence','client/already-initialized','client/session-storage-unavailable','client/auth-busy','client/session-not-ready','client/session-exists','client/invalid-credentials','client/email-unverified','client/invalid-context','client/session-changed','client/restore-already-attempted','client/unauthenticated','client/endpoint-denied','client/invalid-request','client/invalid-response','client/deadline-exceeded','client/request-failed','client/app-check-unavailable']);
const error = code => Object.assign(new Error('The HARIMAGA request could not be completed.'), {code});
const fail = code => { throw error(code); };
const safe = e => error(AUTH_CODES.has(e?.code) || LOCAL_CODES.has(e?.code) || [...ERRORS.keys()].some(k=>e?.code==='functions/'+k.toLowerCase().replaceAll('_','-')) ? e.code : 'client/request-failed');
const plain = v => v !== null && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype;
const exact = (v,keys) => plain(v) && Reflect.ownKeys(v).length===keys.length && keys.every(k=>Object.hasOwn(v,k) && Object.hasOwn(Object.getOwnPropertyDescriptor(v,k),'value'));
const bytes = v => new TextEncoder().encode(v).length;
const validUid = uid => typeof uid==='string' && /^[A-Za-z0-9_-]{1,128}$/.test(uid);
const allowed = role => role==='citizen'?CITIZEN:role==='officer'?OFFICER:role==='admin'?ADMIN:new Set();
const route = (role, endpoint) => endpoint==='getAccessContext' && role!=='citizen' ? '/api/staff/getStaffAccessContext' : '/api/'+(role!=='citizen'||endpoint==='acceptStaffInvitation'?'staff':'call')+'/'+endpoint;
function checkOrigin(origin) {
    if (pageMode(origin) !== 'hosted') fail('client/environment-denied');
    if(typeof globalThis.location?.origin==='string' && globalThis.location.origin!==origin) fail('client/environment-denied');
}
function configOf(config) {
    if(!exact(config,['apiKey','projectId','authDomain','appId']) || config.projectId!==PROJECT || config.authDomain!==PROJECT+'.firebaseapp.com' || typeof config.apiKey!=='string' || !/^[A-Za-z0-9_-]{20,200}$/.test(config.apiKey) || config.appId!==APP_ID) fail('client/invalid-config');
    return Object.freeze({...config});
}
function contextOf(raw,uid,hint,version) {
    const staff=hint!=='citizen';
    if(!exact(raw,staff?['uid','role','departmentId','authorizationVersion']:['authenticated','uid','role','departmentId']) || raw.uid!==uid || raw.role!==hint || (staff?raw.authorizationVersion!==version:raw.authenticated!==true) || (hint==='officer'?!DEPARTMENTS.has(raw.departmentId):raw.departmentId!==null)) fail('client/invalid-context');
    return Object.freeze({authenticated:true,uid,role:hint,departmentId:raw.departmentId});
}
async function readResponse(response, target) {
    if(!response || response.redirected || (response.url && response.url!==target) || !/^application\/json(?:;\s*charset=utf-8)?$/i.test(response.headers?.get('content-type')??'') || !/(?:^|,)\s*no-store\s*(?:,|$)/i.test(response.headers?.get('cache-control')??'') || !response.body) fail('client/invalid-response');
    const declared=response.headers.get('content-length');
    if(declared!==null && (!/^\d{1,9}$/.test(declared)||Number(declared)>1048576)) fail('client/invalid-response');
    const reader=response.body.getReader();let total=0,complete=false;const chunks=[];
    try {
        for(;;){const part=await reader.read();if(part.done){complete=true;break;}if(!(part.value instanceof Uint8Array)||chunks.length>=4096||(total+=part.value.byteLength)>1048576)fail('client/invalid-response');chunks.push(part.value);}
        const body=new Uint8Array(total);let offset=0;for(const chunk of chunks){body.set(chunk,offset);offset+=chunk.byteLength;}
        let value;try{value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(body));}catch{fail('client/invalid-response');}
        if(response.status===200 && exact(value,['result']))return value.result;
        if(exact(value,['error'])&&exact(value.error,['status','message'])&&ERRORS.get(value.error.status)?.includes(response.status))fail('functions/'+value.error.status.toLowerCase().replaceAll('_','-'));
        fail('client/invalid-response');
    } finally {if(!complete){try{void reader.cancel().catch(()=>{});}catch{}}try{reader.releaseLock();}catch{}}
}
export function createHostedHarimagaClient({appSdk,authSdk,appCheckSdk,appCheckSiteKey,firebaseConfig,origin=globalThis.location?.origin,sessionPersistence='memory',tabStorage,fetchImpl=globalThis.fetch,timeoutMs=60000}={}) {
    checkOrigin(origin);const config=configOf(firebaseConfig);
    if(!['memory','tab'].includes(sessionPersistence)||typeof fetchImpl!=='function'||!Number.isSafeInteger(timeoutMs)||timeoutMs<1||timeoutMs>60000)fail('client/invalid-config');
    const tab=sessionPersistence==='tab';const persistence=tab?authSdk?.browserSessionPersistence:authSdk?.inMemoryPersistence;
    if(!persistence)fail('client/invalid-persistence');
    if(appSdk.getApps().some(a=>a.name===APP))fail('client/already-initialized');
    let storage=null;
    if(tab){try{storage=tabStorage??globalThis.sessionStorage;if(!['getItem','setItem','removeItem'].every(k=>typeof storage?.[k]==='function'))throw Error();storage.getItem(MARKER);}catch{fail('client/session-storage-unavailable');}}
    // Never accept a debug provider or debug token in the hosted environment.
    if(typeof appCheckSiteKey!=='string'||!/^[A-Za-z0-9_-]{20,200}$/.test(appCheckSiteKey)||
        !['initializeAppCheck','ReCaptchaEnterpriseProvider','getToken','getLimitedUseToken'].every(k=>typeof appCheckSdk?.[k]==='function')||
        (globalThis.FIREBASE_APPCHECK_DEBUG_TOKEN!==undefined&&globalThis.FIREBASE_APPCHECK_DEBUG_TOKEN!==false)) fail('client/app-check-unavailable');
    const app=appSdk.initializeApp(config,APP);
    let appCheck;
    try {appCheck=appCheckSdk.initializeAppCheck(app,{provider:new appCheckSdk.ReCaptchaEnterpriseProvider(appCheckSiteKey),isTokenAutoRefreshEnabled:true});}
    catch {fail('client/app-check-unavailable');}
    if(!appCheck)fail('client/app-check-unavailable');
    const auth=authSdk.initializeAuth(app,{persistence});
    async function attestation(operationPath){
        let response;try{response=requiresLimitedUseToken(operationPath)?await appCheckSdk.getLimitedUseToken(appCheck):await appCheckSdk.getToken(appCheck,false);}catch{fail('client/app-check-unavailable');}
        const token=response?.token;
        if(typeof token!=='string'||token.length>16384||!(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/).test(token))fail('client/app-check-unavailable');
        return token;
    }
    let session=null,userRef=null,version=null,generation=0,busy=false,ready=!tab,restored=false;
    const requests=new Set();
    function clearSession(){session=null;userRef=null;version=null;generation++;for(const c of requests)c.abort();}
    function getSession(){return ready&&!busy&&session&&auth.currentUser===userRef&&userRef?.emailVerified===true?session:null;}
    function idle(){if(busy)fail('client/auth-busy');}
    function credentials(email,password){if(typeof email!=='string'||!email.trim()||email.length>320||typeof password!=='string'||!password||password.length>4096)fail('client/invalid-credentials');return email.trim();}
    function newAccount(){idle();if(!ready)fail('client/session-not-ready');if(auth.currentUser||session)fail('client/session-exists');}
    async function cleanup(){clearSession();let failed=false;if(tab){try{storage.removeItem(MARKER);if(storage.getItem(MARKER)!==null)throw Error();}catch{failed=true;}}try{await authSdk.signOut(auth);if(auth.currentUser)throw Error();}catch{failed=true;}if(failed){ready=false;fail('client/request-failed');}}
    function permit(){if(tab){storage.setItem(MARKER,'1');if(storage.getItem(MARKER)!=='1')fail('client/session-storage-unavailable');}}
    function assertUser(user,g){if(auth.currentUser!==user||generation!==g)fail('client/session-changed');if(!validUid(user?.uid)||user.emailVerified!==true)fail('client/email-unverified');}
    async function transport(role,endpoint,data,user,g,token){
        assertUser(user,g);if(!allowed(role).has(endpoint))fail('client/endpoint-denied');
        if(!plain(data)|| (endpoint==='getAccessContext'&&!exact(data,[])) || (endpoint==='acceptStaffInvitation'&&!exact(data,[])) || (endpoint==='planLifePath'&&(!exact(data,['fixtureId'])||!FIXTURES.has(data.fixtureId))))fail('client/invalid-request');
        let body;try{body=JSON.stringify({data});}catch{fail('client/invalid-request');}
        if(bytes(body)>(endpoint==='planLifePath'?1024:524288))fail('client/invalid-request');
        const operationPath=route(role,endpoint),target=origin+'/api/gateway',controller=new AbortController();requests.add(controller);let timer,abort;
        try{
            const deadline=new Promise((_,reject)=>{abort=()=>reject(error('client/session-changed'));controller.signal.addEventListener('abort',abort,{once:true});timer=setTimeout(()=>{reject(error('client/deadline-exceeded'));controller.abort();},timeoutMs);});
            const operation=(async()=>{const jwt=token??await user.getIdToken();assertUser(user,g);if(controller.signal.aborted)fail('client/session-changed');if(typeof jwt!=='string'||jwt.length>16377||!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(jwt))fail('client/unauthenticated');const appToken=await attestation(operationPath);assertUser(user,g);if(controller.signal.aborted)fail('client/session-changed');const response=await fetchImpl(target,{method:'POST',mode:'same-origin',credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json',Authorization:'Bearer '+jwt,'X-Harimaga-Operation':operationPath,'X-Firebase-AppCheck':appToken},body,signal:controller.signal});return readResponse(response,target);})();
            const result=await Promise.race([deadline,operation]);assertUser(user,g);return result;
        } finally {clearTimeout(timer);controller.signal.removeEventListener('abort',abort);controller.abort();requests.delete(controller);}
    }
    async function authorize(user){
        const g=generation;if(auth.currentUser!==user)fail('client/session-changed');await authSdk.reload(user);assertUser(user,g);
        const token=await user.getIdTokenResult(true);assertUser(user,g);
        const claims=token?.claims;if(!claims||claims.email_verified!==true)fail('client/email-unverified');
        const role=Object.hasOwn(claims,'role')?claims.role:'citizen';
        if(!['citizen','officer','admin'].includes(role)|| (role==='citizen'?Object.hasOwn(claims,'authorizationVersion'):!Number.isSafeInteger(claims.authorizationVersion)||claims.authorizationVersion<1))fail('client/invalid-context');
        if(typeof token.token!=='string')fail('client/unauthenticated');
        const raw=await transport(role,'getAccessContext',{},user,g,token.token);
        const verified=contextOf(raw,user.uid,role,claims.authorizationVersion);assertUser(user,g);permit();userRef=user;version=claims.authorizationVersion;session=verified;return verified;
    }
    async function signIn(email,password){newAccount();email=credentials(email,password);busy=true;clearSession();try{const credential=await authSdk.signInWithEmailAndPassword(auth,email,password);return await authorize(credential.user);}catch(e){try{await cleanup();}catch{}throw safe(e);}finally{busy=false;}}
    async function register(email,password){newAccount();email=credentials(email,password);busy=true;clearSession();try{const credential=await authSdk.createUserWithEmailAndPassword(auth,email,password);if(auth.currentUser!==credential.user)fail('client/session-changed');await authSdk.sendEmailVerification(credential.user);await cleanup();return Object.freeze({verificationSent:true});}catch(e){try{await cleanup();}catch{}throw safe(e);}finally{busy=false;}}
    async function resendVerification(email,password){newAccount();email=credentials(email,password);busy=true;clearSession();try{const credential=await authSdk.signInWithEmailAndPassword(auth,email,password);if(auth.currentUser!==credential.user)fail('client/session-changed');await authSdk.reload(credential.user);if(auth.currentUser!==credential.user)fail('client/session-changed');const sent=credential.user.emailVerified!==true;if(sent)await authSdk.sendEmailVerification(credential.user);await cleanup();return Object.freeze({verificationSent:sent});}catch(e){try{await cleanup();}catch{}throw safe(e);}finally{busy=false;}}
    async function sendPasswordReset(email){newAccount();if(typeof email!=='string'||!email.trim()||email.length>320)fail('client/invalid-credentials');busy=true;try{await authSdk.sendPasswordResetEmail(auth,email.trim());return Object.freeze({requestAccepted:true});}catch(e){if(e?.code==='auth/user-not-found')return Object.freeze({requestAccepted:true});throw safe(e);}finally{busy=false;}}
    async function restoreSession(){idle();if(!tab)return getSession();if(restored)fail('client/restore-already-attempted');restored=true;busy=true;ready=false;clearSession();try{await auth.authStateReady();const user=auth.currentUser;if(!user||storage.getItem(MARKER)!=='1'){await cleanup();ready=true;return null;}const result=await authorize(user);ready=true;return result;}catch(e){try{await cleanup();ready=true;}catch{}throw safe(e);}finally{busy=false;}}
    async function signOut(){idle();busy=true;try{await cleanup();}catch(e){throw safe(e);}finally{busy=false;}}
    async function call(endpoint,data={}){const current=getSession();if(!current)fail('client/unauthenticated');if(!allowed(current.role).has(endpoint))fail('client/endpoint-denied');const g=generation,user=userRef;try{const raw=await transport(current.role,endpoint,data,user,g);if(getSession()!==current)fail('client/session-changed');if(endpoint==='getAccessContext'){const confirmed=contextOf(raw,current.uid,current.role,version);if(confirmed.departmentId!==current.departmentId)fail('client/invalid-context');return confirmed;}return raw;}catch(e){if(generation===g&&['functions/unauthenticated','functions/permission-denied','auth/user-token-expired','auth/invalid-user-token','client/invalid-context','client/email-unverified'].includes(e?.code)){busy=true;try{await cleanup();}catch{}finally{busy=false;}}throw safe(e);}}
    return Object.freeze({restoreSession,signIn,register,resendVerification,sendPasswordReset,signOut,getSession,call});
}
