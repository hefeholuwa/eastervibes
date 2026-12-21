import {
  onChildAdded,
  onDisconnect,
  onValue,
  push,
  ref as dbRef,
  remove,
  serverTimestamp,
  set,
  update,
} from "firebase/database";
import { assertFirebaseConfigured, db } from "./firebase";

export const MAX_P2P_CALL_PARTICIPANTS = 6;

const ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
  { urls: "stun:stun2.l.google.com:19302" },
];

export type CallParticipant = {
  id: string;
  name: string;
  muted: boolean;
  joinedAt?: number;
};

export type PeerConnectionState = "connecting" | "connected" | "failed" | "disconnected";

type SignalMessage = {
  from: string;
  type: "offer" | "answer" | "candidate";
  payload: RTCSessionDescriptionInit | RTCIceCandidateInit;
};

function ensureDb() {
  assertFirebaseConfigured();
  return db!;
}

export function callParticipantsPath(roomId: string) {
  return `rooms/${roomId}/call/participants`;
}

function callSignalsPath(roomId: string, participantId: string) {
  return `rooms/${roomId}/call/signals/${participantId}`;
}

export function subscribeToCallParticipants(
  roomId: string,
  onNext: (participants: CallParticipant[]) => void,
) {
  try {
    const ref = dbRef(ensureDb(), callParticipantsPath(roomId));
    return onValue(ref, (snapshot) => {
      const raw = snapshot.val() as Record<string, Record<string, unknown>> | null;
      if (!raw) {
        onNext([]);
        return;
      }
      const list = Object.entries(raw)
        .map(([id, value]) => ({
          id,
          name: String(value.name ?? "Guest"),
          muted: Boolean(value.muted ?? false),
          joinedAt: typeof value.joinedAt === "number" ? value.joinedAt : undefined,
        }))
        .sort((a, b) => (a.joinedAt ?? 0) - (b.joinedAt ?? 0));
      onNext(list);
    });
  } catch {
    return () => undefined;
  }
}

export type ActiveCallSession = {
  setMuted: (muted: boolean) => Promise<void>;
  leave: () => Promise<void>;
  localStream: MediaStream;
};

export async function startPeerCallSession(options: {
  roomId: string;
  participantId: string;
  name: string;
  onRemoteStream: (peerId: string, stream: MediaStream) => void;
  onPeerState: (peerId: string, state: PeerConnectionState) => void;
  onPeerRemoved: (peerId: string) => void;
  onError: (message: string) => void;
}): Promise<ActiveCallSession> {
  const {
    roomId,
    participantId,
    name,
    onRemoteStream,
    onPeerState,
    onPeerRemoved,
    onError,
  } = options;

  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    throw new Error("Live calling requires microphone access in a modern browser.");
  }

  // Two-way calls need echo cancellation so speakers do not feed audio back into their mic.
  const localStream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
      sampleRate: { ideal: 48000 },
    },
    video: false,
  });

  const database = ensureDb();
  const meRef = dbRef(database, `${callParticipantsPath(roomId)}/${participantId}`);
  const mySignalsRef = dbRef(database, callSignalsPath(roomId, participantId));
  const allParticipantsRef = dbRef(database, callParticipantsPath(roomId));

  const peers = new Map<string, RTCPeerConnection>();
  const pendingCandidates = new Map<string, RTCIceCandidateInit[]>();
  const remoteStreams = new Map<string, MediaStream>();
  let closed = false;

  const sendSignal = async (targetId: string, signal: SignalMessage) => {
    if (closed) return;
    const targetRef = push(dbRef(database, callSignalsPath(roomId, targetId)));
    await set(targetRef, {
      ...signal,
      createdAt: serverTimestamp(),
    });
  };

  const cleanupPeer = (peerId: string) => {
    const pc = peers.get(peerId);
    if (pc) {
      pc.onicecandidate = null;
      pc.ontrack = null;
      pc.onconnectionstatechange = null;
      pc.close();
      peers.delete(peerId);
    }
    pendingCandidates.delete(peerId);
    remoteStreams.delete(peerId);
    onPeerRemoved(peerId);
  };

  const getOrCreatePeer = (peerId: string) => {
    const existing = peers.get(peerId);
    if (existing) return existing;

    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    peers.set(peerId, pc);
    onPeerState(peerId, "connecting");

    localStream.getTracks().forEach((track) => {
      pc.addTrack(track, localStream);
    });

    pc.onicecandidate = (event) => {
      if (event.candidate && !closed) {
        void sendSignal(peerId, {
          from: participantId,
          type: "candidate",
          payload: event.candidate.toJSON(),
        }).catch(() => undefined);
      }
    };

    pc.ontrack = (event) => {
      const [stream] = event.streams;
      if (stream) {
        remoteStreams.set(peerId, stream);
        onRemoteStream(peerId, stream);
      } else {
        let fallback = remoteStreams.get(peerId);
        if (!fallback) {
          fallback = new MediaStream();
          remoteStreams.set(peerId, fallback);
        }
        fallback.addTrack(event.track);
        onRemoteStream(peerId, fallback);
      }
    };

    pc.onconnectionstatechange = () => {
      const state = pc.connectionState;
      if (state === "connected") {
        onPeerState(peerId, "connected");
      } else if (state === "failed") {
        onPeerState(peerId, "failed");
      } else if (state === "disconnected" || state === "closed") {
        onPeerState(peerId, "disconnected");
      } else {
        onPeerState(peerId, "connecting");
      }
    };

    return pc;
  };

  const flushCandidates = async (peerId: string, pc: RTCPeerConnection) => {
    const queued = pendingCandidates.get(peerId) ?? [];
    pendingCandidates.delete(peerId);
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // Ignore stale ICE candidates.
      }
    }
  };

  const initiateOffer = async (peerId: string) => {
    try {
      const pc = getOrCreatePeer(peerId);
      if (pc.signalingState !== "stable") return;
      const offer = await pc.createOffer({ offerToReceiveAudio: true });
      await pc.setLocalDescription(offer);
      await sendSignal(peerId, {
        from: participantId,
        type: "offer",
        payload: offer,
      });
    } catch {
      onError("Could not start peer audio connection.");
    }
  };

  // Clear stale incoming signals before registering
  await remove(mySignalsRef).catch(() => undefined);

  // Register self with disconnect cleanup
  await set(meRef, {
    name,
    muted: false,
    joinedAt: serverTimestamp(),
  });
  void onDisconnect(meRef).remove().catch(() => undefined);
  void onDisconnect(mySignalsRef).remove().catch(() => undefined);

  // Listen for incoming WebRTC signals
  const unsubSignals = onChildAdded(mySignalsRef, (snapshot) => {
    const signal = snapshot.val() as SignalMessage | null;
    void remove(snapshot.ref).catch(() => undefined);
    if (!signal || !signal.from || signal.from === participantId || closed) return;

    const peerId = signal.from;
    void (async () => {
      try {
        const pc = getOrCreatePeer(peerId);

        if (signal.type === "offer") {
          const offerDesc = signal.payload as RTCSessionDescriptionInit;
          if (pc.signalingState !== "stable") {
            await Promise.all([
              pc.setLocalDescription({ type: "rollback" }),
              pc.setRemoteDescription(new RTCSessionDescription(offerDesc)),
            ]);
          } else {
            await pc.setRemoteDescription(new RTCSessionDescription(offerDesc));
          }
          await flushCandidates(peerId, pc);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await sendSignal(peerId, {
            from: participantId,
            type: "answer",
            payload: answer,
          });
        } else if (signal.type === "answer") {
          if (pc.signalingState === "have-local-offer") {
            await pc.setRemoteDescription(
              new RTCSessionDescription(signal.payload as RTCSessionDescriptionInit),
            );
            await flushCandidates(peerId, pc);
          }
        } else if (signal.type === "candidate") {
          const candidate = signal.payload as RTCIceCandidateInit;
          if (pc.remoteDescription && pc.remoteDescription.type) {
            await pc.addIceCandidate(new RTCIceCandidate(candidate));
          } else {
            const list = pendingCandidates.get(peerId) ?? [];
            list.push(candidate);
            pendingCandidates.set(peerId, list);
          }
        }
      } catch {
        onPeerState(peerId, "failed");
      }
    })();
  });

  // Track peers joining/leaving call
  const unsubParticipants = onValue(allParticipantsRef, (snapshot) => {
    if (closed) return;
    const raw = snapshot.val() as Record<string, Record<string, unknown>> | null;
    const activeIds = new Set(Object.keys(raw ?? {}));

    // Remove peers that left
    for (const peerId of Array.from(peers.keys())) {
      if (!activeIds.has(peerId)) {
        cleanupPeer(peerId);
      }
    }

    // Create offers deterministically (higher ID initiates) to avoid offer collisions
    for (const peerId of activeIds) {
      if (peerId === participantId) continue;
      if (!peers.has(peerId) && participantId > peerId) {
        void initiateOffer(peerId);
      }
    }
  });

  const setMuted = async (muted: boolean) => {
    localStream.getAudioTracks().forEach((track) => {
      track.enabled = !muted;
    });
    if (!closed) {
      await update(meRef, { muted }).catch(() => undefined);
    }
  };

  const leave = async () => {
    if (closed) return;
    closed = true;
    unsubSignals();
    unsubParticipants();
    for (const peerId of Array.from(peers.keys())) {
      cleanupPeer(peerId);
    }
    localStream.getTracks().forEach((track) => track.stop());
    await remove(meRef).catch(() => undefined);
    await remove(mySignalsRef).catch(() => undefined);
  };

  return {
    setMuted,
    leave,
    localStream,
  };
}
