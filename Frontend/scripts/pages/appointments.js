import { bootPlatform } from "../core/app.js";
import { mountSmartAccess,validateBooking } from "../../js/integration/smart-access.mjs";
import { sameSession } from "../../js/integration/role-navigation.mjs";
const get=id=>document.getElementById(id);
let client,session,disposed=false,stop=()=>{},epoch=0;
const active=()=>!disposed&&session?.role==="citizen"&&sameSession(session,client?.getSession());
function clearTicket(){get("apptTicketRef").textContent="—";get("apptTicketDate").textContent="—";get("apptTicketNumber").textContent="—";get("apptTicketState").textContent="Not loaded";}
async function refreshTicket(){
 const current=++epoch;clearTicket();
 if(!active())return;
 try{const booking=validateBooking(await client.call("getMyAppointment",{}));
 if(!active()||current!==epoch)return;
 if(!booking){get("apptTicketState").textContent="No appointment";return;}
 get("apptTicketRef").textContent=booking.reservationId;
 get("apptTicketDate").textContent=new Intl.DateTimeFormat("en-LK",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Colombo"}).format(booking.startsAtMs);
 get("apptTicketNumber").textContent=String(booking.ticketNumber);get("apptTicketState").textContent=booking.status;
 }catch{if(active()&&current===epoch)get("apptTicketState").textContent="Unavailable";}
}
async function init(){
 clearTicket();
 for(const button of document.querySelectorAll("[data-appt-tab]"))button.addEventListener("click",()=>{
   const target=button.dataset.apptTab;
   for(const b of document.querySelectorAll("[data-appt-tab]"))b.classList.toggle("is-active",b===button);
   for(const id of ["book","manage","ticket","queue"])get("apptPanel-"+id).hidden=id!==target;
   if(target==="ticket")void refreshTicket();
   if(target==="manage"&&active()&&!get("smartRead").disabled)get("smartRead").click();
 });
 for(const id of ["apptBookForm","apptCancelForm"])get(id).addEventListener("submit",e=>e.preventDefault());
 const observer=new MutationObserver(()=>{get("apptManageSummary").textContent=get("smartBooking").textContent||"Load your project appointment to view its status.";clearTicket();});
 observer.observe(get("smartBooking"),{childList:true,subtree:true,characterData:true});
 addEventListener("pagehide",()=>{disposed=true;session=null;epoch++;stop();observer.disconnect();clearTicket();});
 addEventListener("pageshow",e=>{if(e.persisted)location.reload();});
 void bootPlatform().catch(()=>{});
 try{client=(await import("../../js/integration/page-bootstrap.mjs")).client;session=await client.restoreSession();
 if(!active())return;
 stop=mountSmartAccess({doc:document,client,isActive:active});get("smartLoad").click();
 }catch{if(!disposed)get("smartStatus").textContent="Account or appointment service unavailable.";}
}
void init();
