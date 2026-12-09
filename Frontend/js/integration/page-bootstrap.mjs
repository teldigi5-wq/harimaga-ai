import {pageMode,readPublicConfig} from './page-environment.mjs';
const origin=globalThis.location?.origin;
const mode=pageMode(origin);
if(!mode) throw Error('Unsupported HARIMAGA origin.');
// Do not initialize Auth until the hosted public configuration is validated.
const hostedConfig=mode==='hosted'?await readPublicConfig(origin):null;
const [appSdk,authSdk]=await Promise.all([
    import('https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js'),
    import('https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js')
]);
async function initialize(){
    if(mode==='hosted'){
        const [appCheckSdk,{createHostedHarimagaClient}]=await Promise.all([
            import('https://www.gstatic.com/firebasejs/13.4.0/firebase-app-check.js'),
            import('./harimaga-hosted-client.mjs')
        ]);
        return createHostedHarimagaClient({appSdk,authSdk,appCheckSdk,...hostedConfig,origin,sessionPersistence:'tab'});
    }
    const [functionsSdk,{createHarimagaClient}]=await Promise.all([
        import('https://www.gstatic.com/firebasejs/13.4.0/firebase-functions.js'),
        import('./harimaga-client.mjs')
    ]);
    return createHarimagaClient({appSdk,authSdk,functionsSdk,origin,sessionPersistence:'tab'});
}
// One restoration operation per document, shared by the page and navigation.
const transport=await initialize();
let restoration=null, restored=false;
function publish(){window.dispatchEvent(new Event("hm:sessionchange"));}
function restoreSession(){
    if(restored)return Promise.resolve(transport.getSession());
    if(!restoration)restoration=transport.restoreSession().then(()=>{
        restored=true;
        return transport.getSession();
    }).finally(publish);
    return restoration;
}
const authAction=method=>async(...args)=>{
    try{return await transport[method](...args);}
    finally{publish();}
};
export const client=Object.freeze({
    ...transport,restoreSession,
    signIn:authAction("signIn"),signOut:authAction("signOut"),
    async call(...args){
        const before=transport.getSession();
        try{return await transport.call(...args);}
        finally{if(before!==transport.getSession())publish();}
    },
    ...(typeof transport.register==="function"?{
        register:authAction("register"),
        resendVerification:authAction("resendVerification"),
        sendPasswordReset:authAction("sendPasswordReset")
    }:{})
});
