import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Clock3,
  Flame,
  Hash,
  Image as ImageIcon,
  MessageSquareHeart,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import { BrandMark } from "../components/BrandMark";
import {
  createRoom,
  DEFAULT_LANE_PRESETS,
  findRoomByCode,
  getRecentBoards,
  normalizeRoomCode,
  removeRecentBoard,
  storeDisplayName,
  type RecentBoard,
} from "../lib/board";

export default function LandingPage() {
  const navigate = useNavigate();
  const [isCreatingDemo, setIsCreatingDemo] = useState(false);
  const [recentBoards, setRecentBoards] = useState<RecentBoard[]>([]);
  const [roomCode, setRoomCode] = useState("");
  const [codeError, setCodeError] = useState("");
  const [isJoining, setIsJoining] = useState(false);

  useEffect(() => {
    setRecentBoards(getRecentBoards());
  }, []);

  const handleJoinByCode = async () => {
    const code = normalizeRoomCode(roomCode);
    if (code.length !== 6) {
      setCodeError("Enter a 6-character room code.");
      return;
    }
    setCodeError("");
    setIsJoining(true);
    try {
      const room = await findRoomByCode(code);
      if (!room) {
        setCodeError("No gathering found with that code. Check and try again.");
        return;
      }
      if (!room.isOpen) {
        navigate(`/summary/${room.id}`);
        return;
      }
      navigate(`/join/${room.id}`);
    } catch (error) {
      setCodeError(
        error instanceof Error
          ? error.message
          : "Something went wrong. Please try again.",
      );
    } finally {
      setIsJoining(false);
    }
  };

  const handleTryDemo = async () => {
    if (isCreatingDemo) return;
    setIsCreatingDemo(true);

    try {
      const roomId = await createRoom({
        name: "Campfire Demo Board",
        theme: "warm",
        hostName: "Retreat Host",
        lanes: [...DEFAULT_LANE_PRESETS],
      });
      storeDisplayName(roomId, "Retreat Host");
      navigate(`/board/${roomId}`);
    } catch {
      navigate("/create");
    } finally {
      setIsCreatingDemo(false);
    }
  };

  const handleRemoveRecent = (id: string) => {
    removeRecentBoard(id);
    setRecentBoards(getRecentBoards());
  };

  return (
    <div
      data-theme="warm"
      className="min-h-[100svh] flex flex-col overflow-x-clip bg-[radial-gradient(circle_at_top,_rgba(238,130,67,0.18),_transparent_38%),linear-gradient(180deg,_#fffdf8_0%,_#fbf6ec_38%,_#efe7d8_100%)] text-on-surface"
    >
      {/* Top Nav */}
      <header className="sticky top-0 z-20 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3 sm:px-6">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-3 rounded-full border border-outline-variant/25 bg-surface-container-lowest/85 px-4 py-2.5 shadow-sm backdrop-blur-md sm:px-6">
          <Link to="/" className="shrink-0">
            <BrandMark showWordmark />
          </Link>
          <nav className="hidden md:flex items-center gap-8 font-medium text-sm">
            <a href="#features" className="text-on-surface-variant hover:text-primary transition-colors">
              Features
            </a>
            <a href="#how-it-works" className="text-on-surface-variant hover:text-primary transition-colors">
              How it Works
            </a>
            <a href="#examples" className="text-on-surface-variant hover:text-primary transition-colors">
              Gatherings
            </a>
          </nav>
          <Link
            to="/create"
            className="bg-primary text-on-primary px-4 sm:px-5 py-2.5 rounded-full font-bold text-sm hover:bg-primary-dim transition-colors shadow-sm whitespace-nowrap"
          >
            Start a Fire
          </Link>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1 px-4 pb-20 pt-8 sm:px-6 sm:pt-14 sm:pb-28">
        <section className="mx-auto flex w-full max-w-6xl flex-col items-center text-center">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-outline-variant/25 bg-surface-container-lowest/80 text-on-surface-variant text-xs sm:text-sm font-medium mb-6 sm:mb-8">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-primary" />
            </span>
            Built for wilderness retreats, camps, and worship nights
          </div>

          <h1 className="font-headline text-4xl sm:text-6xl md:text-7xl font-bold tracking-tight text-on-surface mb-5 sm:mb-6 leading-[0.98]">
            Gather around <br className="hidden sm:block" />
            <span className="text-primary italic">the fire.</span>
          </h1>

          <p className="text-base sm:text-lg md:text-xl text-on-surface-variant max-w-2xl mb-8 sm:mb-10 leading-relaxed px-2 sm:px-0">
            Step away from the noise. Ember gives your church retreat, camp, or
            prayer night one living board for prayers, testimonies, gratitude,
            and snapshots in real time.
          </p>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 sm:gap-4 w-full sm:w-auto max-w-sm sm:max-w-none">
            <Link
              to="/create"
              className="w-full sm:w-auto bg-primary text-on-primary px-7 py-4 rounded-full font-bold text-base sm:text-lg hover:bg-primary-dim transition-all shadow-md hover:shadow-lg flex items-center justify-center gap-2"
            >
              Create a gathering <ArrowRight className="w-5 h-5" />
            </Link>
            <button
              type="button"
              onClick={handleTryDemo}
              disabled={isCreatingDemo}
              className="w-full sm:w-auto bg-surface-container-high text-on-surface px-7 py-4 rounded-full font-bold text-base sm:text-lg hover:bg-surface-variant transition-colors flex items-center justify-center disabled:opacity-60 cursor-pointer"
            >
              {isCreatingDemo ? "Lighting demo..." : "Try Demo Board"}
            </button>
          </div>

          <div className="mt-6 w-full max-w-md">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleJoinByCode();
              }}
              className="rounded-full border border-outline-variant/25 bg-surface-container-lowest/95 p-2 shadow-sm backdrop-blur-sm"
            >
              <div className="flex items-center gap-2">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-container text-on-primary-container">
                  <Hash className="w-4 h-4" />
                </div>
                <input
                  type="text"
                  value={roomCode}
                  onChange={(e) => {
                    setRoomCode(normalizeRoomCode(e.target.value));
                    setCodeError("");
                  }}
                  placeholder="Enter 6-char code"
                  aria-label="Room code"
                  className="min-w-0 flex-1 bg-transparent px-2 text-sm font-bold tracking-[0.22em] uppercase text-on-surface outline-none placeholder:text-on-surface-variant/45 placeholder:tracking-[0.06em]"
                />
                <button
                  type="submit"
                  disabled={isJoining || roomCode.length < 6}
                  className="rounded-full bg-primary px-5 py-3 text-sm font-bold text-on-primary transition-colors hover:bg-primary-dim disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {isJoining ? "..." : "Join"}
                </button>
              </div>
            </form>
            <div className="mt-2.5 flex items-center justify-center gap-2 text-xs">
              {codeError ? (
                <p className="text-error font-medium">{codeError}</p>
              ) : (
                <>
                  <span className="text-on-surface-variant">No sign-up needed.</span>
                  <Link
                    to="/create"
                    className="font-bold uppercase tracking-[0.14em] text-primary hover:text-primary-dim transition-colors"
                  >
                    Host a room
                  </Link>
                </>
              )}
            </div>
          </div>

          {/* Preview Showcase */}
          <div className="mt-12 grid w-full max-w-5xl grid-cols-1 gap-4 rounded-[2rem] border border-outline-variant/25 bg-surface-container-lowest/80 p-4 text-left shadow-sm backdrop-blur-sm sm:mt-16 sm:grid-cols-[1.35fr_0.95fr] sm:gap-6 sm:p-6">
            <div className="rounded-[1.5rem] bg-[linear-gradient(160deg,rgba(240,138,75,0.16),rgba(255,253,248,0.65))] p-4 sm:p-6">
              <div className="mb-4 flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.22em] text-on-surface-variant">
                    Live Retreat Board
                  </p>
                  <h2 className="mt-1 font-headline text-2xl sm:text-3xl font-bold text-on-surface">
                    Wilderness Weekend
                  </h2>
                </div>
                <div className="rounded-full bg-surface-container-lowest px-3.5 py-2 text-xs font-bold text-primary shadow-sm border border-outline-variant/15">
                  34 gathered
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-[1.5rem] border border-outline-variant/20 ember-dot-bg p-4">
                <div className="rounded-2xl bg-[#fbf0be] p-4 shadow-sm text-[#272219]">
                  <span className="inline-block rounded-full bg-black/5 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider mb-2">
                    Prayer
                  </span>
                  <p className="text-sm font-medium leading-relaxed">
                    Praying that God meets every weary heart around the camp tonight.
                  </p>
                  <div className="mt-3 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider opacity-70">
                    <span>Ada</span>
                    <span>🙏 14</span>
                  </div>
                </div>

                <div className="rounded-2xl bg-[#d9ecdf] p-4 shadow-sm text-[#272219]">
                  <span className="inline-block rounded-full bg-black/5 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider mb-2">
                    Testimony
                  </span>
                  <p className="text-sm font-medium leading-relaxed">
                    First quiet morning with no phone notifications. My soul actually exhaled.
                  </p>
                  <div className="mt-3 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider opacity-70">
                    <span>Tobi</span>
                    <span>🔥 9</span>
                  </div>
                </div>

                <div className="sm:col-span-2 rounded-2xl bg-surface-container-lowest p-3 shadow-sm border border-outline-variant/15 flex items-center gap-3.5">
                  <div className="h-16 w-20 shrink-0 rounded-xl bg-[linear-gradient(135deg,#18241d_0%,#3f5946_45%,#e96d34_100%)] flex items-center justify-center">
                    <Flame className="w-6 h-6 text-[#fbe6b8]" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-on-surface line-clamp-2">
                      Sunset worship by the hillside before the evening session.
                    </p>
                    <p className="mt-1 text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                      Mike · Photos · 3 comments
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-col justify-between gap-4 rounded-[1.5rem] bg-[#131915] text-[#f2ece1] p-5 sm:p-6">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#ee8243]">
                  Three Live Atmospheres
                </p>
                <h3 className="mt-2 font-headline text-2xl sm:text-3xl font-bold leading-tight">
                  From sunrise devotionals to midnight bonfires.
                </h3>
                <p className="mt-3 text-sm text-[#a9b2a8] leading-relaxed">
                  Every board adopts the theme you pick so the screen fits the room.
                </p>
              </div>
              <div className="space-y-2.5">
                {[
                  { name: "Hearth", desc: "Warm parchment and ember glow", swatch: "bg-[#fbf6ec]", accent: "bg-[#a83c10]" },
                  { name: "Mist", desc: "Alpine stone and cedar sage", swatch: "bg-[#f1f5f3]", accent: "bg-[#265c50]" },
                  { name: "Pine", desc: "Forest night and amber fire", swatch: "bg-[#1d2620]", accent: "bg-[#ee8243]" },
                ].map((item) => (
                  <div
                    key={item.name}
                    className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-3.5 py-3"
                  >
                    <div className={`relative h-8 w-8 rounded-full border border-white/15 shrink-0 ${item.swatch}`}>
                      <span className={`absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-[#131915] ${item.accent}`} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold">{item.name}</p>
                      <p className="text-xs text-[#a9b2a8] truncate">{item.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Recent Boards */}
          {recentBoards.length > 0 ? (
            <div className="mt-10 w-full max-w-5xl rounded-[2rem] border border-outline-variant/25 bg-surface-container-lowest/90 p-5 shadow-sm sm:p-6 text-left">
              <div className="flex items-center gap-2 text-on-surface mb-4">
                <Clock3 className="w-5 h-5 text-primary" />
                <h3 className="font-headline text-2xl font-bold">Recent Gatherings</h3>
              </div>
              <div className="grid gap-3">
                {recentBoards.map((board) => (
                  <div
                    key={board.id}
                    className="flex flex-col gap-3 rounded-2xl border border-outline-variant/20 bg-surface-container-low px-4 py-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-on-surface truncate">{board.name}</p>
                      <p className="text-sm text-on-surface-variant">
                        {board.shortCode ? `Code: ${board.shortCode}` : "Saved gathering"}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/summary/${board.id}`}
                        className="rounded-full bg-surface-container-lowest px-4 py-2.5 text-sm font-bold text-on-surface border border-outline-variant/20 hover:bg-surface-variant transition-colors"
                      >
                        Recap
                      </Link>
                      <Link
                        to={`/board/${board.id}`}
                        className="rounded-full bg-primary px-4 py-2.5 text-sm font-bold text-on-primary hover:bg-primary-dim transition-colors"
                      >
                        Return
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleRemoveRecent(board.id)}
                        title="Remove from recent"
                        aria-label={`Remove ${board.name} from recent gatherings`}
                        className="rounded-full p-2.5 text-on-surface-variant hover:bg-error/10 hover:text-error transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* Features */}
          <div id="features" className="scroll-mt-24 grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6 mt-16 sm:mt-24 w-full max-w-5xl text-left">
            <div className="bg-surface-container-lowest p-6 sm:p-8 rounded-3xl border border-outline-variant/25 shadow-sm">
              <div className="w-12 h-12 bg-primary-container text-on-primary-container rounded-2xl flex items-center justify-center mb-6">
                <Users className="w-6 h-6" />
              </div>
              <h3 className="font-headline text-2xl font-bold mb-3">Live Fellowship</h3>
              <p className="text-on-surface-variant leading-relaxed">
                Prayers, testimonies, comments, and Amens sync immediately across every phone with zero refresh.
              </p>
            </div>

            <div className="bg-surface-container-lowest p-6 sm:p-8 rounded-3xl border border-outline-variant/25 shadow-sm">
              <div className="w-12 h-12 bg-secondary-container text-on-secondary-container rounded-2xl flex items-center justify-center mb-6">
                <ImageIcon className="w-6 h-6" />
              </div>
              <h3 className="font-headline text-2xl font-bold mb-3">Lanes and Moments</h3>
              <p className="text-on-surface-variant leading-relaxed">
                Organize posts into Prayer, Testimony, Gratitude, and Photos. Share notes, captions, 1-minute voice notes, and video moments.
              </p>
            </div>

            <div className="bg-surface-container-lowest p-6 sm:p-8 rounded-3xl border border-outline-variant/25 shadow-sm">
              <div className="w-12 h-12 bg-tertiary-container text-on-tertiary-container rounded-2xl flex items-center justify-center mb-6">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h3 className="font-headline text-2xl font-bold mb-3">Quiet Stewardship</h3>
              <p className="text-on-surface-variant leading-relaxed">
                Host controls for approval queues, anonymous sharing, pinned words, prompts, and pausing posts whenever you pray.
              </p>
            </div>
          </div>

          {/* How It Works */}
          <section id="how-it-works" className="scroll-mt-24 mt-16 sm:mt-24 w-full max-w-5xl text-left">
            <div className="mb-8 text-center">
              <p className="text-xs font-bold uppercase tracking-[0.22em] text-primary">
                How It Works
              </p>
              <h2 className="mt-2 font-headline text-3xl sm:text-4xl font-bold text-on-surface">
                Ready before the first song ends.
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
              {[
                {
                  step: "01",
                  title: "Light a room",
                  body: "Pick your gathering name, atmosphere, custom 6-character code, and lanes in under thirty seconds.",
                },
                {
                  step: "02",
                  title: "Call out the code",
                  body: "Share the short code or link from stage. Guests join straight from their phone browser without accounts.",
                },
                {
                  step: "03",
                  title: "Keep the recap",
                  body: "When the retreat wraps, close the room and export a clean summary of top testimonies, photos, and reactions.",
                },
              ].map((item) => (
                <div
                  key={item.step}
                  className="rounded-3xl border border-outline-variant/20 bg-surface-container-low p-6 sm:p-7"
                >
                  <span className="font-headline text-3xl font-bold text-primary/70">
                    {item.step}
                  </span>
                  <h3 className="mt-3 font-headline text-2xl font-bold text-on-surface">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm sm:text-base text-on-surface-variant leading-relaxed">
                    {item.body}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* Examples / Gatherings */}
          <section id="examples" className="scroll-mt-24 mt-16 sm:mt-24 w-full max-w-5xl text-left">
            <div className="mb-8 text-center">
              <p className="text-xs font-bold uppercase tracking-[0.22em] text-primary">
                Made For Gatherings
              </p>
              <h2 className="mt-2 font-headline text-3xl sm:text-4xl font-bold text-on-surface">
                Every quiet circle needs a shared wall.
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[
                {
                  icon: Flame,
                  title: "Wilderness Retreats",
                  body: "Capture trail reflections, campfire prayers, and weekend memories in one place.",
                },
                {
                  icon: MessageSquareHeart,
                  title: "Prayer & Fasting Nights",
                  body: "Run anonymous mode so people can share heavy burdens honestly without hesitation.",
                },
                {
                  icon: Sparkles,
                  title: "Youth Camps & Conferences",
                  body: "Post live prompts between sessions and watch testimonies roll in from the whole hall.",
                },
              ].map((card) => (
                <div
                  key={card.title}
                  className="rounded-3xl border border-outline-variant/20 bg-surface-container-lowest p-6 shadow-sm"
                >
                  <card.icon className="w-6 h-6 text-primary mb-4" />
                  <h3 className="font-headline text-xl font-bold text-on-surface mb-2">
                    {card.title}
                  </h3>
                  <p className="text-sm text-on-surface-variant leading-relaxed">
                    {card.body}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </section>
      </main>

      <footer className="border-t border-outline-variant/20 bg-surface-container-low/70 px-4 py-8 sm:px-6">
        <div className="mx-auto flex w-full max-w-6xl flex-col sm:flex-row items-center justify-between gap-4 text-sm text-on-surface-variant">
          <div className="flex items-center gap-3">
            <BrandMark showWordmark wordmarkClassName="text-lg" />
            <span>Gather around the fire.</span>
          </div>
          <div className="flex items-center gap-5">
            <Link to="/create" className="hover:text-primary transition-colors font-medium">
              Create room
            </Link>
            <a href="#features" className="hover:text-primary transition-colors font-medium">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-primary transition-colors font-medium">
              How it works
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
