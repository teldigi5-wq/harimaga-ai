// Local fictional-scenario UI. Server authorization and policy remain authoritative.
const languages = ['en','si','ta'];
const localized = x => exact(x,languages) && languages.every(k=>safeText(x[k],1000));
const exact = (x,keys) => x !== null && typeof x === 'object' && !Array.isArray(x) && Object.keys(x).length === keys.length && keys.every(k=>Object.hasOwn(x,k));
const safeText = (x,max) => typeof x === 'string' && x.trim().length > 0 && x.length <= max;
const passport = ['passport_service|new_passport|guidance','passport_service|new_passport|readiness_assessment','passport_service|new_passport|submit_for_internal_review','passport_service|new_passport|request_demo_appointment'];
const nic = 'national_identity_card_service|nic_replacement|guidance';
const birth = 'birth_certificate_service|certified_birth_certificate_copy|guidance';
const journeys = Object.freeze({passport_new:passport,passport_after_both_records_missing:[birth,nic,...passport],small_business_preparation:["trade_licence_service|preparation_guidance|guidance","business_name_registration_service|preparation_guidance|guidance","tax_registration_service|tin_guidance|guidance"],education_assistance_preparation:["educational_assistance_service|preparation_guidance|guidance","income_certificate_service|preparation_guidance|guidance",birth],passport_after_nic_loss:[nic,...passport],passport_after_birth_record_missing:[birth,...passport],passport_renew:['passport_service|passport_renewal|guidance'],nic_first:['national_identity_card_service|first_time_nic|guidance'],nic_replace:[nic],birth_copy:[birth],birth_record_search:['birth_certificate_service|historical_birth_record_search|guidance'],driving_first:['driving_licence_service|first_time_driving_licence|guidance'],driving_renew:['driving_licence_service|driving_licence_renewal|guidance'],vehicle_guidance:['vehicle_licence_service|general_guidance|guidance'],unknown:[]});
const sources = new Map([
 ["trade_licence_service|preparation_guidance|guidance","https://www.colombo.mc.gov.lk/obtain-trade-license.php"],
 ["business_name_registration_service|preparation_guidance|guidance","https://tourism.cp.gov.lk/en/tourism-business-registration"],
 ["tax_registration_service|tin_guidance|guidance","https://www.ird.gov.lk/en/eservices/sitepages/registration.aspx"],
 ["income_certificate_service|preparation_guidance|guidance","https://www.haputale.ds.gov.lk/index.php/en/"],
 ["educational_assistance_service|preparation_guidance|guidance","https://www.presidentsfund.gov.lk/services/non-medical-services/"],
 [passport[0],'https://www.immigration.gov.lk/pages_e.php?id=8'],
 [journeys.passport_renew[0],'https://www.immigration.gov.lk/pages_e.php?id=8'],
 [nic,'https://drp.gov.lk/en/normal.php'],[journeys.nic_first[0],'https://drp.gov.lk/en/normal.php'],
 [birth,'https://rgd.gov.lk/web/index.php/en/services/civil-registration/birth/obtain-certified-copies-translations'],
 [journeys.birth_record_search[0],'https://www.rgd.gov.lk/web/index.php/en/e-services/e-bmd'],
 [journeys.driving_first[0],'https://dmt.gov.lk/index.php?catid=12&id=48&itemid=164&lang=en&option=com_content&view=article'],
 [journeys.driving_renew[0],'https://dmt.gov.lk/index.php?Itemid=180&id=49&lang=en&option=com_content&view=article'],
 [journeys.vehicle_guidance[0],'https://erl1.gov.lk/services/erl/es/erl/view/index.action']
]);
const invalid=()=>{throw new Error('Invalid LifePath response.');};
function validatePlan(raw,language,mode){
 if(!exact(raw,['schemaVersion','classificationMode','classificationStatus','language','plan']) || raw.schemaVersion!==1 || raw.classificationMode!==mode || !['classified','unavailable'].includes(raw.classificationStatus) || !languages.includes(language) || raw.language!==language)invalid();
 const p=raw.plan;
 if(!exact(p,['schemaVersion','catalogVersion','journeyId','status','steps','prototype','statutoryRequirementsVerified','manualVerificationRequired','officialApprovalGranted','officialIssuanceAllowed','automaticallyExecuted','requiresUserConfirmation','localizedDisclaimer','localizedClarification','translationStatus','disclaimer']) || p.schemaVersion!==1 || p.catalogVersion!=='prototype-v1' || !Object.hasOwn(journeys,p.journeyId) || p.prototype!==true || p.statutoryRequirementsVerified!==false || p.manualVerificationRequired!==true || p.officialApprovalGranted!==false || p.officialIssuanceAllowed!==false || p.automaticallyExecuted!==false || p.requiresUserConfirmation!==true || p.translationStatus!=='draft_pending_review' || !localized(p.localizedDisclaimer) || !safeText(p.disclaimer,1000))invalid();
 const unknown=p.journeyId==='unknown';
 if(p.status!==(unknown?'needs_clarification':'proposed') || (unknown?!localized(p.localizedClarification):p.localizedClarification!==null) || (raw.classificationStatus==='unavailable'&&!unknown) || !Array.isArray(p.steps) || p.steps.length!==journeys[p.journeyId].length)invalid();
 for(const [i,s] of p.steps.entries()){
  if(!exact(s,['stepId','suggestedPreviousStepId','serviceId','categoryId','operation','title','localizedTitle','officialSource','translationStatus','completion','requiresUserConfirmation']) || s.stepId!==i+1 || s.suggestedPreviousStepId!==(i===0?null:i) || s.completion!=='not_verified' || s.requiresUserConfirmation!==true || s.translationStatus!=='draft_pending_review' || !localized(s.localizedTitle) || s.title!==s.localizedTitle.en)invalid();
  const key=[s.serviceId,s.categoryId,s.operation].join('|');
  if(key!==journeys[p.journeyId][i])invalid();
  const ref=s.officialSource;
  if(sources.has(key)){
   if(!exact(ref,['authority','url','reviewStatus','checkedOn','statutoryRequirementsVerified']) || ref.url!==sources.get(key) || !safeText(ref.authority,200) || !['page_reviewed','indexed_only'].includes(ref.reviewStatus) || !/^\d{4}-\d{2}-\d{2}$/.test(ref.checkedOn) || ref.statutoryRequirementsVerified!==false)invalid();
  }else if(ref!==null)invalid();
 }
 return raw;
}
export function validateNaturalPlan(raw,language){return validatePlan(raw,language,'live');}
const fixtureJourneys=Object.freeze({en_both_records_missing:"passport_after_both_records_missing",en_small_business:"small_business_preparation",en_education_assistance:"education_assistance_preparation",en_nic_loss:'passport_after_nic_loss',en_birth_missing:'passport_after_birth_record_missing',en_ambiguous:'unknown',si_nic_loss:'passport_after_nic_loss',ta_passport_renew:'passport_renew',en_injection:'unknown'});
export function validateLocalFixturePlan(raw,fixtureId,language){
 if(!Object.hasOwn(fixtureJourneys,fixtureId)||!exact(raw,['schemaVersion','classificationMode','classificationStatus','fixtureId','plan'])||raw.fixtureId!==fixtureId||!['simulated','live'].includes(raw.classificationMode))invalid();
 const {fixtureId:ignored,...rest}=raw;
 const validated=validatePlan({...rest,language},language,raw.classificationMode);
 if(![fixtureJourneys[fixtureId],'unknown'].includes(validated.plan.journeyId))invalid();
 if(raw.classificationMode==='simulated'&&(raw.classificationStatus!=='classified'||validated.plan.journeyId!==fixtureJourneys[fixtureId]))invalid();
 return validated;
}
export function naturalPayload(text,language,ack){
 if(typeof text!=='string'||!languages.includes(language)||ack!==true)throw new Error('Invalid fictional scenario.');
 const allowed=/^(?:[\p{L}\p{M} .,?!'’\-]|\u200c|\u200d)+$/u;
 const bytes=s=>new TextEncoder().encode(s).length;
 if(bytes(text)>720||!allowed.test(text)||/[\r\n]/.test(text))throw new Error('Invalid fictional scenario.');
 const normalized=text.normalize('NFC').trim();
 if(!/\p{L}/u.test(normalized)||[...normalized].length>240||bytes(normalized)>720||!allowed.test(normalized)||/[a-z]\.[a-z]/i.test(normalized))throw new Error('Invalid fictional scenario.');
 return {text:normalized,language,acknowledgeSyntheticOnly:true};
}
export function mountLifePath({doc,client,isActive}){
 const ids=['lifePathText','lifePathLanguage','lifePathAck','lifePathSend','lifePathStatus','lifePathResult'];
 const [input,language,ack,send,status,result]=ids.map(id=>doc.getElementById(id));
 if(!input||!language||!ack||!send||!status||!result)return ()=>{};
 let busy=false,stopped=false;
 const active=()=>!stopped&&isActive();
 function clear(){result.textContent='';}
 function stop(){stopped=true;clear();input.value='';ack.checked=false;language.value='en';status.textContent='Sign in to use AI Assistance.';for(const el of [input,language,ack,send])el.disabled=true;}
 function sync(){if(!active()){stop();return;}for(const el of [input,language,ack])el.disabled=busy;send.disabled=busy||!ack.checked||!input.value.trim();}
 function changed(){clear();if(!busy)status.textContent='Use fictional scenarios only. No personal data.';sync();}
 input.addEventListener('input',changed);language.addEventListener('change',changed);ack.addEventListener('change',changed);
 send.addEventListener('click',async()=>{
  if(!active()){stop();return;}if(busy)return;clear();let payload;
  try{payload=naturalPayload(input.value,language.value,ack.checked);}catch{status.textContent='Invalid scenario. Use fictional text only, without numbers, links or personal details.';sync();return;}
  busy=true;sync();status.textContent='Requesting live Gemini classification...';
  try{
   const response=await client.call('planNaturalLifePath',payload);
   if(!active()){stop();return;}
   if(input.value.normalize('NFC').trim()!==payload.text||language.value!==payload.language||!ack.checked){status.textContent='Scenario changed. Result discarded.';return;}
   const raw=validateNaturalPlan(response,payload.language),p=raw.plan,l=payload.language;
   if(raw.classificationStatus==='unavailable'){status.textContent='Live classification unavailable. No simulated result was substituted.';return;}
   status.textContent=p.journeyId==='unknown'?'Clarification required.':'Live Gemini classification received. Suggested prototype pathway.';
   const lines=[p.localizedDisclaimer[l],'Translations pending review. Manual verification and confirmation required.'];
   if(p.journeyId==='unknown')lines.push(p.localizedClarification[l]);
   else for(const step of p.steps){lines.push(`${step.stepId}. ${step.localizedTitle[l]}`);if(step.officialSource){const r=step.officialSource;lines.push(`${r.authority} — ${r.reviewStatus} (${r.checkedOn}) — ${r.url}`);}}
   result.textContent=lines.join('\n\n');
  }catch(e){if(!active()){stop();return;}status.textContent=e?.code==='functions/resource-exhausted'?'Live request limit reached. No automatic retry.':'AI Assistance unavailable or response not verified. No automatic retry.';}
  finally{busy=false;sync();}
 });
 input.value='';ack.checked=false;language.value='en';clear();sync();return stop;
}
