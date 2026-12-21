import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Mic, MicOff, PhoneOff, Radio, X } from "lucide-react";
import {
  MAX_P2P_CALL_PARTICIPANTS,
  startPeerCallSession,
  type ActiveCallSession,
  type CallParticipant,
  type PeerConnectionState,
} from "../lib/call";
import { cn } from "../lib/utils";

type LiveCallBarProps = {
  roomId: string;
  displayName: string;
  callParticipants: CallParticipant[];
  anonymousMode: boolean;
  onClose: () => void;
};

export function LiveCallBar({
  roomId,
  displayName,
  callParticipants,
  anonymousMode,
  onClose,
}: LiveCallBarProps) {
  const [status, setStatus] = useState<"idle" | "joining" | "live" | "error">("idle");
  const [myPeerId, setMyPeerId] = useState("");
  const [isMuted, setIsMuted] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [error, setError] = useState("");
  const [peerStates, setPeerStates] = useState<Record<string, PeerConnectionState>>({});
  const [speakingIds, setSpeakingIds] = useState<Record<string, boolean>>({});

  const sessionRef = useRef<ActiveCallSession | null>(null);
  const audioElsRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const audioContainerRef = useRef<HTMLDivElement>(null);
  const metersRef = useRef<Map<string, { ctx: AudioContext; raf: number }>>(new Map());
  const initialCountRef = useRef(callParticipants.length);

  const stopMeterFor = (id: string) => {
    const entry = metersRef.current.get(id);
    if (entry) {
      cancelAnimationFrame(entry.raf);
      void entry.ctx.close().catch(() => undefined);
      metersRef.current.delete(id);
    }
    setSpeakingIds((prev) => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const attachMeter = (id: string, stream: MediaStream) => {
    stopMeterFor(id);
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      let raf = 0;
      const tick = () => {
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const avg = sum / data.length;
        const active = avg > 16;
        setSpeakingIds((prev) =>
          Boolean(prev[id]) === active ? prev : { ...prev, [id]: active },
        );
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      metersRef.current.set(id, { ctx, raf });
    } catch {
      // Optional speaking ring indicator.
    }
  };

  const leaveCall = async () => {
    if (sessionRef.current) {
      const active = sessionRef.current;
      sessionRef.current = null;
      await active.leave();
    }
    for (const id of Array.from(metersRef.current.keys())) {
      stopMeterFor(String(id));
    }
    for (const el of audioElsRef.current.values()) {
      el.pause();
      el.srcObject = null;
      el.remove();
    }
    audioElsRef.current.clear();
    setPeerStates({});
    setMyPeerId("");
    setIsMuted(false);
    setStatus("idle");
  };

  useEffect(() => {
    let cancelled = false;
    const start = async () => {
      if (initialCountRef.current >= MAX_P2P_CALL_PARTICIPANTS) {
        setStatus("error");
        setError(
          `This peer-to-peer voice circle is full (${MAX_P2P_CALL_PARTICIPANTS} people max).`,
        );
        return;
      }

      setStatus("joining");
      setError("");
      try {
        const session = await startPeerCallSession({
          roomId,
          name: displayName,
          shouldAbort: () => cancelled,
          onRemoteStream: (peerId, stream) => {
            let audioEl = audioElsRef.current.get(peerId);
            if (!audioEl) {
              audioEl = document.createElement("audio");
              audioEl.autoplay = true;
              audioEl.setAttribute("playsinline", "true");
              audioElsRef.current.set(peerId, audioEl);
              audioContainerRef.current?.appendChild(audioEl);
            }
            audioEl.srcObject = stream;
            void audioEl.play().catch(() => {
              setError("Tap anywhere on the page to enable live audio playback.");
            });
            attachMeter(peerId, stream);
          },
          onPeerState: (peerId, nextState) => {
            setPeerStates((prev) => ({ ...prev, [peerId]: nextState }));
          },
          onPeerRemoved: (peerId) => {
            const audioEl = audioElsRef.current.get(peerId);
            if (audioEl) {
              audioEl.pause();
              audioEl.srcObject = null;
              audioEl.remove();
              audioElsRef.current.delete(peerId);
            }
            stopMeterFor(peerId);
            setPeerStates((prev) => {
              const next = { ...prev };
              delete next[peerId];
              return next;
            });
          },
          onError: (msg) => setError(msg),
        });

        if (!session) return;
        if (cancelled) {
          await session.leave();
          return;
        }

        sessionRef.current = session;
        setMyPeerId(session.peerId);
        attachMeter(session.peerId, session.localStream);
        setStatus("live");
      } catch (err) {
        if (!cancelled) {
          setStatus("error");
          setError(
            err instanceof Error
              ? err.message
              : "Could not join the voice circle. Allow microphone access and retry.",
          );
        }
      }
    };

    void start();

    return () => {
      cancelled = true;
      void leaveCall();
    };
    // Join once when panel opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleToggleMute = async () => {
    const next = !isMuted;
    setIsMuted(next);
    await sessionRef.current?.setMuted(next);
  };

  const handleLeaveAndClose = async () => {
    await leaveCall();
    onClose();
  };

  const labelFor = (participant: CallParticipant) =>
    participant.id === myPeerId
      ? `${anonymousMode ? "You" : participant.name} (You)`
      : anonymousMode
        ? "Guest"
        : participant.name;

  const connectedCount = Object.values(peerStates).filter((s) => s === "connected").length;
  const failedCount = Object.values(peerStates).filter((s) => s === "failed").length;
  const otherCount = callParticipants.filter((p) => p.id !== myPeerId).length;
  const statusSubtitle =
    status === "joining"
      ? "Joining mic..."
      : status === "error"
        ? "Unable to connect"
        : otherCount === 0
          ? "Waiting for others..."
          : connectedCount > 0
            ? `${connectedCount} live link${connectedCount === 1 ? "" : "s"}`
            : failedCount > 0
              ? "Blocked by mobile network"
              : "Connecting...";

  return (
    <div
      className={cn(
        "fixed z-40 border border-primary/30 bg-surface-container-lowest/95 backdrop-blur-xl shadow-2xl overflow-hidden animate-ember-in",
        isMinimized
          ? "bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-3 right-24 sm:right-auto sm:left-6 sm:w-auto rounded-full border"
          : "bottom-0 left-0 right-0 rounded-t-[1.75rem] border-t pb-[env(safe-area-inset-bottom)] sm:bottom-6 sm:left-6 sm:right-auto sm:w-96 sm:rounded-3xl sm:border sm:pb-0",
      )}
    >
      <div ref={audioContainerRef} className="hidden" aria-hidden="true" />

      {isMinimized ? (
        <div className="flex items-center justify-between gap-2 px-3 py-2">
          <button
            type="button"
            onClick={() => setIsMinimized(false)}
            className="flex items-center gap-2 min-w-0 cursor-pointer"
          >
            <Radio className="w-4 h-4 text-primary shrink-0 animate-pulse" />
            <span className="text-xs font-bold text-on-surface truncate">
              {callParticipants.length} live
            </span>
            <ChevronUp className="w-3.5 h-3.5 text-on-surface-variant shrink-0" />
          </button>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={status !== "live"}
              onClick={() => void handleToggleMute()}
              aria-label={isMuted ? "Unmute" : "Mute"}
              className={cn(
                "inline-flex h-9 w-9 items-center justify-center rounded-full cursor-pointer disabled:opacity-50",
                isMuted
                  ? "bg-surface-container-high text-on-surface"
                  : "bg-primary text-on-primary",
              )}
            >
              {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => void handleLeaveAndClose()}
              aria-label="Leave voice circle"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-error text-on-error cursor-pointer"
            >
              <PhoneOff className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex justify-center pt-2 sm:hidden" aria-hidden="true">
            <span className="h-1 w-10 rounded-full bg-outline-variant/45" />
          </div>

          <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-outline-variant/15 bg-primary-container/15">
            <div className="flex items-center gap-2.5 min-w-0">
              <Radio className="w-4 h-4 text-primary shrink-0 animate-pulse" />
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary truncate">
                  Voice Circle · {callParticipants.length}/{MAX_P2P_CALL_PARTICIPANTS}
                </p>
                <p className="text-[11px] text-on-surface-variant truncate">
                  {statusSubtitle}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setIsMinimized(true)}
                aria-label="Minimize voice circle"
                title="Minimize"
                className="rounded-full p-2 text-on-surface-variant hover:bg-surface-variant cursor-pointer"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => void handleLeaveAndClose()}
                aria-label="Close voice circle"
                title="Leave call"
                className="rounded-full p-2 text-on-surface-variant hover:bg-surface-variant cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="p-4 space-y-3">
            {error ? (
              <p className="rounded-xl border border-error/25 bg-error/10 px-3 py-2 text-xs text-error">
                {error}
              </p>
            ) : null}

            {failedCount > 0 ? (
              <p className="rounded-xl border border-error/25 bg-error/10 px-3 py-2 text-xs text-error">
                One peer could not connect over direct P2P. Strict mobile networks require a relay server (LiveKit Cloud or TURN).
              </p>
            ) : null}

            <div className="grid grid-cols-2 gap-2 max-h-44 overflow-y-auto pr-0.5">
              {callParticipants.map((person) => {
                const isMe = person.id === myPeerId;
                const isSpeaking = Boolean(speakingIds[person.id]) && !person.muted;
                const peerState = isMe ? status : peerStates[person.id] ?? "connecting";
                return (
                  <div
                    key={person.id}
                    className={cn(
                      "flex items-center gap-2.5 rounded-2xl border px-3 py-2.5 transition-all min-w-0",
                      isSpeaking
                        ? "border-primary bg-primary-container/25 ring-2 ring-primary/35"
                        : "border-outline-variant/20 bg-surface-container-low",
                    )}
                  >
                    <div
                      className={cn(
                        "relative h-9 w-9 rounded-full flex items-center justify-center font-bold text-xs shrink-0",
                        isSpeaking
                          ? "bg-primary text-on-primary"
                          : "bg-surface-container-high text-on-surface",
                      )}
                    >
                      {labelFor(person).charAt(0).toUpperCase()}
                      {person.muted ? (
                        <span className="absolute -bottom-1 -right-1 h-4 w-4 rounded-full bg-error text-white flex items-center justify-center">
                          <MicOff className="h-2.5 w-2.5" />
                        </span>
                      ) : null}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-on-surface truncate">
                        {labelFor(person)}
                      </p>
                      <p className="text-[10px] text-on-surface-variant capitalize">
                        {isMe
                          ? isMuted
                            ? "Muted"
                            : isSpeaking
                              ? "Speaking"
                              : "Live"
                          : peerState}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            <p className="text-[11px] text-on-surface-variant text-center">
              P2P test mode (2 to 4 people). Minimize to keep browsing.
            </p>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                disabled={status !== "live"}
                onClick={() => void handleToggleMute()}
                className={cn(
                  "inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-bold transition-colors cursor-pointer disabled:opacity-50",
                  isMuted
                    ? "bg-surface-container-high text-on-surface hover:bg-surface-variant"
                    : "bg-primary text-on-primary hover:bg-primary-dim",
                )}
              >
                {isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                {isMuted ? "Unmute" : "Mute"}
              </button>
              <button
                type="button"
                onClick={() => void handleLeaveAndClose()}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-error px-5 py-3 text-sm font-bold text-on-error hover:opacity-90 transition-opacity cursor-pointer"
              >
                <PhoneOff className="w-4 h-4" /> Leave
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
