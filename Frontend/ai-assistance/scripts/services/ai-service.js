/* ==========================================================
   HARI MAGA AI
   AI SERVICE BOUNDARY (Backend-ready adapter)

   When CONFIG.USE_MOCK_AI is true, responses come cleanly from
   mock-ai-service.js. Future backend integration only needs
   to implement the fetch/stream branch below.
   ========================================================== */

import { CONFIG } from "../core/config.js";
import { sleep } from "../utils/helpers.js";
import { generateMockResponse } from "./mock-ai-service.js";

/**
 * Request guidance for a user prompt with streaming progress callbacks.
 */
export async function requestGuidance({
    query,
    language = "en",
    attachments = [],
    customInstructions = "",
    signal,
    onStateChange,
    onChunk
}) {
    if (!CONFIG.USE_MOCK_AI && CONFIG.API_BASE_URL) {
        // Placeholder boundary for future backend team integration:
        // Implement POST `${CONFIG.API_BASE_URL}/v1/assist` with AbortSignal.
        throw new Error("Backend endpoint is not configured in this frontend build.");
    }

    onStateChange?.("waiting");
    await sleep(220, signal);

    onStateChange?.("thinking");
    await sleep(420, signal);

    const payload = generateMockResponse({
        query,
        language,
        attachments,
        customInstructions
    });

    onStateChange?.("responding");

    // Stream text incrementally in word chunks for smooth ChatGPT-like rendering
    const words = payload.text.split(/(\s+)/);
    let accumulated = "";
    const stepSize = 3;

    for (let i = 0; i < words.length; i += stepSize) {
        if (signal?.aborted) {
            throw new DOMException("Aborted", "AbortError");
        }
        accumulated += words.slice(i, i + stepSize).join("");
        onChunk?.(accumulated);
        await sleep(CONFIG.STREAM_CHUNK_INTERVAL_MS, signal);
    }

    onStateChange?.("completed");
    return payload;
}
