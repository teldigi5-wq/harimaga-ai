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
const mic=get("aiComposerMicBtn"),voiceBar=get("aiVoiceStatusBar"),voiceStatus=get("aiVoiceStatusText"),voiceInterim=get("aiVoiceInterimText");
const voiceStop=get("aiVoiceStopBtn"),voiceNotice=get("aiVoiceNotice"),voiceNoticeText=get("aiVoiceNoticeText");
const voiceAllowed=()=>pageMode(location.origin)==="local"&&!!navigator.mediaDevices?.getUserMedia&&!!(document.permissionsPolicy||document.featurePolicy)?.allowsFeature?.("microphone");
let voice=null;
const voiceWords={
 en:{notice:"Live Gemini voice demo: fictional situations only. Audio is sent to Google and may be used to improve its products. Do not speak personal or medical information.",connecting:"Connecting to Gemini Live…",listening:"Listening · speak a fictional question",speaking:"Hari AI is speaking",ended:"Voice ended. Text chat remains available.",failed:"Voice unavailable or quota reached. Use text or the fixed demonstration. No automatic retry.",mute:"Mute microphone",unmute:"Unmute microphone"},
 si:{notice:"Gemini සජීවී හඬ ආදර්ශය: මනඃකල්පිත තොරතුරු පමණි. හඬ Google වෙත යවයි; එහි නිෂ්පාදන වැඩිදියුණු කිරීමට භාවිත කළ හැක. පුද්ගලික හෝ වෛද්‍ය තොරතුරු නොකියන්න.",connecting:"Gemini වෙත සම්බන්ධ වෙමින්…",listening:"මනඃකල්පිත ප්‍රශ්නයක් අසන්න",speaking:"Hari AI කතා කරයි",ended:"හඬ අවසන්. පෙළ සංවාදය භාවිත කරන්න.",failed:"හඬ ලබාගත නොහැක. පෙළ භාවිත කරන්න.",mute:"මයික්‍රෆෝනය නිහඬ කරන්න",unmute:"මයික්‍රෆෝනය සක්‍රීය කරන්න"},
 ta:{notice:"Gemini நேரடி குரல் மாதிரி: கற்பனைத் தகவல்கள் மட்டும். ஒலி Google-க்கு அனுப்பப்படும்; அதன் தயாரிப்புகளை மேம்படுத்த பயன்படுத்தப்படலாம். தனிப்பட்ட அல்லது மருத்துவத் தகவல்களைப் பேச வேண்டாம்.",connecting:"Gemini உடன் இணைக்கிறது…",listening:"கற்பனைக் கேள்வியைப் பேசுங்கள்",speaking:"Hari AI பேசுகிறது",ended:"குரல் முடிந்தது. உரை அரட்டையைப் பயன்படுத்தலாம்.",failed:"குரல் கிடைக்கவில்லை. உரையைப் பயன்படுத்தவும்.",mute:"ஒலிவாங்கியை முடக்கு",unmute:"ஒலிவாங்கியை இயக்கு"}
};
const voiceText=()=>voiceWords[language.value.slice(0,2)]||voiceWords.en;
function stopVoice(message=null){
 const v=voice;voice=null;
 if(v){clearTimeout(v.timer);for(const t of v.stream?.getTracks()||[])t.stop();if(v.processor){v.processor.onaudioprocess=null;try{v.processor.disconnect();}catch{}}try{v.source?.disconnect();}catch{}for(const s of v.playing)try{s.stop();}catch{}try{v.ws?.close();}catch{}void v.context?.close().catch(()=>{});}
 voiceBar.hidden=true;voiceInterim.textContent="";mic.setAttribute("aria-pressed","false");mic.title="Gemini Live voice";
 if(message){voiceNotice.hidden=false;voiceNoticeText.textContent=message;}
 sync();
}
function pcmChunk(samples,rate){
 const count=Math.floor(samples.length*16000/rate),bytes=new Uint8Array(count*2),view=new DataView(bytes.buffer);
 for(let i=0;i<count;i++){const start=Math.floor(i*rate/16000),end=Math.max(start+1,Math.floor((i+1)*rate/16000));let sum=0;for(let j=start;j<Math.min(end,samples.length);j++)sum+=samples[j];const x=Math.max(-1,Math.min(1,sum/(end-start)));view.setInt16(i*2,x<0?x*32768:x*32767,true);}
 let raw="";for(const b of bytes)raw+=String.fromCharCode(b);return btoa(raw);
}
function clearPlayback(v){for(const s of v.playing)try{s.stop();}catch{}v.playing.clear();v.nextAudio=v.context.currentTime;}
function playAudio(v,data,mime){
 if(typeof data!=="string"||data.length>1000000||typeof mime!=="string"||!/^audio\/pcm(?:;rate=24000)?$/.test(mime))throw Error();
 const raw=atob(data);if(raw.length%2||!raw.length)return;
 if(v.nextAudio-v.context.currentTime>20)throw Error();
 const audio=v.context.createBuffer(1,raw.length/2,24000),samples=audio.getChannelData(0);
 for(let i=0;i<samples.length;i++){let value=raw.charCodeAt(i*2)|(raw.charCodeAt(i*2+1)<<8);if(value>=32768)value-=65536;samples[i]=value/32768;}
 const source=v.context.createBufferSource();source.buffer=audio;source.connect(v.context.destination);v.playing.add(source);source.onended=()=>v.playing.delete(source);
 const start=Math.max(v.context.currentTime+0.03,v.nextAudio);source.start(start);v.nextAudio=start+audio.duration;
}
async function startVoice(){
 if(voice||!active()||busy||!agreed()||!voiceAllowed())return;
 const lang=language.value.slice(0,2),w=voiceText();
 if(!window.confirm(w.notice))return;
 const v={stream:null,context:null,processor:null,source:null,ws:null,playing:new Set(),nextAudio:0,muted:false,ready:false,timer:null,transcript:"",output:""};voice=v;
 voiceNotice.hidden=true;voiceBar.hidden=false;voiceStatus.textContent=w.connecting;voiceInterim.textContent="";sync();
 const current=()=>voice===v&&active()&&agreed()&&!disposed;
 const fail=()=>{if(voice===v)stopVoice(w.failed);};
 v.timer=setTimeout(fail,25000);
 try{
  v.context=new AudioContext();await v.context.resume();
  if(!current()){await v.context.close().catch(()=>{});return;}
  const stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true},video:false});
  if(!current()){stream.getTracks().forEach(t=>t.stop());return;}
  v.stream=stream;stream.getTracks().forEach(t=>t.enabled=false);
  const grant=await client.call("startDemoVoice",{language:lang,consent:"fictional-audio-only"});
  if(!current())return;
  if(grant?.prototype!==true||grant.model!=="gemini-3.8-live"||typeof grant.token!=="string"||!/^auth_tokens\/[A-Za-z0-9_./=+-]+$/.test(grant.token)||!Number.isSafeInteger(grant.expiresAtMs)||grant.expiresAtMs<=Date.now()||grant.expiresAtMs>Date.now()+120000||grant.setup?.model!=="models/"+grant.model)throw Error();
  const ws=new WebSocket("wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token="+encodeURIComponent(grant.token));v.ws=ws;
  ws.onopen=()=>{if(!current()){ws.close();return;}ws.send(JSON.stringify({setup:grant.setup}));};
  ws.onerror=fail;ws.onclose=()=>{if(voice===v)stopVoice(v.ready?w.ended:w.failed);};
  ws.onmessage=async e=>{
   try{
    const text=typeof e.data==="string"?e.data:await e.data.text();if(!current())return;
    if(text.length>2000000)throw Error();
    const msg=JSON.parse(text);
    if(Object.hasOwn(msg,"setupComplete")){
     if(v.ready)throw Error();v.ready=true;clearTimeout(v.timer);v.timer=setTimeout(()=>{if(voice===v)stopVoice(w.ended);},Math.max(0,grant.expiresAtMs-Date.now()));
     v.source=v.context.createMediaStreamSource(stream);v.processor=v.context.createScriptProcessor(4096,1,1);
     v.processor.onaudioprocess=event=>{if(!current()||!v.ready||v.muted||ws.readyState!==WebSocket.OPEN)return;if(ws.bufferedAmount>262144){fail();return;}try{const audio=pcmChunk(event.inputBuffer.getChannelData(0),event.inputBuffer.sampleRate);if(audio)ws.send(JSON.stringify({realtimeInput:{audio:{data:audio,mimeType:"audio/pcm;rate=16000"}}}));}catch{fail();}};
     const silent=v.context.createGain();silent.gain.value=0;v.source.connect(v.processor);v.processor.connect(silent);silent.connect(v.context.destination);
     stream.getTracks().forEach(t=>t.enabled=true);voiceStatus.textContent=w.listening;sync();return;
    }
    const c=msg.serverContent;if(!c)return;
    if(c.interrupted){clearPlayback(v);v.output="";voiceStatus.textContent=w.listening;}
    if(typeof c.inputTranscription?.text==="string"){v.transcript=(v.transcript+c.inputTranscription.text).slice(-1000);voiceInterim.textContent=v.transcript;}
    if(typeof c.outputTranscription?.text==="string"){v.output=(v.output+c.outputTranscription.text).slice(-2000);}
    for(const p of c.modelTurn?.parts||[]){if(p.inlineData){voiceStatus.textContent=w.speaking;playAudio(v,p.inlineData.data,p.inlineData.mimeType);}}
    if(c.turnComplete){if(v.transcript)bubble(v.transcript,"user");if(v.output)bubble("Gemini Live · "+v.output);v.transcript="";v.output="";voiceInterim.textContent="";voiceStatus.textContent=w.listening;}
   }catch{fail();}
  };
 }catch{fail();}
}
mic.addEventListener("click",()=>{if(!voice){void startVoice();return;}if(!voice.ready)return;voice.muted=!voice.muted;voice.stream?.getTracks().forEach(t=>t.enabled=!voice.muted);if(voice.muted&&voice.ws?.readyState===WebSocket.OPEN)try{voice.ws.send(JSON.stringify({realtimeInput:{audioStreamEnd:true}}));}catch{stopVoice(voiceText().failed);}sync();});
voiceStop.addEventListener("click",()=>stopVoice(voiceText().ended));
get("aiVoiceNoticeClose").addEventListener("click",()=>{voiceNotice.hidden=true;});

const active=()=>!disposed&&session?.role==="citizen"&&sameSession(session,client?.getSession());
const agreed=()=>consent.getAttribute("aria-checked")==="true";
function sync(){const locked=!active()||busy||!!voice;input.disabled=language.disabled=locked;consent.disabled=!active()||(busy&&!agreed());send.disabled=locked||!agreed()||!input.value.trim();fixture.disabled=locked;fixtureRun.disabled=locked||!agreed()||!Object.hasOwn(fixtures,fixture.value);mic.disabled=!active()||busy||!agreed()||!voiceAllowed()||(!!voice&&!voice.ready);mic.setAttribute("aria-pressed",String(!!voice&&!voice.muted));mic.title=voice?(voice.muted?voiceText().unmute:voiceText().mute):"Start Gemini Live voice";mic.setAttribute("aria-label",mic.title);}
function bubble(text,role="assistant"){const b=createEl("div",{className:"ai-bubble"},[text]);messages.append(createEl("div",{className:"ai-msg-row is-"+role},[b]));messages.scrollTop=messages.scrollHeight;return b;}
function reset(text="Use a fictional situation only. Turn on AI processing consent to continue."){
 if(voice)stopVoice();
 epoch++;messages.replaceChildren();get("aiHistoryList").replaceChildren();get("aiRecommendedServices").replaceChildren();input.value="";fixture.value="";consent.setAttribute("aria-checked","false");bubble(text);sync();
}
async function init(){
 reset("Sign in to use Hari AI.");
 void bootPlatform().catch(()=>{});
 consent.addEventListener("click",()=>{if(!active())return;if(agreed()){reset("Consent withdrawn. Local conversation cleared. A previously sent request cannot be recalled.");return;}if(busy)return;consent.setAttribute("aria-checked","true");sync();});
 input.addEventListener("input",sync);
 fixture.addEventListener("change",sync);
 fixtureRun.addEventListener("click",async()=>{
  if(!active()||busy||voice||!agreed()||!Object.hasOwn(fixtures,fixture.value))return;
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
  e.preventDefault();if(!active()||busy||voice||!agreed())return;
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
