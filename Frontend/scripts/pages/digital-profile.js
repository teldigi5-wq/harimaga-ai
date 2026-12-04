import {pageMode} from "../../js/integration/page-environment.mjs";
import {sameSession} from "../../js/integration/role-navigation.mjs";
export async function mountProfile({doc=document, origin=location.origin, events=globalThis, loadClient=async()=> (await import("../../js/integration/page-bootstrap.mjs")).client, navigate=url=>location.replace(url), reload=()=>location.reload()}={}) {
 const status=doc.getElementById("profileStatus"), content=doc.getElementById("profileContent"), login=doc.getElementById("profileLogin"), logout=doc.getElementById("profileSignOut");
 if(!status||!content||!login||!logout)return;
 let client, session, disposed=false, busy=true;
 const lock=(text)=>{content.hidden=true;logout.disabled=true;login.hidden=false;status.textContent=text;};
 lock("Checking project session.");
 events.addEventListener?.("pagehide",()=>{disposed=true;session=null;lock("Session must be verified again.");});
 events.addEventListener?.("pageshow",event=>{if(event.persisted)reload();});
 logout.addEventListener("click",async()=>{if(disposed||busy||!session||!sameSession(session,client.getSession()))return;busy=true;session=null;lock("Signing out.");login.hidden=true;try{await client.signOut();if(client.getSession())throw Error();if(!disposed)navigate("authentication/signin.html");}catch{if(!disposed){lock("Sign-out could not be verified. Reload before continuing.");login.hidden=true;}}});
 try{if(!pageMode(origin))throw Error();client=await loadClient();const restored=await client.restoreSession();if(disposed)return;const current=client.getSession();if(!sameSession(restored,current)||current.role!=="citizen")throw Error();session=current;busy=false;content.hidden=false;logout.disabled=false;login.hidden=true;status.textContent="Verified project citizen session.";}catch{if(!disposed)lock("Citizen session unavailable. Sign in with a verified project account.");}
}
if(typeof document!=="undefined")void mountProfile();
