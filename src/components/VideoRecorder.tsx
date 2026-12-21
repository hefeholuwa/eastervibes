import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { RefreshCw, RotateCcw, Square, Upload, Video } from "lucide-react";
import { MAX_VIDEO_BYTES, MAX_VIDEO_DURATION_SEC } from "../lib/board";
import { cn } from "../lib/utils";

type VideoRecorderProps = {
  recorded: { blob: Blob; durationSec: number } | null;
  onRecorded: (payload: { blob: Blob; durationSec: number } | null) => void;
};

function pickVideoMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  const candidates = [
    "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
    "video/mp4",
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  return candidates.find((type) => {
    try {
      return MediaRecorder.isTypeSupported(type);
    } catch {
      return false;
    }
  });
}

function formatTimer(sec: number) {
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${mins}:${rem.toString().padStart(2, "0")}`;
}

export function VideoRecorder({ recorded, onRecorded }: VideoRecorderProps) {
  const [mode, setMode] = useState<"idle" | "camera" | "recording">("idle");
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [previewFit, setPreviewFit] = useState<"contain" | "cover">("contain");
  const [elapsedSec, setElapsedSec] = useState(0);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState("");

  const liveVideoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | undefined>(undefined);
  const startTimeRef = useRef<number>(0);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (liveVideoRef.current) {
      liveVideoRef.current.srcObject = null;
    }
  }, []);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = undefined;
    }
  }, []);

  useEffect(() => {
    if (!recorded) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(recorded.blob);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [recorded]);

  useEffect(() => {
    return () => {
      clearTimer();
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.stop();
      }
      stopStream();
    };
  }, [clearTimer, stopStream]);

  // Attach stream whenever full-screen camera element mounts
  useEffect(() => {
    if ((mode === "camera" || mode === "recording") && liveVideoRef.current && streamRef.current) {
      if (liveVideoRef.current.srcObject !== streamRef.current) {
        liveVideoRef.current.srcObject = streamRef.current;
      }
      void liveVideoRef.current.play().catch(() => undefined);
    }
  }, [mode]);

  const openCamera = useCallback(
    async (facing: "user" | "environment") => {
      setError("");
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia ||
        typeof MediaRecorder === "undefined"
      ) {
        setError("Live camera recording is not supported here. Upload a short video instead.");
        return;
      }

      stopStream();
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          // Avoid forcing 1080x1920 portrait constraints, which trigger digital crop/zoom on phones.
          video: {
            facingMode: { ideal: facing },
            frameRate: { ideal: 30, max: 30 },
          },
          // Disable telephony DSP so phone video audio stays natural and full-range.
          audio: {
            sampleRate: { ideal: 48000 },
            sampleSize: { ideal: 24 },
            channelCount: { ideal: 2 },
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
          },
        });
        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack && typeof videoTrack.getCapabilities === "function") {
          const caps = videoTrack.getCapabilities() as MediaTrackCapabilities & {
            zoom?: { min: number; max: number };
          };
          if (caps.zoom && typeof caps.zoom.min === "number") {
            void videoTrack
              .applyConstraints({
                advanced: [{ zoom: caps.zoom.min } as MediaTrackConstraintSet],
              })
              .catch(() => undefined);
          }
        }
        streamRef.current = stream;
        if (liveVideoRef.current) {
          liveVideoRef.current.srcObject = stream;
          await liveVideoRef.current.play().catch(() => undefined);
        }
        setMode("camera");
      } catch {
        stopStream();
        setMode("idle");
        setError("Camera or microphone permission was denied. Allow access or upload a video.");
      }
    },
    [stopStream],
  );

  const flipCamera = () => {
    const next = facingMode === "user" ? "environment" : "user";
    setFacingMode(next);
    if (mode === "camera") {
      void openCamera(next);
    }
  };

  const stopRecording = useCallback(() => {
    clearTimer();
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    setMode("idle");
  }, [clearTimer]);

  const startRecording = () => {
    const stream = streamRef.current;
    if (!stream) return;
    setError("");
    chunksRef.current = [];

    const mimeType = pickVideoMimeType();
    const options: MediaRecorderOptions = {
      videoBitsPerSecond: 4_000_000,
      audioBitsPerSecond: 256_000,
    };
    if (mimeType) options.mimeType = mimeType;

    try {
      const recorder = new MediaRecorder(stream, options);
      recorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const type = recorder.mimeType || mimeType || "video/mp4";
        const blob = new Blob(chunksRef.current, { type });
        const durationSec = Math.min(
          MAX_VIDEO_DURATION_SEC,
          Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000)),
        );
        stopStream();
        if (blob.size > 0) {
          onRecorded({ blob, durationSec });
        } else {
          setError("No video was captured. Please try again.");
        }
      };

      startTimeRef.current = Date.now();
      setElapsedSec(0);
      setMode("recording");
      recorder.start(300);

      timerRef.current = window.setInterval(() => {
        const secs = Math.floor((Date.now() - startTimeRef.current) / 1000);
        if (secs >= MAX_VIDEO_DURATION_SEC) {
          setElapsedSec(MAX_VIDEO_DURATION_SEC);
          stopRecording();
        } else {
          setElapsedSec(secs);
        }
      }, 250);
    } catch {
      stopStream();
      setMode("idle");
      setError("Couldn't start video recording on this device. Try uploading a clip.");
    }
  };

  const handleFileUpload = (file: File | undefined) => {
    if (!file) return;
    setError("");
    if (file.size > MAX_VIDEO_BYTES) {
      setError("Video must be under 40 MB. Trim or pick a shorter clip.");
      return;
    }

    const probeUrl = URL.createObjectURL(file);
    const probe = document.createElement("video");
    probe.preload = "metadata";
    probe.src = probeUrl;
    probe.onloadedmetadata = () => {
      const duration = Number.isFinite(probe.duration) ? probe.duration : 15;
      URL.revokeObjectURL(probeUrl);
      if (duration > MAX_VIDEO_DURATION_SEC + 1) {
        setError("Video moments can be up to 1 minute long.");
        return;
      }
      onRecorded({
        blob: file,
        durationSec: Math.min(MAX_VIDEO_DURATION_SEC, Math.max(1, Math.round(duration))),
      });
    };
    probe.onerror = () => {
      URL.revokeObjectURL(probeUrl);
      onRecorded({ blob: file, durationSec: 0 });
    };
  };

  const pct = Math.min(100, (elapsedSec / MAX_VIDEO_DURATION_SEC) * 100);

  return (
    <div className="space-y-4">
      {!recorded && mode === "idle" ? (
        <div className="rounded-2xl border-2 border-dashed border-outline-variant/40 bg-surface-container-low p-6 text-center space-y-4">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary-container/30 text-primary">
            <Video className="h-8 w-8" />
          </div>
          <div>
            <p className="font-bold text-on-surface">Share a 1-minute HD Moment</p>
            <p className="mt-1 text-xs text-on-surface-variant">
              Record up to 1080p at 30fps with 48 kHz audio, or upload a clip up to 40 MB.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row justify-center gap-2.5">
            <button
              type="button"
              onClick={() => void openCamera(facingMode)}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-bold text-on-primary hover:bg-primary-dim transition-colors cursor-pointer"
            >
              <Video className="h-4 w-4" /> Record live
            </button>
            <label className="inline-flex items-center justify-center gap-2 rounded-full bg-surface-container-lowest border border-outline-variant/25 px-5 py-3 text-sm font-bold text-on-surface hover:bg-surface-variant transition-colors cursor-pointer">
              <Upload className="h-4 w-4" /> Upload clip
              <input
                type="file"
                accept="video/*"
                className="sr-only"
                onChange={(e) => handleFileUpload(e.target.files?.[0])}
              />
            </label>
          </div>
        </div>
      ) : null}

      {!recorded && (mode === "camera" || mode === "recording") && typeof document !== "undefined"
        ? createPortal(
            <div className="fixed inset-0 z-[95] h-[100dvh] w-screen bg-black overflow-hidden">
              <video
                ref={liveVideoRef}
                muted
                playsInline
                autoPlay
                className={cn(
                  "absolute inset-0 h-full w-full bg-black",
                  previewFit === "cover" ? "object-cover" : "object-contain",
                  facingMode === "user" ? "scale-x-[-1]" : "",
                )}
              />

              {mode === "recording" ? (
                <div className="absolute top-0 left-0 right-0 z-20 h-1.5 bg-white/25">
                  <div
                    className="h-full bg-[#ee8243] transition-all duration-200"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              ) : null}

              <div className="absolute top-0 left-0 right-0 z-20 flex items-center justify-between px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-6 bg-gradient-to-b from-black/65 to-transparent">
                <span className="rounded-full bg-black/50 backdrop-blur-md px-3.5 py-1.5 text-xs font-bold text-white tabular-nums">
                  {mode === "recording" ? "REC · " : ""}
                  {formatTimer(elapsedSec)} / {formatTimer(MAX_VIDEO_DURATION_SEC)}
                </span>
                {mode === "camera" ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewFit((fit) => (fit === "contain" ? "cover" : "contain"))
                      }
                      className="rounded-full bg-black/50 px-3 py-1.5 text-xs font-bold text-white backdrop-blur-md cursor-pointer"
                    >
                      {previewFit === "contain" ? "Full" : "1x Fit"}
                    </button>
                    <button
                      type="button"
                      onClick={flipCamera}
                      aria-label="Flip camera"
                      className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-md cursor-pointer"
                    >
                      <RefreshCw className="h-4.5 w-4.5" />
                    </button>
                  </div>
                ) : null}
              </div>

              <div className="absolute bottom-0 left-0 right-0 z-20 flex items-center justify-center gap-6 px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-10 bg-gradient-to-t from-black/75 to-transparent">
                <button
                  type="button"
                  onClick={() => {
                    if (mode === "recording") {
                      stopRecording();
                    } else {
                      stopStream();
                      setMode("idle");
                    }
                  }}
                  className="rounded-full bg-black/55 px-5 py-2.5 text-sm font-bold text-white backdrop-blur-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={mode === "recording" ? stopRecording : startRecording}
                  aria-label={mode === "recording" ? "Stop recording" : "Start recording"}
                  className={cn(
                    "inline-flex h-18 w-18 items-center justify-center rounded-full border-4 border-white shadow-xl transition-transform cursor-pointer",
                    mode === "recording" ? "bg-error scale-95" : "bg-[#ee8243] hover:scale-105",
                  )}
                >
                  {mode === "recording" ? (
                    <Square className="h-7 w-7 fill-white text-white" />
                  ) : (
                    <span className="h-7 w-7 rounded-full bg-white" />
                  )}
                </button>
                <div className="w-16" aria-hidden="true" />
              </div>
            </div>,
            document.body,
          )
        : null}

      {recorded ? (
        <div className="rounded-2xl border border-outline-variant/25 bg-surface-container-low p-3 space-y-3">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-bold uppercase tracking-wider text-primary">
              Moment ready · {formatTimer(recorded.durationSec)}
            </span>
            <button
              type="button"
              onClick={() => {
                onRecorded(null);
                setElapsedSec(0);
              }}
              className="inline-flex items-center gap-1 rounded-full bg-surface-container-lowest px-3 py-1.5 text-xs font-bold text-on-surface hover:bg-surface-variant cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" /> Retake
            </button>
          </div>
          {previewUrl ? (
            <video
              src={previewUrl}
              controls
              playsInline
              preload="metadata"
              className="w-full max-h-64 rounded-xl bg-black object-contain"
            />
          ) : null}
        </div>
      ) : null}

      {error ? (
        <p className="rounded-xl border border-error/25 bg-error/10 px-3.5 py-2.5 text-xs text-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
