const CLOUD_NAME = (import.meta.env.VITE_CLOUDINARY_CLOUD_NAME ?? "").trim();
const UPLOAD_PRESET = (import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET ?? "").trim();

export const hasCloudinaryConfig = Boolean(CLOUD_NAME && UPLOAD_PRESET);

export type CloudinaryUploadResult = {
  url: string;
  publicId: string;
  posterUrl?: string;
  durationSec?: number;
};

function buildVideoPosterUrl(secureUrl: string): string {
  const marker = "/video/upload/";
  const idx = secureUrl.indexOf(marker);
  if (idx === -1) return "";
  const prefix = secureUrl.slice(0, idx + marker.length);
  const rest = secureUrl
    .slice(idx + marker.length)
    .replace(/\.(mp4|webm|mov|m4v|ogv)$/i, ".jpg");
  return `${prefix}so_0,f_jpg,q_auto:good,w_720/${rest}`;
}

function optimizeVideoDeliveryUrl(secureUrl: string): string {
  const marker = "/video/upload/";
  const idx = secureUrl.indexOf(marker);
  if (idx === -1) return secureUrl;
  const prefix = secureUrl.slice(0, idx + marker.length);
  const rest = secureUrl.slice(idx + marker.length);
  if (rest.startsWith("q_auto")) return secureUrl;
  return `${prefix}q_auto:good/${rest}`;
}

function optimizeImageDeliveryUrl(secureUrl: string): string {
  const marker = "/image/upload/";
  const idx = secureUrl.indexOf(marker);
  if (idx === -1) return secureUrl;
  const prefix = secureUrl.slice(0, idx + marker.length);
  const rest = secureUrl.slice(idx + marker.length);
  if (rest.startsWith("f_auto")) return secureUrl;
  return `${prefix}f_auto,q_auto:good,w_1600,c_limit/${rest}`;
}

export function assertCloudinaryConfigured() {
  if (!hasCloudinaryConfig) {
    throw new Error(
      "Cloudinary is not configured yet. Add VITE_CLOUDINARY_CLOUD_NAME and VITE_CLOUDINARY_UPLOAD_PRESET to .env.local (and Vercel env vars).",
    );
  }
}

export function uploadToCloudinary(
  file: Blob,
  resourceType: "image" | "video" | "audio",
  options?: {
    folder?: string;
    onProgress?: (percent: number) => void;
  },
): Promise<CloudinaryUploadResult> {
  assertCloudinaryConfigured();

  // Cloudinary handles audio uploads under the "video" endpoint.
  const endpointType = resourceType === "audio" ? "video" : resourceType;
  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(CLOUD_NAME)}/${endpointType}/upload`;
  const formData = new FormData();
  formData.append("file", file);
  formData.append("upload_preset", UPLOAD_PRESET);
  if (options?.folder) {
    formData.append("folder", options.folder);
  }

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", endpoint, true);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        options?.onProgress?.(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onerror = () => {
      reject(new Error("Network error while uploading to Cloudinary. Please try again."));
    };

    xhr.onload = () => {
      let data: Record<string, unknown> = {};
      try {
        data = JSON.parse(xhr.responseText || "{}") as Record<string, unknown>;
      } catch {
        // Handled below
      }

      if (xhr.status < 200 || xhr.status >= 300) {
        const apiError =
          data.error && typeof data.error === "object"
            ? String((data.error as { message?: string }).message ?? "")
            : "";
        reject(
          new Error(
            apiError ||
              "Cloudinary rejected the upload. Check your cloud name and unsigned upload preset.",
          ),
        );
        return;
      }

      const secureUrl = typeof data.secure_url === "string" ? data.secure_url : "";
      const publicId = typeof data.public_id === "string" ? data.public_id : "";
      const duration = typeof data.duration === "number" ? data.duration : undefined;

      if (!secureUrl) {
        reject(new Error("Cloudinary upload succeeded, but no media URL was returned."));
        return;
      }

      const optimizedUrl =
        resourceType === "image"
          ? optimizeImageDeliveryUrl(secureUrl)
          : resourceType === "video"
            ? optimizeVideoDeliveryUrl(secureUrl)
            : secureUrl;

      resolve({
        url: optimizedUrl,
        publicId,
        posterUrl: resourceType === "video" ? buildVideoPosterUrl(secureUrl) : undefined,
        durationSec: duration,
      });
    };

    xhr.send(formData);
  });
}
