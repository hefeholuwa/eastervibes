import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, Hash, User } from "lucide-react";
import { BrandMark } from "../components/BrandMark";
import {
  getRoom,
  getStoredDisplayName,
  joinRoom,
  type Room,
} from "../lib/board";
import { resolveRoomTheme, useApplyTheme } from "../lib/theme";

export default function JoinRoom() {
  const { id } = useParams();
  const navigate = useNavigate();
  const roomId = id ?? "";
  const [room, setRoom] = useState<Room | null>(null);
  const [isLoadingRoom, setIsLoadingRoom] = useState(true);
  const [name, setName] = useState(() => (roomId ? getStoredDisplayName(roomId) : ""));
  const [isJoining, setIsJoining] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!roomId) {
      setError("Missing gathering ID.");
      setIsLoadingRoom(false);
      return;
    }

    let cancelled = false;
    setIsLoadingRoom(true);
    getRoom(roomId)
      .then((loaded) => {
        if (!cancelled) {
          setRoom(loaded);
          setError("");
        }
      })
      .catch((loadError) => {
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "We couldn't find that gathering.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoadingRoom(false);
      });

    return () => {
      cancelled = true;
    };
  }, [roomId]);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomId) return;

    setError("");
    setIsJoining(true);

    try {
      await joinRoom(roomId, name.trim());
      navigate(`/board/${roomId}`);
    } catch (joinError) {
      setError(
        joinError instanceof Error
          ? joinError.message
          : "We couldn't join that gathering right now.",
      );
    } finally {
      setIsJoining(false);
    }
  };

  const activeTheme = resolveRoomTheme(room?.theme);
  useApplyTheme(activeTheme);

  return (
    <div
      data-theme={activeTheme}
      className="min-h-[100svh] bg-surface text-on-surface flex flex-col"
    >
      <header className="px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3 sm:px-6">
        <div className="mx-auto flex w-full max-w-md items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-on-surface-variant hover:text-on-surface transition-colors font-medium"
          >
            <ArrowLeft className="w-5 h-5" />
            Home
          </Link>
          <BrandMark showWordmark wordmarkClassName="text-lg" />
        </div>
      </header>

      <main className="flex-1 px-4 pb-[max(2rem,env(safe-area-inset-bottom))] flex items-center justify-center sm:px-6">
        <div className="w-full max-w-md rounded-[2rem] border border-outline-variant/20 bg-surface-container-lowest p-6 text-center shadow-sm sm:p-10">
          <div className="flex justify-center mb-6">
            <BrandMark />
          </div>

          {isLoadingRoom ? (
            <p className="text-on-surface-variant py-8">Finding your gathering...</p>
          ) : room && !room.isOpen ? (
            <>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary mb-2">
                Gathering Ended
              </p>
              <h1 className="font-headline text-3xl font-bold text-on-surface mb-3">
                {room.name}
              </h1>
              <p className="text-on-surface-variant mb-8 leading-relaxed">
                This campfire has wrapped up. You can still browse the prayers,
                testimonies, and photos shared during the event.
              </p>
              <Link
                to={`/summary/${room.id}`}
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-primary px-6 py-4 font-bold text-on-primary hover:bg-primary-dim transition-colors shadow-md"
              >
                View Event Recap <ArrowRight className="w-5 h-5" />
              </Link>
            </>
          ) : (
            <>
              {room?.shortCode ? (
                <div className="inline-flex items-center gap-1.5 rounded-full bg-primary-container/30 px-3.5 py-1.5 text-xs font-bold tracking-[0.2em] text-primary mb-3">
                  <Hash className="w-3.5 h-3.5" />
                  {room.shortCode}
                </div>
              ) : null}

              <h1 className="font-headline text-3xl sm:text-4xl font-bold text-on-surface mb-3">
                {room ? room.name : "Join the fire"}
              </h1>
              <p className="text-on-surface-variant text-base mb-8">
                Enter your name to share prayers, testimonies, and moments with everyone here.
              </p>

              <form onSubmit={handleJoin} className="space-y-5">
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                    <User className="h-5 w-5 text-on-surface-variant/55" />
                  </div>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your display name"
                    className="w-full bg-surface-container-low border-2 border-transparent focus:border-primary rounded-2xl pl-12 pr-5 py-4 text-base outline-none transition-colors placeholder:text-on-surface-variant/45"
                    autoFocus
                    required
                  />
                </div>

                {error ? (
                  <div className="rounded-2xl border border-error/25 bg-error/10 px-4 py-3 text-left text-sm text-error">
                    {error}
                  </div>
                ) : null}

                <button
                  type="submit"
                  disabled={isJoining || !name.trim() || (!room && Boolean(error))}
                  className="w-full bg-primary text-on-primary py-4 rounded-full font-bold text-base sm:text-lg hover:bg-primary-dim transition-colors shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isJoining ? "Stepping in..." : "Join Gathering"}
                  <ArrowRight className="w-5 h-5" />
                </button>
              </form>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
