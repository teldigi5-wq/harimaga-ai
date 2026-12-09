/* ==========================================================
   HARI MAGA AI
   INPUT, URL, AND FILE VALIDATORS (Magic-byte + MIME + Size)
   ========================================================== */

import { CONFIG } from "../core/config.js";

/**
 * Validate external HTTP/HTTPS URLs safely.
 */
export function isSafeHttpUrl(url) {
    if (!url || typeof url !== "string") return false;
    try {
        const parsed = new URL(url, window.location.origin);
        return parsed.protocol === "https:" || parsed.protocol === "http:";
    } catch {
        return false;
    }
}

export function getSafeLink(url) {
    if (!url || typeof url !== "string") return null;
    try {
        const parsed = new URL(url, window.location.origin);
        if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
            return null;
        }
        return parsed.href;
    } catch {
        return null;
    }
}

export function sanitizeFilename(name) {
    const clean = String(name || "document")
        .replace(/[/\\?%*:|"<>]/g, "_")
        .replace(/\s+/g, " ")
        .trim();
    return clean.slice(0, 120) || "document";
}

export function validateMessageInput(rawText) {
    const text = String(rawText || "").trim();
    if (!text) {
        return { valid: false, reason: "empty" };
    }
    if (text.length > CONFIG.MAX_MESSAGE_LENGTH) {
        return { valid: false, reason: "too_long" };
    }
    return { valid: true, text };
}

/**
 * Read first N bytes of a File/Blob to verify magic-byte signatures.
 */
async function readHeaderBytes(file, length = 12) {
    const slice = file.slice(0, length);
    const buffer = await slice.arrayBuffer();
    return new Uint8Array(buffer);
}

function matchesBytes(bytes, signature, offset = 0) {
    if (bytes.length < offset + signature.length) return false;
    return signature.every((byte, idx) => bytes[offset + idx] === byte);
}

async function verifyMagicSignature(file, mime) {
    const bytes = await readHeaderBytes(file, 16);
    if (bytes.length === 0) return false;

    if (mime === "application/pdf") {
        // %PDF
        return matchesBytes(bytes, [0x25, 0x50, 0x44, 0x46]);
    }
    if (mime === "image/png") {
        return matchesBytes(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    }
    if (mime === "image/jpeg") {
        return matchesBytes(bytes, [0xff, 0xd8, 0xff]);
    }
    if (mime === "image/webp") {
        // RIFF....WEBP
        return (
            matchesBytes(bytes, [0x52, 0x49, 0x46, 0x46], 0) &&
            matchesBytes(bytes, [0x57, 0x45, 0x42, 0x50], 8)
        );
    }
    if (
        mime ===
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    ) {
        // ZIP header (PK)
        return matchesBytes(bytes, [0x50, 0x4b, 0x03, 0x04]);
    }
    if (mime === "application/msword") {
        // OLE2 compound file
        return matchesBytes(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    }
    if (mime === "text/plain") {
        // Reject binary null bytes
        return !bytes.some((b) => b === 0x00);
    }
    return false;
}

/**
 * Validate a selected File against size, MIME/extension allowlist, and magic bytes.
 */
export async function validateUploadedFile(file) {
    if (!(file instanceof File || file instanceof Blob)) {
        return { valid: false, errorKey: "attachment.invalidFile" };
    }

    if (file.size <= 0) {
        return { valid: false, errorKey: "attachment.emptyFile" };
    }

    if (file.size > CONFIG.MAX_FILE_SIZE_BYTES) {
        return { valid: false, errorKey: "attachment.tooLarge" };
    }

    const name = sanitizeFilename(file.name || "capture.png");
    const ext = name.includes(".") ? name.split(".").pop().toLowerCase() : "";
    let mime = (file.type || "").toLowerCase();

    // Infer MIME only from allowlisted extensions if browser leaves file.type empty
    if (!mime && ext) {
        for (const [allowedMime, meta] of Object.entries(
            CONFIG.ALLOWED_FILE_TYPES
        )) {
            if (meta.ext.includes(ext)) {
                mime = allowedMime;
                break;
            }
        }
    }

    const typeMeta = CONFIG.ALLOWED_FILE_TYPES[mime];
    if (!typeMeta || (ext && !typeMeta.ext.includes(ext))) {
        return { valid: false, errorKey: "attachment.unsupportedType" };
    }

    try {
        const signatureOk = await verifyMagicSignature(file, mime);
        if (!signatureOk) {
            return { valid: false, errorKey: "attachment.signatureMismatch" };
        }
    } catch {
        return { valid: false, errorKey: "attachment.readFailed" };
    }

    return {
        valid: true,
        meta: {
            name,
            mime,
            size: file.size,
            kind: typeMeta.kind,
            label: typeMeta.label
        }
    };
}
