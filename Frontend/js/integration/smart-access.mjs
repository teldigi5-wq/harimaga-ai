// Local synthetic prototype. All booking authority remains on the server.
import {validatePage} from './application-tracking.mjs';
const exact = (v, keys) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === keys.length && keys.every(k=>Object.hasOwn(v,k));
const uuid = v => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v);
const positive = v => Number.isSafeInteger(v) && v > 0;
const ticket = v => positive(v) && v <= 1000000;
const check = ok => { if (!ok) throw new Error('Invalid demo appointment response.'); };
const safe = v => v.schemaVersion === 1 && v.prototype === true && v.manualVerificationRequired === true;
const noApproval = v => safe(v) && v.officialApprovalGranted === false;
const times = v => {
    if (!positive(v.startsAtMs) || !positive(v.endsAtMs) || v.endsAtMs !== v.startsAtMs+1800000 || v.slotId !== 'demo-passport-'+v.startsAtMs || !/^demo-passport-[0-9]{13}$/.test(v.slotId)) return false;
    const local = new Date(v.startsAtMs+19800000);
    return [1,2,3,4,5].includes(local.getUTCDay()) && [9,10,11].includes(local.getUTCHours()) && local.getUTCMinutes()===0 && local.getUTCSeconds()===0 && local.getUTCMilliseconds()===0;
};
const bookingDisclaimer = 'Demo appointment only. Official inspection remains required.';
const queueDisclaimer = 'Demo estimate only. A call is not an official inspection.';
export function validateSlots(v) {
    check(exact(v,['schemaVersion','items','prototype','manualVerificationRequired']) && safe(v) && Array.isArray(v.items) && v.items.length<=21);
    let last=0;
    for (const s of v.items) {
        check(exact(s,['slotId','officeId','serviceId','categoryId','departmentId','startsAtMs','endsAtMs','capacity','prototype','manualVerificationRequired','remainingCapacity']) && s.prototype===true && s.manualVerificationRequired===true && s.officeId==='demo_immigration_office' && s.serviceId==='passport_service' && s.categoryId==='new_passport' && s.departmentId==='department_immigration_emigration' && times(s) && s.startsAtMs>last && s.capacity===4 && Number.isInteger(s.remainingCapacity) && s.remainingCapacity>=0 && s.remainingCapacity<=4);
        last=s.startsAtMs;
    }
    return v.items;
}
export function validateBooking(v, expected=null) {
    if(v===null && expected===null) return null;
    check(exact(v,['schemaVersion','reservationId','applicationId','slotId','startsAtMs','endsAtMs','ticketNumber','bookedAtMs','cancelledAtMs','status','prototype','manualVerificationRequired','officialApprovalGranted','disclaimer']) && noApproval(v) && uuid(v.reservationId) && uuid(v.applicationId) && times(v) && ticket(v.ticketNumber) && positive(v.bookedAtMs) && v.bookedAtMs<v.startsAtMs && ['reserved','cancelled','expired'].includes(v.status) && v.disclaimer===bookingDisclaimer);
    check(v.status==='cancelled' ? positive(v.cancelledAtMs) && v.cancelledAtMs>=v.bookedAtMs && v.cancelledAtMs<v.startsAtMs : v.cancelledAtMs===null);
    if(expected) for(const key of ['reservationId','applicationId','slotId','startsAtMs','endsAtMs','ticketNumber','bookedAtMs']) if(Object.hasOwn(expected,key)) check(v[key]===expected[key]);
    return v;
}
export function validateQueue(v, b) {
    check(b && b.status==='reserved' && exact(v,['schemaVersion','slotId','startsAtMs','endsAtMs','ticketNumber','status','nowCallingTicketNumber','ticketsAhead','nominalMinutesUntilCall','estimateBasis','prototype','manualVerificationRequired','officialApprovalGranted','disclaimer']) && noApproval(v) && times(v) && v.slotId===b.slotId && v.startsAtMs===b.startsAtMs && v.endsAtMs===b.endsAtMs && v.ticketNumber===b.ticketNumber && v.estimateBasis==='demo_fixed_8_minutes_per_preceding_ticket' && v.disclaimer===queueDisclaimer);
    const current=v.nowCallingTicketNumber;
    check(current===null || ticket(current));
    if(v.status==='waiting') check((current===null || current<v.ticketNumber) && Number.isInteger(v.ticketsAhead) && v.ticketsAhead>=0 && v.ticketsAhead<=3 && v.nominalMinutesUntilCall===8*v.ticketsAhead);
    else {
        check(v.ticketsAhead===null && v.nominalMinutesUntilCall===null);
        check(v.status==='scheduled' ? current===null : v.status==='called' ? current===v.ticketNumber : v.status==='previously_called' && current!==null && current>v.ticketNumber);
    }
    return v;
}
const date = ms => new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Colombo',dateStyle:'medium',timeStyle:'short'}).format(ms)+' Sri Lanka time';
export function mountSmartAccess({doc,client,isActive,makeKey=()=>globalThis.crypto.randomUUID(),now=()=>Date.now()}) {
    const nodes=['smartLoad','smartApplications','smartNext','smartSlots','smartAck','smartReserve','smartRead','smartCancelAck','smartCancel','smartQueue','smartStatus','smartBooking','smartQueueResult'].map(id=>doc.getElementById(id));
    if(nodes.some(n=>!n)) return ()=>{};
    const [load,apps,next,slots,ack,reserve,read,cancelAck,cancel,queue,status,result,queueResult]=nodes;
    let stopped=false,busy=false,rows=[],available=[],cursor=null,booking=null,known=false,pending=null,cancelPending=null;
    const active=()=>!stopped && isActive();
    const app=()=>rows.find(x=>x.applicationId===apps.value && x.status!=='correction_requested');
    const slot=()=>available.find(x=>x.slotId===slots.value && x.remainingCapacity>0 && x.startsAtMs>now());
    const current=()=>booking?.status==='reserved' && booking.endsAtMs>now();
    const choices=(node,items,id,label)=>{node.replaceChildren(); const placeholder=doc.createElement('option');placeholder.value='';placeholder.textContent='Select';node.append(placeholder);for(const v of items){const o=doc.createElement('option');o.value=v[id];o.textContent=label(v);node.append(o);}node.value='';};
    function clearChoices(){rows=[];available=[];cursor=null;choices(apps,[],'applicationId',()=> '');choices(slots,[],'slotId',()=> '');ack.checked=false;}
    function showBooking(){result.textContent=booking ? 'Demo appointment '+booking.status+'. Ticket '+booking.ticketNumber+'. '+date(booking.startsAtMs)+'. Application: '+booking.applicationId+'. '+bookingDisclaimer : known?'No demo appointment found.':'';}
    function render(){const lock=!active()||busy;const change=lock||!known||!!pending||!!cancelPending||current();load.disabled=lock||!!pending||!!cancelPending;next.disabled=change||cursor===null;apps.disabled=change||!rows.length;slots.disabled=change||!available.length;ack.disabled=change||!app()||!slot();reserve.disabled=lock||!known||!!cancelPending||current()||(!pending&&(!app()||!slot()||!ack.checked));read.disabled=lock;cancelAck.disabled=lock||!known||!!pending||!!cancelPending||!current()||now()>=booking.startsAtMs;cancel.disabled=lock||!known||!!pending||!current()||now()>=booking.startsAtMs||(!cancelPending&&!cancelAck.checked);queue.disabled=lock||!known||!!pending||!!cancelPending||!current();reserve.textContent=pending?'Retry same reservation':'Reserve demo appointment';cancel.textContent=cancelPending?'Retry same cancellation':'Cancel demo appointment';}
    function stop(){stopped=true;known=false;booking=pending=cancelPending=null;clearChoices();cancelAck.checked=false;result.textContent=queueResult.textContent='';status.textContent='Session ended.';render();}
    async function perform(fn){if(!active()) return stop();if(busy)return;busy=true;queueResult.textContent='';render();try{await fn();}catch{if(active()){status.textContent=pending?'Reservation not confirmed. Read my appointment or retry the identical request.':cancelPending?'Cancellation not confirmed. Read my appointment or retry the same cancellation.':'Appointment request not confirmed. Reload before continuing.';if(!pending&&!cancelPending){known=false;booking=null;clearChoices();showBooking();}}}finally{busy=false;if(!active())stop();else render();}}
    async function reconcile(){const raw=await client.call('getMyAppointment',{});if(!active())return;const v=validateBooking(raw);if(pending && v?.status==='reserved'){validateBooking(v,pending);pending=null;clearChoices();}if(cancelPending && v?.reservationId===cancelPending.reservationId && v.status==='cancelled')cancelPending=null;if(cancelPending && (!v||v.reservationId!==cancelPending.reservationId))throw new Error('Cancellation reconciliation mismatch');booking=v;known=true;cancelAck.checked=false;showBooking();}
    async function page(boundary){const raw=await client.call('listMyApplications',{limit:10,cursor:boundary});if(!active())return;const p=validatePage(raw,boundary);rows=p.items.filter(x=>x.status!=='correction_requested');cursor=p.nextCursor;choices(apps,rows,'applicationId',x=>x.applicationId+' — '+x.status.replaceAll('_',' '));ack.checked=false;}
    load.addEventListener('click',()=>perform(async()=>{if(pending||cancelPending)return;known=false;booking=null;clearChoices();showBooking();await reconcile();if(!active())return;const raw=await client.call('listAppointmentSlots',{});if(!active())return;available=validateSlots(raw);choices(slots,available.filter(x=>x.remainingCapacity>0&&x.startsAtMs>now()),'slotId',x=>date(x.startsAtMs)+' — '+x.remainingCapacity+' demo places');await page(null);if(active())status.textContent='Choose an eligible submitted application and a demo slot.';}));
    next.addEventListener('click',()=>{if(cursor!==null&&!pending&&!cancelPending&&!current()&&known)return perform(()=>page(cursor));});
    for(const n of [apps,slots])n.addEventListener('change',()=>{if(!active())return stop();ack.checked=false;render();});
    for(const n of [ack,cancelAck])n.addEventListener('change',()=>{if(!active())return stop();render();});
    reserve.addEventListener('click',()=>perform(async()=>{if(!known||current()||cancelPending)return;if(!pending){const a=app(),s=slot();if(!a||!s||!ack.checked)return;const idempotencyKey=makeKey();check(uuid(idempotencyKey));pending=Object.freeze({applicationId:a.applicationId,slotId:s.slotId,idempotencyKey});}const raw=await client.call('reserveAppointment',pending);if(!active())return;booking=validateBooking(raw,pending);pending=null;known=true;clearChoices();cancelAck.checked=false;showBooking();status.textContent='Server confirmed appointment status.';}));
    read.addEventListener('click',()=>perform(async()=>{await reconcile();if(active())status.textContent=pending?'Reservation still unconfirmed; retry the same request.':cancelPending?'Cancellation still unconfirmed; retry the same cancellation.':'Server appointment status returned.';}));
    cancel.addEventListener('click',()=>perform(async()=>{if(!known||pending||!current()||now()>=booking.startsAtMs||(!cancelPending&&!cancelAck.checked))return;cancelPending=Object.freeze({reservationId:booking.reservationId});const raw=await client.call('cancelAppointment',cancelPending);if(!active())return;const confirmed=validateBooking(raw,booking);check(confirmed.status==='cancelled');booking=confirmed;cancelPending=null;clearChoices();cancelAck.checked=false;showBooking();status.textContent='Demo appointment cancelled.';}));
    queue.addEventListener('click',()=>perform(async()=>{if(!known||pending||cancelPending||!current())return;const b=booking;const raw=await client.call('getMyAppointmentQueue',{});if(!active())return;if(raw===null){known=false;booking=null;showBooking();status.textContent='No active queue. Read my appointment again.';return;}const q=validateQueue(raw,b);queueResult.textContent='Ticket '+q.ticketNumber+' — '+q.status.replaceAll('_',' ')+'. '+(q.nowCallingTicketNumber===null?'No ticket currently called. ':'Now calling ticket '+q.nowCallingTicketNumber+'. ')+(q.status==='waiting'?'Tickets ahead: '+q.ticketsAhead+'. Nominal estimate: '+q.nominalMinutesUntilCall+' minutes (fixed eight minutes per preceding ticket, not measured). ':'')+queueDisclaimer;status.textContent='Personal demo queue returned.';}));
    clearChoices();render();return stop;
}
