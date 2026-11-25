import {
  ConfiguredPrototypeService,
  CrossValidationRule,
  DocumentRequirement,
} from "./serviceTypes";

const documentRequirements: readonly DocumentRequirement[] = [
  {
    documentTypeId: "national_identity_card",
    requirementLevel: "mandatory",
    title: {
      en: "National Identity Card",
      si: "ජාතික හැඳුනුම්පත",
      ta: "தேசிய அடையாள அட்டை",
    },
    description: {
      en: "Identity document for prototype readiness checking.",
      si: "මූලාකෘති සූදානම් පරීක්ෂාව සඳහා හැඳුනුම්පත.",
      ta: "முன்மாதிரி தயார்நிலை சரிபார்ப்பிற்கான அடையாள அட்டை.",
    },
    allowedMimeTypes: ["image/jpeg", "image/png"],
    maxSizeBytes: 5 * 1024 * 1024,
    requiresSharpSanitization: true,
    expectedFieldsToExtract: [
      "fullName",
      "syntheticId",
      "dateOfBirth",
    ],
    maxDocumentAgeDays: null,
    issuingAuthority: null,
  },
  {
    documentTypeId: "birth_certificate",
    requirementLevel: "mandatory",
    title: {
      en: "Birth Certificate",
      si: "උප්පැන්න සහතිකය",
      ta: "பிறப்புச் சான்றிதழ்",
    },
    description: {
      en: "Birth record for prototype readiness checking.",
      si: "මූලාකෘති සූදානම් පරීක්ෂාව සඳහා උපත් වාර්තාව.",
      ta: "முன்மாதிரி தயார்நிலை சரிபார்ப்பிற்கான பிறப்புப் பதிவு.",
    },
    allowedMimeTypes: ["image/jpeg", "image/png"],
    maxSizeBytes: 5 * 1024 * 1024,
    requiresSharpSanitization: true,
    expectedFieldsToExtract: [
      "fullName",
      "dateOfBirth",
      "registrationNumber",
    ],
    maxDocumentAgeDays: null,
    issuingAuthority: null,
  },
  {
    documentTypeId: "studio_photo_acknowledgement",
    requirementLevel: "optional",
    title: {
      en: "Photo Acknowledgement",
      si: "ඡායාරූප ලදුපත",
      ta: "புகைப்படப் பற்றுச்சீட்டு",
    },
    description: {
      en: "Optional prototype photo receipt placeholder.",
      si: "මූලාකෘතිය සඳහා විකල්ප ඡායාරූප ලදුපත.",
      ta: "முன்மாதிரிக்கான விருப்பப் புகைப்படப் பற்றுச்சீட்டு.",
    },
    allowedMimeTypes: ["image/jpeg", "image/png"],
    maxSizeBytes: 5 * 1024 * 1024,
    requiresSharpSanitization: true,
    expectedFieldsToExtract: [
      "receiptNumber",
      "captureDate",
    ],
    maxDocumentAgeDays: null,
    issuingAuthority: null,
  },
];

const crossValidationRules: readonly CrossValidationRule[] = [
  {
    ruleId: "passport_name_consistency",
    sourceDocument: "national_identity_card",
    targetDocument: "birth_certificate",
    sourceField: "fullName",
    targetField: "fullName",
    matchType: "fuzzy_string",
    severity: "advisory",
    missingFieldOutcome: "inconclusive",
    discrepancyMessage: {
      en: "Name differences require manual review.",
      si: "නම් අතර වෙනස්කම් නිලධාරියෙකු විසින් පරීක්ෂා කළ යුතුය.",
      ta: "பெயர் வேறுபாடுகள் அலுவலரால் பரிசீலிக்கப்பட வேண்டும்.",
    },
  },
  {
    ruleId: "passport_birth_date_consistency",
    sourceDocument: "national_identity_card",
    targetDocument: "birth_certificate",
    sourceField: "dateOfBirth",
    targetField: "dateOfBirth",
    matchType: "normalized_date",
    severity: "advisory",
    missingFieldOutcome: "inconclusive",
    discrepancyMessage: {
      en: "Birth date differences require manual review.",
      si: "උපන් දිනයේ වෙනස්කම් නිලධාරියෙකු විසින් පරීක්ෂා කළ යුතුය.",
      ta: "பிறந்த தேதி வேறுபாடுகள் அலுவலரால் பரிசீலிக்கப்பட வேண்டும்.",
    },
  },
];

export const passportServiceDefinition: ConfiguredPrototypeService = {
  serviceId: "passport_service",
  internalServiceCode: "INTERNAL-PP-01",
  departmentId: "department_immigration_emigration",
  configurationVersion: "prototype-v1",
  verificationStatus: "unverified_prototype",
  availability: "prototype_available",
  statutorySources: [],
  title: {
    en: "Passport Application Service",
    si: "විදේශ ගමන් බලපත්‍ර අයදුම් කිරීමේ සේවාව",
    ta: "கடவுச்சீட்டு விண்ணப்பச் சேவை",
  },
  description: {
    en: "Prototype assistance for passport application preparation.",
    si: "විදේශ ගමන් බලපත්‍ර අයදුම්පත් සකස් කිරීම සඳහා මූලාකෘති සහාය.",
    ta: "கடவுச்சீட்டு விண்ணப்பத் தயாரிப்பிற்கான முன்மாதிரி உதவி.",
  },
  disclaimer: {
    en: "Unverified prototype requirements. Not official approval.",
    si: "තහවුරු නොකළ මූලාකෘති අවශ්‍යතා. නිල අනුමැතියක් නොවේ.",
    ta: "சரிபார்க்கப்படாத முன்மாதிரித் தேவைகள். உத்தியோகபூர்வ அனுமதி அல்ல.",
  },
  categories: [
    {
      categoryId: "new_passport",
      title: {
        en: "New Ordinary Passport",
        si: "නව සාමාන්‍ය විදේශ ගමන් බලපත්‍රය",
        ta: "புதிய சாதாரண கடவுச்சீட்டு",
      },
      description: {
        en: "Preliminary preparation for a new passport application.",
        si: "නව විදේශ ගමන් බලපත්‍ර අයදුම්පතක් සඳහා මූලික සූදානම.",
        ta: "புதிய கடவுச்சீட்டு விண்ணப்பத்திற்கான ஆரம்பத் தயாரிப்பு.",
      },
      documentRequirements,
      crossValidationRules,
    },
    {
      categoryId: "passport_renewal",
      title: {
        en: "Passport Renewal or Reissue",
        si: "විදේශ ගමන් බලපත්‍රය අලුත් කිරීම හෝ නැවත නිකුත් කිරීම",
        ta: "கடவுச்சீட்டைப் புதுப்பித்தல் அல்லது மீள வழங்குதல்",
      },
      description: {
        en: "Preliminary checklist only. Renewal rules are unverified.",
        si: "මූලික ලැයිස්තුවක් පමණි. අලුත් කිරීමේ නීති තහවුරු කර නැත.",
        ta: "ஆரம்பப் பட்டியல் மட்டுமே. " +
          "புதுப்பித்தல் விதிகள் சரிபார்க்கப்படவில்லை.",
      },
      documentRequirements,
      crossValidationRules,
    },
  ],
};
