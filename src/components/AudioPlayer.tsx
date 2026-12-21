import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Download, Mic, Pause, Play } from "lucide-react";
import { cn } from "../lib/utils";

type AudioPlayerProps = {
  id: string;
  src: string;
  durationSec?: number;
  downloadName?: string;
  className?: string;
};

const AUDIO_PLAY_EVENT = "ember-audio-play";

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function getAudioExtension(audioUrl?: string) {
  if (!audioUrl) return "webm";
  if (audioUrl.startsWith("data:")) {
    if (audioUrl.startsWith("data:audio/mp4") || audioUrl.startsWith("data:audio/x-m4a")) {
      return "m4a";
    }
    if (audioUrl.startsWith("data:audio/aac")) return "aac";
    if (audioUrl.startsWith("data:audio/ogg")) return "ogg";
    if (audioUrl.startsWith("data:audio/mpeg")) return "mp3";
    return "webm";
  }
  const match = audioUrl.split("?")[0].match(/\.(m4a|mp4|aac|ogg|mp3|wav|webm)$/i);
  return match ? match[1].toLowerCase() : "mp3";
}

export function AudioPlayer({
  id,
  src,
  durationSec = 0,
  downloadName,
  className,
}: AudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(durationSec);
  const [playError, setPlayError] = useState("");

  useEffect(() => {
    setDuration(durationSec);
  }, [durationSec]);

  useEffect(() => {
    const handleOtherPlay = (event: Event) => {
      const custom = event as CustomEvent<string>;
      if (custom.detail !== id && audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
      }
    };
    window.addEventListener(AUDIO_PLAY_EVENT, handleOtherPlay);
    return () => window.removeEventListener(AUDIO_PLAY_EVENT, handleOtherPlay);
  }, [id]);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    setPlayError("");

    if (audio.paused) {
      window.dispatchEvent(new CustomEvent(AUDIO_PLAY_EVENT, { detail: id }));
      try {
        await audio.play();
      } catch {
        setPlayError("Couldn't play this voice note on this device.");
      }
    } else {
      audio.pause();
    }
  };

  const handleSeek = (event: ChangeEvent<HTMLInputElement>) => {
    const audio = audioRef.current;
    const next = Number(event.target.value);
    setCurrentTime(next);
    if (audio && Number.isFinite(next)) {
      audio.currentTime = next;
    }
  };

  const safeDuration = Math.max(duration, 1);

  return (
    <div
      className={cn(
        "rounded-2xl bg-surface-container-low border border-outline-variant/20 p-3.5",
        className,
      )}
    >
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
        }}
      />

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => void togglePlay()}
          aria-label={isPlaying ? "Pause voice note" : "Play voice note"}
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary shadow-sm hover:bg-primary-dim transition-colors cursor-pointer"
        >
          {isPlaying ? <Pause className="h-4.5 w-4.5" /> : <Play className="h-4.5 w-4.5 ml-0.5" />}
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-on-surface-variant mb-1">
            <span className="inline-flex items-center gap-1">
              <Mic className="h-3 w-3 text-primary" /> Voice Note
            </span>
            <span className="tabular-nums">
              {formatTime(currentTime)} / {formatTime(duration)}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={safeDuration}
            step={0.1}
            value={Math.min(currentTime, safeDuration)}
            onChange={handleSeek}
            aria-label="Seek voice note"
            className="w-full accent-primary h-1.5 cursor-pointer"
          />
        </div>

        {downloadName ? (
          <a
            href={src}
            download={downloadName}
            aria-label="Download voice note"
            title="Download voice note"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-container-lowest border border-outline-variant/20 text-on-surface-variant hover:text-on-surface hover:bg-surface-variant transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
          </a>
        ) : null}
      </div>

      {playError ? (
        <p className="mt-2 text-xs text-error">{playError}</p>
      ) : null}
    </div>
  );
}
