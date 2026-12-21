import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Check,
  Eye,
  EyeOff,
  Inbox,
  Layers,
  Lock,
  Plus,
  Settings,
  Shield,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { AudioPlayer } from "../components/AudioPlayer";
import { ConfirmModal } from "../components/ConfirmModal";
import {
  approveItem,
  DEFAULT_LANE_PRESETS,
  deleteBoardItem,
  endRoom,
  isUserHost,
  NOTE_COLORS,
  rejectItem,
  removeParticipant,
  subscribeToBoardItems,
  subscribeToParticipants,
  subscribeToPendingItems,
  subscribeToRoom,
  updateBoardItemVisibility,
  updateRoomSettings,
  type BoardItem,
  type NoteColor,
  type Participant,
  type Room,
} from "../lib/board";
import { resolveRoomTheme, ROOM_THEMES, useApplyTheme } from "../lib/theme";
import { cn } from "../lib/utils";

type ModTab = "settings" | "queue" | "users" | "content";

function noteColorClass(color?: NoteColor) {
  return NOTE_COLORS.find((c) => c.id === color)?.bg ?? "bg-[#fbf0be]";
}

export default function Moderation() {
  const { id } = useParams();
  const navigate = useNavigate();
  const roomId = id ?? "";

  const [activeTab, setActiveTab] = useState<ModTab>("settings");
  const [room, setRoom] = useState<Room | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [items, setItems] = useState<BoardItem[]>([]);
  const [pendingItems, setPendingItems] = useState<BoardItem[]>([]);
  const [newLane, setNewLane] = useState("");
  const [error, setError] = useState("");
  const [isEndConfirmOpen, setIsEndConfirmOpen] = useState(false);

  useEffect(() => {
    if (!roomId) return;

    const unsubRoom = subscribeToRoom(roomId, setRoom, (roomError) =>
      setError(roomError.message),
    );
    const unsubParticipants = subscribeToParticipants(
      roomId,
      setParticipants,
      (participantError) => setError(participantError.message),
    );
    const unsubItems = subscribeToBoardItems(roomId, setItems, (itemsError) =>
      setError(itemsError.message),
    );
    const unsubPending = subscribeToPendingItems(
      roomId,
      setPendingItems,
      (pendingError) => setError(pendingError.message),
    );

    return () => {
      unsubRoom();
      unsubParticipants();
      unsubItems();
      unsubPending();
    };
  }, [roomId]);

  const activeTheme = resolveRoomTheme(room?.theme);
  useApplyTheme(activeTheme);
  const hasHostAccess = room ? isUserHost(room, roomId) : true;

  const updateLanes = async (nextLanes: string[]) => {
    if (!roomId) return;
    await updateRoomSettings(roomId, { lanes: nextLanes.slice(0, 8) });
  };

  const handleAddLane = async (laneName: string) => {
    const trimmed = laneName.trim();
    if (!trimmed || !room) return;
    if (room.lanes.some((lane) => lane.toLowerCase() === trimmed.toLowerCase())) {
      setNewLane("");
      return;
    }
    await updateLanes([...room.lanes, trimmed]);
    setNewLane("");
  };

  const handleRemoveLane = async (laneToRemove: string) => {
    if (!room) return;
    await updateLanes(room.lanes.filter((lane) => lane !== laneToRemove));
  };

  if (room && !hasHostAccess) {
    return (
      <div
        data-theme={activeTheme}
        className="min-h-[100svh] bg-surface text-on-surface flex items-center justify-center px-4"
      >
        <div className="max-w-md w-full rounded-[2rem] border border-outline-variant/20 bg-surface-container-lowest p-8 text-center shadow-sm">
          <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-primary-container/30 text-primary">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="font-headline text-3xl font-bold mb-2">Host access only</h1>
          <p className="text-sm text-on-surface-variant mb-6 leading-relaxed">
            Event Control is reserved for the person hosting {room.name}. Return to the board to share and react.
          </p>
          <Link
            to={`/board/${roomId}`}
            className="inline-flex items-center justify-center rounded-full bg-primary px-6 py-3 text-sm font-bold text-on-primary hover:bg-primary-dim transition-colors"
          >
            Back to Board
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div
      data-theme={activeTheme}
      className="min-h-[100svh] bg-surface text-on-surface flex flex-col md:flex-row font-body transition-colors duration-300"
    >
      <aside className="w-full md:w-80 bg-surface-container-lowest border-b md:border-b-0 md:border-r border-outline-variant/20 flex flex-col">
        <div className="px-4 sm:px-6 pt-[max(1rem,env(safe-area-inset-top))] pb-5 border-b border-outline-variant/20">
          <Link
            to={`/board/${roomId}`}
            className="inline-flex items-center gap-2 text-on-surface-variant hover:text-on-surface transition-colors font-bold text-sm mb-5"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Board
          </Link>
          <h1 className="font-headline text-2xl font-bold text-on-surface">
            Event Control
          </h1>
          <p className="text-sm text-on-surface-variant mt-1 truncate">
            {room?.name ?? "Loading gathering..."}
          </p>
        </div>

        <nav className="p-3 sm:p-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-1 gap-2">
            {(
              [
                ["settings", "Settings", Settings],
                ["queue", `Queue (${pendingItems.length})`, Inbox],
                ["users", `People (${participants.length})`, Users],
                ["content", `Posts (${items.length})`, Shield],
              ] as Array<[ModTab, string, typeof Settings]>
            ).map(([tabKey, label, Icon]) => (
              <button
                key={tabKey}
                type="button"
                onClick={() => setActiveTab(tabKey)}
                className={cn(
                  "w-full flex items-center justify-center md:justify-start gap-2 px-3 md:px-4 py-3 rounded-xl font-bold text-sm transition-colors cursor-pointer",
                  activeTab === tabKey
                    ? "bg-primary-container/30 text-primary"
                    : "text-on-surface-variant hover:bg-surface-variant",
                )}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            ))}
          </div>
        </nav>
      </aside>

      <main className="flex-1 px-4 py-6 pb-[max(2rem,env(safe-area-inset-bottom))] sm:px-6 md:p-10 overflow-y-auto">
        <div className="max-w-3xl mx-auto">
          {error ? (
            <div className="mb-6 rounded-2xl border border-error/25 bg-error/10 px-4 py-3 text-sm text-error">
              {error}
            </div>
          ) : null}

          {activeTab === "settings" ? (
            <div className="space-y-6">
              <h2 className="font-headline text-3xl font-bold text-on-surface">
                Room Settings
              </h2>

              <div className="bg-surface-container-lowest rounded-3xl p-5 sm:p-7 border border-outline-variant/20 shadow-sm space-y-6">
                <ToggleRow
                  label="Allow new posts"
                  description="Guests can share new notes and photos."
                  checked={room?.allowPosts ?? true}
                  onChange={(checked) =>
                    roomId && updateRoomSettings(roomId, { allowPosts: checked })
                  }
                />
                <ToggleRow
                  label="Require approval"
                  description="Review every guest post before it appears on the board."
                  checked={room?.requireApproval ?? false}
                  onChange={(checked) =>
                    roomId && updateRoomSettings(roomId, { requireApproval: checked })
                  }
                />
                <ToggleRow
                  label="Lock interactions"
                  description="Freeze guest reactions while keeping the board readable."
                  checked={room?.lockedBoard ?? false}
                  onChange={(checked) =>
                    roomId && updateRoomSettings(roomId, { lockedBoard: checked })
                  }
                />
                <ToggleRow
                  label="Anonymous mode"
                  description="Hide author names on the board and recap."
                  checked={room?.anonymousMode ?? false}
                  onChange={(checked) =>
                    roomId && updateRoomSettings(roomId, { anonymousMode: checked })
                  }
                />

                {/* Atmosphere */}
                <div className="pt-2 border-t border-outline-variant/15">
                  <h3 className="font-bold text-lg text-on-surface">Atmosphere</h3>
                  <p className="text-on-surface-variant text-sm mb-3">
                    Switch the visual mood for everyone in the gathering.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {ROOM_THEMES.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() =>
                          roomId && updateRoomSettings(roomId, { theme: t.id })
                        }
                        className={cn(
                          "rounded-2xl p-3.5 border-2 text-left transition-all cursor-pointer",
                          activeTheme === t.id
                            ? "border-primary bg-primary-container/20"
                            : "border-outline-variant/25 hover:border-outline-variant",
                        )}
                      >
                        <div className={cn("relative h-6 w-6 rounded-full border border-black/10 mb-2", t.swatch)}>
                          <span className={cn("absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full", t.accent)} />
                        </div>
                        <span className="text-sm font-bold text-on-surface block">{t.name}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Lanes Manager */}
                <div className="pt-2 border-t border-outline-variant/15">
                  <div className="flex items-center gap-2 mb-1">
                    <Layers className="w-4 h-4 text-primary" />
                    <h3 className="font-bold text-lg text-on-surface">Content Lanes</h3>
                  </div>
                  <p className="text-on-surface-variant text-sm mb-3">
                    Add sections so guests can categorize prayers, testimonies, gratitude, and photos.
                  </p>

                  <div className="flex flex-wrap gap-2 mb-3">
                    {room?.lanes.map((lane) => (
                      <span
                        key={lane}
                        className="inline-flex items-center gap-1.5 rounded-full bg-primary-container/30 text-on-surface px-3.5 py-1.5 text-sm font-bold"
                      >
                        {lane}
                        <button
                          type="button"
                          onClick={() => void handleRemoveLane(lane)}
                          aria-label={`Remove ${lane} lane`}
                          className="hover:text-error cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </span>
                    ))}
                    {room && room.lanes.length === 0 ? (
                      <span className="text-sm text-on-surface-variant italic">
                        No lanes configured. Posts appear in one stream.
                      </span>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap gap-1.5 mb-3">
                    {DEFAULT_LANE_PRESETS.filter(
                      (preset) => !(room?.lanes ?? []).includes(preset),
                    ).map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => void handleAddLane(preset)}
                        className="inline-flex items-center gap-1 rounded-full border border-outline-variant/30 bg-surface-container-low px-3 py-1.5 text-xs font-bold text-on-surface-variant hover:bg-surface-variant cursor-pointer"
                      >
                        <Plus className="w-3 h-3" /> {preset}
                      </button>
                    ))}
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newLane}
                      onChange={(e) => setNewLane(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void handleAddLane(newLane);
                        }
                      }}
                      placeholder="Custom lane name"
                      maxLength={24}
                      className="flex-1 bg-surface-container-low border-2 border-transparent focus:border-primary rounded-2xl px-4 py-2.5 text-sm outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => void handleAddLane(newLane)}
                      disabled={!newLane.trim()}
                      className="rounded-full bg-primary px-4 py-2.5 text-sm font-bold text-on-primary hover:bg-primary-dim disabled:opacity-40 cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                </div>

                {/* Close Room */}
                <div className="pt-4 border-t border-outline-variant/15 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-bold text-lg text-error">End Gathering</h3>
                    <p className="text-on-surface-variant text-sm">
                      Close posting and open the shareable event recap.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsEndConfirmOpen(true)}
                    className="self-start sm:self-center bg-error/10 text-error hover:bg-error/20 px-6 py-2.5 rounded-full font-bold text-sm transition-colors cursor-pointer"
                  >
                    End Event
                  </button>
                </div>
              </div>
            </div>
          ) : null}

          {activeTab === "queue" ? (
            <div className="space-y-6">
              <h2 className="font-headline text-3xl font-bold text-on-surface">
                Approval Queue
              </h2>
              {pendingItems.length === 0 ? (
                <div className="bg-surface-container-lowest rounded-3xl p-10 border border-outline-variant/20 shadow-sm text-center">
                  <Inbox className="w-12 h-12 text-on-surface-variant/35 mx-auto mb-3" />
                  <p className="text-on-surface-variant font-medium">
                    No pending posts waiting for review.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {pendingItems.map((item) => (
                    <div
                      key={item.id}
                      className="bg-surface-container-lowest rounded-3xl p-5 border border-outline-variant/20 shadow-sm flex flex-col"
                    >
                      <div className="flex-1 mb-4">
                        {item.type === "note" ? (
                          <div
                            className={cn(
                              "p-5 rounded-2xl text-[#272219]",
                              noteColorClass(item.color),
                            )}
                          >
                            <p className="text-base font-medium leading-relaxed">
                              {item.content}
                            </p>
                          </div>
                        ) : item.type === "audio" && item.audioUrl ? (
                          <div className="space-y-2">
                            <AudioPlayer
                              id={`queue-${item.id}`}
                              src={item.audioUrl}
                              durationSec={item.durationSec}
                            />
                            {item.caption ? (
                              <p className="text-sm text-on-surface">{item.caption}</p>
                            ) : null}
                          </div>
                        ) : item.type === "video" && item.videoUrl ? (
                          <div className="space-y-2">
                            <video
                              src={item.videoUrl}
                              poster={item.posterUrl || undefined}
                              controls
                              playsInline
                              preload="metadata"
                              className="w-full max-h-48 rounded-2xl bg-black object-contain"
                            />
                            {item.caption ? (
                              <p className="text-sm text-on-surface">{item.caption}</p>
                            ) : null}
                          </div>
                        ) : (
                          <>
                            <img
                              src={item.imageUrl}
                              alt={item.caption || "Pending post"}
                              className="w-full h-48 object-cover rounded-2xl"
                              referrerPolicy="no-referrer"
                            />
                            {item.caption ? (
                              <p className="text-sm text-on-surface mt-2.5">
                                {item.caption}
                              </p>
                            ) : null}
                          </>
                        )}
                      </div>
                      <div className="flex items-center justify-between text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-3">
                        <span>By {item.author}</span>
                        {item.lane ? <span>{item.lane}</span> : null}
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => approveItem(roomId, item.id)}
                          className="flex-1 flex items-center justify-center gap-1.5 bg-primary/15 text-primary hover:bg-primary/25 px-4 py-2.5 rounded-full font-bold text-sm cursor-pointer"
                        >
                          <Check className="w-4 h-4" /> Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => rejectItem(roomId, item.id)}
                          className="flex-1 flex items-center justify-center gap-1.5 bg-error/10 text-error hover:bg-error/20 px-4 py-2.5 rounded-full font-bold text-sm cursor-pointer"
                        >
                          <X className="w-4 h-4" /> Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}

          {activeTab === "users" ? (
            <div className="space-y-6">
              <h2 className="font-headline text-3xl font-bold text-on-surface">
                Participants
              </h2>
              <div className="bg-surface-container-lowest rounded-3xl border border-outline-variant/20 shadow-sm overflow-hidden">
                <ul className="divide-y divide-outline-variant/15">
                  {participants.map((participant) => (
                    <li
                      key={participant.id}
                      className="p-4 sm:p-5 flex items-center justify-between gap-4 hover:bg-surface-container-low/50 transition-colors"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-11 h-11 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center font-bold">
                          {participant.name.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-on-surface truncate">
                            {participant.name}
                          </p>
                          <div className="text-xs text-on-surface-variant capitalize font-medium">
                            {participant.role}
                          </div>
                        </div>
                      </div>
                      {participant.role !== "host" ? (
                        <button
                          type="button"
                          onClick={() => removeParticipant(roomId, participant.id)}
                          aria-label={`Remove ${participant.name}`}
                          className="text-error hover:bg-error/10 p-2 rounded-full transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-5 h-5" />
                        </button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : null}

          {activeTab === "content" ? (
            <div className="space-y-6">
              <h2 className="font-headline text-3xl font-bold text-on-surface">
                Manage Posts
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {items.map((item) => (
                  <div
                    key={item.id}
                    className={cn(
                      "bg-surface-container-lowest rounded-3xl p-5 border border-outline-variant/20 shadow-sm flex flex-col",
                      item.hidden ? "opacity-65" : "",
                    )}
                  >
                    <div className="flex-1 mb-4">
                      {item.type === "note" ? (
                        <div
                          className={cn(
                            "p-5 rounded-2xl text-[#272219]",
                            noteColorClass(item.color),
                          )}
                        >
                          <p className="text-base font-medium leading-relaxed">
                            {item.content}
                          </p>
                        </div>
                      ) : item.type === "audio" && item.audioUrl ? (
                        <div className="space-y-2">
                          <AudioPlayer
                            id={`mod-${item.id}`}
                            src={item.audioUrl}
                            durationSec={item.durationSec}
                          />
                          {item.caption ? (
                            <p className="text-sm text-on-surface">{item.caption}</p>
                          ) : null}
                        </div>
                      ) : item.type === "video" && item.videoUrl ? (
                        <div className="space-y-2">
                          <video
                            src={item.videoUrl}
                            poster={item.posterUrl || undefined}
                            controls
                            playsInline
                            preload="metadata"
                            className="w-full max-h-48 rounded-2xl bg-black object-contain"
                          />
                          {item.caption ? (
                            <p className="text-sm text-on-surface">{item.caption}</p>
                          ) : null}
                        </div>
                      ) : (
                        <>
                          <img
                            src={item.imageUrl}
                            alt={item.caption || "Board image"}
                            className="w-full h-44 object-cover rounded-2xl"
                            referrerPolicy="no-referrer"
                          />
                          {item.caption ? (
                            <p className="mt-2 text-sm text-on-surface">
                              {item.caption}
                            </p>
                          ) : null}
                        </>
                      )}
                    </div>
                    <div className="flex items-center justify-between pt-3 border-t border-outline-variant/15">
                      <div className="text-xs font-bold text-on-surface-variant uppercase tracking-wider truncate">
                        {item.author}
                        {item.hidden ? " · Hidden" : ""}
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            updateBoardItemVisibility(roomId, item.id, !item.hidden)
                          }
                          aria-label={item.hidden ? "Show post" : "Hide post"}
                          className="p-2 text-on-surface-variant hover:bg-surface-variant rounded-full transition-colors cursor-pointer"
                        >
                          {item.hidden ? (
                            <Eye className="w-4.5 h-4.5" />
                          ) : (
                            <EyeOff className="w-4.5 h-4.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteBoardItem(roomId, item.id)}
                          aria-label="Delete post"
                          className="p-2 text-error hover:bg-error/10 rounded-full transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4.5 h-4.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </main>

      <ConfirmModal
        open={isEndConfirmOpen}
        title="End this gathering?"
        description="Guests will no longer be able to post, and everyone will see the recap."
        confirmLabel="End event"
        onConfirm={async () => {
          await endRoom(roomId);
          setIsEndConfirmOpen(false);
          navigate(`/summary/${roomId}`);
        }}
        onCancel={() => setIsEndConfirmOpen(false)}
      />
    </div>
  );
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <h3 className="font-bold text-base sm:text-lg text-on-surface">{label}</h3>
        <p className="text-on-surface-variant text-sm">{description}</p>
      </div>
      <label className="relative inline-flex items-center cursor-pointer shrink-0">
        <input
          type="checkbox"
          className="sr-only peer"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
        />
        <div className="w-13 h-7 bg-surface-variant rounded-full peer-checked:after:translate-x-6 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border after:border-black/10 after:rounded-full after:h-6 after:w-6 after:transition-all peer-checked:bg-primary" />
      </label>
    </div>
  );
}
