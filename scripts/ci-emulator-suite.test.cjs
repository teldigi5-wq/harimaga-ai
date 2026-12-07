"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const {spawnSync}=require("node:child_process");
const path=require("node:path");
const script=path.join(__dirname,"ci-emulator-suite.sh");
const {scripts}=require("../Backend/functions/package.json");

test("isolated suites preserve the full test:ci sequence without duplication",()=>{
  const expected=scripts["test:ci"].split(/\s*&&\s*/).map(command=>{
    assert.match(command,/^npm run test:[a-z-]+$/);
    return command.slice("npm run ".length);
  });
  const actual=["foundation","applications","remaining"].flatMap(group=>{
    const r=spawnSync("bash",[script,group,"--list"],{encoding:"utf8"});
    assert.equal(r.status,0,r.stderr);
    return r.stdout.trim().split("\n");
  });
  assert.deepEqual(actual,expected);
  assert.equal(new Set(actual).size,actual.length);
});

test("unknown group and non-demo project cannot start emulators",()=>{
  for(const [group,project] of [["unknown","demo-harimaga-ai"],["foundation","production"]]){
    const r=spawnSync("bash",[script,group],{env:{...process.env,HARIMAGA_TEST_PROJECT:project},encoding:"utf8"});
    assert.equal(r.status,2);
    assert.doesNotMatch(r.stdout,/CI_EMULATOR_BEGIN/);
  }
});

test("OS deadline reports a stuck process as failure even if TERM is ignored",()=>{
  const r=spawnSync("timeout",["--signal=TERM","--kill-after=0.3s","0.3s","bash","-c","trap '' TERM; while :; do sleep 0.1; done"],{timeout:5000});
  assert.equal(r.error,undefined);
  assert.ok(r.status===137||r.signal==="SIGKILL",JSON.stringify({status:r.status,signal:r.signal}));
});

test("OS deadline preserves ordinary failure exit code",()=>{
  const r=spawnSync("timeout",["--signal=TERM","--kill-after=1s","3s","bash","-c","exit 7"],{timeout:5000});
  assert.equal(r.status,7);
});

test("wrapper supplies original storage contract, command and cleanup on success and failure",()=>{
  const fs=require("node:fs"),os=require("node:os");
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),"ci-wrapper-test-"));
  try{
    const firebase=path.join(temp,"firebase");
    fs.writeFileSync(firebase,`#!/usr/bin/env bash
set -euo pipefail
[[ "$1" == emulators:exec && "$2" == --project && "$3" == demo-harimaga-ai && "$4" == --only && "$5" == auth,firestore,functions,storage && "$6" == 'npm --prefix functions run test:applications' ]]
[[ "$HARIMAGA_PRIVATE_STORAGE_DIR" =~ /harimaga-private-[0-9a-f]{32}$ && "$(stat -c %a "$HARIMAGA_PRIVATE_STORAGE_DIR")" == 700 ]]
printf '%s' "$HARIMAGA_PRIVATE_STORAGE_DIR" > "$CI_FAKE_RECEIPT"
touch "$HARIMAGA_PRIVATE_STORAGE_DIR/documents.sqlite"
exit "$CI_FAKE_EXIT"
`,{mode:0o700});
    for(const code of [0,7]){
      const receipt=path.join(temp,"receipt");
      const r=spawnSync("bash",[script,"applications"],{env:{...process.env,PATH:temp+":"+process.env.PATH,HARIMAGA_TEST_PROJECT:"demo-harimaga-ai",CI_FAKE_RECEIPT:receipt,CI_FAKE_EXIT:String(code)},encoding:"utf8",timeout:5000});
      assert.equal(r.error,undefined);assert.equal(r.status,code,r.stderr);
      assert.match(r.stdout,new RegExp("CI_EMULATOR_END applications exit="+code));
      const directory=fs.readFileSync(receipt,"utf8");
      assert.equal(path.dirname(directory),fs.realpathSync(os.tmpdir()));
      assert.equal(fs.existsSync(directory),false);
    }
  }finally{fs.rmSync(temp,{recursive:true,force:true});}
});
