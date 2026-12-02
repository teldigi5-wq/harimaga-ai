/* ==========================================================
   HARI MAGA AI
   VOICE OUTPUT (Web SpeechSynthesis API)
   ========================================================== */

import { CONFIG } from "../../core/config.js";

export function isVoiceOutputSupported() {
    return (
        typeof window !== "undefined" &&
        "speechSynthesis" in window &&
        "SpeechSynthesisUtterance" in window
    );
}

function stripMarkdownForSpeech(text) {
    return String(text || "")
        .replace(/```[\s\S]*?```/g, " ")
        .replace(/[#>*_`~|-]/g, " ")
        .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
        .replace(/\s+/g, " ")
        .trim();
}

export function speakText(text, language = "en", callbacks = {}) {
    if (!isVoiceOutputSupported()) {
        throw new Error("Text-to-speech is not supported in this browser.");
    }

    window.speechSynthesis.cancel();
    const cleanText = stripMarkdownForSpeech(text);
    if (!cleanText) return null;

    const utterance = new SpeechSynthesisUtterance(cleanText);
    const targetLocale = CONFIG.SPEECH_LOCALES[language] || "en-US";
    utterance.lang = targetLocale;
    utterance.rate = 1;

    // Graceful voice selection if matching OS voice exists
    const voices = window.speechSynthesis.getVoices();
    const match = voices.find((v) =>
        v.lang.toLowerCase().startsWith(targetLocale.slice(0, 2).toLowerCase())
    );
    if (match) utterance.voice = match;

    utterance.onstart = () => callbacks.onStart?.();
    utterance.onend = () => callbacks.onEnd?.();
    utterance.onerror = () => callbacks.onEnd?.();

    window.speechSynthesis.speak(utterance);
    return utterance;
}

export function pauseSpeaking() {
    if (isVoiceOutputSupported()) window.speechSynthesis.pause();
}

export function resumeSpeaking() {
    if (isVoiceOutputSupported()) window.speechSynthesis.resume();
}

export function stopSpeaking() {
    if (isVoiceOutputSupported()) window.speechSynthesis.cancel();
}
