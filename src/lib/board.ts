import {
  equalTo,
  get,
  onValue,
  orderByChild,
  push,
  query,
  ref as dbRef,
  remove,
  runTransaction,
  serverTimestamp,
  set,
  update,
  type DataSnapshot,
} from "firebase/database";
import { hasCloudinaryConfig, uploadToCloudinary } from "./cloudinary";
import { assertFirebaseConfigured, db } from "./firebase";

const MAX_IMAGE_SIZE = 1200;
const JPEG_QUALITY = 0.8;
const MAX_BASE64_BYTES = 1_000_000;
const MAX_IMAGE_UPLOAD_BYTES = 25 * 1024 * 1024;
const CLOUDINARY_IMAGE_LIMIT_BYTES = 9.5 * 1024 * 1024;
const MAX_AUDIO_DURATION_SEC = 60;
const MAX_AUDIO_BASE64_BYTES = 1_100_000;
const MAX_AUDIO_UPLOAD_BYTES = 10 * 1024 * 1024;
const MAX_VIDEO_DURATION_SEC = 60;
const MAX_VIDEO_BYTES = 40 * 1024 * 1024;

export {
  MAX_AUDIO_DURATION_SEC,
  MAX_AUDIO_UPLOAD_BYTES,
  MAX_IMAGE_UPLOAD_BYTES,
  MAX_VIDEO_BYTES,
  MAX_VIDEO_DURATION_SEC,
};

function optimizeImageForCloud(file: File): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read the image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Failed to load the image."));
      img.onload = () => {
        const maxDim = 3840;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas context not available."));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error("Could not optimize the photo."));
              return;
            }
            resolve(blob);
          },
          "image/jpeg",
          0.92,
        );
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read the audio clip."));
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Invalid audio data."));
      }
    };
    reader.readAsDataURL(blob);
  });
}

function compressImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read the image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Failed to load the image."));
      img.onload = () => {
        let { width, height } = img;

        if (width > MAX_IMAGE_SIZE || height > MAX_IMAGE_SIZE) {
          const ratio = Math.min(MAX_IMAGE_SIZE / width, MAX_IMAGE_SIZE / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas context not available."));
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL("image/jpeg", JPEG_QUALITY);

        if (dataUrl.length > MAX_BASE64_BYTES) {
          const smallerUrl = canvas.toDataURL("image/jpeg", 0.4);
          if (smallerUrl.length > MAX_BASE64_BYTES) {
            reject(
              new Error("Image is too large even after compression. Try a smaller image."),
            );
            return;
          }
          resolve(smallerUrl);
          return;
        }

        resolve(dataUrl);
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

// ─── Types ────────────────────────────────────────────────────────────────────

export type RoomVisibility = "public" | "private";

export type ReactionType = "heart" | "amen" | "clap" | "fire";

export const REACTION_META: Record<ReactionType, { emoji: string; label: string }> = {
  heart: { emoji: "❤️", label: "Love" },
  amen: { emoji: "🙏", label: "Amen" },
  clap: { emoji: "👏", label: "Celebrate" },
  fire: { emoji: "🔥", label: "Ignite" },
};

export const REACTION_EMOJI: Record<ReactionType, string> = {
  heart: REACTION_META.heart.emoji,
  amen: REACTION_META.amen.emoji,
  clap: REACTION_META.clap.emoji,
  fire: REACTION_META.fire.emoji,
};

export const DEFAULT_LANE_PRESETS = ["Prayer", "Testimony", "Gratitude", "Photos"] as const;

export const NOTE_COLORS = [
  { id: "yellow", label: "Lantern", bg: "bg-[#fbf0be]", hex: "#fbf0be" },
  { id: "pink", label: "Dawn", bg: "bg-[#f9dce2]", hex: "#f9dce2" },
  { id: "blue", label: "River", bg: "bg-[#dceaf7]", hex: "#dceaf7" },
  { id: "green", label: "Cedar", bg: "bg-[#d9ecdf]", hex: "#d9ecdf" },
  { id: "purple", label: "Dusk", bg: "bg-[#e8dff7]", hex: "#e8dff7" },
] as const;

export type NoteColor = (typeof NOTE_COLORS)[number]["id"];

export type Room = {
  id: string;
  name: string;
  visibility: RoomVisibility;
  theme: string;
  shortCode: string;
  allowPosts: boolean;
  requireApproval: boolean;
  isOpen: boolean;
  lockedBoard: boolean;
  anonymousMode: boolean;
  prompt: string;
  lanes: string[];
  pinnedItemId: string;
  createdBy: string;
  hostParticipantId?: string;
  createdAt?: number;
  updatedAt?: number;
};

export type BoardItem = {
  id: string;
  type: "note" | "image" | "audio" | "video";
  content?: string;
  imageUrl?: string;
  audioUrl?: string;
  videoUrl?: string;
  posterUrl?: string;
  storagePath?: string;
  durationSec?: number;
  caption?: string;
  color?: NoteColor;
  lane?: string;
  x: number;
  y: number;
  author: string;
  participantId: string;
  hidden: boolean;
  status: "approved" | "pending";
  reactions: Record<ReactionType, number>;
  reactedBy: Record<string, ReactionType>;
  comments: BoardComment[];
  createdAt?: number;
};

export type BoardComment = {
  id: string;
  author: string;
  participantId: string;
  content: string;
  createdAt?: number;
};

export type Participant = {
  id: string;
  name: string;
  role: "host" | "guest";
  joinedAt?: number;
  lastSeenAt?: number;
};

export type RecentBoard = {
  id: string;
  name: string;
  shortCode?: string;
  lastVisitedAt: number;
};

type CreateRoomInput = {
  name: string;
  theme: string;
  hostName: string;
  shortCode?: string;
  lanes?: string[];
};

type AddNoteInput = {
  roomId: string;
  content: string;
  author: string;
  color?: NoteColor;
  lane?: string;
  x?: number;
  y?: number;
};

type AddImageInput = {
  roomId: string;
  file: File;
  author: string;
  caption?: string;
  lane?: string;
  x?: number;
  y?: number;
  onProgress?: (percent: number) => void;
};

type AddAudioInput = {
  roomId: string;
  blob: Blob;
  durationSec: number;
  author: string;
  caption?: string;
  lane?: string;
};

type AddVideoInput = {
  roomId: string;
  blob: Blob;
  durationSec: number;
  author: string;
  caption?: string;
  lane?: string;
  onProgress?: (percent: number) => void;
};

// ─── Storage Keys (Ember primary + legacy fallback) ──────────────────────────

const PARTICIPANT_PREFIX = "ember-participant";
const DISPLAY_NAME_PREFIX = "ember-display-name";
const GLOBAL_NAME_KEY = "ember-global-name";
const RECENT_BOARDS_KEY = "ember-recent-boards";

const LEGACY_PARTICIPANT_PREFIX = "eastervibes-participant";
const LEGACY_DISPLAY_NAME_PREFIX = "eastervibes-display-name";
const LEGACY_GLOBAL_NAME_KEY = "vibe-global-name";
const LEGACY_RECENT_BOARDS_KEY = "eastervibes-recent-boards";

// ─── Internal helpers ─────────────────────────────────────────────────────────

function ensureDb() {
  assertFirebaseConfigured();
  return db!;
}

function roomPath(roomId: string) {
  return `rooms/${roomId}`;
}

function itemsPath(roomId: string) {
  return `rooms/${roomId}/items`;
}

function pendingItemsPath(roomId: string) {
  return `rooms/${roomId}/pendingItems`;
}

function participantsPath(roomId: string) {
  return `rooms/${roomId}/participants`;
}

function commentsPath(roomId: string, itemId: string) {
  return `${itemsPath(roomId)}/${itemId}/comments`;
}

function roomRef(roomId: string) {
  return dbRef(ensureDb(), roomPath(roomId));
}

function itemsRef(roomId: string) {
  return dbRef(ensureDb(), itemsPath(roomId));
}

function pendingItemsRef(roomId: string) {
  return dbRef(ensureDb(), pendingItemsPath(roomId));
}

function participantsRef(roomId: string) {
  return dbRef(ensureDb(), participantsPath(roomId));
}

// ─── Parsers ──────────────────────────────────────────────────────────────────

function parseRoom(id: string, value: Record<string, unknown> | null): Room | null {
  if (!value) return null;

  const rawLanes = value.lanes;
  let lanes: string[] = [];
  if (Array.isArray(rawLanes)) {
    lanes = rawLanes.filter((l): l is string => typeof l === "string" && l.trim().length > 0);
  } else if (rawLanes && typeof rawLanes === "object") {
    lanes = Object.values(rawLanes).filter(
      (l): l is string => typeof l === "string" && l.trim().length > 0,
    );
  }

  return {
    id,
    name: String(value.name ?? "Untitled Gathering"),
    visibility: (value.visibility as RoomVisibility) ?? "public",
    theme: String(value.theme ?? "warm"),
    shortCode: String(value.shortCode ?? ""),
    allowPosts: Boolean(value.allowPosts ?? true),
    requireApproval: Boolean(value.requireApproval ?? false),
    isOpen: Boolean(value.isOpen ?? true),
    lockedBoard: Boolean(value.lockedBoard ?? false),
    anonymousMode: Boolean(value.anonymousMode ?? false),
    prompt: typeof value.prompt === "string" ? value.prompt : "",
    lanes,
    pinnedItemId: typeof value.pinnedItemId === "string" ? value.pinnedItemId : "",
    createdBy: String(value.createdBy ?? "Host"),
    hostParticipantId:
      typeof value.hostParticipantId === "string" ? value.hostParticipantId : undefined,
    createdAt: typeof value.createdAt === "number" ? value.createdAt : undefined,
    updatedAt: typeof value.updatedAt === "number" ? value.updatedAt : undefined,
  };
}

function parseCollection<T>(
  snapshot: DataSnapshot,
  parser: (id: string, value: Record<string, unknown>) => T,
) {
  const value = snapshot.val() as Record<string, Record<string, unknown>> | null;
  if (!value) return [];

  return Object.entries(value).map(([id, entry]) => parser(id, entry));
}

function parseReactions(raw: unknown): Record<ReactionType, number> {
  const defaults: Record<ReactionType, number> = { heart: 0, amen: 0, clap: 0, fire: 0 };
  if (!raw || typeof raw !== "object") return defaults;
  const obj = raw as Record<string, unknown>;
  return {
    heart: typeof obj.heart === "number" ? obj.heart : 0,
    amen: typeof obj.amen === "number" ? obj.amen : 0,
    clap: typeof obj.clap === "number" ? obj.clap : 0,
    fire: typeof obj.fire === "number" ? obj.fire : 0,
  };
}

function parseReactedBy(raw: unknown): Record<string, ReactionType> {
  if (!raw || typeof raw !== "object") return {};
  const obj = raw as Record<string, unknown>;
  const result: Record<string, ReactionType> = {};
  for (const [key, val] of Object.entries(obj)) {
    if (typeof val === "string" && ["heart", "amen", "clap", "fire"].includes(val)) {
      result[key] = val as ReactionType;
    }
  }
  return result;
}

function parseComments(raw: unknown): BoardComment[] {
  if (!raw || typeof raw !== "object") return [];
  const obj = raw as Record<string, Record<string, unknown>>;

  return Object.entries(obj)
    .map(([id, value]) => ({
      id,
      author: String(value.author ?? "Guest"),
      participantId: typeof value.participantId === "string" ? value.participantId : "",
      content: String(value.content ?? ""),
      createdAt: typeof value.createdAt === "number" ? value.createdAt : undefined,
    }))
    .sort((left, right) => (left.createdAt ?? 0) - (right.createdAt ?? 0));
}

function parseItem(id: string, value: Record<string, unknown>): BoardItem {
  const rawType = value.type;
  const type: "note" | "image" | "audio" | "video" =
    rawType === "image"
      ? "image"
      : rawType === "audio"
        ? "audio"
        : rawType === "video"
          ? "video"
          : "note";
  return {
    id,
    type,
    content: typeof value.content === "string" ? value.content : undefined,
    imageUrl: typeof value.imageUrl === "string" ? value.imageUrl : undefined,
    audioUrl: typeof value.audioUrl === "string" ? value.audioUrl : undefined,
    videoUrl: typeof value.videoUrl === "string" ? value.videoUrl : undefined,
    posterUrl: typeof value.posterUrl === "string" ? value.posterUrl : undefined,
    storagePath: typeof value.storagePath === "string" ? value.storagePath : undefined,
    durationSec: typeof value.durationSec === "number" ? value.durationSec : undefined,
    caption: typeof value.caption === "string" ? value.caption : undefined,
    color: typeof value.color === "string" ? (value.color as NoteColor) : undefined,
    lane: typeof value.lane === "string" ? value.lane : undefined,
    x: typeof value.x === "number" ? value.x : 0,
    y: typeof value.y === "number" ? value.y : 0,
    author: String(value.author ?? "Guest"),
    participantId: typeof value.participantId === "string" ? value.participantId : "",
    hidden: Boolean(value.hidden ?? false),
    status: (value.status as "approved" | "pending") ?? "approved",
    reactions: parseReactions(value.reactions),
    reactedBy: parseReactedBy(value.reactedBy),
    comments: parseComments(value.comments),
    createdAt: typeof value.createdAt === "number" ? value.createdAt : undefined,
  };
}

function parseParticipant(id: string, value: Record<string, unknown>): Participant {
  return {
    id,
    name: String(value.name ?? "Guest"),
    role: (value.role as "host" | "guest") ?? "guest",
    joinedAt: typeof value.joinedAt === "number" ? value.joinedAt : undefined,
    lastSeenAt: typeof value.lastSeenAt === "number" ? value.lastSeenAt : undefined,
  };
}

// ─── ID generators ────────────────────────────────────────────────────────────

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 18);
}

function buildRoomId(name: string) {
  const base = slugify(name) || "gathering";
  return `${base}-${Math.random().toString(36).slice(2, 7)}`;
}

export function generateShortCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export function normalizeRoomCode(value: string): string {
  return value.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
}

// ─── Local storage helpers ────────────────────────────────────────────────────

function displayNameKey(roomId: string) {
  return `${DISPLAY_NAME_PREFIX}:${roomId}`;
}

function participantKey(roomId: string) {
  return `${PARTICIPANT_PREFIX}:${roomId}`;
}

export function getStoredDisplayName(roomId: string) {
  if (typeof window === "undefined") return "";
  return (
    window.localStorage.getItem(displayNameKey(roomId)) ||
    window.localStorage.getItem(`${LEGACY_DISPLAY_NAME_PREFIX}:${roomId}`) ||
    window.localStorage.getItem(GLOBAL_NAME_KEY) ||
    window.localStorage.getItem(LEGACY_GLOBAL_NAME_KEY) ||
    ""
  );
}

export function storeDisplayName(roomId: string, name: string) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(displayNameKey(roomId), name);
  window.localStorage.setItem(GLOBAL_NAME_KEY, name);
}

export function getStoredParticipantId(roomId: string) {
  if (typeof window === "undefined") return null;
  return (
    window.localStorage.getItem(participantKey(roomId)) ||
    window.localStorage.getItem(`${LEGACY_PARTICIPANT_PREFIX}:${roomId}`)
  );
}

export function getParticipantId(roomId: string) {
  if (typeof window === "undefined") return crypto.randomUUID();

  const existing = getStoredParticipantId(roomId);
  if (existing) {
    window.localStorage.setItem(participantKey(roomId), existing);
    return existing;
  }

  const next = crypto.randomUUID();
  window.localStorage.setItem(participantKey(roomId), next);
  return next;
}

export function clearRoomSession(roomId: string) {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(participantKey(roomId));
  window.localStorage.removeItem(`${LEGACY_PARTICIPANT_PREFIX}:${roomId}`);
}

export function isUserHost(room: Room | null, roomId: string): boolean {
  if (!room) return false;
  const participantId = getStoredParticipantId(roomId);
  if (room.hostParticipantId && participantId) {
    return room.hostParticipantId === participantId;
  }
  const storedName = getStoredDisplayName(roomId).trim().toLowerCase();
  return Boolean(storedName && storedName === room.createdBy.trim().toLowerCase());
}

// ─── Recent boards ────────────────────────────────────────────────────────────

function parseRecentBoardsRaw(raw: string | null): RecentBoard[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as RecentBoard[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry) =>
        entry &&
        typeof entry.id === "string" &&
        typeof entry.name === "string" &&
        (typeof entry.shortCode === "string" || typeof entry.shortCode === "undefined") &&
        typeof entry.lastVisitedAt === "number",
    );
  } catch {
    return [];
  }
}

export function getRecentBoards(): RecentBoard[] {
  if (typeof window === "undefined") return [];

  const current = parseRecentBoardsRaw(window.localStorage.getItem(RECENT_BOARDS_KEY));
  const legacy = parseRecentBoardsRaw(window.localStorage.getItem(LEGACY_RECENT_BOARDS_KEY));
  const seen = new Set<string>();
  return [...current, ...legacy]
    .sort((left, right) => right.lastVisitedAt - left.lastVisitedAt)
    .filter((entry) => {
      if (seen.has(entry.id)) return false;
      seen.add(entry.id);
      return true;
    })
    .slice(0, 8);
}

export function saveRecentBoard(board: Pick<RecentBoard, "id" | "name" | "shortCode">) {
  if (typeof window === "undefined") return;

  const nextEntry: RecentBoard = {
    ...board,
    lastVisitedAt: Date.now(),
  };

  const nextBoards = [
    nextEntry,
    ...getRecentBoards().filter((entry) => entry.id !== board.id),
  ].slice(0, 8);
  window.localStorage.setItem(RECENT_BOARDS_KEY, JSON.stringify(nextBoards));
}

export function removeRecentBoard(roomId: string) {
  if (typeof window === "undefined") return;
  const nextBoards = getRecentBoards().filter((entry) => entry.id !== roomId);
  window.localStorage.setItem(RECENT_BOARDS_KEY, JSON.stringify(nextBoards));
  const legacy = parseRecentBoardsRaw(window.localStorage.getItem(LEGACY_RECENT_BOARDS_KEY));
  if (legacy.some((entry) => entry.id === roomId)) {
    window.localStorage.setItem(
      LEGACY_RECENT_BOARDS_KEY,
      JSON.stringify(legacy.filter((entry) => entry.id !== roomId)),
    );
  }
}

// ─── Room CRUD ────────────────────────────────────────────────────────────────

export async function createRoom(input: CreateRoomInput) {
  const roomId = buildRoomId(input.name);
  const preferredCode = normalizeRoomCode(input.shortCode ?? "");
  let shortCode = "";

  if (preferredCode) {
    if (preferredCode.length !== 6) {
      throw new Error("Room codes must be exactly 6 letters or numbers.");
    }

    const existingRoom = await findRoomByCode(preferredCode);
    if (existingRoom) {
      throw new Error("That room code is already taken. Try another one.");
    }

    shortCode = preferredCode;
  } else {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const candidate = generateShortCode();
      const existingRoom = await findRoomByCode(candidate);
      if (!existingRoom) {
        shortCode = candidate;
        break;
      }
    }

    if (!shortCode) {
      throw new Error("We couldn't generate a unique room code right now. Please try again.");
    }
  }

  const cleanLanes = Array.from(
    new Set((input.lanes ?? []).map((l) => l.trim()).filter(Boolean)),
  ).slice(0, 8);
  const hostParticipantId = getParticipantId(roomId);

  await set(roomRef(roomId), {
    name: input.name.trim(),
    visibility: "public",
    theme: input.theme || "warm",
    shortCode,
    allowPosts: true,
    requireApproval: false,
    isOpen: true,
    lockedBoard: false,
    anonymousMode: false,
    prompt: "",
    lanes: cleanLanes,
    pinnedItemId: "",
    createdBy: input.hostName.trim(),
    hostParticipantId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await upsertParticipant(roomId, input.hostName.trim(), "host");
  saveRecentBoard({ id: roomId, name: input.name.trim(), shortCode });
  return roomId;
}

export async function getRoom(roomId: string) {
  const snapshot = await get(roomRef(roomId));
  const room = parseRoom(roomId, snapshot.val());

  if (!room) {
    throw new Error("That gathering doesn't exist yet.");
  }

  return room;
}

export async function findRoomByCode(code: string): Promise<Room | null> {
  const upperCode = normalizeRoomCode(code);
  if (upperCode.length !== 6) return null;

  const roomsRef = dbRef(ensureDb(), "rooms");
  const snapshot = await get(query(roomsRef, orderByChild("shortCode"), equalTo(upperCode)));
  const val = snapshot.val() as Record<string, Record<string, unknown>> | null;

  if (!val) return null;

  const [match] = Object.entries(val);
  return match ? parseRoom(match[0], match[1]) : null;
}

export async function joinRoom(roomId: string, displayName: string) {
  const room = await getRoom(roomId);

  if (!room.isOpen) {
    throw new Error("This gathering has already ended.");
  }

  const role: "host" | "guest" = isUserHost(room, roomId) ? "host" : "guest";
  await upsertParticipant(roomId, displayName.trim(), role);
  saveRecentBoard({ id: room.id, name: room.name, shortCode: room.shortCode });
  return room;
}

// ─── Participants ─────────────────────────────────────────────────────────────

export async function upsertParticipant(
  roomId: string,
  name: string,
  role?: "host" | "guest",
) {
  const participantId = getParticipantId(roomId);
  const participantRef = dbRef(ensureDb(), `${participantsPath(roomId)}/${participantId}`);

  // Preserve existing host role when role is omitted.
  let resolvedRole: "host" | "guest" = role ?? "guest";
  if (!role) {
    const existingSnap = await get(participantRef);
    const existingVal = existingSnap.val() as { role?: string } | null;
    if (existingVal?.role === "host") {
      resolvedRole = "host";
    }
  }

  await update(participantRef, {
    name,
    role: resolvedRole,
    joinedAt: serverTimestamp(),
    lastSeenAt: serverTimestamp(),
  });

  storeDisplayName(roomId, name);
  return participantId;
}

export async function removeParticipant(roomId: string, participantId: string) {
  await remove(dbRef(ensureDb(), `${participantsPath(roomId)}/${participantId}`));
}

export async function leaveRoom(roomId: string) {
  const participantId = getStoredParticipantId(roomId);

  if (participantId) {
    await removeParticipant(roomId, participantId);
  }

  clearRoomSession(roomId);
}

// ─── Subscriptions ────────────────────────────────────────────────────────────

export function subscribeToRoom(
  roomId: string,
  onNext: (room: Room | null) => void,
  onError?: (error: Error) => void,
) {
  try {
    return onValue(
      roomRef(roomId),
      (snapshot) => onNext(parseRoom(roomId, snapshot.val())),
      (error) => onError?.(error),
    );
  } catch (error) {
    onError?.(error as Error);
    return () => undefined;
  }
}

export function subscribeToBoardItems(
  roomId: string,
  onNext: (items: BoardItem[]) => void,
  onError?: (error: Error) => void,
) {
  try {
    return onValue(
      itemsRef(roomId),
      (snapshot) => {
        const items = parseCollection(snapshot, parseItem).sort(
          (left, right) => (left.createdAt ?? 0) - (right.createdAt ?? 0),
        );
        onNext(items);
      },
      (error) => onError?.(error),
    );
  } catch (error) {
    onError?.(error as Error);
    return () => undefined;
  }
}

export function subscribeToPendingItems(
  roomId: string,
  onNext: (items: BoardItem[]) => void,
  onError?: (error: Error) => void,
) {
  try {
    return onValue(
      pendingItemsRef(roomId),
      (snapshot) => {
        const items = parseCollection(snapshot, parseItem).sort(
          (left, right) => (left.createdAt ?? 0) - (right.createdAt ?? 0),
        );
        onNext(items);
      },
      (error) => onError?.(error),
    );
  } catch (error) {
    onError?.(error as Error);
    return () => undefined;
  }
}

export function subscribeToParticipants(
  roomId: string,
  onNext: (participants: Participant[]) => void,
  onError?: (error: Error) => void,
) {
  try {
    return onValue(
      participantsRef(roomId),
      (snapshot) => {
        const participants = parseCollection(snapshot, parseParticipant).sort(
          (left, right) => (left.joinedAt ?? 0) - (right.joinedAt ?? 0),
        );
        onNext(participants);
      },
      (error) => onError?.(error),
    );
  } catch (error) {
    onError?.(error as Error);
    return () => undefined;
  }
}

// ─── Board item CRUD ──────────────────────────────────────────────────────────

function buildItemPayload(
  type: "note" | "image" | "audio" | "video",
  base: {
    author: string;
    roomId: string;
    x?: number;
    y?: number;
    content?: string;
    imageUrl?: string;
    audioUrl?: string;
    videoUrl?: string;
    posterUrl?: string;
    storagePath?: string;
    durationSec?: number;
    caption?: string;
    color?: NoteColor;
    lane?: string;
    status?: "approved" | "pending";
  },
) {
  const participantId = getParticipantId(base.roomId);
  return {
    type,
    content: base.content ?? "",
    imageUrl: base.imageUrl ?? "",
    audioUrl: base.audioUrl ?? "",
    videoUrl: base.videoUrl ?? "",
    posterUrl: base.posterUrl ?? "",
    storagePath: base.storagePath ?? "",
    durationSec: base.durationSec ?? 0,
    caption: base.caption ?? "",
    color: base.color ?? "yellow",
    lane: base.lane ?? "",
    author: base.author,
    participantId,
    x: base.x ?? 0,
    y: base.y ?? 0,
    hidden: false,
    status: base.status ?? "approved",
    reactions: { heart: 0, amen: 0, clap: 0, fire: 0 },
    reactedBy: {},
    comments: {},
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

export async function addBoardNote(input: AddNoteInput, requireApproval = false) {
  const target = requireApproval ? pendingItemsRef(input.roomId) : itemsRef(input.roomId);
  const newItemRef = push(target);

  await set(
    newItemRef,
    buildItemPayload("note", {
      ...input,
      status: requireApproval ? "pending" : "approved",
    }),
  );
}

export async function addBoardImage(input: AddImageInput, requireApproval = false) {
  if (input.file.size > MAX_IMAGE_UPLOAD_BYTES) {
    throw new Error("Photo is larger than 25 MB. Pick a smaller image.");
  }

  let imageUrl = "";
  let storagePath = "";

  if (hasCloudinaryConfig) {
    // Cloudinary free tier caps raw image uploads at 10 MB; auto-optimize larger photos first.
    const uploadBlob: Blob =
      input.file.size > CLOUDINARY_IMAGE_LIMIT_BYTES
        ? await optimizeImageForCloud(input.file)
        : input.file;

    const uploaded = await uploadToCloudinary(uploadBlob, "image", {
      folder: `ember/${input.roomId}/images`,
      onProgress: input.onProgress,
    });
    imageUrl = uploaded.url;
    storagePath = uploaded.publicId;
  } else {
    imageUrl = await compressImage(input.file);
  }

  const target = requireApproval ? pendingItemsRef(input.roomId) : itemsRef(input.roomId);
  const newItemRef = push(target);

  await set(
    newItemRef,
    buildItemPayload("image", {
      ...input,
      imageUrl,
      storagePath,
      status: requireApproval ? "pending" : "approved",
    }),
  );
}

export async function addBoardAudio(input: AddAudioInput, requireApproval = false) {
  if (input.durationSec > MAX_AUDIO_DURATION_SEC + 2) {
    throw new Error("Voice notes can be up to 1 minute long.");
  }

  let audioUrl = "";
  let storagePath = "";
  let durationSec = input.durationSec;

  if (hasCloudinaryConfig) {
    if (input.blob.size > MAX_AUDIO_UPLOAD_BYTES) {
      throw new Error("Audio clip is larger than 10 MB. Try a shorter clip.");
    }
    const uploaded = await uploadToCloudinary(input.blob, "audio", {
      folder: `ember/${input.roomId}/audio`,
    });
    audioUrl = uploaded.url;
    storagePath = uploaded.publicId;
    if (uploaded.durationSec) durationSec = uploaded.durationSec;
  } else {
    audioUrl = await blobToDataUrl(input.blob);
    if (audioUrl.length > MAX_AUDIO_BASE64_BYTES) {
      throw new Error("That voice clip is too large to save right now. Try a shorter clip.");
    }
  }

  const target = requireApproval ? pendingItemsRef(input.roomId) : itemsRef(input.roomId);
  const newItemRef = push(target);

  await set(
    newItemRef,
    buildItemPayload("audio", {
      roomId: input.roomId,
      author: input.author,
      caption: input.caption,
      lane: input.lane,
      audioUrl,
      storagePath,
      durationSec: Math.min(MAX_AUDIO_DURATION_SEC, Math.max(1, Math.round(durationSec))),
      status: requireApproval ? "pending" : "approved",
    }),
  );
}

export async function addBoardVideo(input: AddVideoInput, requireApproval = false) {
  if (input.durationSec > MAX_VIDEO_DURATION_SEC + 2) {
    throw new Error("Video moments can be up to 1 minute long.");
  }
  if (input.blob.size > MAX_VIDEO_BYTES) {
    throw new Error("Video is larger than 40 MB. Record a shorter clip or pick a smaller file.");
  }

  const uploaded = await uploadToCloudinary(input.blob, "video", {
    folder: `ember/${input.roomId}/videos`,
    onProgress: input.onProgress,
  });

  const target = requireApproval ? pendingItemsRef(input.roomId) : itemsRef(input.roomId);
  const newItemRef = push(target);

  await set(
    newItemRef,
    buildItemPayload("video", {
      roomId: input.roomId,
      author: input.author,
      caption: input.caption,
      lane: input.lane,
      videoUrl: uploaded.url,
      posterUrl: uploaded.posterUrl ?? "",
      storagePath: uploaded.publicId,
      durationSec: Math.min(
        MAX_VIDEO_DURATION_SEC,
        Math.max(1, Math.round(uploaded.durationSec ?? input.durationSec)),
      ),
      status: requireApproval ? "pending" : "approved",
    }),
  );
}

export async function updateBoardItemVisibility(
  roomId: string,
  itemId: string,
  hidden: boolean,
) {
  await update(dbRef(ensureDb(), `${itemsPath(roomId)}/${itemId}`), {
    hidden,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteBoardItem(roomId: string, itemId: string) {
  await remove(dbRef(ensureDb(), `${itemsPath(roomId)}/${itemId}`));
}

export async function addBoardComment(
  roomId: string,
  itemId: string,
  input: { author: string; content: string },
) {
  const trimmed = input.content.trim();
  if (!trimmed) {
    throw new Error("Write a comment before sending.");
  }

  const participantId = getParticipantId(roomId);
  const newCommentRef = push(dbRef(ensureDb(), commentsPath(roomId, itemId)));

  await set(newCommentRef, {
    author: input.author,
    participantId,
    content: trimmed,
    createdAt: serverTimestamp(),
  });

  await update(dbRef(ensureDb(), `${itemsPath(roomId)}/${itemId}`), {
    updatedAt: serverTimestamp(),
  });
}

// ─── Approval queue ───────────────────────────────────────────────────────────

export async function approveItem(roomId: string, itemId: string) {
  const snapshot = await get(dbRef(ensureDb(), `${pendingItemsPath(roomId)}/${itemId}`));
  const val = snapshot.val();
  if (!val) throw new Error("Pending item not found.");

  const newItemRef = push(itemsRef(roomId));
  await set(newItemRef, { ...val, status: "approved" });
  await remove(dbRef(ensureDb(), `${pendingItemsPath(roomId)}/${itemId}`));
}

export async function rejectItem(roomId: string, itemId: string) {
  await remove(dbRef(ensureDb(), `${pendingItemsPath(roomId)}/${itemId}`));
}

// ─── Reactions (atomic transactions) ─────────────────────────────────────────

export async function toggleReaction(
  roomId: string,
  itemId: string,
  participantId: string,
  reaction: ReactionType,
) {
  const itemRef = dbRef(ensureDb(), `${itemsPath(roomId)}/${itemId}`);

  await runTransaction(itemRef, (current: Record<string, unknown> | null) => {
    if (!current) return current;

    const reactions = parseReactions(current.reactions);
    const reactedBy = parseReactedBy(current.reactedBy);
    const previous = reactedBy[participantId];

    if (previous === reaction) {
      delete reactedBy[participantId];
      reactions[reaction] = Math.max(0, reactions[reaction] - 1);
    } else {
      if (previous) {
        reactions[previous] = Math.max(0, reactions[previous] - 1);
      }
      reactedBy[participantId] = reaction;
      reactions[reaction] = reactions[reaction] + 1;
    }

    return {
      ...current,
      reactions,
      reactedBy,
    };
  });
}

// ─── Room settings / host controls ───────────────────────────────────────────

export async function updateRoomSettings(
  roomId: string,
  updates: Partial<
    Pick<
      Room,
      | "allowPosts"
      | "requireApproval"
      | "isOpen"
      | "lockedBoard"
      | "anonymousMode"
      | "lanes"
      | "pinnedItemId"
      | "theme"
    >
  >,
) {
  await update(roomRef(roomId), {
    ...updates,
    updatedAt: serverTimestamp(),
  });
}

export async function setPrompt(roomId: string, text: string) {
  await update(roomRef(roomId), {
    prompt: text,
    updatedAt: serverTimestamp(),
  });
}

export async function clearPrompt(roomId: string) {
  await update(roomRef(roomId), {
    prompt: "",
    updatedAt: serverTimestamp(),
  });
}

export async function pinItem(roomId: string, itemId: string) {
  await update(roomRef(roomId), {
    pinnedItemId: itemId,
    updatedAt: serverTimestamp(),
  });
}

export async function unpinItem(roomId: string) {
  await update(roomRef(roomId), {
    pinnedItemId: "",
    updatedAt: serverTimestamp(),
  });
}

export async function clearAllBoardItems(roomId: string) {
  await remove(itemsRef(roomId));
}

export async function endRoom(roomId: string) {
  await update(roomRef(roomId), {
    isOpen: false,
    updatedAt: serverTimestamp(),
  });
}

export async function reopenRoom(roomId: string) {
  await update(roomRef(roomId), {
    isOpen: true,
    updatedAt: serverTimestamp(),
  });
}

// ─── Utilities ────────────────────────────────────────────────────────────────

export function totalReactions(item: BoardItem): number {
  const r = item.reactions;
  return (r.heart ?? 0) + (r.amen ?? 0) + (r.clap ?? 0) + (r.fire ?? 0);
}

export function totalComments(item: BoardItem): number {
  return item.comments.length;
}
