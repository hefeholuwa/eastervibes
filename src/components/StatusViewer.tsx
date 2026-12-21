import { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  MessageSquare,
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
  const videoRef = useRef<HTMLVideoElement>(null);

  const current = items[index];

  useEffect(() => {
    setProgress(0);
  }, [index]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowRight" && index < items.length - 1) setIndex((i) => i + 1);
      if (event.key === "ArrowLeft" && index > 0) setIndex((i) => i - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, items.length, onClose]);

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
    }
  };

  return (
    <div
      className="fixed inset-0 z-[85] bg-black/95 flex flex-col justify-between p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="mx-auto w-full max-w-md flex flex-col h-full justify-between"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Progress segments + top header */}
        <div>
          <div className="flex gap-1 mb-3">
            {items.map((item, idx) => (
              <div
                key={item.id}
                className="h-1 flex-1 rounded-full bg-white/25 overflow-hidden"
              >
                <div
                  className="h-full bg-[#ee8243] transition-all duration-100"
                  style={{
                    width: idx < index ? "100%" : idx === index ? `${progress}%` : "0%",
                  }}
                />
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-3 text-white">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-9 w-9 rounded-full bg-[#ee8243] text-[#1c0f06] flex items-center justify-center font-bold text-sm shrink-0">
                {author.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="font-bold text-sm truncate">{author}</p>
                {current.lane ? (
                  <p className="text-[11px] text-white/65 uppercase tracking-wider">
                    {current.lane}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setIsMuted((m) => !m)}
                aria-label={isMuted ? "Unmute" : "Mute"}
                className="h-9 w-9 rounded-full bg-white/15 flex items-center justify-center text-white hover:bg-white/25 cursor-pointer"
              >
                {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <a
                href={current.videoUrl}
                download={`ember-moment-${current.id}.mp4`}
                aria-label="Download video"
                className="h-9 w-9 rounded-full bg-white/15 flex items-center justify-center text-white hover:bg-white/25"
              >
                <Download className="h-4 w-4" />
              </a>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close viewer"
                className="h-9 w-9 rounded-full bg-white/15 flex items-center justify-center text-white hover:bg-white/25 cursor-pointer"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Video stage */}
        <div className="relative flex-1 my-3 flex items-center justify-center overflow-hidden rounded-3xl bg-black">
          <video
            key={current.id}
            ref={videoRef}
            src={current.videoUrl}
            poster={current.posterUrl || undefined}
            autoPlay
            playsInline
            muted={isMuted}
            controls
            preload="metadata"
            onTimeUpdate={(e) => {
              const { currentTime, duration } = e.currentTarget;
              if (duration > 0) setProgress((currentTime / duration) * 100);
            }}
            onEnded={goNext}
            className="max-h-full w-full rounded-3xl object-contain"
          />

          {index > 0 ? (
            <button
              type="button"
              onClick={goPrev}
              aria-label="Previous moment"
              className="absolute left-2 top-1/2 -translate-y-1/2 h-10 w-10 rounded-full bg-black/50 text-white flex items-center justify-center hover:bg-black/75 cursor-pointer"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
          ) : null}

          {index < items.length - 1 ? (
            <button
              type="button"
              onClick={goNext}
              aria-label="Next moment"
              className="absolute right-2 top-1/2 -translate-y-1/2 h-10 w-10 rounded-full bg-black/50 text-white flex items-center justify-center hover:bg-black/75 cursor-pointer"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          ) : null}
        </div>

        {/* Caption + Reactions */}
        <div className="space-y-2.5 text-white">
          {current.caption ? (
            <p className="text-sm text-white/95 text-center leading-snug">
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
                      "inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold transition-all cursor-pointer",
                      active ? "bg-[#ee8243] text-[#1c0f06]" : "bg-white/15 text-white hover:bg-white/25",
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
              className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-white/25 cursor-pointer"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              {totalComments(current)}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
