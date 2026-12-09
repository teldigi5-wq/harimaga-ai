import { bootPlatform } from "../core/app.js";
import { mountSignIn } from "../../js/integration/signin-page.mjs";
import { pageMode } from "../../js/integration/page-environment.mjs";
import { portalPathFor } from "../../js/integration/role-navigation.mjs";
const aliases=Object.freeze({loginForm:"hmSignInForm",loginIdentity:"authEmailOrNic",loginPassword:"authPassword",loginFeedback:"signInStatusBox"});
const view={getElementById:id=>document.getElementById(aliases[id]||id),querySelector:selector=>document.querySelector(selector)};
function bindToggle(){
  const button=document.querySelector('[data-toggle-password="authPassword"]');
  const input=document.getElementById("authPassword");
  button?.setAttribute("aria-pressed","false");
  button?.addEventListener("click",()=>{
    if(!input||input.disabled)return;
    const visible=input.type==="password";
    input.type=visible?"text":"password";
    button.setAttribute("aria-pressed",String(visible));
    button.setAttribute("aria-label",visible?"Hide password":"Show password");
    const icon=button.querySelector("i");
    if(icon)icon.className=visible?"fa-regular fa-eye-slash":"fa-regular fa-eye";
  });
  document.addEventListener("pagehide",()=>{if(input){input.value="";input.type="password";}});
}
bindToggle();
void bootPlatform().catch(()=>{});
void mountSignIn({doc:view,resolvePortalPath:session=>session?.authenticated===true&&session.role==="citizen"?"../dashboard/index.html":session?.authenticated===true&&session.role==="admin"&&session.departmentId===null&&pageMode(location.origin)==="hosted"?"../portal/staff.html":session?.role==="officer"?portalPathFor(session):null});
