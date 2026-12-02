/* ==========================================================
   HARI MAGA AI
   CAMERA CAPTURE HANDLER (MediaDevices API + Strict Cleanup)
   ========================================================== */

import { t } from "../../localization/language-manager.js";
import { $ } from "../../utils/dom.js";
import { openModal, closeModal, bindModalDismiss } from "../../components/modal.js";
import { addFilesToComposer } from "./attachment-handler.js";

let mediaStream = null;
let capturedBlob = null;
let capturedPreviewUrl = null;

export function stopCameraTracks() {
    if (mediaStream) {
        mediaStream.getTracks().forEach((track) => track.stop());
        mediaStream = null;
    }
    const video = $("#cameraVideo");
    if (video) video.srcObject = null;
}

function clearCapturedPreview() {
    if (capturedPreviewUrl) {
        URL.revokeObjectURL(capturedPreviewUrl);
        capturedPreviewUrl = null;
    }
    capturedBlob = null;
}

function setCameraMode(mode, message = "") {
    const video = $("#cameraVideo");
    const preview = $("#cameraPreviewImg");
    const fallback = $("#cameraFallback");
    const fallbackText = $("#cameraFallbackText");
    const captureBtn = $("#cameraCaptureBtn");
    const retakeBtn = $("#cameraRetakeBtn");
    const useBtn = $("#cameraUseBtn");

    if (video) video.hidden = mode !== "live";
    if (preview) preview.hidden = mode !== "captured";
    if (fallback) fallback.hidden = mode !== "error";
    if (fallbackText) fallbackText.textContent = message;

    if (captureBtn) captureBtn.hidden = mode !== "live";
    if (retakeBtn) retakeBtn.hidden = mode !== "captured";
    if (useBtn) useBtn.hidden = mode !== "captured";
}

async function startCameraPreview() {
    const video = $("#cameraVideo");
    clearCapturedPreview();

    if (!navigator.mediaDevices?.getUserMedia) {
        setCameraMode("error", t("camera.unavailable"));
        return;
    }

    setCameraMode("live");

    try {
        mediaStream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: "environment" } },
            audio: false
        });
        if (video) {
            video.srcObject = mediaStream;
            await video.play().catch(() => {});
        }
    } catch (error) {
        stopCameraTracks();
        const isDenied =
            error?.name === "NotAllowedError" || error?.name === "PermissionDeniedError";
        setCameraMode(
            "error",
            isDenied ? t("camera.permissionDenied") : t("camera.unavailable")
        );
    }
}

export function initializeCameraHandler() {
    const modal = $("#cameraModal");
    const triggerBtn = $("#cameraButton");
    const captureBtn = $("#cameraCaptureBtn");
    const retakeBtn = $("#cameraRetakeBtn");
    const useBtn = $("#cameraUseBtn");

    if (!modal || !triggerBtn) return;

    const cleanup = () => {
        stopCameraTracks();
        clearCapturedPreview();
    };

    bindModalDismiss(modal, cleanup);

    triggerBtn.addEventListener("click", () => {
        openModal(modal, { onClose: cleanup });
        startCameraPreview();
    });

    captureBtn?.addEventListener("click", () => {
        const video = $("#cameraVideo");
        const canvas = $("#cameraCanvas");
        const preview = $("#cameraPreviewImg");
        if (!video || !canvas || !preview || !video.videoWidth) return;

        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

        canvas.toBlob(
            (blob) => {
                if (!blob) return;
                clearCapturedPreview();
                capturedBlob = blob;
                capturedPreviewUrl = URL.createObjectURL(blob);
                preview.src = capturedPreviewUrl;
                stopCameraTracks();
                setCameraMode("captured");
            },
            "image/png",
            0.92
        );
    });

    retakeBtn?.addEventListener("click", () => {
        startCameraPreview();
    });

    useBtn?.addEventListener("click", async () => {
        if (!capturedBlob) return;
        const file = new File(
            [capturedBlob],
            `camera-capture-${Date.now()}.png`,
            { type: "image/png" }
        );
        closeModal(modal);
        await addFilesToComposer([file]);
    });

    window.addEventListener("pagehide", cleanup);
}
