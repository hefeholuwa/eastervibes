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
  return `${prefix}so_0,f_jpg,q_auto:best,w_720/${rest}`;
}

export function buildDownloadUrl(mediaUrl?: string): string {
  if (!mediaUrl) return "";
  for (const marker of ["/image/upload/", "/video/upload/"]) {
    const idx = mediaUrl.indexOf(marker);
    if (idx !== -1) {
      const prefix = mediaUrl.slice(0, idx + marker.length);
      const rest = mediaUrl.slice(idx + marker.length);
      if (rest.startsWith("fl_attachment")) return mediaUrl;
      return `${prefix}fl_attachment/${rest}`;
    }
  }
  return mediaUrl;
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

      // Return the untouched original secure_url so images, videos, and audio retain full quality.
      resolve({
        url: secureUrl,
        publicId,
        posterUrl: resourceType === "video" ? buildVideoPosterUrl(secureUrl) : undefined,
        durationSec: duration,
      });
    };

    xhr.send(formData);
  });
}
