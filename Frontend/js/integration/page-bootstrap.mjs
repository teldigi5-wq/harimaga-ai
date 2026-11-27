import * as appSdk from
    "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";

import * as authSdk from
    "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

import * as functionsSdk from
    "https://www.gstatic.com/firebasejs/13.4.0/firebase-functions.js";

import {
    createHarimagaClient
} from "./harimaga-client.mjs";

export const client = createHarimagaClient({
    appSdk,
    authSdk,
    functionsSdk,
    sessionPersistence: "tab"
});
