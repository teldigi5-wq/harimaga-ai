import {HttpsError} from "firebase-functions/v2/https";

// Reference discovery is not statutory verification or government approval.
const source = (
  authority: string,
  url: string,
  reviewStatus: "page_reviewed" | "indexed_only",
  checkedOn = "2026-11-28"
) => Object.freeze({
  authority, url, reviewStatus, checkedOn,
  statutoryRequirementsVerified: false as const,
});

type OfficialSource = ReturnType<typeof source>;

const sources = Object.freeze({
  trade: source(
    "Colombo Municipal Council (local example)",
    "https://www.colombo.mc.gov.lk/obtain-trade-license.php",
    "indexed_only", "2026-12-07"
  ),
  business: source(
    "Central Province business registration (provincial example)",
    "https://tourism.cp.gov.lk/en/tourism-business-registration",
    "indexed_only", "2026-12-07"
  ),
  tax: source(
    "Inland Revenue Department",
    "https://www.ird.gov.lk/en/eservices/sitepages/registration.aspx",
    "indexed_only", "2026-12-07"
  ),
  income: source(
    "Haputale Divisional Secretariat (local example)",
    "https://www.haputale.ds.gov.lk/index.php/en/",
    "indexed_only", "2026-12-07"
  ),
  education: source(
    "President's Fund",
    "https://www.presidentsfund.gov.lk/services/non-medical-services/",
    "indexed_only", "2026-12-07"
  ),
  passport: source(
    "Department of Immigration and Emigration",
    "https://www.immigration.gov.lk/pages_e.php?id=8",
    "indexed_only"
  ),
  nic: source(
    "Department for Registration of Persons",
    "https://drp.gov.lk/en/normal.php",
    "page_reviewed"
  ),
  birth: source(
    "Registrar General's Department",
    "https://rgd.gov.lk/web/index.php/en/services/civil-registration" +
    "/birth/obtain-certified-copies-translations",
    "page_reviewed"
  ),
  birthSearch: source(
    "Registrar General's Department",
    "https://www.rgd.gov.lk/web/index.php/en/e-services/e-bmd",
    "page_reviewed"
  ),
  drivingNew: source(
    "Department of Motor Traffic",
    "https://dmt.gov.lk/index.php?catid=12&id=48&itemid=164&lang=en&" +
    "option=com_content&view=article",
    "indexed_only"
  ),
  drivingRenew: source(
    "Department of Motor Traffic",
    "https://dmt.gov.lk/index.php?Itemid=180&id=49&lang=en&option=co" +
    "m_content&view=article",
    "indexed_only"
  ),
  vehicle: source(
    "Government e-Revenue Licence Service",
    "https://erl1.gov.lk/services/erl/es/erl/view/index.action",
    "page_reviewed"
  ),
});

const localized = (en: string, si: string, ta: string) =>
  Object.freeze({en, si, ta});

const entry = (si: string, ta: string, officialSource: OfficialSource | null) =>
  Object.freeze({si, ta, officialSource});

const entries = new Map<string, ReturnType<typeof entry>>([
  [
    "trade_licence_service|preparation_guidance|guidance",
    entry(
      "අදාළ පළාත් පාලන සභාවේ වෙළඳ බලපත්‍ර හා පරීක්ෂණ අවශ්‍යතා " +
      "බලන්න. කොළඹ උදාහරණයකි.",
      "சம்பந்தப்பட்ட சபையின் வர்த்தக உரிமம் மற்றும் ஆய்வுத் " +
      "தேவைகளைப் பார்க்கவும். கொழும்பு ஓர் எடுத்துக்காட்டு.",
      sources.trade
    ),
  ],
  [
    "business_name_registration_service|preparation_guidance|guidance",
    entry(
      "ව්‍යාපාර නාම ලියාපදිංචිය සහ නිවැරදි පියවර අනුපිළිවෙළ පළාතෙන් " +
      "හා ප්‍රාදේශීය ලේකම් කාර්යාලයෙන් තහවුරු කරගන්න.",
      "வணிகப் பெயர் பதிவு மற்றும் சரியான படிமுறை குறித்து உங்கள் " +
      "மாகாணத்திலும் பிரதேச செயலகத்திலும் உறுதிப்படுத்துங்கள்.",
      sources.business
    ),
  ],
  [
    "tax_registration_service|tin_guidance|guidance",
    entry(
      "බදු ගෙවන්නා ලියාපදිංචිය සහ අදාළ බදු වගකීම් දේශීය ආදායම් " +
      "දෙපාර්තමේන්තුවෙන් තහවුරු කරන්න.",
      "வரி செலுத்துவோர் பதிவு மற்றும் பொருந்தும் வரிக் கடமைகளை " +
      "உள்நாட்டு இறைவரித் திணைக்களத்திடம் உறுதிப்படுத்துங்கள்.",
      sources.tax
    ),
  ],
  [
    "income_certificate_service|preparation_guidance|guidance",
    entry(
      "ආධාර වැඩසටහනට ආදායම් සාක්ෂි අවශ්‍ය නම් ඒවා සූදානම් කරන ආකාරය " +
      "ප්‍රාදේශීය ලේකම් කාර්යාලයෙන් විමසන්න.",
      "உதவித் திட்டத்திற்கு வருமான ஆதாரம் தேவைப்பட்டால் அதைத் " +
      "தயாரிப்பது குறித்து உங்கள் பிரதேச செயலகத்தில் கேளுங்கள்.",
      sources.income
    ),
  ],
  [
    "educational_assistance_service|preparation_guidance|guidance",
    entry(
      "අදාළ අධ්‍යාපන ආධාර වැඩසටහන සහ සුදුසුකම් බලන්න. ආධාර ලැබීම " +
      "සහතික නොවේ.",
      "பொருத்தமான கல்வி உதவித் திட்டத்தையும் அதன் தகுதியையும் " +
      "பார்க்கவும். உதவி உறுதி செய்யப்படவில்லை.",
      sources.education
    ),
  ],
  [
    "passport_service|new_passport|guidance",
    entry(
      "දැනට බලපැවැත්වෙන ගමන් බලපත්‍ර අවශ්‍යතා අදාළ අධිකාරියෙන් තහවුරු " +
      "කරගන්න.",
      "தற்போதைய கடவுச்சீட்டு தேவைகளை உரிய அதிகாரியிடம் " +
      "உறுதிப்படுத்துங்கள்.",
      sources.passport
    ),
  ],
  [
    "passport_service|new_passport|readiness_assessment",
    entry(
      "ආදර්ශ ලේඛන භාවිතයෙන් සූදානම පරීක්ෂා කරන්න.",
      "மாதிரி ஆவணங்களைப் பயன்படுத்தி தயார்நிலையைச் சரிபாருங்கள்.",
      null
    ),
  ],
  [
    "passport_service|new_passport|submit_for_internal_review",
    entry(
      "සූදානම සහ ඔබේ තහවුරු කිරීමෙන් පසු ආදර්ශ අභ්‍යන්තර සමාලෝචනයට " +
      "යොමු කරන්න.",
      "தயார்நிலையும் உங்கள் உறுதிப்படுத்தலும் இருந்தால் மாதிரி உள் " +
      "ஆய்வுக்குச் சமர்ப்பியுங்கள்.",
      null
    ),
  ],
  [
    "passport_service|new_passport|request_demo_appointment",
    entry(
      "ආදර්ශ පද්ධතිය තුළ සුදුසු නම් පමණක් ආදර්ශ හමුවීමක් ඉල්ලන්න.",
      "மாதிரி அமைப்பில் தகுதி இருந்தால் மட்டும் மாதிரி சந்திப்பைக் " +
      "கோருங்கள்.",
      null
    ),
  ],
  [
    "passport_service|passport_renewal|guidance",
    entry(
      "ගමන් බලපත්‍ර අලුත් කිරීමේ අවශ්‍යතා අදාළ අධිකාරියෙන් තහවුරු " +
      "කරගන්න.",
      "கடவுச்சீட்டைப் புதுப்பிக்கும் தேவைகளை உரிய அதிகாரியிடம் " +
      "உறுதிப்படுத்துங்கள்.",
      sources.passport
    ),
  ],
  [
    "national_identity_card_service|nic_replacement|guidance",
    entry(
      "හැඳුනුම්පත නැවත ලබාගැනීම හා තහවුරු කිරීම පිළිබඳ අදාළ " +
      "අධිකාරියෙන් විමසන්න.",
      "அடையாள அட்டையை மீண்டும் பெறுதல் மற்றும் சரிபார்த்தல் பற்றி உரிய" +
      " அதிகாரியிடம் கேளுங்கள்.",
      sources.nic
    ),
  ],
  [
    "national_identity_card_service|first_time_nic|guidance",
    entry(
      "පළමු වරට හැඳුනුම්පතක් ලබාගැනීම ගැන අදාළ අධිකාරියෙන් විමසන්න.",
      "முதன்முறையாக அடையாள அட்டை பெறுவது பற்றி உரிய அதிகாரியிடம் " +
      "கேளுங்கள்.",
      sources.nic
    ),
  ],
  [
    "birth_certificate_service|certified_birth_certificate_copy|guid" +
    "ance",
    entry(
      "සහතික කළ උප්පැන්න ලේඛන පිටපතක් ලබාගන්නා ආකාරය තහවුරු කරගන්න.",
      "பிறப்புப் பதிவின் சான்றளிக்கப்பட்ட பிரதியைப் பெறும் முறையை " +
      "உறுதிப்படுத்துங்கள்.",
      sources.birth
    ),
  ],
  [
    "birth_certificate_service|historical_birth_record_search|guidan" +
    "ce",
    entry(
      "උප්පැන්න ලේඛනයක් සොයාගැනීම පිළිබඳ ලියාපදිංචි කිරීමේ " +
      "නිලධාරියාගෙන් විමසන්න.",
      "பிறப்புப் பதிவைத் தேடுவது பற்றி பதிவாளரிடம் விசாரியுங்கள்.",
      sources.birthSearch
    ),
  ],
  [
    "driving_licence_service|first_time_driving_licence|guidance",
    entry(
      "පළමු රියදුරු බලපත්‍රය සඳහා අවශ්‍යතා තහවුරු කරගන්න.",
      "முதன்முறை சாரதி அனுமதிப்பத்திரத் தேவைகளை உறுதிப்படுத்துங்கள்.",
      sources.drivingNew
    ),
  ],
  [
    "driving_licence_service|driving_licence_renewal|guidance",
    entry(
      "රියදුරු බලපත්‍රය අලුත් කිරීමේ අවශ්‍යතා තහවුරු කරගන්න.",
      "சாரதி அனுமதிப்பத்திரத்தைப் புதுப்பிக்கும் தேவைகளை " +
      "உறுதிப்படுத்துங்கள்.",
      sources.drivingRenew
    ),
  ],
  [
    "vehicle_licence_service|general_guidance|guidance",
    entry(
      "අදාළ වාහන බලපත්‍ර සේවාව සහ අධිකාරිය තහවුරු කරගන්න.",
      "தொடர்புடைய வாகன உரிமச் சேவையையும் அதிகாரியையும் " +
      "உறுதிப்படுத்துங்கள்.",
      sources.vehicle
    ),
  ],
]);

export const getLifePathGuidance = (
  serviceId: string,
  categoryId: string,
  operation: string,
  title: string
) => {
  const value = entries.get([serviceId, categoryId, operation].join("|"));
  if (!value) {
    throw new HttpsError(
      "failed-precondition", "LifePath guidance unavailable."
    );
  }
  return Object.freeze({
    localizedTitle: localized(title, value.si, value.ta),
    officialSource: value.officialSource,
    translationStatus: "draft_pending_review" as const,
  });
};

export const LIFE_PATH_LOCALIZED_DISCLAIMER = localized(
  "Suggested prototype pathway, not legal requirements. " +
    "Confirm the sequence and requirements with the issuing authority.",
  "මෙය යෝජිත ආදර්ශ මාර්ගයකි; නීතිමය අවශ්‍යතා නොවේ. " +
    "පියවර සහ අවශ්‍යතා අදාළ අධිකාරියෙන් තහවුරු කරගන්න.",
  "இது பரிந்துரைக்கப்பட்ட மாதிரி வழிமுறை; சட்டத் தேவைகள் அல்ல. " +
    "படிமுறையையும் தேவைகளையும் உரிய அதிகாரியிடம் உறுதிப்படுத்துங்கள்."
);

export const LIFE_PATH_LOCALIZED_CLARIFICATION = localized(
  "Please clarify the government service you need.",
  "ඔබට අවශ්‍ය රාජ්‍ය සේවාව පැහැදිලි කරන්න.",
  "உங்களுக்குத் தேவையான அரச சேவையைத் தெளிவுபடுத்துங்கள்."
);
