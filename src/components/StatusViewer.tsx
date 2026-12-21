import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Maximize2,
  MessageSquare,
  Minimize2,
  Pause,
  Play,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  REACTION_META,
  totalComments,
  type BoardItem,
  type ReactionType,
} from "../lib/board";
import { buildDownloadUrl } from "../lib/cloudinary";
import { cn } from "../lib/utils";

type StatusViewerProps = {
  items: BoardItem[];
  startIndex: number;
  anonymousMode: boolean;
  myParticipantId: string | null;
  onReact: (itemId: string, reaction: ReactionType) => void;
  onOpenComments: (item: BoardItem) => void;
  onClose: () => void;
};

export function StatusViewer({
  items,
  startIndex,
  anonymousMode,
  myParticipantId,
  onReact,
  onOpenComments,
  onClose,
}: StatusViewerProps) {
  const [index, setIndex] = useState(startIndex);
  const [progress, setProgress] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [fillMode, setFillMode] = useState<"cover" | "contain">("cover");
  const videoRef = useRef<HTMLVideoElement>(null);

  const current = items[index];

  useEffect(() => {
    setProgress(0);
    setIsPaused(false);
  }, [index]);

  // Lock page scroll while full-screen status viewer is open
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowRight" && index < items.length - 1) setIndex((i) => i + 1);
      if (event.key === "ArrowLeft" && index > 0) setIndex((i) => i - 1);
      if (event.key === " ") {
        event.preventDefault();
        togglePause();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!current) return null;

  const author = anonymousMode ? "Anonymous" : current.author;
  const myReaction = myParticipantId ? current.reactedBy[myParticipantId] : undefined;

  const goNext = () => {
    if (index < items.length - 1) {
      setIndex((i) => i + 1);
    } else {
      onClose();
    }
  };

  const goPrev = () => {
    if (index > 0) {
      setIndex((i) => i - 1);
    } else if (videoRef.current) {
      videoRef.current.currentTime = 0;
      setProgress(0);
    }
  };

  const togglePause = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      void video.play().catch(() => undefined);
      setIsPaused(false);
    } else {
      video.pause();
      setIsPaused(true);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[90] h-[100dvh] w-screen bg-black overflow-hidden select-none">
      {/* Full-bleed background video */}
      <video
        key={current.id}
        ref={videoRef}
        src={current.videoUrl}
        poster={current.posterUrl || undefined}
        autoPlay
        playsInline
        muted={isMuted}
        preload="auto"
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          if (v.videoWidth > 0 && v.videoHeight > 0) {
            setFillMode(v.videoHeight >= v.videoWidth ? "cover" : "contain");
          }
        }}
        onTimeUpdate={(e) => {
          const { currentTime, duration } = e.currentTarget;
          if (duration > 0) setProgress((currentTime / duration) * 100);
        }}
        onPlay={() => setIsPaused(false)}
        onPause={() => setIsPaused(true)}
        onEnded={goNext}
        className={cn(
          "absolute inset-0 h-full w-full bg-black",
          fillMode === "cover" ? "object-cover" : "object-contain",
        )}
      />

      {/* Tap zones like WhatsApp Status: left = prev, center = pause/play, right = next */}
      <div className="absolute inset-0 z-10 flex">
        <button
          type="button"
          onClick={goPrev}
          aria-label="Previous moment"
          className="h-full w-[28%] bg-transparent cursor-pointer"
        />
        <button
          type="button"
          onClick={togglePause}
          aria-label={isPaused ? "Play video" : "Pause video"}
          className="h-full flex-1 bg-transparent flex items-center justify-center cursor-pointer"
        >
          {isPaused ? (
            <span className="h-16 w-16 rounded-full bg-black/50 backdrop-blur-md flex items-center justify-center text-white">
              <Play className="h-7 w-7 fill-current ml-1" />
            </span>
          ) : null}
        </button>
        <button
          type="button"
          onClick={goNext}
          aria-label="Next moment"
          className="h-full w-[28%] bg-transparent cursor-pointer"
        />
      </div>

      {/* Desktop side navigation arrows */}
      {index > 0 ? (
        <button
          type="button"
          onClick={goPrev}
          aria-label="Previous moment"
          className="hidden sm:flex absolute left-4 top-1/2 -translate-y-1/2 z-30 h-11 w-11 rounded-full bg-black/45 backdrop-blur-md text-white items-center justify-center hover:bg-black/70 cursor-pointer"
        >
          <ChevronLeft className="h-6 w-6" />
        </button>
      ) : null}
      {index < items.length - 1 ? (
        <button
          type="button"
          onClick={goNext}
          aria-label="Next moment"
          className="hidden sm:flex absolute right-4 top-1/2 -translate-y-1/2 z-30 h-11 w-11 rounded-full bg-black/45 backdrop-blur-md text-white items-center justify-center hover:bg-black/70 cursor-pointer"
        >
          <ChevronRight className="h-6 w-6" />
        </button>
      ) : null}

      {/* Floating top overlay */}
      <div className="absolute top-0 left-0 right-0 z-20 bg-gradient-to-b from-black/75 via-black/35 to-transparent px-3 pt-[max(0.85rem,env(safe-area-inset-top))] pb-8 sm:px-6 pointer-events-none">
        <div className="mx-auto w-full max-w-2xl pointer-events-auto">
          <div className="flex gap-1 mb-3">
            {items.map((item, idx) => (
              <div
                key={item.id}
                className="h-1 flex-1 rounded-full bg-white/30 overflow-hidden"
              >
                <div
                  className="h-full bg-white transition-all duration-100"
                  style={{
                    width: idx < index ? "100%" : idx === index ? `${progress}%` : "0%",
                  }}
                />
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2 text-white">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-10 w-10 rounded-full bg-[#ee8243] text-[#1c0f06] flex items-center justify-center font-bold text-sm shrink-0 shadow-sm">
                {author.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0 drop-shadow-sm">
                <p className="font-bold text-sm sm:text-base truncate leading-tight">
                  {author}
                </p>
                {current.lane ? (
                  <p className="text-[11px] text-white/80 uppercase tracking-wider">
                    {current.lane}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={togglePause}
                aria-label={isPaused ? "Play" : "Pause"}
                className="h-9 w-9 rounded-full bg-black/35 backdrop-blur-md flex items-center justify-center text-white hover:bg-black/55 cursor-pointer"
              >
                {isPaused ? <Play className="h-4 w-4 ml-0.5" /> : <Pause className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => setFillMode((m) => (m === "cover" ? "contain" : "cover"))}
                aria-label={fillMode === "cover" ? "Fit full frame" : "Fill screen"}
                title={fillMode === "cover" ? "Fit full frame" : "Fill screen"}
                className="h-9 w-9 rounded-full bg-black/35 backdrop-blur-md flex items-center justify-center text-white hover:bg-black/55 cursor-pointer"
              >
                {fillMode === "cover" ? (
                  <Minimize2 className="h-4 w-4" />
                ) : (
                  <Maximize2 className="h-4 w-4" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setIsMuted((m) => !m)}
                aria-label={isMuted ? "Unmute" : "Mute"}
                className="h-9 w-9 rounded-full bg-black/35 backdrop-blur-md flex items-center justify-center text-white hover:bg-black/55 cursor-pointer"
              >
                {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <a
                href={buildDownloadUrl(current.videoUrl)}
                download={`ember-moment-${current.id}.mp4`}
                aria-label="Download video"
                className="h-9 w-9 rounded-full bg-black/35 backdrop-blur-md flex items-center justify-center text-white hover:bg-black/55"
              >
                <Download className="h-4 w-4" />
              </a>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close viewer"
                className="h-9 w-9 rounded-full bg-black/35 backdrop-blur-md flex items-center justify-center text-white hover:bg-black/55 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Floating bottom overlay */}
      <div className="absolute bottom-0 left-0 right-0 z-20 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-14 sm:px-6 pointer-events-none">
        <div className="mx-auto w-full max-w-2xl space-y-3 text-white pointer-events-auto">
          {current.caption ? (
            <p className="text-sm sm:text-base text-white/95 text-center leading-snug drop-shadow-sm">
              {current.caption}
            </p>
          ) : null}

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              {(Object.keys(REACTION_META) as ReactionType[]).map((type) => {
                const count = current.reactions[type] ?? 0;
                const active = myReaction === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => onReact(current.id, type)}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold backdrop-blur-md transition-all cursor-pointer",
                      active
                        ? "bg-[#ee8243] text-[#1c0f06]"
                        : "bg-black/40 text-white hover:bg-black/60 border border-white/15",
                    )}
                  >
                    <span>{REACTION_META[type].emoji}</span>
                    {count > 0 ? <span className="tabular-nums">{count}</span> : null}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenComments(current);
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-black/40 backdrop-blur-md border border-white/15 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-black/60 cursor-pointer"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              {totalComments(current)}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
