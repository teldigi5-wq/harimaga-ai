const {test}=require("node:test"),assert=require("node:assert/strict");
const {parseVoiceConsent,requireVoiceMode,nextVoiceBudget,voiceTokenRequest,VOICE_MODEL,VOICE_LIMIT,VOICE_DURATION_MS,voiceCatalogue}=require("../lib/voice/voiceModel");
const uid="competition-rehearsal-12345678-1234-1234-1234-123456789abc";
const env={HARIMAGA_VOICE_LIVE:"true",HARIMAGA_VOICE_CONSENT:"fictional-audio-only",HARIMAGA_VOICE_API_KEY:"fake",FUNCTIONS_EMULATOR:"true",GCLOUD_PROJECT:"demo-harimaga-ai"};
test("voice requires exact consent and language",()=>{
 for(const language of ["en","si","ta"])assert.equal(parseVoiceConsent({language,consent:"fictional-audio-only"}),language);
 for(const bad of [null,{}, {language:"en",consent:true},{language:"fr",consent:"fictional-audio-only"},{language:"en",consent:"fictional-audio-only",text:"extra"}])assert.throws(()=>parseVoiceConsent(bad));
});
test("voice local rehearsal mode only",()=>{
 assert.doesNotThrow(()=>requireVoiceMode(uid,env));
 for(const extra of [{CI:"true"},{GITHUB_ACTIONS:"true"},{HARIMAGA_RUNTIME_MODE:"hosted"},{HARIMAGA_VOICE_LIVE:"false"},{HARIMAGA_VOICE_API_KEY:""},{GCLOUD_PROJECT:"real"},{HARIMAGA_VOICE_CONSENT:""}])assert.throws(()=>requireVoiceMode(uid,{...env,...extra}));
 assert.throws(()=>requireVoiceMode("other",env));
});
test("global quota is bound to one rehearsal citizen",()=>{
 let v=null;for(let i=1;i<=VOICE_LIMIT;i++){v=nextVoiceBudget(v,uid);assert.equal(v.count,i);}
 assert.throws(()=>nextVoiceBudget(v,uid),{code:"resource-exhausted"});
 assert.throws(()=>nextVoiceBudget({ownerUid:"other",count:1},uid));
 assert.throws(()=>nextVoiceBudget({ownerUid:uid,count:-1},uid));
});
test("provider setup locked to short audio session and guidance",()=>{
 const now=Date.now();
 for(const l of ["en","si","ta"]){
  const v=voiceTokenRequest(l,now);
  assert.equal(v.uses,1);assert.equal(Date.parse(v.expireTime)-now,VOICE_DURATION_MS);assert.equal(Date.parse(v.newSessionExpireTime)-now,30000);
  const setup=v.bidiGenerateContentSetup;assert.equal(setup.model,"models/"+VOICE_MODEL);assert.deepEqual(setup.generationConfig.responseModalities,["AUDIO"]);assert.ok(setup.systemInstruction.parts[0].text.includes("never request personal information"));
  assert.ok(!Object.hasOwn(setup,"tools"));assert.deepEqual(setup.inputAudioTranscription,{});assert.deepEqual(setup.outputAudioTranscription,{});
 }
});

test("voice catalogue covers all reviewed service records",()=>{const d=require("../../../Frontend/data/services.json");assert.equal(VOICE_LIMIT,6);assert.equal(VOICE_DURATION_MS,240000);assert.equal(voiceCatalogue.length,35);for(const s of d.services){const row=voiceCatalogue.find(v=>v.startsWith(s.id+" | "));assert.ok(row&&row.includes(s.title)&&row.includes(s.procedure.status),s.id);}});
