
import sharp from "sharp";
import {HttpsError} from "firebase-functions/v2/https";
import {
  MAX_DOCUMENT_BYTES,
  validateDocumentFile,
} from "./documentValidation";

export const MAX_IMAGE_PIXELS = 16_000_000;
export const MAX_IMAGE_DIMENSION = 6000;

export interface SanitizedImage {
  content: Buffer;
  mimeType: "image/jpeg";
  width: number;
  height: number;
  sizeBytes: number;
}

export const sanitizeDocumentImage = async (
  content: Buffer,
  mimeType: unknown
): Promise<SanitizedImage> => {
  validateDocumentFile(content, mimeType);

  try {
    const image = sharp(content, {
      failOn: "warning",
      limitInputPixels: MAX_IMAGE_PIXELS,
      unlimited: false,
    });

    const metadata = await image.metadata();

    const expectedFormat =
      mimeType === "image/jpeg" ? "jpeg" : "png";

    if (metadata.format !== expectedFormat) {
      throw new HttpsError(
        "invalid-argument",
        "Incorrect image format."
      );
    }

    const width = metadata.width;
    const height = metadata.height;

    if (
      !width ||
      !height ||
      width > MAX_IMAGE_DIMENSION ||
      height > MAX_IMAGE_DIMENSION ||
      width * height > MAX_IMAGE_PIXELS
    ) {
      throw new HttpsError(
        "invalid-argument",
        "Image dimensions exceed allowed limits."
      );
    }

    if ((metadata.pages ?? 1) > 1) {
      throw new HttpsError(
        "invalid-argument",
        "Multiple-page images are unsupported."
      );
    }

    const sanitized = await image
      .rotate()
      .flatten({background: "#ffffff"})
      .toColourspace("srgb")
      .jpeg({quality: 90})
      .toBuffer({resolveWithObject: true});

    if (sanitized.data.length > MAX_DOCUMENT_BYTES) {
      throw new HttpsError(
        "invalid-argument",
        "Sanitized image exceeds allowed size."
      );
    }

    return {
      content: sanitized.data,
      mimeType: "image/jpeg",
      width: sanitized.info.width,
      height: sanitized.info.height,
      sizeBytes: sanitized.data.length,
    };
  } catch (error) {
    if (error instanceof HttpsError) {
      throw error;
    }

    throw new HttpsError(
      "invalid-argument",
      "Invalid or corrupted document image."
    );
  }
};
