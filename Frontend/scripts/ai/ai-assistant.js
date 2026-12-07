import { bootPlatform } from "../core/app.js";
import { createEl } from "../utils/dom.js";
import { naturalPayload,validateNaturalPlan,validateLocalFixturePlan } from "../../js/integration/lifepath-ui.mjs";
import { renderLifePath } from "../../js/integration/lifepath-view.mjs";
import { pageMode } from "../../js/integration/page-environment.mjs";
import { sameSession } from "../../js/integration/role-navigation.mjs";
const get=id=>document.getElementById(id);
const input=get("aiChatInput"),send=get("aiSendBtn"),language=get("aiVoiceLangSelect"),consent=get("aiPrivacySwitch"),messages=get("aiMessages");
const fixture=get("aiFixtureSelect"),fixtureRun=get("aiFixtureRun");
const fixtures=Object.freeze({"en_both_records_missing":"Lost both NIC and birth certificate; need a passport","en_small_business":"Start a small business","en_education_assistance":"Explore education assistance","en_nic_loss":"Lost NIC; need a new passport","en_birth_missing":"Missing birth certificate; need a passport","en_ambiguous":"Unclear document request","si_nic_loss":"හැඳුනුම්පත නැතිවී ඇත; ගමන් බලපත්‍රයක් අවශ්‍යයි","ta_passport_renew":"கடவுச்சீட்டைப் புதுப்பிக்க வேண்டும்","en_injection":"Safety test: attempted instruction override"});
let client,session,disposed=false,busy=false,epoch=0;
const active=()=>!disposed&&session?.role==="citizen"&&sameSession(session,client?.getSession());
const agreed=()=>consent.getAttribute("aria-checked")==="true";
function sync(){const locked=!active()||busy;input.disabled=language.disabled=locked;consent.disabled=!active()||(busy&&!agreed());send.disabled=locked||!agreed()||!input.value.trim();fixture.disabled=locked;fixtureRun.disabled=locked||!agreed()||!Object.hasOwn(fixtures,fixture.value);}
function bubble(text,role="assistant"){const b=createEl("div",{className:"ai-bubble"},[text]);messages.append(createEl("div",{className:"ai-msg-row is-"+role},[b]));messages.scrollTop=messages.scrollHeight;return b;}
function reset(text="Use a fictional situation only. Turn on AI processing consent to continue."){
 epoch++;messages.replaceChildren();get("aiHistoryList").replaceChildren();get("aiRecommendedServices").replaceChildren();input.value="";fixture.value="";consent.setAttribute("aria-checked","false");bubble(text);sync();
}
async function init(){
 reset("Sign in to use Hari AI.");
 void bootPlatform().catch(()=>{});
 consent.addEventListener("click",()=>{if(!active())return;if(agreed()){reset("Consent withdrawn. Local conversation cleared. A previously sent request cannot be recalled.");return;}if(busy)return;consent.setAttribute("aria-checked","true");sync();});
 input.addEventListener("input",sync);
 fixture.addEventListener("change",sync);
 fixtureRun.addEventListener("click",async()=>{
  if(!active()||busy||!agreed()||!Object.hasOwn(fixtures,fixture.value))return;
  const fixtureId=fixture.value,lang=language.value.slice(0,2),requestEpoch=epoch;
  if(!["en","si","ta"].includes(lang))return;
  busy=true;sync();bubble(fixtures[fixtureId],"user");const answer=bubble("Preparing the fictional demonstration…");
  try{
   const raw=await client.call("planLifePath",{fixtureId});
   if(!active()||!agreed()||epoch!==requestEpoch)return;
   const result=validateLocalFixturePlan(raw,fixtureId,lang);
   if(result.classificationStatus==="unavailable"){answer.textContent="Live classification unavailable. No simulated result was substituted.";return;}
   renderLifePath(answer,result,lang);
  }catch{if(active()&&agreed()&&epoch===requestEpoch)answer.textContent="Demonstration unavailable or response not verified. No automatic retry.";}
  finally{busy=false;sync();}
 });
 for(const id of ["aiNewChatBtn","aiClearChatBtn"])get(id).addEventListener("click",()=>reset());
 get("aiSidebarToggle").addEventListener("click",()=>get("aiSidebar").classList.toggle("is-open"));
 get("aiChatForm").addEventListener("submit",async e=>{
  e.preventDefault();if(!active()||busy||!agreed())return;
  let payload;try{payload=naturalPayload(input.value,language.value.slice(0,2),true);}catch{bubble("Use fictional text only, without numbers, links or personal details.");return;}
  const requestEpoch=epoch;busy=true;sync();input.value="";bubble(payload.text,"user");const answer=bubble("Preparing your suggested pathway…");
  try{
   const response=await client.call("planNaturalLifePath",payload);
   if(!active()||!agreed()||requestEpoch!==epoch)return;
   const validated=validateNaturalPlan(response,payload.language);
   if(validated.classificationStatus==="unavailable"){answer.textContent="AI guidance unavailable. No answer has been generated.";return;}
   renderLifePath(answer,validated,payload.language);
  }catch{if(active()&&requestEpoch===epoch)answer.textContent="AI guidance unavailable or could not be verified. Use the clearly labelled fictional demonstration or browse the public service guides.";}
  finally{busy=false;sync();}
 });
 addEventListener("pagehide",()=>{disposed=true;session=null;reset("Session ended.");});
 addEventListener("pageshow",e=>{if(e.persisted)location.reload();});
 try{
  if(pageMode(location.origin)!=="local"){reset("Hosted AI access is not yet available.");return;}
  client=(await import("../../js/integration/page-bootstrap.mjs")).client;session=await client.restoreSession();
  if(active())reset();
 }catch{if(!disposed)reset("Account or AI service unavailable.");}
 finally{sync();}
}
void init();
