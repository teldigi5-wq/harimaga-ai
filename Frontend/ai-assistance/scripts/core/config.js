/* ==========================================================
   HARI MAGA AI
   APPLICATION CONFIGURATION
   ========================================================== */

export const CONFIG = Object.freeze({
    APP_NAME: "Hari Maga AI",
    APP_VERSION: "1.0.0",
    USE_MOCK_AI: true,
    API_BASE_URL: "",
    STORAGE_PREFIX: "hariMaga.ai.v1",
    MAX_MESSAGE_LENGTH: 5000,
    MAX_ATTACHMENTS: 4,
    MAX_FILE_SIZE_BYTES: 5 * 1024 * 1024, // 5 MB
    STREAM_CHUNK_INTERVAL_MS: 22,
    SUPPORTED_LANGUAGES: ["en", "si", "ta"],
    DEFAULT_LANGUAGE: "en",
    SPEECH_LOCALES: {
        en: "en-US",
        si: "si-LK",
        ta: "ta-LK"
    },
    ALLOWED_FILE_TYPES: {
        "application/pdf": { ext: ["pdf"], label: "PDF", kind: "document" },
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document": {
            ext: ["docx"],
            label: "DOCX",
            kind: "document"
        },
        "application/msword": { ext: ["doc"], label: "DOC", kind: "document" },
        "text/plain": { ext: ["txt"], label: "TXT", kind: "document" },
        "image/jpeg": { ext: ["jpg", "jpeg"], label: "JPEG", kind: "image" },
        "image/png": { ext: ["png"], label: "PNG", kind: "image" },
        "image/webp": { ext: ["webp"], label: "WEBP", kind: "image" }
    }
});
