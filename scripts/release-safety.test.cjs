"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const root=path.resolve(__dirname,"..");
const read=name=>fs.readFileSync(path.join(root,name),"utf8");
test("competition package has no automatic deployment command and defaults to the emulator project",()=>{
  const {scripts}=JSON.parse(read("Backend/functions/package.json"));
  assert.equal(Object.hasOwn(scripts,"deploy"),false);
  for(const command of Object.values(scripts))assert.doesNotMatch(command,/\bfirebase\s+deploy\b/);
  assert.equal(JSON.parse(read("Backend/.firebaserc")).projects.default,"demo-harimaga-ai");
});
test("all three Leaflet pages pin the published 1.9.4 resource hashes",()=>{
  for(const name of ["index","detail","office-profile"]){
    const html=read("Frontend/pages/services/physical/"+name+".html");
    const css=html.match(/<link\b[^>]*href="https:\/\/unpkg\.com\/leaflet@1\.9\.4\/dist\/leaflet\.css"[^>]*>/g);
    const js=html.match(/<script\b[^>]*src="https:\/\/unpkg\.com\/leaflet@1\.9\.4\/dist\/leaflet\.js"[^>]*>/g);
    assert.equal(css?.length,1);assert.equal(js?.length,1);
    assert.ok(css[0].includes('integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY="'));
    assert.ok(js[0].includes('integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo="'));
    for(const tag of [...css,...js])assert.ok(tag.includes('crossorigin="anonymous"'));
  }
});
test("restricted demo and hosted build policies do not authorize unpkg",()=>{
  for(const name of ["scripts/original-frontend-server.cjs","scripts/build-hosted-review.cjs"]){
    const csp=read(name).match(/const CSP\s*=\s*"([^"]+)"/)?.[1];
    assert.ok(csp);assert.doesNotMatch(csp,/unpkg\.com/);
  }
});
