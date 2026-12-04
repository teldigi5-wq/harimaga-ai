import {bootPlatform} from "../core/app.js";
// Shared shell only; no free-text URL search, unverified static catalogue or 3D module.
void bootPlatform().catch(()=>{});
