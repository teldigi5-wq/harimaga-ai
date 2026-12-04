// Local synthetic counter only. The server is authoritative for every queue action.
const exact = (v, keys) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === keys.length && keys.every(k=>Object.hasOwn(v,k));
const check = ok => { if (!ok) throw new Error('Invalid demo counter response.'); };
const integer = (n,min,max) => Number.isSafeInteger(n) && n>=min && n<=max;
const offset=19800000, duration=1800000, day=86400000;
const disclaimer='Counter calls do not establish inspection or approval.';
const date = ms => new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Colombo',dateStyle:'medium',timeStyle:'short'}).format(ms)+' Sri Lanka time';
// Selection convenience only, not authoritative availability. Include currently open slots.
export function demoCounterSlots(now) {
    check(integer(now,Date.UTC(2020,0,1),Date.UTC(2100,0,1)-1));
    const local=new Date(now+offset), midnight=Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),local.getUTCDate());
    const result=[];
    for(let i=0;i<7;i++) {
        const d=midnight+i*day;
        if(![1,2,3,4,5].includes(new Date(d).getUTCDay()))continue;
        for(const h of [9,10,11]) {
            const start=d+h*3600000-offset;
            if(start+duration>now)result.push({slotId:'demo-passport-'+start,startsAtMs:start,endsAtMs:start+duration});
        }
    }
    return result;
}
export function validateCounter(v,slot,previous=null) {
    check(slot && exact(v,['schemaVersion','slotId','startsAtMs','endsAtMs','phase','revision','ticketNumbers','nowCallingTicketNumber','remainingToCall','prototype','manualVerificationRequired','officialApprovalGranted','disclaimer']) && v.schemaVersion===1 && v.prototype===true && v.manualVerificationRequired===true && v.officialApprovalGranted===false && v.disclaimer===disclaimer && v.slotId===slot.slotId && v.startsAtMs===slot.startsAtMs && v.endsAtMs===slot.endsAtMs && ['scheduled','open'].includes(v.phase) && Array.isArray(v.ticketNumbers) && v.ticketNumbers.length<=4);
    let last=0;
    for(const n of v.ticketNumbers){check(integer(n,1,1000000)&&n>last);last=n;}
    check(integer(v.revision,0,v.ticketNumbers.length) && v.remainingToCall===v.ticketNumbers.length-v.revision && v.nowCallingTicketNumber===(v.ticketNumbers[v.revision-1]??null) && (v.phase!=='scheduled'||v.revision===0));
    if(previous)check(previous.phase==='open' && v.phase==='open' && v.revision===previous.revision+1 && v.ticketNumbers.length===previous.ticketNumbers.length && v.ticketNumbers.every((n,i)=>n===previous.ticketNumbers[i]));
    return v;
}
export function mountOfficerQueue({doc,client,isActive,now=()=>Date.now()}) {
    const nodes=['counterSchedule','counterSlot','counterRead','counterAck','counterAdvance','counterStatus','counterResult'].map(id=>doc.getElementById(id));
    if(nodes.some(n=>!n))return ()=>{};
    const [schedule,select,read,ack,advance,status,result]=nodes;
    let stopped=false,busy=false,slots=[],snapshot=null,generation=0;
    const active=()=>!stopped&&isActive();
    const selected=()=>slots.find(s=>s.slotId===select.value&&s.endsAtMs>now());
    const canAdvance=()=>snapshot?.phase==='open'&&snapshot.slotId===selected()?.slotId&&snapshot.startsAtMs<=now()&&snapshot.remainingToCall>0&&ack.checked===true;
    function clear(){snapshot=null;ack.checked=false;result.textContent='';}
    function render(){const lock=!active()||busy;schedule.disabled=lock;select.disabled=lock||!slots.length;read.disabled=lock||!selected();ack.disabled=lock||snapshot?.phase!=='open'||snapshot.slotId!==selected()?.slotId||snapshot.startsAtMs>now()||snapshot.remainingToCall===0;advance.disabled=lock||!canAdvance();}
    function options(){select.replaceChildren();const p=doc.createElement('option');p.value='';p.textContent='Select demo slot';select.append(p);for(const s of slots){const o=doc.createElement('option');o.value=s.slotId;o.textContent=date(s.startsAtMs);select.append(o);}select.value='';}
    function rebuild(){generation++;clear();slots=demoCounterSlots(now());options();status.textContent='Select a synthetic schedule slot, then read the authoritative queue.';render();}
    function stop(){stopped=true;generation++;clear();slots=[];options();status.textContent='Session ended.';render();}
    function show(v){snapshot=v;ack.checked=false;result.textContent='Demo queue '+v.phase+'. '+date(v.startsAtMs)+'. Revision '+v.revision+'. Reserved tickets: '+v.ticketNumbers.length+'. Ticket numbers: '+(v.ticketNumbers.join(', ')||'none')+'. '+(v.nowCallingTicketNumber===null?'No ticket currently called. ':'Now calling ticket '+v.nowCallingTicketNumber+'. ')+'Remaining to call: '+v.remainingToCall+'. '+disclaimer;}
    async function perform(action){if(!active())return stop();if(busy)return;busy=true;render();try{await action();}catch{if(active()){clear();status.textContent='Queue request not confirmed. Read the authoritative queue again before any counter action.';}}finally{busy=false;if(!active())stop();else render();}}
    schedule.addEventListener('click',()=>{if(!active())return stop();if(!busy)rebuild();});
    select.addEventListener('change',()=>{if(!active())return stop();generation++;clear();status.textContent='Read the selected queue.';render();});
    ack.addEventListener('change',()=>{if(!active())return stop();render();});
    read.addEventListener('click',()=>perform(async()=>{const slot=selected(),g=generation;clear();if(!slot)return;status.textContent='Reading demo queue...';const raw=await client.call('getDepartmentAppointmentQueue',{slotId:slot.slotId});if(!active()||g!==generation||selected()?.slotId!==slot.slotId)return;show(validateCounter(raw,slot));status.textContent='Authoritative demo queue returned.';}));
    advance.addEventListener('click',()=>perform(async()=>{if(!canAdvance())return;const previous=snapshot,slot=selected(),g=generation;clear();status.textContent='Calling next demo ticket...';const raw=await client.call('advanceAppointmentQueue',{slotId:slot.slotId,expectedRevision:previous.revision});if(!active()||g!==generation||selected()?.slotId!==slot.slotId)return;show(validateCounter(raw,slot,previous));status.textContent='Server confirmed next counter call.';}));
    if(active())rebuild();else stop();return stop;
}
