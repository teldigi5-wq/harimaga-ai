// Advisory-only LifePath projection. Never executes a journey operation.
const languages = new Set(["en", "si", "ta"]);
const sources = new Set([
    "https://www.colombo.mc.gov.lk/obtain-trade-license.php",
    "https://tourism.cp.gov.lk/en/tourism-business-registration",
    "https://www.ird.gov.lk/en/eservices/sitepages/registration.aspx",
    "https://www.haputale.ds.gov.lk/index.php/en/",
    "https://www.presidentsfund.gov.lk/services/non-medical-services/",
    "https://www.immigration.gov.lk/pages_e.php?id=8",
    "https://drp.gov.lk/en/normal.php",
    "https://rgd.gov.lk/web/index.php/en/services/civil-registration/birth/obtain-certified-copies-translations",
    "https://www.rgd.gov.lk/web/index.php/en/e-services/e-bmd",
    "https://dmt.gov.lk/index.php?catid=12&id=48&itemid=164&lang=en&option=com_content&view=article",
    "https://dmt.gov.lk/index.php?Itemid=180&id=49&lang=en&option=com_content&view=article",
    "https://erl1.gov.lk/services/erl/es/erl/view/index.action"
]);
const serviceRoutes=Object.freeze({"trade_licence_service":"trade-licence","business_name_registration_service":"business-name-registration","tax_registration_service":"tin-registration","income_certificate_service":"income-certificate","educational_assistance_service":"educational-assistance", "birth_certificate_service":"birth-certificate","national_identity_card_service":"national-id","passport_service":"passport"});
const guideLabels=Object.freeze({en:"Open preparation guide",si:"සූදානම් මාර්ගෝපදේශය විවෘත කරන්න",ta:"தயாரிப்பு வழிகாட்டியைத் திறக்கவும்"});
const labels = {
    en: {prototype:"Prototype guidance — official verification required", translation:"Draft translation; pending human review", simulated:"Simulated classification", live:"Live AI classification", unavailable:"Classification unavailable", source:"Official reference", internal:"Internal prototype action only"},
    si: {prototype:"ආදර්ශ මාර්ගෝපදේශය — නිල තහවුරු කිරීම අවශ්‍යයි", translation:"කෙටුම්පත් පරිවර්තනය; මානව සමාලෝචනය අවශ්‍යයි", simulated:"අනුකරණ වර්ගීකරණය", live:"සජීවී AI වර්ගීකරණය", unavailable:"වර්ගීකරණය ලබා ගත නොහැක", source:"නිල මූලාශ්‍රය", internal:"ආදර්ශ අභ්‍යන්තර ක්‍රියාවක් පමණි"},
    ta: {prototype:"மாதிரி வழிகாட்டல் — அதிகாரப்பூர்வ சரிபார்ப்பு தேவை", translation:"வரைவு மொழிபெயர்ப்பு; மனித ஆய்வு நிலுவையில்", simulated:"உருவகப்படுத்தப்பட்ட வகைப்பாடு", live:"நேரடி AI வகைப்பாடு", unavailable:"வகைப்பாடு கிடைக்கவில்லை", source:"அதிகாரப்பூர்வ ஆதாரம்", internal:"மாதிரி உள் நடவடிக்கை மட்டும்"}
};
function requireValue(ok) { if (!ok) throw new Error("Invalid advisory response"); }
function localized(value, lang) {
    requireValue(typeof value?.[lang] === "string" && value[lang].trim().length > 0);
    return value[lang];
}
export function renderLifePath(container, result, lang = "en") {
    container.replaceChildren();
    requireValue(languages.has(lang));
    const p = result?.plan;
    requireValue(result?.schemaVersion === 1 && ["simulated","live"].includes(result.classificationMode) && ["classified","unavailable"].includes(result.classificationStatus));
    requireValue(p?.schemaVersion === 1 && p.prototype === true && p.manualVerificationRequired === true && p.statutoryRequirementsVerified === false && p.officialApprovalGranted === false && p.officialIssuanceAllowed === false && p.automaticallyExecuted === false && p.requiresUserConfirmation === true && p.translationStatus === "draft_pending_review" && Array.isArray(p.steps) && p.steps.length <= 6);
    requireValue(["proposed","needs_clarification"].includes(p.status));
    requireValue(p.status === "needs_clarification" ? p.steps.length === 0 && p.journeyId === "unknown" : p.steps.length > 0 && p.journeyId !== "unknown" && result.classificationStatus === "classified");
    if (result.classificationStatus === "unavailable") requireValue(p.status === "needs_clarification");
    const doc = container.ownerDocument;
    const fragment = doc.createDocumentFragment();
    const add = (parent, tag, text) => { const el = doc.createElement(tag); el.textContent = text; parent.append(el); return el; };
    const l = labels[lang];
    add(fragment,"h2", l.prototype);
    add(fragment,"p", result.classificationStatus === "unavailable" ? l.unavailable : l[result.classificationMode]);
    add(fragment,"p", localized(p.localizedDisclaimer,lang));
    add(fragment,"p",l.translation);
    if (p.status === "needs_clarification") {
        add(fragment,"p", localized(p.localizedClarification,lang)).dataset.clarification = "true";
    } else {
        const list = doc.createElement("ol");
        for (const [i,s] of p.steps.entries()) {
            requireValue(s.stepId === i+1 && s.requiresUserConfirmation === true && s.completion === "not_verified" && s.translationStatus === "draft_pending_review");
            const item = add(list,"li",localized(s.localizedTitle,lang));
            if (s.officialSource === null) {
                add(item,"p",l.internal);
            } else {
                const source = s.officialSource;
                requireValue(sources.has(source?.url) && source.statutoryRequirementsVerified === false && ["page_reviewed","indexed_only"].includes(source.reviewStatus) && typeof source.authority === "string");
                const link = add(item,"a",l.source + ": " + source.authority);
                link.href = source.url;
                link.target = "_blank";
                link.rel = "noopener noreferrer";
                add(item,"small",source.reviewStatus === "indexed_only" ? " (indexed only)" : " (page reviewed)");
                if(Object.hasOwn(serviceRoutes,s.serviceId)){
                    const guide=add(item,"a",guideLabels[lang]);
                    guide.href="/pages/services/online/detail.html?id="+serviceRoutes[s.serviceId];
                    guide.className="btn btn-outline btn-sm";
                    guide.dataset.lifePathGuide="true";
                }
            }
        }
        fragment.append(list);
    }
    container.lang = lang;
    container.append(fragment);
}
