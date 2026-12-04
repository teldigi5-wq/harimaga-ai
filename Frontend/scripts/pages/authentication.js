// Shared project authentication; existing verified client owns all account operations.
import "../../js/integration/signin-page.mjs";
import "../../js/integration/account-actions.mjs";
import { bootPlatform } from "../core/app.js";
// Authentication does not wait for nonessential shell components.
void bootPlatform().catch(() => {});
if (location.hash === "#create-account") {
    const panel = document.getElementById("create-account");
    if (panel) panel.open = true;
}
