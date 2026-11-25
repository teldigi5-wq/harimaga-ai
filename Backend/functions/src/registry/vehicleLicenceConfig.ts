import {PendingTransportService} from "./serviceTypes";

export const vehicleLicenceServiceDefinition:
  PendingTransportService = {
    serviceId: "vehicle_licence_service",
    internalServiceCode: "INTERNAL-VL-01",
    departmentId: "department_motor_traffic",
    configurationVersion: "prototype-v1",
    verificationStatus: "unverified_prototype",
    availability: "pending_scope_confirmation",
    statutorySources: [],
    title: {
      en: "Vehicle Licence Service",
      si: "වාහන බලපත්‍ර සේවාව",
      ta: "வாகன அனுமதிப்பத்திரச் சேவை",
    },
    description: {
      en: "Transport service awaiting scope confirmation.",
      si: "සේවා විෂය පථය තහවුරු කිරීමට නියමිත ප්‍රවාහන සේවාව.",
      ta: "சேவை வரம்பு உறுதிப்படுத்தப்பட வேண்டிய " +
        "போக்குவரத்துச் சேவை.",
    },
    disclaimer: {
      en: "Unavailable until the service scope is confirmed. " +
        "No official requirements have been verified.",
      si: "සේවා විෂය පථය තහවුරු කරන තෙක් ලබා ගත නොහැක. " +
        "නිල අවශ්‍යතා තහවුරු කර නැත.",
      ta: "சேவை வரம்பு உறுதிப்படுத்தப்படும் வரை கிடைக்காது. " +
        "உத்தியோகபூர்வ தேவைகள் சரிபார்க்கப்படவில்லை.",
    },
    categories: [],
  };
