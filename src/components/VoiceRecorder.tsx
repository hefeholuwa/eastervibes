import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, Music, RotateCcw, Square, Upload } from "lucide-react";
import { MAX_AUDIO_DURATION_SEC, MAX_AUDIO_UPLOAD_BYTES } from "../lib/board";
import { hasCloudinaryConfig } from "../lib/cloudinary";
import { cn } from "../lib/utils";

type VoiceRecorderProps = {
  onRecorded: (payload: { blob: Blob; durationSec: number } | null) => void;
  recorded: { blob: Blob; durationSec: number } | null;
};

function pickAudioMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  const candidates = [
    "audio/mp4;codecs=mp4a.40.2",
    "audio/mp4",
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/ogg;codecs=opus",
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

export function VoiceRecorder({ onRecorded, recorded }: VoiceRecorderProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [audioProfile, setAudioProfile] = useState<"speech" | "music">("speech");
  const [elapsedSec, setElapsedSec] = useState(0);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState("");

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | undefined>(undefined);
  const startTimeRef = useRef<number>(0);

  const stopStreamTracks = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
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
      stopStreamTracks();
    };
  }, [clearTimer, stopStreamTracks]);

  const stopRecording = useCallback(() => {
    clearTimer();
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    setIsRecording(false);
  }, [clearTimer]);

  const startRecording = async () => {
    setError("");
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setError("Voice recording is not supported in this browser. Upload an audio file instead.");
      return;
    }

    try {
      const isMusic = audioProfile === "music";
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          sampleRate: 48000,
          channelCount: isMusic ? 2 : 1,
          echoCancellation: !isMusic,
          noiseSuppression: !isMusic,
          autoGainControl: !isMusic,
        },
      });
      streamRef.current = stream;
      chunksRef.current = [];

      const mimeType = pickAudioMimeType();
      const targetBitrate = hasCloudinaryConfig
        ? isMusic
          ? 160_000
          : 128_000
        : 48_000;
      const options: MediaRecorderOptions = { audioBitsPerSecond: targetBitrate };
      if (mimeType) options.mimeType = mimeType;

      const recorder = new MediaRecorder(stream, options);
      recorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const type = recorder.mimeType || mimeType || "audio/webm";
        const blob = new Blob(chunksRef.current, { type });
        const durationSec = Math.min(
          MAX_AUDIO_DURATION_SEC,
          Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000)),
        );
        stopStreamTracks();
        if (blob.size > 0) {
          onRecorded({ blob, durationSec });
        } else {
          setError("No audio was captured. Please try again.");
        }
      };

      startTimeRef.current = Date.now();
      setElapsedSec(0);
      setIsRecording(true);
      recorder.start(250);

      timerRef.current = window.setInterval(() => {
        const secs = Math.floor((Date.now() - startTimeRef.current) / 1000);
        if (secs >= MAX_AUDIO_DURATION_SEC) {
          setElapsedSec(MAX_AUDIO_DURATION_SEC);
          stopRecording();
        } else {
          setElapsedSec(secs);
        }
      }, 250);
    } catch {
      stopStreamTracks();
      setIsRecording(false);
      setError(
        "Microphone access was denied. Allow mic access in your browser settings and try again.",
      );
    }
  };

  const handleFileUpload = (file: File | undefined) => {
    if (!file) return;
    setError("");
    const limit = hasCloudinaryConfig ? MAX_AUDIO_UPLOAD_BYTES : 800_000;
    if (file.size > limit) {
      setError(
        hasCloudinaryConfig
          ? "Audio file must be under 10 MB."
          : "Audio file is too large. Choose a clip under 800 KB or record live.",
      );
      return;
    }

    const probeUrl = URL.createObjectURL(file);
    const probe = new Audio(probeUrl);
    probe.onloadedmetadata = () => {
      const duration = Number.isFinite(probe.duration) ? probe.duration : 10;
      URL.revokeObjectURL(probeUrl);
      if (duration > MAX_AUDIO_DURATION_SEC + 1) {
        setError("Audio clip must be 1 minute or shorter.");
        return;
      }
      onRecorded({
        blob: file,
        durationSec: Math.min(MAX_AUDIO_DURATION_SEC, Math.max(1, Math.round(duration))),
      });
    };
    probe.onerror = () => {
      URL.revokeObjectURL(probeUrl);
      onRecorded({ blob: file, durationSec: 0 });
    };
  };

  const pct = Math.min(100, (elapsedSec / MAX_AUDIO_DURATION_SEC) * 100);

  return (
    <div className="space-y-4">
      {!recorded ? (
        <div className="rounded-2xl border-2 border-dashed border-outline-variant/40 bg-surface-container-low p-5 sm:p-6 text-center">
          {/* Audio quality profile selector */}
          {!isRecording ? (
            <div className="mb-5 inline-flex rounded-full bg-surface-container-lowest p-1 border border-outline-variant/20">
              <button
                type="button"
                onClick={() => setAudioProfile("speech")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer",
                  audioProfile === "speech"
                    ? "bg-primary text-on-primary"
                    : "text-on-surface-variant hover:text-on-surface",
                )}
              >
                <Mic className="h-3.5 w-3.5" /> Clean voice
              </button>
              <button
                type="button"
                onClick={() => setAudioProfile("music")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer",
                  audioProfile === "music"
                    ? "bg-primary text-on-primary"
                    : "text-on-surface-variant hover:text-on-surface",
                )}
              >
                <Music className="h-3.5 w-3.5" /> Worship / music
              </button>
            </div>
          ) : null}

          <div className="mb-3 flex justify-center">
            <button
              type="button"
              onClick={isRecording ? stopRecording : () => void startRecording()}
              className={cn(
                "inline-flex h-20 w-20 items-center justify-center rounded-full shadow-md transition-all cursor-pointer",
                isRecording
                  ? "bg-error text-on-error animate-pulse"
                  : "bg-primary text-on-primary hover:bg-primary-dim hover:scale-105",
              )}
              aria-label={isRecording ? "Stop recording" : "Start recording"}
            >
              {isRecording ? (
                <Square className="h-7 w-7 fill-current" />
              ) : (
                <Mic className="h-8 w-8" />
              )}
            </button>
          </div>

          <p className="font-bold text-on-surface">
            {isRecording ? "Recording... tap to stop" : "Tap to record up to 1 minute"}
          </p>
          <p className="mt-1 text-xs text-on-surface-variant">
            {audioProfile === "music"
              ? "Unfiltered stereo 48 kHz for singing and acoustic moments."
              : "Noise-suppressed HD voice 48 kHz for clear prayers and stories."}
          </p>
          <p className="mt-1.5 text-sm font-semibold tabular-nums text-on-surface-variant">
            {formatTimer(elapsedSec)} / {formatTimer(MAX_AUDIO_DURATION_SEC)}
          </p>

          {isRecording ? (
            <div className="mt-4 h-2 w-full rounded-full bg-surface-variant overflow-hidden">
              <div
                className="h-full bg-error transition-all duration-200"
                style={{ width: `${pct}%` }}
              />
            </div>
          ) : (
            <div className="mt-4 pt-4 border-t border-outline-variant/20">
              <label className="inline-flex items-center gap-2 rounded-full bg-surface-container-lowest border border-outline-variant/25 px-4 py-2 text-xs font-bold text-on-surface hover:bg-surface-variant transition-colors cursor-pointer">
                <Upload className="h-3.5 w-3.5" />
                Or upload audio clip
                <input
                  type="file"
                  accept="audio/*"
                  className="sr-only"
                  onChange={(e) => handleFileUpload(e.target.files?.[0])}
                />
              </label>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-outline-variant/25 bg-surface-container-low p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-primary">
              Ready to share · {formatTimer(recorded.durationSec)}
            </span>
            <button
              type="button"
              onClick={() => {
                onRecorded(null);
                setElapsedSec(0);
              }}
              className="inline-flex items-center gap-1 rounded-full bg-surface-container-lowest px-3 py-1.5 text-xs font-bold text-on-surface hover:bg-surface-variant cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" /> Re-record
            </button>
          </div>
          {previewUrl ? (
            <audio src={previewUrl} controls preload="metadata" className="w-full" />
          ) : null}
        </div>
      )}

      {error ? (
        <p className="rounded-xl border border-error/25 bg-error/10 px-3.5 py-2.5 text-xs text-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
