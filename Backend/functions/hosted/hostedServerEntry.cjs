"use strict";

// Deployment candidate only. A reviewed platform routing configuration must
// explicitly bind this server-only handler to /api/call/* and /api/staff/*.
// Constructing the fetch adapter does not initialize Firebase or enable access.
const {createProductionHttpEntry}=require("./hostedHttpEntry.cjs");
module.exports=Object.freeze({fetch:createProductionHttpEntry()});
