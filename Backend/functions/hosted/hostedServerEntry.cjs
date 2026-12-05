"use strict";

// Deployment candidate only. Bind this server-only fetch handler exclusively
// to /api/gateway through reviewed platform routing. No SDK initialization on import.
const {createProductionHttpEntry}=require("./hostedHttpEntry.cjs");
const {createHostedGatewayAdapter}=require("./hostedGatewayAdapter.cjs");
module.exports=Object.freeze({fetch:createHostedGatewayAdapter(createProductionHttpEntry())});
