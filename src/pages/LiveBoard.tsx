import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  Eye,
  Hash,
  Image as ImageIcon,
  Link2,
  Lock,
  LogOut,
  MessageSquare,
  MessageSquareText,
  Mic,
  Palette,
  PhoneCall,
  Pin,
  PinOff,
  Play,
  Plus,
  Settings,
  Shield,
  Trash2,
  Type,
  Unlock,
  Upload,
  Video,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { AudioPlayer, getAudioExtension } from "../components/AudioPlayer";
import { ConfirmModal } from "../components/ConfirmModal";
import { LiveCallBar } from "../components/LiveCallBar";
import { StatusViewer } from "../components/StatusViewer";
import { VideoRecorder } from "../components/VideoRecorder";
import { VoiceRecorder } from "../components/VoiceRecorder";
import {
  subscribeToCallParticipants,
  type CallParticipant,
} from "../lib/call";
import { buildDownloadUrl } from "../lib/cloudinary";
import {
  addBoardAudio,
  addBoardComment,
  addBoardImage,
  addBoardNote,
  addBoardVideo,
  clearAllBoardItems,
  clearPrompt,
  deleteBoardItem,
  endRoom,
  getParticipantId,
  getStoredDisplayName,
  isUserHost,
  leaveRoom,
  NOTE_COLORS,
  pinItem,
  REACTION_META,
  saveRecentBoard,
  setPrompt,
  storeDisplayName,
  subscribeToBoardItems,
  subscribeToParticipants,
  subscribeToRoom,
  toggleReaction,
  totalComments,
  unpinItem,
  updateRoomSettings,
  upsertParticipant,
  type BoardComment,
  type BoardItem,
  type NoteColor,
  type Participant,
  type ReactionType,
  type Room,
} from "../lib/board";
import { resolveRoomTheme, ROOM_THEMES, useApplyTheme } from "../lib/theme";
import { cn } from "../lib/utils";

const relativeTimeFormatter = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

function formatRelativeTime(timestamp?: number) {
  if (!timestamp) return "Just now";
  const diffMs = timestamp - Date.now();
  const diffMinutes = Math.round(diffMs / 60000);
  if (Math.abs(diffMinutes) < 1) return "Just now";
  if (Math.abs(diffMinutes) < 60) return relativeTimeFormatter.format(diffMinutes, "minute");
  const diffHours = Math.round(diffMinutes / 60);
  if (Math.abs(diffHours) < 24) return relativeTimeFormatter.format(diffHours, "hour");
  const diffDays = Math.round(diffHours / 24);
  return relativeTimeFormatter.format(diffDays, "day");
}

function sanitizeFilePart(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "post";
}

function noteColorClass(color?: NoteColor) {
  const match = NOTE_COLORS.find((c) => c.id === color);
  return match?.bg ?? "bg-[#fbf0be]";
}

export default function LiveBoard() {
  const { id } = useParams();
  const navigate = useNavigate();
  const roomId = id ?? "";

  const [room, setRoom] = useState<Room | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [items, setItems] = useState<BoardItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [isHostPanelOpen, setIsHostPanelOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const [newItemType, setNewItemType] = useState<"note" | "image" | "audio" | "video">("note");
  const [newContent, setNewContent] = useState("");
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageCaption, setImageCaption] = useState("");
  const [recordedAudio, setRecordedAudio] = useState<{ blob: Blob; durationSec: number } | null>(null);
  const [recordedVideo, setRecordedVideo] = useState<{ blob: Blob; durationSec: number } | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [noteColor, setNoteColor] = useState<NoteColor>("yellow");
  const [selectedLane, setSelectedLane] = useState("");
  const [isPosting, setIsPosting] = useState(false);

  const [activeImage, setActiveImage] = useState<BoardItem | null>(null);
  const [activeStatusIndex, setActiveStatusIndex] = useState<number | null>(null);
  const [activeCommentItemId, setActiveCommentItemId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState("");
  const [isSendingComment, setIsSendingComment] = useState(false);

  const [viewScale, setViewScale] = useState(1);
  const [isEditingPrompt, setIsEditingPrompt] = useState(false);
  const [promptDraft, setPromptDraft] = useState("");
  const [activeLane, setActiveLane] = useState("");

  const [pendingDeleteItemId, setPendingDeleteItemId] = useState<string | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [confirmEndOpen, setConfirmEndOpen] = useState(false);
  const [callParticipants, setCallParticipants] = useState<CallParticipant[]>([]);
  const [isInCall, setIsInCall] = useState(false);

  const prevParticipantCount = useRef(0);
  const lastPresenceKeyRef = useRef("");
  const toastTimerRef = useRef<number | undefined>(undefined);

  const storedName = useMemo(
    () => (roomId ? getStoredDisplayName(roomId) : ""),
    [roomId],
  );
  const [displayName, setDisplayName] = useState(storedName);
  const [showNamePrompt, setShowNamePrompt] = useState(false);
  const [promptName, setPromptName] = useState("");

  const myParticipantId = useMemo(
    () => (roomId ? getParticipantId(roomId) : null),
    [roomId],
  );

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(""), 3000);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const isHost = useMemo(() => isUserHost(room, roomId), [room, roomId]);
  const activeTheme = resolveRoomTheme(room?.theme);
  useApplyTheme(activeTheme);
  const effectName = displayName || storedName || "Guest";
  const isLocked = room?.lockedBoard ?? false;
  const canPost = Boolean(room?.isOpen) && (Boolean(room?.allowPosts) || isHost);
  const visibleParticipants = participants.slice(0, 5);

  const displayAuthor = useCallback(
    (author: string) => (room?.anonymousMode ? "Anonymous" : author),
    [room?.anonymousMode],
  );

  // Close overlays on Escape
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setIsShareOpen(false);
      setIsHostPanelOpen(false);
      setActiveImage(null);
      setActiveCommentItemId(null);
      setIsEditingPrompt(false);
      setIsAddModalOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (roomId && !storedName) {
      setShowNamePrompt(true);
    }
  }, [roomId, storedName]);

  useEffect(() => {
    if (!roomId) {
      setError("We couldn't find that gathering.");
      setIsLoading(false);
      return;
    }

    setError("");
    setIsLoading(true);

    const unsubRoom = subscribeToRoom(
      roomId,
      (nextRoom) => {
        setRoom(nextRoom);
        if (!nextRoom) {
          setError("That gathering doesn't exist yet.");
          setIsLoading(false);
        }
      },
      (roomError) => setError(roomError.message),
    );

    const unsubItems = subscribeToBoardItems(
      roomId,
      (nextItems) => {
        setItems(nextItems.filter((item) => !item.hidden));
        setIsLoading(false);
      },
      (itemsError) => {
        setError(itemsError.message);
        setIsLoading(false);
      },
    );

    const unsubParticipants = subscribeToParticipants(
      roomId,
      (nextParticipants) => setParticipants(nextParticipants),
      (participantError) => setError(participantError.message),
    );

    const unsubCall = subscribeToCallParticipants(roomId, setCallParticipants);

    return () => {
      unsubRoom();
      unsubItems();
      unsubParticipants();
      unsubCall();
    };
  }, [roomId]);

  // Register presence once per room/name pair without overwriting existing host role
  const roomLoaded = Boolean(room?.id);
  const roomHostFlag = room ? isUserHost(room, roomId) : false;
  useEffect(() => {
    if (!roomId || !roomLoaded) return;
    const presenceKey = `${roomId}:${effectName}:${roomHostFlag ? "host" : "auto"}`;
    if (lastPresenceKeyRef.current === presenceKey) return;
    lastPresenceKeyRef.current = presenceKey;
    const role: "host" | "guest" | undefined = roomHostFlag ? "host" : undefined;
    void upsertParticipant(roomId, effectName, role).catch(() => {
      lastPresenceKeyRef.current = "";
    });
  }, [effectName, roomHostFlag, roomId, roomLoaded]);

  // Save to recent boards only when identifying fields change
  const roomMetaId = room?.id ?? "";
  const roomMetaName = room?.name ?? "";
  const roomMetaCode = room?.shortCode ?? "";
  useEffect(() => {
    if (roomMetaId && roomMetaName) {
      saveRecentBoard({ id: roomMetaId, name: roomMetaName, shortCode: roomMetaCode });
    }
  }, [roomMetaCode, roomMetaId, roomMetaName]);

  // Join toast
  useEffect(() => {
    if (
      prevParticipantCount.current > 0 &&
      participants.length > prevParticipantCount.current
    ) {
      const newest = participants[participants.length - 1];
      if (newest && newest.id !== myParticipantId) {
        showToast(`${newest.name} joined the fire`);
      }
    }
    prevParticipantCount.current = participants.length;
  }, [myParticipantId, participants, showToast]);

  // Clear activeLane filter if lane gets deleted
  useEffect(() => {
    if (activeLane && room && !room.lanes.includes(activeLane)) {
      setActiveLane("");
    }
  }, [activeLane, room]);

  // Image preview URL lifecycle
  useEffect(() => {
    if (!selectedImage) {
      setImagePreview(null);
      return;
    }
    const url = URL.createObjectURL(selectedImage);
    setImagePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedImage]);

  const handleNameSubmit = useCallback(async () => {
    const trimmed = promptName.trim();
    if (!trimmed || !roomId) return;

    storeDisplayName(roomId, trimmed);
    setDisplayName(trimmed);
    setShowNamePrompt(false);

    try {
      const role: "host" | "guest" | undefined = isUserHost(room, roomId) ? "host" : undefined;
      await upsertParticipant(roomId, trimmed, role);
    } catch {
      // Name is still saved locally.
    }
  }, [promptName, room, roomId]);

  const canManageItem = useCallback(
    (item: BoardItem) => {
      if (isHost) return true;
      const participantMatches = Boolean(
        item.participantId && myParticipantId && item.participantId === myParticipantId,
      );
      if (item.participantId) return participantMatches;
      return (
        Boolean(item.author) &&
        item.author.trim().toLowerCase() === effectName.trim().toLowerCase()
      );
    },
    [effectName, isHost, myParticipantId],
  );

  const filteredItems = useMemo(() => {
    if (!activeLane) return items;
    return items.filter((item) => item.lane === activeLane);
  }, [activeLane, items]);

  const videoMoments = useMemo(
    () =>
      items
        .filter((item) => item.type === "video" && item.videoUrl)
        .sort((left, right) => (right.createdAt ?? 0) - (left.createdAt ?? 0)),
    [items],
  );

  const organizedSections = useMemo(() => {
    const sortedItems = [...filteredItems].sort((left, right) => {
      if (room?.pinnedItemId === left.id) return -1;
      if (room?.pinnedItemId === right.id) return 1;
      return (right.createdAt ?? 0) - (left.createdAt ?? 0);
    });

    if (room?.lanes && room.lanes.length > 0) {
      const laneOrder = activeLane ? [activeLane] : room.lanes;
      const sections = laneOrder.map((lane) => ({
        id: lane,
        title: lane,
        items: sortedItems.filter((item) => item.lane === lane),
      }));

      const unassigned = sortedItems.filter((item) => !item.lane);
      if (unassigned.length > 0 && !activeLane) {
        sections.push({
          id: "general",
          title: "General",
          items: unassigned,
        });
      }

      return sections.filter((section) => section.items.length > 0);
    }

    return [
      {
        id: "all-posts",
        title: "Latest Shared",
        items: sortedItems,
      },
    ];
  }, [activeLane, filteredItems, room?.lanes, room?.pinnedItemId]);

  const pinnedItem = useMemo(() => {
    if (!room?.pinnedItemId) return null;
    return items.find((item) => item.id === room.pinnedItemId) ?? null;
  }, [items, room?.pinnedItemId]);

  const activeCommentItem = useMemo(
    () => items.find((item) => item.id === activeCommentItemId) ?? null,
    [activeCommentItemId, items],
  );

  const shareUrl =
    typeof window !== "undefined" ? `${window.location.origin}/join/${roomId}` : "";

  const copyText = async (value: string, onSuccess: () => void) => {
    try {
      await navigator.clipboard.writeText(value);
      onSuccess();
    } catch {
      const input = document.createElement("input");
      input.value = value;
      document.body.appendChild(input);
      input.select();
      document.execCommand("copy");
      document.body.removeChild(input);
      onSuccess();
    }
  };

  const handleCopyLink = () => {
    void copyText(shareUrl, () => {
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    });
  };

  const handleCopyCode = () => {
    if (!room?.shortCode) return;
    void copyText(room.shortCode, () => {
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    });
  };

  const handleAddItem = async () => {
    if (!roomId || !room || !room.isOpen) return;
    if (!canPost) return;

    const shouldQueue = room.requireApproval && !isHost;
    setIsPosting(true);
    setUploadProgress(null);
    setError("");

    try {
      if (newItemType === "note") {
        if (!newContent.trim()) throw new Error("Write something before posting your note.");
        await addBoardNote(
          {
            roomId,
            content: newContent.trim(),
            author: effectName,
            color: noteColor,
            lane: selectedLane,
          },
          shouldQueue,
        );
      } else if (newItemType === "image") {
        if (!selectedImage) throw new Error("Choose an image before posting.");
        await addBoardImage(
          {
            roomId,
            file: selectedImage,
            caption: imageCaption.trim(),
            author: effectName,
            lane: selectedLane,
            onProgress: (percent) => setUploadProgress(percent),
          },
          shouldQueue,
        );
      } else if (newItemType === "audio") {
        if (!recordedAudio) throw new Error("Record or choose a voice note first.");
        await addBoardAudio(
          {
            roomId,
            blob: recordedAudio.blob,
            durationSec: recordedAudio.durationSec,
            caption: imageCaption.trim(),
            author: effectName,
            lane: selectedLane,
          },
          shouldQueue,
        );
      } else {
        if (!recordedVideo) throw new Error("Record or choose a short video first.");
        await addBoardVideo(
          {
            roomId,
            blob: recordedVideo.blob,
            durationSec: recordedVideo.durationSec,
            caption: imageCaption.trim(),
            author: effectName,
            lane: selectedLane,
            onProgress: (percent) => setUploadProgress(percent),
          },
          shouldQueue,
        );
      }

      setNewContent("");
      setSelectedImage(null);
      setImageCaption("");
      setRecordedAudio(null);
      setRecordedVideo(null);
      setUploadProgress(null);
      setNoteColor("yellow");
      setSelectedLane("");
      setIsAddModalOpen(false);
      showToast(shouldQueue ? "Submitted for host review." : "Shared to the fire.");
    } catch (postError) {
      setError(postError instanceof Error ? postError.message : "We couldn't post right now.");
      setIsAddModalOpen(false);
    } finally {
      setIsPosting(false);
      setUploadProgress(null);
    }
  };

  const handleLeaveBoard = useCallback(async () => {
    if (!roomId) {
      navigate("/");
      return;
    }
    try {
      await leaveRoom(roomId);
    } catch {
      // Still leave locally.
    }
    navigate("/");
  }, [navigate, roomId]);

  const handleReaction = async (itemId: string, reaction: ReactionType) => {
    if (!roomId || !myParticipantId) return;
    try {
      await toggleReaction(roomId, itemId, myParticipantId, reaction);
    } catch {
      showToast("Couldn't save that reaction. Try again.");
    }
  };

  const handleSavePrompt = async () => {
    if (!roomId) return;
    const text = promptDraft.trim();
    if (text) {
      await setPrompt(roomId, text);
      showToast("Prompt updated.");
    } else {
      await clearPrompt(roomId);
      showToast("Prompt cleared.");
    }
    setIsEditingPrompt(false);
  };

  const handleSubmitComment = useCallback(async () => {
    if (!roomId || !activeCommentItem) return;
    setIsSendingComment(true);
    try {
      await addBoardComment(roomId, activeCommentItem.id, {
        author: effectName,
        content: commentDraft,
      });
      setCommentDraft("");
    } catch (commentError) {
      showToast(
        commentError instanceof Error
          ? commentError.message
          : "We couldn't send that comment right now.",
      );
    } finally {
      setIsSendingComment(false);
    }
  }, [activeCommentItem, commentDraft, effectName, roomId, showToast]);

  const handleConfirmDelete = async () => {
    if (!pendingDeleteItemId || !roomId) return;
    try {
      await deleteBoardItem(roomId, pendingDeleteItemId);
      if (room?.pinnedItemId === pendingDeleteItemId) {
        await unpinItem(roomId);
      }
      showToast("Post removed.");
    } catch {
      showToast("Couldn't delete that post.");
    } finally {
      setPendingDeleteItemId(null);
    }
  };

  const handleConfirmClear = async () => {
    if (!roomId) return;
    try {
      await clearAllBoardItems(roomId);
      await unpinItem(roomId);
      showToast("Board cleared.");
    } catch {
      showToast("Couldn't clear the board.");
    } finally {
      setConfirmClearOpen(false);
    }
  };

  const handleConfirmEnd = async () => {
    if (!roomId) return;
    try {
      await endRoom(roomId);
      setConfirmEndOpen(false);
      navigate(`/summary/${roomId}`);
    } catch {
      showToast("Couldn't close the room.");
      setConfirmEndOpen(false);
    }
  };

  return (
    <div
      data-theme={activeTheme}
      className="min-h-[100svh] bg-surface ember-dot-bg text-on-surface flex flex-col font-body transition-colors duration-300"
    >
      {/* Sticky top header */}
      <header className="sticky top-0 z-30 border-b border-outline-variant/15 bg-surface/90 backdrop-blur-xl px-3 pt-[max(0.7rem,env(safe-area-inset-top))] pb-3 sm:px-6">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={handleLeaveBoard}
              aria-label="Leave gathering"
              className="inline-flex h-10 w-10 sm:w-auto sm:px-3.5 items-center justify-center gap-1.5 rounded-full bg-surface-container-low border border-outline-variant/20 text-xs font-bold uppercase tracking-[0.14em] text-on-surface-variant hover:bg-surface-variant transition-colors shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Leave</span>
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-headline font-bold text-lg sm:text-2xl text-on-surface truncate">
                  {room?.name ?? "Loading..."}
                </h1>
                {room?.shortCode ? (
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    title="Copy room code"
                    className="inline-flex items-center gap-1 rounded-full bg-primary-container/35 px-2.5 py-0.5 text-[10px] sm:text-[11px] font-bold tracking-[0.16em] text-primary hover:bg-primary-container/55 transition-colors cursor-pointer shrink-0"
                  >
                    <Hash className="w-3 h-3" />
                    {copiedCode ? "COPIED" : room.shortCode}
                  </button>
                ) : null}
              </div>
              <div className="flex items-center gap-2 text-xs text-on-surface-variant">
                <div className="flex -space-x-1.5">
                  {visibleParticipants.map((p) => (
                    <div
                      key={p.id}
                      title={p.name}
                      className="w-5 h-5 rounded-full bg-primary-container border border-surface flex items-center justify-center text-[9px] font-bold text-on-primary-container"
                    >
                      {p.name.charAt(0).toUpperCase()}
                    </div>
                  ))}
                </div>
                <span className="font-medium">
                  {participants.length} here
                </span>
                {room && !room.isOpen ? (
                  <span className="rounded-full bg-error/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-error">
                    Ended
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 relative">
            {/* Voice Circle / Live Call button */}
            {room?.isOpen ? (
              <button
                type="button"
                onClick={() => setIsInCall((active) => !active)}
                aria-label={isInCall ? "Leave voice circle" : "Join voice circle"}
                title="Live Voice Circle"
                className={cn(
                  "inline-flex h-9 sm:h-10 min-w-9 items-center justify-center gap-1.5 rounded-full border px-2.5 sm:px-3 text-xs font-bold transition-colors shadow-sm cursor-pointer",
                  isInCall
                    ? "bg-primary text-on-primary border-primary"
                    : callParticipants.length > 0
                      ? "bg-primary-container/35 text-primary border-primary/35 hover:bg-primary-container/55"
                      : "bg-surface-container-lowest text-on-surface border-outline-variant/20 hover:bg-surface-variant",
                )}
              >
                <PhoneCall className="w-4 h-4 shrink-0" />
                {callParticipants.length > 0 ? (
                  <span className="tabular-nums">{callParticipants.length}</span>
                ) : (
                  <span className="hidden sm:inline">Call</span>
                )}
              </button>
            ) : null}

            {/* Share button */}
            <button
              type="button"
              onClick={() => {
                setIsShareOpen((v) => !v);
                setIsHostPanelOpen(false);
              }}
              aria-label="Share gathering link"
              className="inline-flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full bg-surface-container-lowest border border-outline-variant/20 text-on-surface hover:bg-surface-variant transition-colors shadow-sm cursor-pointer"
            >
              <Link2 className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
            </button>

            {isShareOpen ? (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setIsShareOpen(false)}
                />
                <div className="absolute top-full right-0 mt-2 w-80 max-w-[calc(100vw-1.5rem)] rounded-2xl border border-outline-variant/20 bg-surface-container-lowest shadow-xl z-50 p-4 animate-ember-in">
                  <p className="text-xs font-bold uppercase tracking-[0.2em] text-on-surface-variant mb-3">
                    Invite Link
                  </p>
                  <div className="flex gap-2 mb-3">
                    <input
                      type="text"
                      readOnly
                      value={shareUrl}
                      className="flex-1 min-w-0 bg-surface-container-low rounded-xl px-3 py-2 text-sm text-on-surface outline-none truncate"
                    />
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      className="bg-primary text-on-primary px-3 py-2 rounded-xl text-sm font-bold hover:bg-primary-dim transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      {copiedLink ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                      {copiedLink ? "Copied" : "Copy"}
                    </button>
                  </div>
                  {room?.shortCode ? (
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="flex w-full items-center justify-between gap-2 bg-surface-container-low hover:bg-surface-variant rounded-xl px-3.5 py-2.5 transition-colors cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2 text-sm font-medium text-on-surface-variant">
                        <Hash className="w-4 h-4 text-primary" />
                        Room Code
                      </span>
                      <span className="inline-flex items-center gap-2 text-lg font-bold text-primary tracking-[0.2em]">
                        {copiedCode ? "COPIED" : room.shortCode}
                        <Copy className="w-3.5 h-3.5" />
                      </span>
                    </button>
                  ) : null}
                </div>
              </>
            ) : null}

            {/* Host Controls */}
            {isHost ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setIsHostPanelOpen((v) => !v);
                    setIsShareOpen(false);
                  }}
                  aria-label="Host controls"
                  className="inline-flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full bg-surface-container-lowest border border-outline-variant/20 text-on-surface hover:bg-surface-variant transition-colors shadow-sm cursor-pointer"
                >
                  <Settings className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmEndOpen(true)}
                  className="hidden sm:inline-flex items-center bg-primary text-on-primary px-5 py-2.5 rounded-full font-bold text-sm hover:bg-primary-dim transition-colors shadow-sm cursor-pointer"
                >
                  End Event
                </button>

                {isHostPanelOpen ? (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setIsHostPanelOpen(false)}
                    />
                    <div className="absolute top-full right-0 mt-2 w-72 max-w-[calc(100vw-1.5rem)] rounded-2xl border border-outline-variant/20 bg-surface-container-lowest shadow-xl z-50 overflow-hidden animate-ember-in">
                      <div className="px-4 py-3 border-b border-outline-variant/15">
                        <p className="text-xs font-bold uppercase tracking-[0.2em] text-on-surface-variant">
                          Host Controls
                        </p>
                      </div>
                      <div className="p-2 space-y-0.5 max-h-[75svh] overflow-y-auto">
                        <button
                          type="button"
                          onClick={() =>
                            roomId && updateRoomSettings(roomId, { allowPosts: !room?.allowPosts })
                          }
                          className="flex w-full items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-on-surface hover:bg-surface-variant transition-colors text-left cursor-pointer"
                        >
                          {room?.allowPosts ? (
                            <Lock className="w-4 h-4 text-on-surface-variant" />
                          ) : (
                            <Unlock className="w-4 h-4 text-primary" />
                          )}
                          {room?.allowPosts ? "Pause posting" : "Allow posting"}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            roomId &&
                            updateRoomSettings(roomId, { lockedBoard: !room?.lockedBoard })
                          }
                          className="flex w-full items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-on-surface hover:bg-surface-variant transition-colors text-left cursor-pointer"
                        >
                          {room?.lockedBoard ? (
                            <Unlock className="w-4 h-4 text-primary" />
                          ) : (
                            <Lock className="w-4 h-4 text-on-surface-variant" />
                          )}
                          {room?.lockedBoard ? "Unlock interactions" : "Lock board"}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            roomId &&
                            updateRoomSettings(roomId, { anonymousMode: !room?.anonymousMode })
                          }
                          className="flex w-full items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-on-surface hover:bg-surface-variant transition-colors text-left cursor-pointer"
                        >
                          <Type className="w-4 h-4 text-on-surface-variant" />
                          {room?.anonymousMode ? "Show author names" : "Anonymous mode"}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            roomId &&
                            updateRoomSettings(roomId, {
                              requireApproval: !room?.requireApproval,
                            })
                          }
                          className="flex w-full items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-on-surface hover:bg-surface-variant transition-colors text-left cursor-pointer"
                        >
                          <Shield className="w-4 h-4 text-on-surface-variant" />
                          {room?.requireApproval ? "Auto-approve posts" : "Require approval"}
                        </button>

                        {/* Quick theme switcher */}
                        <div className="px-3 py-2">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-on-surface-variant mb-2">
                            Atmosphere
                          </p>
                          <div className="grid grid-cols-3 gap-1.5">
                            {ROOM_THEMES.map((t) => (
                              <button
                                key={t.id}
                                type="button"
                                onClick={() => roomId && updateRoomSettings(roomId, { theme: t.id })}
                                className={cn(
                                  "rounded-lg px-2 py-1.5 text-xs font-bold border transition-colors cursor-pointer",
                                  activeTheme === t.id
                                    ? "border-primary bg-primary/15 text-primary"
                                    : "border-outline-variant/25 text-on-surface-variant hover:bg-surface-variant",
                                )}
                              >
                                {t.name}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="h-px bg-outline-variant/15 my-1" />
                        <button
                          type="button"
                          onClick={() => {
                            setIsEditingPrompt(true);
                            setPromptDraft(room?.prompt ?? "");
                            setIsHostPanelOpen(false);
                          }}
                          className="flex w-full items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-on-surface hover:bg-surface-variant transition-colors text-left cursor-pointer"
                        >
                          <MessageSquareText className="w-4 h-4 text-primary" />
                          {room?.prompt ? "Edit prompt" : "Set a prompt"}
                        </button>
                        <Link
                          to={`/board/${roomId}/moderation`}
                          onClick={() => setIsHostPanelOpen(false)}
                          className="flex w-full items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-on-surface hover:bg-surface-variant transition-colors text-left"
                        >
                          <Settings className="w-4 h-4 text-on-surface-variant" />
                          Event Control & Lanes
                        </Link>
                        <Link
                          to={`/summary/${roomId}`}
                          onClick={() => setIsHostPanelOpen(false)}
                          className="flex w-full items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-on-surface hover:bg-surface-variant transition-colors text-left"
                        >
                          <Eye className="w-4 h-4 text-on-surface-variant" />
                          View Recap
                        </Link>
                        <div className="h-px bg-outline-variant/15 my-1" />
                        <button
                          type="button"
                          onClick={() => {
                            setIsHostPanelOpen(false);
                            setConfirmClearOpen(true);
                          }}
                          className="flex w-full items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-error hover:bg-error/10 transition-colors text-left cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                          Clear board
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsHostPanelOpen(false);
                            setConfirmEndOpen(true);
                          }}
                          className="flex w-full items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-bold text-error hover:bg-error/10 transition-colors text-left cursor-pointer"
                        >
                          <LogOut className="w-4 h-4" />
                          End event
                        </button>
                      </div>
                    </div>
                  </>
                ) : null}
              </>
            ) : null}
          </div>
        </div>
      </header>

      {/* Main content area — non-overlapping stacked flow */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 pt-4 pb-28 sm:pb-32 space-y-4 sm:space-y-5">
        {/* Status / error banner */}
        {error ? (
          <div className="rounded-2xl border border-error/25 bg-error/10 px-5 py-4 text-sm text-error">
            {error}
          </div>
        ) : null}

        {/* Active Voice Circle banner when others are live */}
        {!isInCall && callParticipants.length > 0 && room?.isOpen ? (
          <div className="rounded-2xl border border-primary/30 bg-primary-container/20 px-4 py-3 flex items-center justify-between gap-3 animate-ember-in">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="relative flex h-2.5 w-2.5 shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-primary" />
              </span>
              <p className="text-sm font-medium text-on-surface truncate">
                {callParticipants.length} {callParticipants.length === 1 ? "person is" : "people are"} in the live voice circle
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsInCall(true)}
              className="rounded-full bg-primary px-4 py-1.5 text-xs font-bold text-on-primary hover:bg-primary-dim transition-colors shrink-0 cursor-pointer"
            >
              Join
            </button>
          </div>
        ) : null}

        {/* Active prompt banner */}
        {room?.prompt ? (
          <div className="rounded-2xl border border-primary/25 bg-primary-container/30 px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 animate-ember-in">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-primary">
                Live Prompt
              </p>
              <p className="mt-0.5 font-headline text-lg sm:text-xl font-bold text-on-surface">
                {room.prompt}
              </p>
            </div>
            {isHost ? (
              <button
                type="button"
                onClick={() => {
                  setPromptDraft(room.prompt);
                  setIsEditingPrompt(true);
                }}
                className="self-start sm:self-center rounded-full bg-surface-container-lowest/80 px-3.5 py-1.5 text-xs font-bold text-on-surface hover:bg-surface-container-lowest transition-colors cursor-pointer shrink-0"
              >
                Edit
              </button>
            ) : null}
          </div>
        ) : null}

        {/* Controls row: lane filters + desktop scale */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {room?.lanes && room.lanes.length > 0 ? (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 max-w-full">
              <button
                type="button"
                onClick={() => setActiveLane("")}
                className={cn(
                  "px-4 py-2 rounded-full text-xs font-bold transition-colors whitespace-nowrap cursor-pointer border",
                  !activeLane
                    ? "bg-primary text-on-primary border-primary"
                    : "bg-surface-container-lowest text-on-surface-variant border-outline-variant/20 hover:bg-surface-variant",
                )}
              >
                All ({items.length})
              </button>
              {room.lanes.map((lane) => {
                const count = items.filter((item) => item.lane === lane).length;
                return (
                  <button
                    key={lane}
                    type="button"
                    onClick={() => setActiveLane(lane)}
                    className={cn(
                      "px-4 py-2 rounded-full text-xs font-bold transition-colors whitespace-nowrap cursor-pointer border",
                      activeLane === lane
                        ? "bg-primary text-on-primary border-primary"
                        : "bg-surface-container-lowest text-on-surface-variant border-outline-variant/20 hover:bg-surface-variant",
                    )}
                  >
                    {lane} ({count})
                  </button>
                );
              })}
            </div>
          ) : (
            <div />
          )}

          {/* Desktop zoom */}
          <div className="hidden lg:inline-flex items-center gap-1 rounded-full border border-outline-variant/20 bg-surface-container-lowest/90 px-2 py-1 shadow-sm">
            <button
              type="button"
              onClick={() => setViewScale((s) => Math.max(0.85, Number((s - 0.05).toFixed(2))))}
              aria-label="Zoom out"
              className="rounded-full p-1.5 text-on-surface hover:bg-surface-variant transition-colors cursor-pointer"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <span className="min-w-11 text-center text-xs font-bold tabular-nums text-on-surface-variant">
              {Math.round(viewScale * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setViewScale((s) => Math.min(1.15, Number((s + 0.05).toFixed(2))))}
              aria-label="Zoom in"
              className="rounded-full p-1.5 text-on-surface hover:bg-surface-variant transition-colors cursor-pointer"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Locked / paused notices */}
        {!isHost && (isLocked || !room?.allowPosts) && room?.isOpen ? (
          <div className="inline-flex items-center gap-2 rounded-full border border-outline-variant/20 bg-surface-container-lowest px-4 py-2 text-xs font-bold text-on-surface-variant shadow-sm">
            <Lock className="w-3.5 h-3.5" />
            {!room?.allowPosts
              ? "Posting is paused for a moment."
              : "Board interactions are locked by the host."}
          </div>
        ) : null}

        {/* WhatsApp-style Moments Strip (shows when video moments exist) */}
        {!isLoading && videoMoments.length > 0 ? (
          <section className="rounded-3xl border border-outline-variant/20 bg-surface-container-lowest/80 px-4 py-3.5 shadow-sm">
            <div className="flex items-center justify-between mb-2.5">
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-primary inline-flex items-center gap-1.5">
                <Video className="w-3.5 h-3.5" /> Moments ({videoMoments.length})
              </p>
              {canPost ? (
                <button
                  type="button"
                  onClick={() => {
                    setNewItemType("video");
                    setIsAddModalOpen(true);
                  }}
                  className="text-xs font-bold text-on-surface-variant hover:text-primary cursor-pointer"
                >
                  + Add yours
                </button>
              ) : null}
            </div>
            <div className="flex items-center gap-3 overflow-x-auto no-scrollbar pb-1">
              {videoMoments.map((moment, idx) => {
                const label = displayAuthor(moment.author);
                return (
                  <button
                    key={moment.id}
                    type="button"
                    onClick={() => setActiveStatusIndex(idx)}
                    className="flex flex-col items-center gap-1.5 shrink-0 w-18 group cursor-pointer"
                  >
                    <div className="relative p-[2.5px] rounded-full bg-gradient-to-tr from-[#a83c10] via-[#ee8243] to-[#fbe6b8]">
                      <div className="h-14 w-14 rounded-full bg-[#18201a] text-[#f2ece1] border-2 border-surface flex items-center justify-center relative overflow-hidden">
                        {moment.posterUrl ? (
                          <img
                            src={moment.posterUrl}
                            alt={`${label}'s moment`}
                            className="h-full w-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <span className="font-headline font-bold text-lg">
                            {label.charAt(0).toUpperCase()}
                          </span>
                        )}
                        <span className="absolute bottom-0.5 right-0.5 h-4 w-4 rounded-full bg-[#ee8243] text-[#1c0f06] flex items-center justify-center">
                          <Play className="h-2.5 w-2.5 fill-current ml-[1px]" />
                        </span>
                      </div>
                    </div>
                    <span className="text-[11px] font-semibold text-on-surface truncate w-full text-center">
                      {label}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        ) : null}

        {/* Loading state */}
        {isLoading ? (
          <div className="rounded-[2rem] border border-outline-variant/20 bg-surface-container-lowest/90 px-6 py-12 text-center text-on-surface-variant shadow-sm">
            Gathering around the fire...
          </div>
        ) : null}

        {/* Pinned featured item */}
        {!isLoading && pinnedItem ? (
          <section className="rounded-[2rem] border-2 border-primary/35 bg-primary-container/15 p-4 sm:p-5 animate-ember-in">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-primary">
                <Pin className="w-3.5 h-3.5" /> Pinned Highlight
              </div>
              {isHost ? (
                <button
                  type="button"
                  onClick={() => unpinItem(roomId)}
                  className="inline-flex items-center gap-1 rounded-full bg-surface-container-lowest/80 px-3 py-1 text-xs font-bold text-on-surface hover:bg-surface-container-lowest cursor-pointer"
                >
                  <PinOff className="w-3.5 h-3.5" /> Unpin
                </button>
              ) : null}
            </div>
            {pinnedItem.type === "note" ? (
              <p className="font-headline text-xl sm:text-2xl font-medium text-on-surface leading-snug">
                {pinnedItem.content}
              </p>
            ) : pinnedItem.type === "audio" && pinnedItem.audioUrl ? (
              <div className="space-y-2.5">
                <AudioPlayer
                  id={`pinned-${pinnedItem.id}`}
                  src={pinnedItem.audioUrl}
                  durationSec={pinnedItem.durationSec}
                  downloadName={`ember-voice-${sanitizeFilePart(displayAuthor(pinnedItem.author))}-${pinnedItem.id}.${getAudioExtension(pinnedItem.audioUrl)}`}
                />
                {pinnedItem.caption ? (
                  <p className="text-sm text-on-surface leading-relaxed">{pinnedItem.caption}</p>
                ) : null}
              </div>
            ) : pinnedItem.type === "video" && pinnedItem.videoUrl ? (
              <div className="flex flex-col sm:flex-row gap-4 items-start">
                <video
                  src={pinnedItem.videoUrl}
                  poster={pinnedItem.posterUrl || undefined}
                  controls
                  playsInline
                  preload="metadata"
                  className="w-full sm:w-64 max-h-56 rounded-2xl bg-black object-contain shrink-0"
                />
                {pinnedItem.caption ? (
                  <p className="text-base text-on-surface leading-relaxed">{pinnedItem.caption}</p>
                ) : null}
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row gap-4 items-start">
                <button
                  type="button"
                  onClick={() => setActiveImage(pinnedItem)}
                  className="w-full sm:w-56 overflow-hidden rounded-2xl shrink-0 cursor-pointer"
                >
                  <img
                    src={pinnedItem.imageUrl}
                    alt={pinnedItem.caption || `${displayAuthor(pinnedItem.author)}'s photo`}
                    className="w-full h-44 sm:h-36 object-cover rounded-2xl"
                    referrerPolicy="no-referrer"
                  />
                </button>
                <div className="min-w-0 flex-1">
                  {pinnedItem.caption ? (
                    <p className="text-base text-on-surface leading-relaxed">
                      {pinnedItem.caption}
                    </p>
                  ) : null}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveImage(pinnedItem)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-surface-container-lowest px-3.5 py-2 text-xs font-bold text-on-surface hover:bg-surface-variant cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" /> View
                    </button>
                    <a
                      href={buildDownloadUrl(pinnedItem.imageUrl)}
                      download={`ember-${sanitizeFilePart(displayAuthor(pinnedItem.author))}-${pinnedItem.id}.jpg`}
                      className="inline-flex items-center gap-1.5 rounded-full bg-surface-container-lowest px-3.5 py-2 text-xs font-bold text-on-surface hover:bg-surface-variant"
                    >
                      <Download className="h-3.5 w-3.5" /> Save
                    </a>
                  </div>
                </div>
              </div>
            )}
            <p className="mt-3 text-xs font-bold uppercase tracking-wider text-on-surface-variant">
              {displayAuthor(pinnedItem.author)} · {formatRelativeTime(pinnedItem.createdAt)}
            </p>
          </section>
        ) : null}

        {/* Empty state */}
        {!isLoading && !error && filteredItems.length === 0 ? (
          <div className="rounded-[2rem] border border-dashed border-outline-variant/40 bg-surface-container-lowest/75 px-6 py-16 text-center">
            <p className="font-headline text-2xl sm:text-3xl font-bold text-on-surface mb-2">
              {activeLane ? `Nothing in ${activeLane} yet.` : "The fire is lit."}
            </p>
            <p className="text-on-surface-variant mb-6 max-w-md mx-auto">
              Be the first to share a prayer, testimony, word of gratitude, or photo from the moment.
            </p>
            {canPost ? (
              <button
                type="button"
                onClick={() => setIsAddModalOpen(true)}
                className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3.5 text-sm font-bold text-on-primary hover:bg-primary-dim transition-colors shadow-sm cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Share the first post
              </button>
            ) : null}
          </div>
        ) : null}

        {/* Organized Lane Grid */}
        {!isLoading && !error && filteredItems.length > 0 ? (
          <div
            className="origin-top transition-transform duration-200 space-y-5 sm:space-y-6"
            style={{ transform: viewScale === 1 ? "none" : `scale(${viewScale})` }}
          >
            {organizedSections.map((section) => (
              <section
                key={section.id}
                className="rounded-[2rem] border border-outline-variant/20 bg-surface-container-lowest/75 p-3.5 sm:p-5 shadow-sm backdrop-blur-sm"
              >
                <div className="mb-3.5 sm:mb-4 flex items-center justify-between gap-3 px-1">
                  <div>
                    <h2 className="font-headline text-2xl font-bold text-on-surface">
                      {section.title}
                    </h2>
                    <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-on-surface-variant">
                      {section.items.length} post{section.items.length === 1 ? "" : "s"}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                  {section.items.map((item) => {
                    const canManage = canManageItem(item);
                    const myReaction = myParticipantId
                      ? item.reactedBy[myParticipantId]
                      : undefined;
                    const authorLabel = displayAuthor(item.author);

                    return (
                      <article
                        key={item.id}
                        className={cn(
                          "group flex flex-col justify-between rounded-2xl shadow-sm hover:shadow-md transition-shadow border border-black/5",
                          item.type === "note"
                            ? cn("p-4 sm:p-5 text-[#272219]", noteColorClass(item.color))
                            : "bg-surface-container-lowest p-3 border-outline-variant/15 text-on-surface",
                          room?.pinnedItemId === item.id ? "ring-2 ring-primary/45" : "",
                        )}
                      >
                        <div>
                          {/* Header row: lane badge + visible actions */}
                          <div className="flex items-center justify-between gap-2 mb-2.5">
                            <div className="flex items-center gap-1.5 min-w-0">
                              {item.lane ? (
                                <span
                                  className={cn(
                                    "inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider truncate",
                                    item.type === "note"
                                      ? "bg-black/8 text-[#272219]/80"
                                      : "bg-surface-container-low text-on-surface-variant",
                                  )}
                                >
                                  {item.lane}
                                </span>
                              ) : null}
                              {room?.pinnedItemId === item.id ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary">
                                  <Pin className="w-2.5 h-2.5" /> Pinned
                                </span>
                              ) : null}
                            </div>

                            {canManage ? (
                              <div className="flex items-center gap-1 shrink-0">
                                {isHost ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      room?.pinnedItemId === item.id
                                        ? unpinItem(roomId)
                                        : pinItem(roomId, item.id)
                                    }
                                    aria-label={
                                      room?.pinnedItemId === item.id ? "Unpin post" : "Pin post"
                                    }
                                    className={cn(
                                      "p-1.5 rounded-full transition-colors cursor-pointer",
                                      item.type === "note"
                                        ? "text-[#272219]/70 hover:bg-black/10"
                                        : "text-on-surface-variant hover:bg-surface-variant",
                                    )}
                                  >
                                    {room?.pinnedItemId === item.id ? (
                                      <PinOff className="w-3.5 h-3.5" />
                                    ) : (
                                      <Pin className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                ) : null}
                                <button
                                  type="button"
                                  onClick={() => setPendingDeleteItemId(item.id)}
                                  aria-label="Delete post"
                                  className={cn(
                                    "p-1.5 rounded-full transition-colors cursor-pointer",
                                    item.type === "note"
                                      ? "text-[#8b1e1e]/80 hover:bg-[#ad2f2f]/15"
                                      : "text-error hover:bg-error/10",
                                  )}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : null}
                          </div>

                          {/* Body */}
                          {item.type === "note" ? (
                            <p className="text-[0.98rem] sm:text-base font-medium leading-relaxed whitespace-pre-wrap break-words mb-3">
                              {item.content}
                            </p>
                          ) : item.type === "audio" && item.audioUrl ? (
                            <div className="mb-3 space-y-2.5">
                              <AudioPlayer
                                id={item.id}
                                src={item.audioUrl}
                                durationSec={item.durationSec}
                                downloadName={`ember-voice-${sanitizeFilePart(authorLabel)}-${item.id}.${getAudioExtension(item.audioUrl)}`}
                              />
                              {item.caption ? (
                                <p className="text-sm text-on-surface leading-snug">
                                  {item.caption}
                                </p>
                              ) : null}
                            </div>
                          ) : item.type === "video" && item.videoUrl ? (
                            <div className="mb-3 space-y-2.5">
                              <div className="relative overflow-hidden rounded-xl bg-black">
                                <video
                                  src={item.videoUrl}
                                  poster={item.posterUrl || undefined}
                                  controls
                                  playsInline
                                  preload="metadata"
                                  className="w-full max-h-60 object-contain rounded-xl bg-black"
                                />
                              </div>
                              {item.caption ? (
                                <p className="text-sm text-on-surface leading-snug">
                                  {item.caption}
                                </p>
                              ) : null}
                              <button
                                type="button"
                                onClick={() => {
                                  const idx = videoMoments.findIndex((m) => m.id === item.id);
                                  if (idx >= 0) setActiveStatusIndex(idx);
                                }}
                                className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-surface-container-low px-3 py-2 text-xs font-bold text-on-surface hover:bg-surface-variant transition-colors cursor-pointer"
                              >
                                <Play className="h-3.5 w-3.5" /> Open full screen
                              </button>
                            </div>
                          ) : (
                            <div className="mb-3">
                              <button
                                type="button"
                                onClick={() => setActiveImage(item)}
                                className="block w-full overflow-hidden rounded-xl cursor-pointer"
                              >
                                <img
                                  src={item.imageUrl}
                                  alt={item.caption || `${authorLabel}'s photo`}
                                  className="w-full h-48 sm:h-52 object-cover rounded-xl hover:scale-[1.02] transition-transform duration-300"
                                  referrerPolicy="no-referrer"
                                />
                              </button>
                              {item.caption ? (
                                <p className="mt-2.5 text-sm text-on-surface leading-snug">
                                  {item.caption}
                                </p>
                              ) : null}
                              <div className="mt-2.5 grid grid-cols-2 gap-2">
                                <button
                                  type="button"
                                  onClick={() => setActiveImage(item)}
                                  className="inline-flex items-center justify-center gap-1.5 rounded-full bg-surface-container-low px-3 py-2 text-xs font-bold text-on-surface hover:bg-surface-variant transition-colors cursor-pointer"
                                >
                                  <Eye className="h-3.5 w-3.5" /> View
                                </button>
                                <a
                                  href={buildDownloadUrl(item.imageUrl)}
                                  download={`ember-${sanitizeFilePart(authorLabel)}-${item.id}.jpg`}
                                  className="inline-flex items-center justify-center gap-1.5 rounded-full bg-surface-container-low px-3 py-2 text-xs font-bold text-on-surface hover:bg-surface-variant transition-colors"
                                >
                                  <Download className="h-3.5 w-3.5" /> Save
                                </a>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Footer: author + time + comments + reactions */}
                        <div>
                          <div
                            className={cn(
                              "flex items-center justify-between gap-2 text-[11px]",
                              item.type === "note"
                                ? "text-[#272219]/75"
                                : "text-on-surface-variant",
                            )}
                          >
                            <span className="font-bold uppercase tracking-wider truncate">
                              {authorLabel}
                            </span>
                            <span className="shrink-0">{formatRelativeTime(item.createdAt)}</span>
                          </div>

                          <div
                            className={cn(
                              "mt-2.5 pt-2.5 border-t flex items-center justify-between gap-2 flex-wrap",
                              item.type === "note" ? "border-black/10" : "border-outline-variant/15",
                            )}
                          >
                            <div className="flex items-center gap-1 flex-wrap">
                              {(Object.keys(REACTION_META) as ReactionType[]).map((type) => {
                                const count = item.reactions[type] ?? 0;
                                const isActive = myReaction === type;
                                return (
                                  <button
                                    key={type}
                                    type="button"
                                    disabled={isLocked && !isHost}
                                    onClick={() => handleReaction(item.id, type)}
                                    title={REACTION_META[type].label}
                                    className={cn(
                                      "inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs transition-all cursor-pointer disabled:cursor-not-allowed",
                                      isActive
                                        ? item.type === "note"
                                          ? "bg-black/15 ring-1 ring-black/25 font-bold"
                                          : "bg-primary/15 ring-1 ring-primary/35 font-bold text-primary"
                                        : item.type === "note"
                                          ? "hover:bg-black/10"
                                          : "hover:bg-surface-variant",
                                      count === 0 && !isActive ? "opacity-55 hover:opacity-100" : "",
                                    )}
                                  >
                                    <span>{REACTION_META[type].emoji}</span>
                                    {count > 0 ? (
                                      <span className="text-[11px] font-bold tabular-nums">
                                        {count}
                                      </span>
                                    ) : null}
                                  </button>
                                );
                              })}
                            </div>

                            <button
                              type="button"
                              onClick={() => {
                                setActiveCommentItemId(item.id);
                                setCommentDraft("");
                              }}
                              className={cn(
                                "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold transition-colors cursor-pointer",
                                item.type === "note"
                                  ? "text-[#272219]/80 hover:bg-black/10"
                                  : "text-on-surface-variant hover:bg-surface-variant hover:text-on-surface",
                              )}
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              {totalComments(item)}
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        ) : null}
      </main>

      {/* Floating P2P Voice Circle */}
      {isInCall && roomId && myParticipantId ? (
        <LiveCallBar
          roomId={roomId}
          participantId={myParticipantId}
          displayName={effectName}
          callParticipants={callParticipants}
          anonymousMode={Boolean(room?.anonymousMode)}
          onClose={() => setIsInCall(false)}
        />
      ) : null}

      {/* Toast */}
      {toast ? (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[80] pointer-events-none animate-ember-in">
          <div className="rounded-full bg-inverse-surface text-inverse-on-surface px-5 py-2.5 text-sm font-semibold shadow-xl">
            {toast}
          </div>
        </div>
      ) : null}

      {/* Floating Add Post button */}
      {canPost ? (
        <button
          type="button"
          onClick={() => setIsAddModalOpen(true)}
          aria-label="Add post to board"
          className="fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] right-4 sm:right-8 z-30 inline-flex items-center gap-2 rounded-full bg-primary px-5 sm:px-6 h-14 text-on-primary font-bold shadow-lg hover:bg-primary-dim hover:scale-[1.03] transition-all cursor-pointer"
        >
          <Plus className="w-5 h-5" />
          <span>Share</span>
        </button>
      ) : null}

      {/* Prompt Editor Modal */}
      {isEditingPrompt ? (
        <div
          className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-[60] p-4"
          onClick={() => setIsEditingPrompt(false)}
        >
          <div
            className="bg-surface-container-lowest rounded-3xl shadow-2xl w-full max-w-md p-6 border border-outline-variant/20 animate-ember-in"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-headline text-2xl font-bold text-on-surface mb-3">
              Set a Live Prompt
            </h3>
            <p className="text-sm text-on-surface-variant mb-4">
              Guide the room with one question everyone sees at the top of the board.
            </p>
            <textarea
              value={promptDraft}
              onChange={(e) => setPromptDraft(e.target.value)}
              placeholder="e.g. What is one word God placed on your heart today?"
              className="w-full h-28 bg-surface-container-low border-2 border-transparent focus:border-primary rounded-2xl p-4 text-base outline-none transition-colors resize-none placeholder:text-on-surface-variant/45"
              autoFocus
            />
            <div className="flex justify-end gap-2.5 mt-4">
              <button
                type="button"
                onClick={() => setIsEditingPrompt(false)}
                className="px-4 py-2.5 rounded-full font-bold text-sm text-on-surface-variant hover:bg-surface-variant cursor-pointer"
              >
                Cancel
              </button>
              {room?.prompt ? (
                <button
                  type="button"
                  onClick={async () => {
                    await clearPrompt(roomId);
                    setIsEditingPrompt(false);
                    showToast("Prompt cleared.");
                  }}
                  className="px-4 py-2.5 rounded-full font-bold text-sm text-error hover:bg-error/10 cursor-pointer"
                >
                  Clear
                </button>
              ) : null}
              <button
                type="button"
                onClick={handleSavePrompt}
                className="bg-primary text-on-primary px-6 py-2.5 rounded-full font-bold text-sm hover:bg-primary-dim cursor-pointer"
              >
                Save Prompt
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Add Item Modal */}
      {isAddModalOpen ? (
        <div
          className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center z-50 p-0 sm:p-4"
          onClick={() => setIsAddModalOpen(false)}
        >
          <div
            className="bg-surface-container-lowest w-full max-w-lg rounded-t-[2rem] sm:rounded-[2rem] shadow-2xl overflow-hidden max-h-[92svh] flex flex-col border border-outline-variant/20 animate-ember-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-5 border-b border-outline-variant/15 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-primary">
                  Quick Post
                </p>
                <h2 className="font-headline text-2xl font-bold text-on-surface">
                  Share to the fire
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                aria-label="Close modal"
                className="p-2 text-on-surface-variant hover:bg-surface-variant rounded-full transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 sm:p-6 overflow-y-auto flex-1">
              <div className="grid grid-cols-4 gap-2 mb-5">
                {(
                  [
                    ["note", "Note", Type],
                    ["image", "Photo", ImageIcon],
                    ["audio", "Voice", Mic],
                    ["video", "Video", Video],
                  ] as const
                ).map(([typeKey, label, Icon]) => (
                  <button
                    key={typeKey}
                    type="button"
                    onClick={() => setNewItemType(typeKey)}
                    className={cn(
                      "py-3 rounded-2xl border-2 font-bold text-xs sm:text-sm flex flex-col sm:flex-row items-center justify-center gap-1.5 transition-all cursor-pointer",
                      newItemType === typeKey
                        ? "border-primary bg-primary-container/25 text-primary"
                        : "border-outline-variant/25 text-on-surface-variant hover:border-outline-variant",
                    )}
                  >
                    <Icon className="w-4 h-4" /> {label}
                  </button>
                ))}
              </div>

              {newItemType === "note" ? (
                <>
                  <textarea
                    value={newContent}
                    onChange={(e) => setNewContent(e.target.value)}
                    placeholder="Share a prayer, testimony, scripture, or word of gratitude..."
                    className="w-full h-36 bg-surface-container-low border-2 border-transparent focus:border-primary rounded-2xl p-4 text-base outline-none transition-colors resize-none placeholder:text-on-surface-variant/45"
                    autoFocus
                  />
                  <div className="flex items-center gap-2.5 mt-4">
                    <Palette className="w-4 h-4 text-on-surface-variant" />
                    <div className="flex gap-2">
                      {NOTE_COLORS.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setNoteColor(c.id)}
                          title={c.label}
                          aria-label={`${c.label} note color`}
                          className={cn(
                            "w-8 h-8 rounded-full border-2 transition-all cursor-pointer",
                            noteColor === c.id
                              ? "border-primary scale-110 ring-2 ring-primary/25"
                              : "border-black/10 hover:scale-105",
                          )}
                          style={{ backgroundColor: c.hex }}
                        />
                      ))}
                    </div>
                  </div>
                </>
              ) : newItemType === "image" ? (
                <div className="space-y-4">
                  <label className="block border-2 border-dashed border-outline-variant/45 rounded-2xl p-5 text-center hover:border-primary hover:bg-primary-container/10 transition-colors cursor-pointer">
                    {imagePreview ? (
                      <img
                        src={imagePreview}
                        alt="Upload preview"
                        className="w-full h-44 object-cover rounded-xl mb-2"
                      />
                    ) : (
                      <>
                        <div className="w-14 h-14 bg-surface-container-high text-on-surface-variant rounded-full flex items-center justify-center mx-auto mb-3">
                          <Upload className="w-6 h-6" />
                        </div>
                        <p className="font-bold text-on-surface mb-1">Choose a photo</p>
                        <p className="text-xs text-on-surface-variant">
                          PNG, JPG, GIF, or WebP up to 25 MB. Large photos auto-optimize.
                        </p>
                      </>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={(e) => setSelectedImage(e.target.files?.[0] ?? null)}
                    />
                    {selectedImage ? (
                      <p className="mt-1 text-xs font-bold text-primary">{selectedImage.name}</p>
                    ) : null}
                  </label>
                  <input
                    type="text"
                    value={imageCaption}
                    onChange={(e) => setImageCaption(e.target.value)}
                    placeholder="Add a caption (optional)"
                    maxLength={140}
                    className="w-full bg-surface-container-low border-2 border-transparent focus:border-primary rounded-2xl px-4 py-3 text-base outline-none transition-colors placeholder:text-on-surface-variant/45"
                  />
                  {uploadProgress !== null ? (
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs font-bold text-primary">
                        <span>Uploading photo...</span>
                        <span>{uploadProgress}%</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-surface-variant overflow-hidden">
                        <div
                          className="h-full bg-primary transition-all duration-150"
                          style={{ width: `${uploadProgress}%` }}
                        />
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : newItemType === "audio" ? (
                <div className="space-y-4">
                  <VoiceRecorder
                    recorded={recordedAudio}
                    onRecorded={setRecordedAudio}
                  />
                  <input
                    type="text"
                    value={imageCaption}
                    onChange={(e) => setImageCaption(e.target.value)}
                    placeholder="Add a short title or caption (optional)"
                    maxLength={140}
                    className="w-full bg-surface-container-low border-2 border-transparent focus:border-primary rounded-2xl px-4 py-3 text-base outline-none transition-colors placeholder:text-on-surface-variant/45"
                  />
                </div>
              ) : (
                <div className="space-y-4">
                  <VideoRecorder
                    recorded={recordedVideo}
                    onRecorded={setRecordedVideo}
                  />
                  <input
                    type="text"
                    value={imageCaption}
                    onChange={(e) => setImageCaption(e.target.value)}
                    placeholder="Add a caption for your moment (optional)"
                    maxLength={140}
                    className="w-full bg-surface-container-low border-2 border-transparent focus:border-primary rounded-2xl px-4 py-3 text-base outline-none transition-colors placeholder:text-on-surface-variant/45"
                  />
                  {uploadProgress !== null ? (
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs font-bold text-primary">
                        <span>Uploading video...</span>
                        <span>{uploadProgress}%</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-surface-variant overflow-hidden">
                        <div
                          className="h-full bg-primary transition-all duration-150"
                          style={{ width: `${uploadProgress}%` }}
                        />
                      </div>
                    </div>
                  ) : null}
                </div>
              )}

              {room?.lanes && room.lanes.length > 0 ? (
                <div className="mt-5">
                  <p className="text-xs font-bold uppercase tracking-wider text-on-surface-variant mb-2">
                    Lane
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedLane("")}
                      className={cn(
                        "px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer",
                        !selectedLane
                          ? "bg-primary text-on-primary"
                          : "bg-surface-container-low text-on-surface-variant hover:bg-surface-variant",
                      )}
                    >
                      General
                    </button>
                    {room.lanes.map((lane) => (
                      <button
                        key={lane}
                        type="button"
                        onClick={() => setSelectedLane(lane)}
                        className={cn(
                          "px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer",
                          selectedLane === lane
                            ? "bg-primary text-on-primary"
                            : "bg-surface-container-low text-on-surface-variant hover:bg-surface-variant",
                        )}
                      >
                        {lane}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>

            <div className="px-5 py-4 bg-surface-container-low border-t border-outline-variant/15 flex flex-col-reverse sm:flex-row justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="px-5 py-3 rounded-full font-bold text-sm text-on-surface-variant hover:bg-surface-variant cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleAddItem}
                disabled={
                  isPosting ||
                  (newItemType === "note"
                    ? !newContent.trim()
                    : newItemType === "image"
                      ? !selectedImage
                      : newItemType === "audio"
                        ? !recordedAudio
                        : !recordedVideo)
                }
                className="bg-primary text-on-primary px-7 py-3 rounded-full font-bold text-sm hover:bg-primary-dim transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 shadow-sm cursor-pointer"
              >
                <Check className="w-4 h-4" />
                {isPosting
                  ? uploadProgress !== null
                    ? `Uploading ${uploadProgress}%...`
                    : "Posting..."
                  : room?.requireApproval && !isHost
                    ? "Submit for Review"
                    : "Post to Board"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Image Lightbox */}
      {activeImage && activeImage.type === "image" ? (
        <div
          className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-md p-4 sm:p-6 flex flex-col justify-center"
          onClick={() => setActiveImage(null)}
        >
          <div
            className="mx-auto w-full max-w-5xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-3">
              <div className="min-w-0 text-white">
                {activeImage.caption ? (
                  <p className="text-sm sm:text-base font-medium truncate">
                    {activeImage.caption}
                  </p>
                ) : null}
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-white/70">
                  {displayAuthor(activeImage.author)}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={buildDownloadUrl(activeImage.imageUrl)}
                  download={`ember-${sanitizeFilePart(displayAuthor(activeImage.author))}-${activeImage.id}.jpg`}
                  className="inline-flex items-center gap-2 rounded-full bg-white text-[#1c221e] px-4 py-2 text-sm font-bold"
                >
                  <Download className="h-4 w-4" /> Download
                </a>
                <button
                  type="button"
                  onClick={() => setActiveImage(null)}
                  aria-label="Close image viewer"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#1c221e] cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            <div className="overflow-hidden rounded-3xl bg-black/40 p-2">
              <img
                src={activeImage.imageUrl}
                alt={activeImage.caption || `${displayAuthor(activeImage.author)}'s photo`}
                className="max-h-[75svh] w-full rounded-2xl object-contain"
                referrerPolicy="no-referrer"
              />
            </div>
          </div>
        </div>
      ) : null}

      {/* Comments Drawer / Modal */}
      {activeCommentItem ? (
        <div
          className="fixed inset-0 z-[68] bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center"
          onClick={() => setActiveCommentItemId(null)}
        >
          <div
            className="w-full max-w-lg rounded-t-[2rem] sm:rounded-[2rem] bg-surface-container-lowest shadow-2xl max-h-[88svh] overflow-hidden border border-outline-variant/20 animate-ember-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-outline-variant/15 px-5 py-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-primary">
                  Comments
                </p>
                <p className="mt-0.5 text-sm text-on-surface-variant">
                  {displayAuthor(activeCommentItem.author)} ·{" "}
                  {formatRelativeTime(activeCommentItem.createdAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveCommentItemId(null)}
                aria-label="Close comments"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-surface-container-low text-on-surface hover:bg-surface-variant cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="max-h-[52svh] overflow-y-auto px-5 py-4 space-y-3">
              {activeCommentItem.type === "note" ? (
                <div
                  className={cn(
                    "rounded-2xl px-4 py-3 text-sm text-[#272219]",
                    noteColorClass(activeCommentItem.color),
                  )}
                >
                  {activeCommentItem.content}
                </div>
              ) : activeCommentItem.type === "audio" && activeCommentItem.audioUrl ? (
                <div className="space-y-2">
                  <AudioPlayer
                    id={`comment-${activeCommentItem.id}`}
                    src={activeCommentItem.audioUrl}
                    durationSec={activeCommentItem.durationSec}
                  />
                  {activeCommentItem.caption ? (
                    <p className="px-1 text-sm text-on-surface">{activeCommentItem.caption}</p>
                  ) : null}
                </div>
              ) : activeCommentItem.type === "video" && activeCommentItem.videoUrl ? (
                <div className="overflow-hidden rounded-2xl bg-surface-container-low">
                  <video
                    src={activeCommentItem.videoUrl}
                    poster={activeCommentItem.posterUrl || undefined}
                    controls
                    playsInline
                    preload="metadata"
                    className="w-full max-h-48 bg-black object-contain"
                  />
                  {activeCommentItem.caption ? (
                    <p className="px-4 py-3 text-sm text-on-surface">
                      {activeCommentItem.caption}
                    </p>
                  ) : null}
                </div>
              ) : (
                <div className="overflow-hidden rounded-2xl bg-surface-container-low">
                  <img
                    src={activeCommentItem.imageUrl}
                    alt={activeCommentItem.caption || "Post preview"}
                    className="h-40 w-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                  {activeCommentItem.caption ? (
                    <p className="px-4 py-3 text-sm text-on-surface">
                      {activeCommentItem.caption}
                    </p>
                  ) : null}
                </div>
              )}

              {activeCommentItem.comments.length > 0 ? (
                activeCommentItem.comments.map((comment: BoardComment) => (
                  <div
                    key={comment.id}
                    className="rounded-2xl bg-surface-container-low px-4 py-3"
                  >
                    <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-on-surface-variant">
                      <span>{displayAuthor(comment.author)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="normal-case tracking-normal font-medium">
                        {formatRelativeTime(comment.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm text-on-surface leading-relaxed">
                      {comment.content}
                    </p>
                  </div>
                ))
              ) : (
                <div className="rounded-2xl border border-dashed border-outline-variant/30 px-4 py-5 text-center text-sm text-on-surface-variant">
                  No replies yet. Add an Amen or word of encouragement.
                </div>
              )}
            </div>

            <div className="border-t border-outline-variant/15 bg-surface-container-low px-5 py-4">
              <div className="flex gap-2.5">
                <textarea
                  value={commentDraft}
                  onChange={(e) => setCommentDraft(e.target.value)}
                  placeholder="Write an encouragement or reply..."
                  className="min-h-16 flex-1 resize-none rounded-2xl border-2 border-transparent bg-surface-container-lowest px-4 py-3 text-sm outline-none transition-colors focus:border-primary"
                />
                <button
                  type="button"
                  onClick={handleSubmitComment}
                  disabled={isSendingComment || !commentDraft.trim()}
                  className="self-end rounded-full bg-primary px-5 py-3 text-sm font-bold text-on-primary transition-colors hover:bg-primary-dim disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {isSendingComment ? "..." : "Send"}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Status-style Video Viewer */}
      {activeStatusIndex !== null && videoMoments[activeStatusIndex] ? (
        <StatusViewer
          items={videoMoments}
          startIndex={activeStatusIndex}
          anonymousMode={Boolean(room?.anonymousMode)}
          myParticipantId={myParticipantId}
          onReact={(itemId, reaction) => void handleReaction(itemId, reaction)}
          onOpenComments={(item) => {
            setActiveCommentItemId(item.id);
            setCommentDraft("");
          }}
          onClose={() => setActiveStatusIndex(null)}
        />
      ) : null}

      {/* Name prompt modal */}
      {showNamePrompt ? (
        <div className="fixed inset-0 bg-black/55 backdrop-blur-sm flex items-end sm:items-center justify-center z-[75] p-0 sm:p-4">
          <div className="bg-surface-container-lowest w-full max-w-md rounded-t-[2rem] sm:rounded-[2rem] shadow-2xl p-6 sm:p-8 text-center border border-outline-variant/20 animate-ember-in">
            <h2 className="font-headline text-3xl font-bold text-on-surface mb-2">
              What should we call you?
            </h2>
            <p className="text-sm text-on-surface-variant mb-6">
              Your name appears on your posts unless the host enables anonymous mode.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleNameSubmit();
              }}
              className="space-y-4"
            >
              <input
                type="text"
                value={promptName}
                onChange={(e) => setPromptName(e.target.value)}
                placeholder="Your display name"
                className="w-full bg-surface-container-low border-2 border-transparent focus:border-primary rounded-2xl px-5 py-4 text-base outline-none text-center placeholder:text-on-surface-variant/45"
                autoFocus
                required
              />
              <button
                type="submit"
                className="w-full bg-primary text-on-primary py-4 rounded-full font-bold text-base hover:bg-primary-dim transition-colors shadow-md cursor-pointer"
              >
                Join Gathering
              </button>
            </form>
          </div>
        </div>
      ) : null}

      {/* Confirmation modals */}
      <ConfirmModal
        open={Boolean(pendingDeleteItemId)}
        title="Delete this post?"
        description="This removes the post and its comments for everyone in the gathering."
        confirmLabel="Delete post"
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setPendingDeleteItemId(null)}
      />

      <ConfirmModal
        open={confirmClearOpen}
        title="Clear the entire board?"
        description="Every note, photo, reaction, and comment in this room will be removed permanently."
        confirmLabel="Clear board"
        onConfirm={() => void handleConfirmClear()}
        onCancel={() => setConfirmClearOpen(false)}
      />

      <ConfirmModal
        open={confirmEndOpen}
        title="End this gathering?"
        description="New posts will stop and everyone will be able to browse the final event recap."
        confirmLabel="End event"
        onConfirm={() => void handleConfirmEnd()}
        onCancel={() => setConfirmEndOpen(false)}
      />
    </div>
  );
}
