import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Hash, Layers, Plus, Sparkles, User, X } from "lucide-react";
import { BrandMark } from "../components/BrandMark";
import {
  createRoom,
  DEFAULT_LANE_PRESETS,
  normalizeRoomCode,
  storeDisplayName,
} from "../lib/board";
import { ROOM_THEMES, useApplyTheme, type RoomThemeId } from "../lib/theme";
import { cn } from "../lib/utils";

export default function CreateRoom() {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [hostName, setHostName] = useState("");
  const [shortCode, setShortCode] = useState("");
  const [theme, setTheme] = useState<RoomThemeId>("warm");
  useApplyTheme(theme);
  const [lanes, setLanes] = useState<string[]>([...DEFAULT_LANE_PRESETS]);
  const [customLane, setCustomLane] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  const togglePresetLane = (lane: string) => {
    setLanes((current) =>
      current.includes(lane)
        ? current.filter((item) => item !== lane)
        : [...current, lane],
    );
  };

  const handleAddCustomLane = () => {
    const trimmed = customLane.trim();
    if (!trimmed) return;
    if (lanes.some((item) => item.toLowerCase() === trimmed.toLowerCase())) {
      setCustomLane("");
      return;
    }
    if (lanes.length >= 8) {
      setError("You can add up to 8 lanes per gathering.");
      return;
    }
    setLanes((current) => [...current, trimmed]);
    setCustomLane("");
    setError("");
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setIsSaving(true);

    try {
      const displayName = hostName.trim() || "Host";
      const roomId = await createRoom({
        name,
        theme,
        hostName: displayName,
        shortCode,
        lanes,
      });
      storeDisplayName(roomId, displayName);

      navigate(`/board/${roomId}`);
    } catch (createError) {
      setError(
        createError instanceof Error
          ? createError.message
          : "We couldn't create the gathering right now.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div data-theme={theme} className="min-h-[100svh] bg-surface text-on-surface flex flex-col transition-colors duration-300">
      <header className="px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3 sm:px-6">
        <div className="mx-auto flex w-full max-w-2xl items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-on-surface-variant hover:text-on-surface transition-colors font-medium"
          >
            <ArrowLeft className="w-5 h-5" />
            Back home
          </Link>
          <BrandMark showWordmark wordmarkClassName="text-lg" />
        </div>
      </header>

      <main className="flex-1 px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-2 sm:px-6">
        <div className="mx-auto w-full max-w-2xl rounded-[2rem] border border-outline-variant/20 bg-surface-container-lowest p-6 shadow-sm sm:p-8 md:p-10">
          <div className="mb-8 text-center">
            <h1 className="font-headline text-3xl sm:text-4xl font-bold text-on-surface mb-2">
              Light a new gathering.
            </h1>
            <p className="text-on-surface-variant text-base sm:text-lg">
              Create a shared board for your retreat, prayer night, or fellowship circle.
            </p>
          </div>

          <form onSubmit={handleCreate} className="space-y-7">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="space-y-2.5">
                <label
                  htmlFor="hostName"
                  className="block text-xs font-bold text-on-surface uppercase tracking-[0.18em]"
                >
                  Your Name
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                    <User className="h-5 w-5 text-on-surface-variant/60" />
                  </div>
                  <input
                    id="hostName"
                    type="text"
                    value={hostName}
                    onChange={(e) => setHostName(e.target.value)}
                    placeholder="e.g. Pastor Mike"
                    className="w-full bg-surface-container-low border-2 border-transparent focus:border-primary rounded-2xl pl-12 pr-4 py-3.5 text-base outline-none transition-colors placeholder:text-on-surface-variant/45"
                    required
                  />
                </div>
              </div>

              <div className="space-y-2.5">
                <label
                  htmlFor="shortCode"
                  className="block text-xs font-bold text-on-surface uppercase tracking-[0.18em]"
                >
                  Room Code
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                    <Hash className="h-5 w-5 text-on-surface-variant/60" />
                  </div>
                  <input
                    id="shortCode"
                    type="text"
                    value={shortCode}
                    onChange={(e) => setShortCode(normalizeRoomCode(e.target.value))}
                    placeholder="AUTO"
                    maxLength={6}
                    className="w-full bg-surface-container-low border-2 border-transparent focus:border-primary rounded-2xl pl-12 pr-4 py-3.5 text-base font-bold tracking-[0.22em] uppercase outline-none transition-colors placeholder:text-on-surface-variant/40"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              <label
                htmlFor="name"
                className="block text-xs font-bold text-on-surface uppercase tracking-[0.18em]"
              >
                Gathering Name
              </label>
              <input
                id="name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Wilderness Retreat 2026"
                className="w-full bg-surface-container-low border-2 border-transparent focus:border-primary rounded-2xl px-5 py-3.5 text-base sm:text-lg outline-none transition-colors placeholder:text-on-surface-variant/45"
                required
              />
            </div>

            {/* Atmosphere picker */}
            <div className="space-y-3">
              <label className="block text-xs font-bold text-on-surface uppercase tracking-[0.18em]">
                Atmosphere
              </label>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {ROOM_THEMES.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTheme(item.id)}
                    className={cn(
                      "relative rounded-2xl p-4 border-2 text-left transition-all cursor-pointer",
                      theme === item.id
                        ? "border-primary bg-primary-container/20"
                        : "border-outline-variant/25 hover:border-outline-variant",
                    )}
                  >
                    <div
                      className={cn(
                        "relative w-9 h-9 rounded-full mb-3 shadow-sm border border-black/10",
                        item.swatch,
                      )}
                    >
                      <span
                        className={cn(
                          "absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-surface-container-lowest",
                          item.accent,
                        )}
                      />
                    </div>
                    <span className="font-bold text-on-surface block">{item.name}</span>
                    <span className="text-xs text-on-surface-variant block mt-0.5">
                      {item.subtitle}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Lanes builder */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-primary" />
                <label className="block text-xs font-bold text-on-surface uppercase tracking-[0.18em]">
                  Board Lanes
                </label>
              </div>
              <p className="text-xs text-on-surface-variant">
                Choose sections for your board. You can change these anytime in Event Control.
              </p>
              <div className="flex flex-wrap gap-2">
                {DEFAULT_LANE_PRESETS.map((preset) => {
                  const active = lanes.includes(preset);
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => togglePresetLane(preset)}
                      className={cn(
                        "rounded-full px-4 py-2 text-sm font-bold transition-colors cursor-pointer border",
                        active
                          ? "bg-primary text-on-primary border-primary"
                          : "bg-surface-container-low text-on-surface-variant border-outline-variant/25 hover:bg-surface-variant",
                      )}
                    >
                      {preset}
                    </button>
                  );
                })}
                {lanes
                  .filter(
                    (lane) =>
                      !(DEFAULT_LANE_PRESETS as readonly string[]).includes(lane),
                  )
                  .map((lane) => (
                    <span
                      key={lane}
                      className="inline-flex items-center gap-1.5 rounded-full bg-secondary-container text-on-secondary-container px-3.5 py-2 text-sm font-bold"
                    >
                      {lane}
                      <button
                        type="button"
                        onClick={() =>
                          setLanes((current) => current.filter((item) => item !== lane))
                        }
                        aria-label={`Remove ${lane}`}
                        className="hover:text-error cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={customLane}
                  onChange={(e) => setCustomLane(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddCustomLane();
                    }
                  }}
                  placeholder="Add custom lane (e.g. Scripture)"
                  maxLength={24}
                  className="flex-1 bg-surface-container-low border-2 border-transparent focus:border-primary rounded-2xl px-4 py-2.5 text-sm outline-none transition-colors placeholder:text-on-surface-variant/45"
                />
                <button
                  type="button"
                  onClick={handleAddCustomLane}
                  disabled={!customLane.trim()}
                  className="inline-flex items-center gap-1.5 rounded-full bg-surface-container-high px-4 py-2.5 text-sm font-bold text-on-surface hover:bg-surface-variant disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="w-4 h-4" /> Add
                </button>
              </div>
            </div>

            {error ? (
              <div className="rounded-2xl border border-error/25 bg-error/10 px-4 py-3 text-sm text-error">
                {error}
              </div>
            ) : null}

            <div className="pt-2">
              <button
                type="submit"
                disabled={isSaving}
                className="w-full bg-primary text-on-primary py-4 rounded-full font-bold text-base sm:text-lg hover:bg-primary-dim transition-colors shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {isSaving ? "Creating Gathering..." : "Open Ember Board"}
                <Sparkles className="w-5 h-5" />
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}
