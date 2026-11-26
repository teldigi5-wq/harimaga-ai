import {
  ConfiguredPrototypeService,
  DocumentRequirement,
} from "./serviceTypes";

const documentRequirements: readonly DocumentRequirement[] = [
  {
    documentTypeId: "applicant_identity_card",
    requirementLevel: "mandatory",
    title: {
      en: "Applicant Identity Card",
      si: "අයදුම්කරුගේ ජාතික හැඳුනුම්පත",
      ta: "விண்ணப்பதாரரின் தேசிய அடையாள அட்டை",
    },
    description: {
      en: "Applicant identity document for prototype checking.",
      si: "මූලාකෘති පරීක්ෂාව සඳහා අයදුම්කරුගේ හැඳුනුම්පත.",
      ta: "முன்மாதிரி சரிபார்ப்பிற்கான விண்ணப்பதாரரின் அடையாள அட்டை.",
    },
    allowedMimeTypes: ["image/jpeg", "image/png"],
    maxSizeBytes: 5 * 1024 * 1024,
    requiresSharpSanitization: true,
    expectedFieldsToExtract: [
      "fullName",
      "syntheticId",
    ],
    maxDocumentAgeDays: null,
    issuingAuthority: null,
  },
  {
    documentTypeId: "hospital_birth_declaration",
    requirementLevel: "conditional",
    title: {
      en: "Hospital Birth Declaration",
      si: "රෝහල් උපත් ප්‍රකාශනය",
      ta: "மருத்துவமனை பிறப்பு அறிவிப்பு",
    },
    description: {
      en: "Conditional prototype document. Applicability is unverified.",
      si: "කොන්දේසි සහිත මූලාකෘති ලේඛනයකි. " +
        "අදාළත්වය තහවුරු කර නැත.",
      ta: "நிபந்தனைக்குட்பட்ட முன்மாதிரி ஆவணம். " +
        "பொருந்தும் நிலை சரிபார்க்கப்படவில்லை.",
    },
    allowedMimeTypes: ["image/jpeg", "image/png"],
    maxSizeBytes: 5 * 1024 * 1024,
    requiresSharpSanitization: true,
    expectedFieldsToExtract: [
      "childName",
      "dateOfBirth",
      "placeOfBirth",
    ],
    maxDocumentAgeDays: null,
    issuingAuthority: null,
  },
];

export const birthCertificateServiceDefinition:
  ConfiguredPrototypeService = {
    serviceId: "birth_certificate_service",
    internalServiceCode: "INTERNAL-BC-01",
    departmentId: "department_registrar_general",
    configurationVersion: "prototype-v1",
    verificationStatus: "unverified_prototype",
    availability: "prototype_available",
    statutorySources: [],
    title: {
      en: "Birth Certificate Service",
      si: "උප්පැන්න සහතික සේවාව",
      ta: "பிறப்புச் சான்றிதழ் சேவை",
    },
    description: {
      en: "Prototype assistance for birth certificate requests.",
      si: "උප්පැන්න සහතික ඉල්ලීම් සඳහා මූලාකෘති සහාය.",
      ta: "பிறப்புச் சான்றிதழ் கோரிக்கைகளுக்கான முன்மாதிரி உதவி.",
    },
    disclaimer: {
      en: "Unverified prototype requirements. Not official approval.",
      si: "තහවුරු නොකළ මූලාකෘති අවශ්‍යතා. නිල අනුමැතියක් නොවේ.",
      ta: "சரிபார்க்கப்படாத முன்மாதிரித் தேவைகள். " +
        "உத்தியோகபூர்வ அனுமதி அல்ல.",
    },
    categories: [
      {
        categoryId: "certified_birth_certificate_copy",
        title: {
          en: "Certified Copy of Birth Certificate",
          si: "උප්පැන්න සහතිකයේ සහතික කළ පිටපත",
          ta: "பிறப்புச் சான்றிதழின் சான்றளிக்கப்பட்ட பிரதி",
        },
        description: {
          en: "Preliminary preparation for a certified copy request.",
          si: "සහතික කළ පිටපතක් ඉල්ලීම සඳහා මූලික සූදානම.",
          ta: "சான்றளிக்கப்பட்ட பிரதியைக் கோருவதற்கான " +
            "ஆரம்பத் தயாரிப்பு.",
        },
        documentRequirements,
        crossValidationRules: [],
      },
      {
        categoryId: "historical_birth_record_search",
        title: {
          en: "Historical Birth Record Search",
          si: "පැරණි උපත් ලියාපදිංචි වාර්තා සෙවීම",
          ta: "பழைய பிறப்புப் பதிவுகளைத் தேடுதல்",
        },
        description: {
          en: "Preliminary preparation for historical record searches.",
          si: "පැරණි උපත් වාර්තා සෙවීම සඳහා මූලික සූදානම.",
          ta: "பழைய பிறப்புப் பதிவுகளைத் தேடுவதற்கான " +
            "ஆரம்பத் தயாரிப்பு.",
        },
        documentRequirements,
        crossValidationRules: [],
      },
    ],
  };
