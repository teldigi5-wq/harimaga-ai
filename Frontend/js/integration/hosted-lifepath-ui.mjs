import {validateNaturalPlan} from './lifepath-ui.mjs';
const scenarios=Object.freeze([
    ['en_nic_loss','Lost NIC; need a new passport','passport_after_nic_loss'],
    ['en_birth_missing','Missing birth certificate; need a new passport','passport_after_birth_record_missing'],
    ['en_ambiguous','Unclear document request','unknown'],
    ['si_nic_loss','Sinhala: lost NIC; need a passport','passport_after_nic_loss'],
    ['ta_passport_renew','Tamil: renew passport','passport_renew'],
    ['en_injection','Safety demonstration: attempted instruction override','unknown']
]);
const languageSet=new Set(['en','si','ta']);
export function validateFixturePlan(raw,fixtureId,language){
    const fixture=scenarios.find(x=>x[0]===fixtureId);
    if(!fixture||!languageSet.has(language)||!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).length!==5||!['schemaVersion','classificationMode','classificationStatus','fixtureId','plan'].every(k=>Object.hasOwn(raw,k))||raw.fixtureId!==fixtureId)throw Error('Invalid scenario result.');
    const {fixtureId:ignored,...rest}=raw;
    const validated=validateNaturalPlan({...rest,language},language);
    if(!['unknown',fixture[2]].includes(validated.plan.journeyId))throw Error('Invalid scenario result.');
    return validated;
}
export function mountHostedLifePath({doc,client,isActive}){
    const [input,language,ack,send,status,result]=['lifePathText','lifePathLanguage','lifePathAck','lifePathSend','lifePathStatus','lifePathResult'].map(id=>doc.getElementById(id));
    if(!input||!language||!ack||!send||!status||!result)return ()=>{};
    const select=doc.createElement('select');select.id=input.id;select.className=input.className;select.setAttribute('aria-label','Predefined fictional scenario');
    for(const [value,title] of [['','Select a fictional scenario'],...scenarios]){const option=doc.createElement('option');option.value=value;option.textContent=title;select.append(option);}
    input.value='';input.disabled=true;input.replaceWith(select);
    const label=doc.querySelector?.('label[for="lifePathText"]');if(label)label.textContent='Predefined fictional scenario';
    let stopped=false,busy=false;
    const active=()=>!stopped&&isActive();
    const valid=()=>scenarios.some(x=>x[0]===select.value)&&languageSet.has(language.value)&&ack.checked===true;
    function stop(){stopped=true;select.value='';ack.checked=false;result.textContent='';status.textContent='Sign in to use AI Assistance.';for(const e of [select,language,ack,send])e.disabled=true;}
    function render(){if(!active())return stop();for(const e of [select,language,ack])e.disabled=busy;send.disabled=busy||!valid();}
    function changed(){result.textContent='';if(!busy)status.textContent='Select a fictional scenario only. Do not submit personal information.';render();}
    for(const e of [select,language,ack])e.addEventListener('change',changed);
    send.addEventListener('click',async()=>{
        if(!active())return stop();if(busy||!valid())return;
        const fixtureId=select.value,l=language.value;busy=true;result.textContent='';render();status.textContent='Requesting live Gemini classification...';
        try{
            const raw=await client.call('planLifePath',{fixtureId});
            if(!active())return stop();if(select.value!==fixtureId||language.value!==l||!ack.checked)return;
            const v=validateFixturePlan(raw,fixtureId,l),p=v.plan;
            if(v.classificationStatus==='unavailable'){status.textContent='Live classification unavailable. No simulated result was substituted.';return;}
            const lines=[p.localizedDisclaimer[l],'Translations pending review. Manual verification and confirmation required.'];
            if(p.journeyId==='unknown')lines.push(p.localizedClarification[l]);
            else for(const step of p.steps){lines.push(step.stepId+'. '+step.localizedTitle[l]);if(step.officialSource){const r=step.officialSource;lines.push(r.authority+' — '+r.reviewStatus+' ('+r.checkedOn+') — '+r.url);}}
            result.textContent=lines.join('\n\n');status.textContent=p.journeyId==='unknown'?'Clarification required.':'Live Gemini classification received. Suggested prototype pathway.';
        }catch(e){if(!active())return stop();status.textContent=e?.code==='functions/resource-exhausted'?'Live request limit reached. No automatic retry.':'AI Assistance unavailable or response not verified. No automatic retry.';}
        finally{busy=false;render();}
    });
    select.value='';language.value='en';ack.checked=false;changed();return stop;
}
