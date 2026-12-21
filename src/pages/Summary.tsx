import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Check,
  Copy,
  Flame,
  Heart,
  MessageSquare,
  Printer,
  RotateCcw,
  Share2,
  Sparkles,
  Users,
} from "lucide-react";
import { AudioPlayer } from "../components/AudioPlayer";
import { BrandMark } from "../components/BrandMark";
import {
  isUserHost,
  NOTE_COLORS,
  REACTION_META,
  reopenRoom,
  subscribeToBoardItems,
  subscribeToParticipants,
  subscribeToRoom,
  totalComments,
  totalReactions,
  type BoardItem,
  type NoteColor,
  type Participant,
  type ReactionType,
  type Room,
} from "../lib/board";
import { resolveRoomTheme, useApplyTheme } from "../lib/theme";
import { cn } from "../lib/utils";

function noteColorClass(color?: NoteColor) {
  return NOTE_COLORS.find((c) => c.id === color)?.bg ?? "bg-[#fbf0be]";
}

export default function Summary() {
  const { id } = useParams();
  const navigate = useNavigate();
  const roomId = id ?? "";

  const [room, setRoom] = useState<Room | null>(null);
  const [items, setItems] = useState<BoardItem[]>([]);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [copiedRecap, setCopiedRecap] = useState(false);
  const [statusNotice, setStatusNotice] = useState("");

  useEffect(() => {
    if (!roomId) return;

    const unsubRoom = subscribeToRoom(roomId, setRoom);
    const unsubItems = subscribeToBoardItems(roomId, setItems);
    const unsubParticipants = subscribeToParticipants(roomId, setParticipants);

    return () => {
      unsubRoom();
      unsubItems();
      unsubParticipants();
    };
  }, [roomId]);

  const activeTheme = resolveRoomTheme(room?.theme);
  useApplyTheme(activeTheme);
  const isHost = useMemo(() => isUserHost(room, roomId), [room, roomId]);
  const visibleItems = useMemo(() => items.filter((item) => !item.hidden), [items]);

  const displayAuthor = useCallback(
    (author: string) => (room?.anonymousMode ? "Anonymous" : author),
    [room?.anonymousMode],
  );

  const reactionTotals = useMemo(() => {
    const totals: Record<ReactionType, number> = {
      heart: 0,
      amen: 0,
      clap: 0,
      fire: 0,
    };
    for (const item of visibleItems) {
      totals.heart += item.reactions.heart ?? 0;
      totals.amen += item.reactions.amen ?? 0;
      totals.clap += item.reactions.clap ?? 0;
      totals.fire += item.reactions.fire ?? 0;
    }
    return totals;
  }, [visibleItems]);

  const totalReactionCount =
    reactionTotals.heart +
    reactionTotals.amen +
    reactionTotals.clap +
    reactionTotals.fire;

  const totalCommentCount = useMemo(
    () => visibleItems.reduce((sum, item) => sum + totalComments(item), 0),
    [visibleItems],
  );

  const maxReactionTypeCount = Math.max(
    1,
    reactionTotals.heart,
    reactionTotals.amen,
    reactionTotals.clap,
    reactionTotals.fire,
  );

  const topPosts = useMemo(
    () =>
      [...visibleItems]
        .sort(
          (a, b) =>
            totalReactions(b) + totalComments(b) - (totalReactions(a) + totalComments(a)),
        )
        .slice(0, 6),
    [visibleItems],
  );

  const mostActive = useMemo(() => {
    if (room?.anonymousMode) return [];
    const counts = new Map<string, number>();
    for (const item of visibleItems) {
      const name = item.author.trim() || "Guest";
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
  }, [room?.anonymousMode, visibleItems]);

  const stats = useMemo(
    () => [
      { label: "Gathered", value: String(participants.length), icon: Users },
      { label: visibleItems.length === 1 ? "Post" : "Posts", value: String(visibleItems.length), icon: Flame },
      { label: totalReactionCount === 1 ? "Reaction" : "Reactions", value: String(totalReactionCount), icon: Heart },
      { label: totalCommentCount === 1 ? "Comment" : "Comments", value: String(totalCommentCount), icon: MessageSquare },
    ],
    [participants.length, totalCommentCount, totalReactionCount, visibleItems.length],
  );

  const shareUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}${room?.isOpen ? `/join/${roomId}` : `/summary/${roomId}`}`
      : "";

  const notify = (msg: string) => {
    setStatusNotice(msg);
    window.setTimeout(() => setStatusNotice(""), 2600);
  };

  const handleShare = useCallback(async () => {
    const shareData = {
      title: `${room?.name ?? "Ember"} Recap`,
      text: `${visibleItems.length} posts, ${totalReactionCount} reactions, and ${participants.length} gathered on Ember.`,
      url: shareUrl,
    };

    if (navigator.share) {
      try {
        await navigator.share(shareData);
        return;
      } catch {
        // Cancelled or unavailable.
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      notify("Share link copied.");
    } catch {
      notify("Copy the URL from your browser bar.");
    }
  }, [participants.length, room?.name, shareUrl, totalReactionCount, visibleItems.length]);

  const handleCopyRecap = async () => {
    const lines = [
      `Ember Recap: ${room?.name ?? "Gathering"}`,
      `${participants.length} gathered | ${visibleItems.length} posts | ${totalReactionCount} reactions | ${totalCommentCount} comments`,
      "",
      ...topPosts.slice(0, 5).map((item, index) => {
        const text =
          item.type === "note"
            ? item.content ?? ""
            : item.type === "audio"
              ? item.caption || "[Voice note shared]"
              : item.type === "video"
                ? item.caption || "[Video moment shared]"
                : item.caption || "[Photo shared]";
        return `${index + 1}. "${text}" — ${displayAuthor(item.author)}`;
      }),
      "",
      shareUrl,
    ];

    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopiedRecap(true);
      notify("Recap text copied.");
      window.setTimeout(() => setCopiedRecap(false), 2000);
    } catch {
      notify("Couldn't copy recap text.");
    }
  };

  const handleReopen = async () => {
    if (!roomId) return;
    await reopenRoom(roomId);
    navigate(`/board/${roomId}`);
  };

  return (
    <div
      data-theme={activeTheme}
      className="min-h-[100svh] bg-surface text-on-surface flex flex-col font-body transition-colors duration-300"
    >
      <header className="px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3 sm:px-6 no-print">
        <div className="max-w-5xl mx-auto w-full flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-on-surface-variant hover:text-on-surface transition-colors font-bold text-sm"
          >
            <ArrowLeft className="w-4 h-4" />
            Home
          </Link>
          <div className="flex flex-wrap gap-2">
            {isHost && room && !room.isOpen ? (
              <button
                type="button"
                onClick={() => void handleReopen()}
                className="inline-flex items-center gap-1.5 rounded-full bg-surface-container-lowest border border-outline-variant/25 px-4 py-2.5 text-sm font-bold text-on-surface hover:bg-surface-variant cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" /> Reopen
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => void handleCopyRecap()}
              className="inline-flex items-center gap-1.5 rounded-full bg-surface-container-lowest border border-outline-variant/25 px-4 py-2.5 text-sm font-bold text-on-surface hover:bg-surface-variant cursor-pointer"
            >
              {copiedRecap ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              Copy Recap
            </button>
            <button
              type="button"
              onClick={() => void handleShare()}
              className="inline-flex items-center gap-1.5 rounded-full bg-surface-container-lowest border border-outline-variant/25 px-4 py-2.5 text-sm font-bold text-on-surface hover:bg-surface-variant cursor-pointer"
            >
              <Share2 className="w-4 h-4" /> Share
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-on-primary hover:bg-primary-dim shadow-sm cursor-pointer"
            >
              <Printer className="w-4 h-4" /> Save PDF
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 px-4 sm:px-6 pb-20 max-w-5xl mx-auto w-full">
        {statusNotice ? (
          <div className="mb-4 text-center no-print">
            <span className="inline-flex rounded-full bg-inverse-surface text-inverse-on-surface px-4 py-1.5 text-xs font-bold">
              {statusNotice}
            </span>
          </div>
        ) : null}

        <div className="text-center mb-10 pt-6 sm:pt-10">
          <div className="flex justify-center mb-5">
            <BrandMark />
          </div>
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-primary mb-2">
            {room?.isOpen ? "Live Snapshot" : "Gathering Recap"}
          </p>
          <h1 className="font-headline text-4xl sm:text-5xl md:text-6xl font-bold text-on-surface mb-4">
            {room?.name ?? "Ember Recap"}
          </h1>
          <p className="text-base sm:text-lg text-on-surface-variant max-w-2xl mx-auto">
            {room?.isOpen
              ? "This gathering is still active. Here is everything shared around the fire so far."
              : "Every prayer, testimony, and moment captured while everyone was gathered."}
          </p>
        </div>

        {/* Stat cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 mb-10">
          {stats.map((stat) => (
            <div
              key={stat.label}
              className="bg-surface-container-lowest p-5 sm:p-6 rounded-3xl border border-outline-variant/20 text-center shadow-sm"
            >
              <stat.icon className="w-6 h-6 mx-auto mb-3 text-primary" />
              <div className="font-headline text-3xl sm:text-4xl font-bold text-on-surface mb-1 tabular-nums">
                {stat.value}
              </div>
              <div className="text-xs font-bold text-on-surface-variant uppercase tracking-wider">
                {stat.label}
              </div>
            </div>
          ))}
        </div>

        {/* Reactions & Contributors */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 mb-10">
          <section className="bg-surface-container-lowest rounded-3xl p-6 border border-outline-variant/20 shadow-sm">
            <h2 className="font-headline text-2xl font-bold mb-4">
              Reaction Breakdown
            </h2>
            <div className="space-y-3.5">
              {(Object.keys(REACTION_META) as ReactionType[]).map((type) => {
                const count = reactionTotals[type];
                const pct = Math.round((count / maxReactionTypeCount) * 100);
                return (
                  <div key={type}>
                    <div className="flex items-center justify-between text-sm font-medium mb-1">
                      <span>
                        {REACTION_META[type].emoji} {REACTION_META[type].label}
                      </span>
                      <span className="font-bold tabular-nums">{count}</span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-surface-container-low overflow-hidden">
                      <div
                        className="h-full rounded-full bg-primary transition-all duration-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="bg-surface-container-lowest rounded-3xl p-6 border border-outline-variant/20 shadow-sm">
            <h2 className="font-headline text-2xl font-bold mb-4">
              Most Active
            </h2>
            {room?.anonymousMode ? (
              <p className="text-sm text-on-surface-variant leading-relaxed">
                Anonymous mode was enabled for this gathering, so individual names are hidden from the recap.
              </p>
            ) : mostActive.length === 0 ? (
              <p className="text-sm text-on-surface-variant">
                No posts shared yet.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {mostActive.map(([name, count], idx) => (
                  <li
                    key={name}
                    className="flex items-center justify-between rounded-2xl bg-surface-container-low px-4 py-2.5"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-headline text-lg font-bold text-primary w-5">
                        {idx + 1}
                      </span>
                      <span className="font-bold text-sm truncate">{name}</span>
                    </div>
                    <span className="text-xs font-bold text-on-surface-variant shrink-0">
                      {count} post{count === 1 ? "" : "s"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Highlight cards */}
        <section className="bg-surface-container-lowest rounded-[2rem] p-5 sm:p-8 border border-outline-variant/20 shadow-sm mb-12">
          <h2 className="font-headline text-2xl sm:text-3xl font-bold text-on-surface mb-6 text-center">
            Top Highlights
          </h2>

          {topPosts.length === 0 ? (
            <p className="text-center text-on-surface-variant py-8">
              Highlights will appear here once posts are shared.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {topPosts.map((item) => (
                <article
                  key={item.id}
                  className={cn(
                    "rounded-2xl p-4 flex flex-col justify-between shadow-sm border border-black/5",
                    item.type === "note"
                      ? cn("text-[#272219]", noteColorClass(item.color))
                      : "bg-surface-container-low text-on-surface",
                  )}
                >
                  <div>
                    {item.lane ? (
                      <span className="inline-block rounded-full bg-black/8 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider mb-2">
                        {item.lane}
                      </span>
                    ) : null}
                    {item.type === "note" ? (
                      <p className="text-base font-medium leading-relaxed mb-3">
                        "{item.content}"
                      </p>
                    ) : item.type === "audio" && item.audioUrl ? (
                      <div className="mb-3 space-y-2">
                        <AudioPlayer
                          id={`summary-${item.id}`}
                          src={item.audioUrl}
                          durationSec={item.durationSec}
                        />
                        {item.caption ? (
                          <p className="text-sm leading-snug">{item.caption}</p>
                        ) : null}
                      </div>
                    ) : item.type === "video" && item.videoUrl ? (
                      <div className="mb-3 space-y-2">
                        <video
                          src={item.videoUrl}
                          poster={item.posterUrl || undefined}
                          controls
                          playsInline
                          preload="metadata"
                          className="w-full max-h-48 rounded-xl bg-black object-contain"
                        />
                        {item.caption ? (
                          <p className="text-sm leading-snug">{item.caption}</p>
                        ) : null}
                      </div>
                    ) : (
                      <div className="mb-3">
                        <img
                          src={item.imageUrl}
                          alt={item.caption || "Highlight"}
                          className="w-full h-44 object-cover rounded-xl"
                          referrerPolicy="no-referrer"
                        />
                        {item.caption ? (
                          <p className="mt-2 text-sm leading-snug">{item.caption}</p>
                        ) : null}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider opacity-75 pt-2 border-t border-black/10">
                    <span className="truncate">{displayAuthor(item.author)}</span>
                    <span className="shrink-0">
                      {totalReactions(item)} reaction{totalReactions(item) === 1 ? "" : "s"} · {totalComments(item)} {totalComments(item) === 1 ? "reply" : "replies"}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <div className="flex flex-col sm:flex-row justify-center gap-3 no-print">
          {room?.isOpen ? (
            <Link
              to={`/board/${roomId}`}
              className="inline-flex items-center justify-center gap-2 bg-surface-container-high text-on-surface px-7 py-4 rounded-full font-bold text-base hover:bg-surface-variant transition-colors"
            >
              Return to Board
            </Link>
          ) : null}
          <Link
            to="/create"
            className="inline-flex items-center justify-center gap-2 bg-primary text-on-primary px-8 py-4 rounded-full font-bold text-base hover:bg-primary-dim transition-all shadow-md"
          >
            Light a new gathering <Sparkles className="w-5 h-5" />
          </Link>
        </div>
      </main>
    </div>
  );
}
