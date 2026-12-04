import {pageMode} from './page-environment.mjs';
const halt = event => { event.preventDefault(); event.stopImmediatePropagation?.(); };
const tell = (node,text,kind='') => { if(!node)return; node.textContent=text; node.classList.remove('is-error','is-success','is-info'); if(kind)node.classList.add(kind); };
const emailOK = v => typeof v==='string' && v.trim().length>0 && v.length<=320;
const passwordOK = v => typeof v==='string' && v.length>0 && v.length<=4096;
const validReply = (v,key) => v && Object.getPrototypeOf(v)===Object.prototype && Object.keys(v).length===1 && typeof v[key]==='boolean';
// The sign-in page owns the shared auth lock and the only restoration attempt.
export function mountAccountActions({doc,hosted,canAct,run}) {
    const get = id => doc.getElementById(id);
    const form=get('registerForm'), email=get('registerEmail'), password=get('registerPassword'), confirmation=get('confirmPassword'), terms=get('registerConsent'), submit=get('registerSubmit'), feedback=get('registerFeedback');
    const resend=get('loginResendVerification'), loginEmail=get('loginIdentity'), loginPassword=get('loginPassword'), loginFeedback=get('loginFeedback'), recovery=get('loginRecovery');
    const complete=[form,email,password,confirmation,terms,submit,feedback].every(Boolean);
    let disposed=false;
    function sync(){
        const enabled=!disposed&&hosted&&canAct();
        if(complete)for(const node of [email,password,confirmation,terms,submit])node.disabled=!enabled;
        if(resend){resend.hidden=!hosted;resend.disabled=!enabled;}
        if(recovery){recovery.hidden=!hosted; if(enabled)recovery.setAttribute('href','forgot-password.html');else recovery.removeAttribute('href');}
    }
    function clear(){if(password)password.value='';if(confirmation)confirmation.value='';if(loginPassword)loginPassword.value='';}
    if(complete){
        tell(feedback,hosted?'Create a citizen account. Verify your email before signing in. Staff access requires independent approval.':'Registration is unavailable in the local prototype.');
        form.addEventListener('submit',async event=>{
            halt(event);if(disposed||!hosted||!canAct())return;
            if(!form.reportValidity()||!emailOK(email.value)||!passwordOK(password.value)||password.value.length<8||password.value!==confirmation.value||terms.checked!==true){tell(feedback,'Enter a valid email, matching passwords of at least 8 characters, and confirm the prototype notice.','is-error');return;}
            const address=email.value.trim(),secret=password.value;clear();terms.checked=false;
            tell(feedback,'Requesting account registration...');
            await run(async client=>{
                try{const result=await client.register(address,secret);if(disposed)return;if(!validReply(result,'verificationSent')||result.verificationSent!==true||client.getSession())throw Error();tell(feedback,'Verification email requested. Check your inbox and spam folder, then sign in. If delivery fails, use Resend verification.','is-success');email.value='';}
                catch{if(!disposed)tell(feedback,'Registration or email delivery could not be confirmed. If the account already exists, use Resend verification or password recovery.','is-error');}
            });
        },true);
    }
    if(resend&&loginEmail&&loginPassword&&loginFeedback){
        resend.addEventListener('click',async event=>{
            halt(event);if(disposed||!hosted||!canAct())return;
            if(!emailOK(loginEmail.value)||!passwordOK(loginPassword.value)||loginEmail.reportValidity?.()===false){tell(loginFeedback,'Enter your email and password before requesting another verification email.','is-error');return;}
            const address=loginEmail.value.trim(),secret=loginPassword.value;clear();tell(loginFeedback,'Requesting email verification...');
            await run(async client=>{
                try{const result=await client.resendVerification(address,secret);if(disposed)return;if(!validReply(result,'verificationSent')||client.getSession())throw Error();tell(loginFeedback,result.verificationSent?'Verification email requested. Check your inbox and spam folder.':'Email already verified. Sign in to continue.','is-success');}
                catch{if(!disposed)tell(loginFeedback,'Verification could not be requested. Check your credentials and try again later.','is-error');}
            });
        });
    }
    sync();return Object.freeze({sync,dispose(){disposed=true;clear();sync();}});
}
export async function mountRecovery({doc=document,origin=location.origin,loadClient=async()=>(await import('./page-bootstrap.mjs')).client,events=globalThis,reload=()=>location.reload()}={}){
    const form=doc.getElementById('forgotPasswordForm');if(!form)return;
    const email=doc.getElementById('recoveryEmail'),submit=doc.getElementById('recoverySubmit'),feedback=doc.getElementById('forgotFeedback');
    if(!email||!submit||!feedback){form.addEventListener('submit',halt,true);return;}
    let ready=false,busy=true,disposed=false,client;
    const sync=()=>{email.disabled=submit.disabled=disposed||!ready||busy;form.setAttribute('aria-busy',String(busy));};
    events.addEventListener?.('pagehide',()=>{disposed=true;email.value='';sync();});
    events.addEventListener?.('pageshow',event=>{if(event.persisted)reload();});
    form.addEventListener('submit',async event=>{
        halt(event);if(disposed||!ready||busy)return;
        if(!form.reportValidity()||!emailOK(email.value))return;
        const address=email.value.trim();busy=true;sync();tell(feedback,'Requesting password recovery...');
        try{const result=await client.sendPasswordReset(address);if(disposed)return;if(!validReply(result,'requestAccepted')||result.requestAccepted!==true||client.getSession())throw Error();tell(feedback,'If the account is eligible, a password reset email will be sent. Check your inbox and spam folder.','is-success');email.value='';}
        catch{if(!disposed)tell(feedback,'Password recovery could not be confirmed. Try again later.','is-error');}
        finally{busy=false;sync();}
    },true);
    sync();
    if(pageMode(origin)!=='hosted'){busy=false;tell(feedback,'Password recovery is unavailable in the local prototype.');sync();return;}
    try{client=await loadClient();const restored=await client.restoreSession();if(disposed)return;if(restored||client.getSession()){tell(feedback,'Sign out on the sign-in page before requesting password recovery.');return;}ready=true;tell(feedback,'Enter the email address for your account.');}
    catch{if(!disposed)tell(feedback,'Hosted authentication unavailable. Reload after configuration is enabled.','is-error');}
    finally{busy=false;sync();}
}
if(typeof document!=='undefined'&&document.getElementById('forgotPasswordForm'))void mountRecovery();
