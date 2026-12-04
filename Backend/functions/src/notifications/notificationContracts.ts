import {HttpsError} from "firebase-functions/v2/https";
import {
  isDocumentUuid,
} from "../storage/documentStorageValidation";
import {
  readExactReviewRecord,
  isReviewPositiveInteger,
  isReviewOutcome,
} from "../reviews/reviewValidation";

export type NotificationLanguage = "en" | "si" | "ta";

const isLanguage = (
  value: unknown
): value is NotificationLanguage =>
  value === "en" ||
  value === "si" ||
  value === "ta";

const invalid = (): never => {
  throw new HttpsError(
    "invalid-argument",
    "Invalid notification request."
  );
};

const corrupted = (): never => {
  throw new HttpsError(
    "data-loss",
    "Notification source data is invalid."
  );
};

export const parseNotificationRequest = (
  input: unknown
) => {
  const record = readExactReviewRecord(
    input,
    ["applicationId", "language"]
  );

  if (
    !record ||
    !isDocumentUuid(record.applicationId) ||
    !isLanguage(record.language)
  ) {
    return invalid();
  }

  return Object.freeze({
    applicationId: record.applicationId,
    language: record.language,
  });
};

const catalog = {
  submitted_for_review: {
    en: {
      title: "Application submitted",
      message:
        "Your prototype application awaits internal review.",
    },
    si: {
      title: "අයදුම්පත ඉදිරිපත් කර ඇත",
      message:
        "ඔබගේ ආදර්ශ අයදුම්පත අභ්‍යන්තර " +
        "සමාලෝචනය සඳහා යොමු කර ඇත.",
    },
    ta: {
      title: "விண்ணப்பம் சமர்ப்பிக்கப்பட்டது",
      message:
        "உங்கள் மாதிரி விண்ணப்பம் உள்ளகப் " +
        "பரிசீலனைக்காக சமர்ப்பிக்கப்பட்டுள்ளது.",
    },
  },
  under_review: {
    en: {
      title: "Review started",
      message:
        "An authorized officer has started internal review.",
    },
    si: {
      title: "සමාලෝචනය ආරම්භ කර ඇත",
      message:
        "බලයලත් නිලධාරියෙකු අභ්‍යන්තර " +
        "සමාලෝචනය ආරම්භ කර ඇත.",
    },
    ta: {
      title: "பரிசீலனை தொடங்கியது",
      message:
        "அங்கீகரிக்கப்பட்ட அதிகாரி உள்ளகப் " +
        "பரிசீலனையைத் தொடங்கியுள்ளார்.",
    },
  },
  review_completed: {
    en: {
      title: "Review completed",
      message:
        "Internal review is complete. " +
        "This is not official government approval.",
    },
    si: {
      title: "සමාලෝචනය අවසන් කර ඇත",
      message:
        "අභ්‍යන්තර සමාලෝචනය අවසන් කර ඇත. " +
        "මෙය නිල රජයේ අනුමැතියක් නොවේ.",
    },
    ta: {
      title: "பரிசீலனை நிறைவடைந்தது",
      message:
        "உள்ளகப் பரிசீலனை நிறைவடைந்துள்ளது. " +
        "இது அரசாங்கத்தின் அதிகாரப்பூர்வ ஒப்புதல் அல்ல.",
    },
  },
  correction_requested: {
    en: {
      title: "Correction requested",
      message:
        "An officer has recorded a correction request. " +
        "Check your application status.",
    },
    si: {
      title: "නිවැරදි කිරීමක් ඉල්ලා ඇත",
      message:
        "නිලධාරියෙකු නිවැරදි කිරීමක් ඉල්ලා ඇත. " +
        "ඔබගේ අයදුම්පතේ තත්ත්වය පරීක්ෂා කරන්න.",
    },
    ta: {
      title: "திருத்தம் கோரப்பட்டுள்ளது",
      message:
        "அதிகாரி ஒருவர் திருத்தம் கோரியுள்ளார். " +
        "உங்கள் விண்ணப்பத்தின் நிலையைப் பார்க்கவும்.",
    },
  },
} as const;

const disclaimers = {
  en: "Prototype notifications only. Not government approval.",
  si: "ආදර්ශ දැනුම්දීම් පමණි. නිල රජයේ අනුමැතියක් නොවේ.",
  ta: "மாதிரி அறிவிப்புகள் மட்டுமே. அரசாங்க ஒப்புதல் அல்ல.",
} as const;

export const buildApplicationNotifications = (
  applicationId: string,
  language: NotificationLanguage,
  milestones: readonly unknown[],
  nowMs = Date.now()
) => {
  if (
    !isDocumentUuid(applicationId) ||
    !isLanguage(language) ||
    !Array.isArray(milestones) ||
    milestones.length < 1 ||
    milestones.length > 3 ||
    !isReviewPositiveInteger(nowMs)
  ) {
    return corrupted();
  }

  let previousTime = 0;

  const items = [];

  for (const [index, item] of milestones.entries()) {
    const record = readExactReviewRecord(
      item,
      ["status", "occurredAtMs"]
    );

    if (
      !record ||
      !isReviewPositiveInteger(record.occurredAtMs) ||
      record.occurredAtMs < previousTime ||
      record.occurredAtMs > nowMs
    ) {
      return corrupted();
    }

    const status = record.status;

    if (
      status !== "submitted_for_review" &&
      status !== "under_review" &&
      !isReviewOutcome(status)
    ) {
      return corrupted();
    }

    if (
      (index === 0 && status !== "submitted_for_review") ||
      (index === 1 && status !== "under_review") ||
      (index === 2 && !isReviewOutcome(status))
    ) {
      return corrupted();
    }

    const text = catalog[status][language];

    items.push(Object.freeze({
      notificationId: applicationId + ":" + status,
      applicationId,
      status,
      occurredAtMs: record.occurredAtMs,
      title: text.title,
      message: text.message,
    }));

    previousTime = record.occurredAtMs;
  }

  return Object.freeze({
    schemaVersion: 1 as const,
    applicationId,
    language,
    items: Object.freeze(items),
    prototype: true as const,
    manualVerificationRequired: true as const,
    disclaimer: disclaimers[language],
  });
};
