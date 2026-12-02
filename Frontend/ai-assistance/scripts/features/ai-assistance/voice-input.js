/* ==========================================================
   HARI MAGA AI
   VOICE INPUT (Web Speech API)
   ========================================================== */

import { CONFIG } from "../../core/config.js";

const Recognition =
    typeof window !== "undefined"
        ? window.SpeechRecognition || window.webkitSpeechRecognition
        : null;

let activeRecognition = null;

export function isVoiceInputSupported() {
    return Boolean(Recognition);
}

export function startVoiceInput({
    language = "en",
    continuous = false,
    onStart,
    onResult,
    onError,
    onEnd
}) {
    if (!Recognition) {
        onError?.("unsupported");
        return null;
    }

    stopVoiceInput();

    const rec = new Recognition();
    rec.lang = CONFIG.SPEECH_LOCALES[language] || "en-US";
    rec.continuous = continuous;
    rec.interimResults = true;

    rec.onstart = () => onStart?.();
    rec.onresult = (event) => {
        let transcript = "";
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
            transcript += event.results[i][0].transcript;
        }
        const isFinal = Boolean(
            event.results[event.results.length - 1]?.isFinal
        );
        onResult?.(transcript, isFinal);
    };
    rec.onerror = (event) => onError?.(event.error || "unknown");
    rec.onend = () => {
        if (activeRecognition === rec) activeRecognition = null;
        onEnd?.();
    };

    try {
        activeRecognition = rec;
        rec.start();
        return rec;
    } catch (error) {
        activeRecognition = null;
        onError?.(error?.message || "start-failed");
        return null;
    }
}

export function stopVoiceInput() {
    if (activeRecognition) {
        try {
            activeRecognition.stop();
        } catch {
            // Ignore already-stopped instances
        }
        activeRecognition = null;
    }
}
