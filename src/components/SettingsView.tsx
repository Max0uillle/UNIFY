import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { open } from "@tauri-apps/plugin-dialog";
import {
  Check,
  FolderOpen,
  Keyboard,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import type {
  AccentPalette,
  AppSettings,
  BoostPreset,
  BoostSettings,
  BoostStatus,
  CacheCleanResult,
  CaptureSettings,
  DiscordRpcStatus,
  Game,
  GameSource,
  GlassIntensity,
  HeroVignette,
  LauncherPreferences,
  LibrarySortMode,
  OverlayPosition,
  PlaytimeAnalytics,
  SteamProfile,
  VideoCodec,
} from "../types";
import { api } from "../lib/tauri";
import { dlog } from "../lib/debug";
import { OVERLAY_FADE } from "../lib/overlayMotion";
import { LANGUAGE_OPTIONS, useI18n } from "../lib/i18n";
import { PLATFORM_LABELS, PLATFORM_ORDER } from "../lib/platforms";
import { usePlatformInfo } from "../lib/platformInfo";
import { ActivityHeatmap } from "./ActivityHeatmap";
import {
  ActivityKpiGrid,
  ActivityPerformanceGauge,
  MonthlyWrappedCard,
  PerGameInteractiveChart,
  PlaytimeByHourHeatmap,
  RecentSessionsList,
  StorageBreakdownDonut,
} from "./StatsCharts";

export type SettingsTab =
  | "activity"
  | "captures"
  | "boost"
  | "local"
  | "appearance"
  | "system";

const TABS: { id: SettingsTab; label: string }[] = [
  { id: "activity", label: "Activité" },
  { id: "captures", label: "Captures" },
  { id: "boost", label: "Performance" },
  { id: "local", label: "Jeux locaux" },
  { id: "appearance", label: "Apparence" },
  { id: "system", label: "Système" },
];

const DEFAULT_BOOST_SETTINGS: BoostSettings = {
  profile: "competitive",
  realtime_boost: true,
  auto_boost_on_launch: true,
  high_performance_power: true,
  high_cpu_priority: true,
  cpu_sets_optimization: true,
  eco_qos_background: true,
  pro_balance_dynamic: true,
  high_res_timer: true,
  directx_gpu_optimizations: true,
  trim_ram_on_launch: true,
  throttle_background_apps: true,
  enable_windows_game_mode: true,
  disable_game_dvr: false,
  disable_mouse_accel: false,
};

const PALETTES: { id: AccentPalette; label: string; sw: string[] }[] = [
  { id: "mono", label: "Mono", sw: ["#121212", "#ffffff", "#d4d4d8", "#71717a"] },
  { id: "ocean", label: "Ocean", sw: ["#173f5f", "#56a3d9", "#9cd3f8", "#8fc6d6"] },
  { id: "sage", label: "Sage", sw: ["#1f4b38", "#2f6b4f", "#96dbb6", "#ece2a8"] },
  { id: "amber", label: "Amber", sw: ["#664410", "#9c6818", "#d69429", "#f6c96c"] },
];

const CALM: [number, number, number, number] = [0.16, 1, 0.3, 1];

function CorbelSwitch({
  on,
  onChange,
  label,
}: {
  on: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={`relative inline-flex h-7 w-12 flex-none items-center rounded-full p-[3px] transition-colors duration-300 ${
        on ? "bg-white" : "bg-white/20"
      }`}
    >
      <motion.span
        aria-hidden="true"
        className={`block h-[22px] w-[22px] rounded-full shadow-sm ${
          on ? "bg-zinc-950" : "bg-white"
        }`}
        initial={false}
        animate={{ x: on ? 20 : 0 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      />
    </button>
  );
}

function formatKeyEventToShortcut(e: KeyboardEvent): string | null {
  const ignored = new Set(["Control", "Shift", "Alt", "Meta", "OS"]);
  if (ignored.has(e.key)) return null;

  const mods: string[] = [];
  if (e.ctrlKey) mods.push("Ctrl");
  if (e.altKey) mods.push("Alt");
  if (e.shiftKey) mods.push("Shift");

  let key = e.key;
  if (key === " ") key = "Space";
  else if (key.length === 1) key = key.toUpperCase();
  else if (/^f\d+$/i.test(key)) key = key.toUpperCase();

  return [...mods, key].join("+");
}

function HotkeyRecorder({
  label,
  description,
  value,
  onChange,
}: {
  label: string;
  description: string;
  value: string;
  onChange: (next: string) => void;
}) {
  const [listening, setListening] = useState(false);

  useEffect(() => {
    if (!listening) return;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") {
        setListening(false);
        return;
      }
      const shortcut = formatKeyEventToShortcut(e);
      if (shortcut) {
        setListening(false);
        onChange(shortcut);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [listening, onChange]);

  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <div className="text-sm font-semibold text-white">{label}</div>
        <div className="text-xs text-white/50 mt-0.5">{description}</div>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setListening((v) => !v)}
          className={`inline-flex items-center gap-2 px-4 h-9 rounded-full text-xs font-mono font-semibold transition ${
            listening
              ? "bg-white text-zinc-950 animate-pulse"
              : "bg-white/[0.08] hover:bg-white/[0.15] text-white"
          }`}
        >
          <Keyboard className="w-3.5 h-3.5" strokeWidth={1.75} />
          <span>{listening ? "..." : value || "—"}</span>
        </button>

        {value && !listening && (
          <button
            type="button"
            onClick={() => onChange("")}
            aria-label="Clear hotkey"
            className="w-8 h-8 rounded-full flex items-center justify-center text-white/45 hover:text-white hover:bg-white/10 transition"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}

interface SettingsViewProps {
  settings: AppSettings;
  analytics: PlaytimeAnalytics;
  initialTab?: SettingsTab;
  games: Game[];
  steamPath: string | null;
  epicPath: string | null;
  profile: SteamProfile | null;
  hasFriendsDock: boolean;
  onUpdatePreferences: (patch: Partial<LauncherPreferences>) => Promise<void>;
  onUpdateCaptureSettings: (capture: CaptureSettings) => Promise<void>;
  onUpdateBoostSettings: (boost: BoostSettings) => Promise<void>;
  onApplyBoostPreset: (preset: BoostPreset) => Promise<void>;
  onUpdateDiscordSettings: (
    enabled: boolean,
    clientId: string,
    webhookUrl: string
  ) => Promise<void>;
  onResetCustomHeroes: () => Promise<void>;
  onRefreshBoostStatus?: () => void;
  onAddCustomGame: (
    name: string,
    exePath: string,
    heroUrl?: string,
    coverUrl?: string
  ) => Promise<void>;
  onRemoveCustomGame: (gameId: string) => Promise<void>;
  onRescanSteam: () => void;
  onClose: () => void;
}

export function SettingsView({
  settings,
  analytics,
  initialTab = "activity",
  games,
  steamPath,
  epicPath,
  profile,
  hasFriendsDock,
  onUpdatePreferences,
  onUpdateCaptureSettings,
  onUpdateBoostSettings,
  onApplyBoostPreset,
  onUpdateDiscordSettings,
  onResetCustomHeroes,
  onRefreshBoostStatus,
  onAddCustomGame,
  onRemoveCustomGame,
  onRescanSteam,
  onClose,
}: SettingsViewProps) {
  useEffect(() => {
    dlog("mount", "SettingsView mounted");
    return () => dlog("mount", "SettingsView unmounted");
  }, []);
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const { pick, lang } = useI18n();
  const tabLabel = (id: SettingsTab): string => {
    switch (id) {
      case "activity":
        return pick("Activité", "Activity");
      case "captures":
        return pick("Captures", "Captures");
      case "boost":
        return pick("Performance", "Performance");
      case "local":
        return pick("Jeux locaux", "Local games");
      case "appearance":
        return pick("Apparence", "Appearance");
      default:
        return pick("Système", "System");
    }
  };
  const [captureError, setCaptureError] = useState<string | null>(null);
  const [audioDevices, setAudioDevices] = useState<string[]>([]);
  const [webhookUrl, setWebhookUrl] = useState<string>(
    settings.discord_webhook_url ?? ""
  );
  const [rpcStatus, setRpcStatus] = useState<DiscordRpcStatus | null>(null);
  const [savingDiscord, setSavingDiscord] = useState(false);
  const [boostStatus, setBoostStatus] = useState<BoostStatus | null>(null);
  const [runningBoost, setRunningBoost] = useState(false);
  const [applyingBaseline, setApplyingBaseline] = useState(false);
  const [cleaningCache, setCleaningCache] = useState(false);
  const [cleanResult, setCleanResult] = useState<CacheCleanResult | null>(null);
  const [confirmUninstall, setConfirmUninstall] = useState(false);

  useEffect(() => {
    setWebhookUrl(settings.discord_webhook_url ?? "");
  }, [settings.discord_webhook_url]);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (tab !== "captures") return;
    void api
      .listAudioDevices()
      .then((devs) => setAudioDevices(devs))
      .catch(() => setAudioDevices([]));
  }, [tab]);

  useEffect(() => {
    if (tab !== "boost") return;
    const sync = () => {
      void api.getBoostStatus().then(setBoostStatus).catch(() => {});
    };
    sync();
    const id = setInterval(sync, 2000);
    return () => clearInterval(id);
  }, [tab]);

  const boostCfg: BoostSettings = settings.boost ?? DEFAULT_BOOST_SETTINGS;

  const applyBoostPatch = async (patch: Partial<BoostSettings>) => {
    const next: BoostSettings = { ...boostCfg, ...patch };
    await onUpdateBoostSettings(next);
  };

  useEffect(() => {
    if (tab !== "system") return;
    void api
      .getDiscordRpcStatus()
      .then(setRpcStatus)
      .catch(() => setRpcStatus(null));
  }, [tab]);

  const applyCapturePatch = async (patch: Partial<CaptureSettings>) => {
    setCaptureError(null);
    const next: CaptureSettings = {
      ...settings.capture,
      ...patch,
    };
    try {
      await onUpdateCaptureSettings(next);
    } catch (err) {
      setCaptureError(String(err));
    }
  };

  const handleBrowseCapturesDir = async () => {
    const selected = await open({
      directory: true,
      multiple: false,
      title: "Choisir le dossier d'enregistrement des captures",
    });
    if (typeof selected === "string" && selected) {
      await applyCapturePatch({ custom_captures_dir: selected });
    }
  };
  const [gameName, setGameName] = useState("");
  const [exePath, setExePath] = useState("");
  const [heroUrl, setHeroUrl] = useState("");
  const [coverUrl, setCoverUrl] = useState("");
  const [addingGame, setAddingGame] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const perGameChartRef = useRef<HTMLDivElement>(null);

  const handleBrowseExe = async () => {
    const selected = await open({
      multiple: false,
      title: "Sélectionner l'exécutable (.exe)",
    });
    if (typeof selected === "string" && selected) {
      setExePath(selected);
      if (!gameName.trim()) {
        const base = selected.split(/[/\\]/).pop() ?? "";
        setGameName(base.replace(/\.exe$/i, ""));
      }
    }
  };

  const handleBrowseImage = async (target: "hero" | "cover") => {
    const selected = await open({
      multiple: false,
      title: "Sélectionner une image",
      filters: [{ name: "Images", extensions: ["png", "jpg", "jpeg", "webp"] }],
    });
    if (typeof selected === "string" && selected) {
      if (target === "hero") setHeroUrl(selected);
      else setCoverUrl(selected);
    }
  };

  const submitCustomGame = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!gameName.trim() || !exePath.trim()) {
      setFormError(
        pick(
          "Nom et exécutable requis.",
          "Name and executable required."
        )
      );
      return;
    }
    setAddingGame(true);
    try {
      await onAddCustomGame(gameName, exePath, heroUrl, coverUrl);
      setGameName("");
      setExePath("");
      setHeroUrl("");
      setCoverUrl("");
    } catch (err) {
      setFormError(String(err));
    } finally {
      setAddingGame(false);
    }
  };

  const platform = usePlatformInfo();
  useEffect(() => {
    dlog("settings", `tab = ${tab}`, { platformLoaded: !!platform, os: platform?.os });
  }, [tab, platform]);
  const tabs = TABS.filter((t) => {
    if (t.id === "captures") return !!platform && (platform.replay_capture || platform.screenshot);
    if (t.id === "boost") return !!platform?.hyperboost;
    return true;
  });
  const activeTabIndex = Math.max(0, tabs.findIndex((t) => t.id === tab));
  const customHeroCount = Object.keys(settings.custom_heroes ?? {}).length;
  const steamGamesCount = games.filter((g) => g.source === "steam").length;
  const epicGamesCount = games.filter((g) => g.source === "epic").length;
  const otherPlatformsList = PLATFORM_ORDER.filter(
    (src) =>
      src !== "steam" &&
      src !== "epic" &&
      src !== "local" &&
      (platform?.launchers.includes(src) ?? false)
  )
    .map((src: GameSource) => ({
      id: src,
      label: PLATFORM_LABELS[src],
      count: games.filter((g) => g.source === src).length,
    }))
    .filter((item) => item.count > 0);

  return (
    <motion.section
      variants={OVERLAY_FADE}
      initial="hidden"
      animate="shown"
      exit="leave"
      className={`fixed inset-0 z-20 flex flex-col bg-black/82 pl-28 pt-[74px] pb-8 overflow-hidden ${
        hasFriendsDock ? "pr-28" : "pr-10"
      }`}
    >
      <div className="max-w-5xl mx-auto w-full flex flex-col flex-1 min-h-0">
      {/* Header with segmented pill */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-white/10">
        <div className="flex flex-wrap items-center gap-6">
          <h2 className="text-lg font-semibold text-white tracking-tight">
            {pick("Paramètres", "Settings")}
          </h2>

          <div
            role="tablist"
            aria-label="Sections des paramètres"
            className="relative inline-grid auto-cols-fr grid-flow-col rounded-full bg-white/[0.06] p-[3px]"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-[3px] left-[3px]"
              style={{ width: `calc((100% - 6px) / ${tabs.length})` }}
            >
              <motion.span
                className="block h-full rounded-full bg-white shadow-sm"
                initial={false}
                animate={{ x: `${activeTabIndex * 100}%` }}
                transition={{ duration: 0.45, ease: CALM }}
              />
            </span>
            {tabs.map((t) => {
              const active = t.id === tab;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(t.id)}
                  className={`relative z-[1] h-8 px-4 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                    active
                      ? "text-zinc-950"
                      : "text-white/60 hover:text-white"
                  }`}
                >
                  {tabLabel(t.id)}
                </button>
              );
            })}
          </div>
        </div>

        <button
          onClick={onClose}
          title="Fermer (Échap)"
          className="w-8 h-8 rounded-full flex items-center justify-center text-white/55 hover:text-white hover:bg-white/10 transition"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Tab body */}
      <div className="flex-1 overflow-y-auto no-scrollbar pt-6 pr-1">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={tab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6, transition: { duration: 0.15 } }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="w-full"
          >
            {tab === "activity" && (
              <div className="flex flex-col gap-5 pb-6">
                {/* 4 Editorial Mini-Chart KPI Cards (Frosted Glass + Interactive) */}
                <ActivityKpiGrid
                  games={games}
                  dailyTotals={analytics.daily_totals}
                  totalSessions={analytics.total_sessions}
                  avgSessionMins={analytics.avg_session_mins}
                  palette={settings.accent_palette ?? "mono"}
                />

                {/* Streamlined Single-Period Interactive Per-Game Chart */}
                <div ref={perGameChartRef}>
                  <PerGameInteractiveChart
                    games={games}
                    gameDailyMinutes={analytics.game_daily_minutes}
                    palette={settings.accent_palette ?? "mono"}
                  />
                </div>

                {/* Monthly Wrapped Recap Card */}
                <MonthlyWrappedCard
                  games={games}
                  analytics={analytics}
                  palette={settings.accent_palette ?? "mono"}
                />

                {/* 52-week Real Minutes Heatmap */}
                <div className="rounded-2xl bg-white/[0.05] backdrop-blur-xl border border-white/[0.08] p-5">
                  <ActivityHeatmap
                    games={games}
                    dailyMinutes={analytics.daily_totals}
                    palette={settings.accent_palette ?? "mono"}
                  />
                </div>

                {/* 180-deg Tick-Mark Activity Performance Gauge (moved below calendar) */}
                <ActivityPerformanceGauge
                  games={games}
                  dailyTotals={analytics.daily_totals}
                  gameDailyMinutes={analytics.game_daily_minutes}
                  palette={settings.accent_palette ?? "mono"}
                  onSeeDetails={() =>
                    perGameChartRef.current?.scrollIntoView({ behavior: "smooth" })
                  }
                />

                {/* 4x7 Real Hourly Heatmap + Storage Donut with Game Icons */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  <div className="lg:col-span-7">
                    <PlaytimeByHourHeatmap
                      hourlyMatrix={analytics.hourly_matrix}
                      palette={settings.accent_palette ?? "mono"}
                    />
                  </div>
                  <div className="lg:col-span-5">
                    <StorageBreakdownDonut
                      games={games}
                      palette={settings.accent_palette ?? "mono"}
                    />
                  </div>
                </div>

                {/* Real Timestamped Sessions Timeline */}
                <RecentSessionsList
                  sessions={analytics.recent_sessions}
                  games={games}
                />
              </div>
            )}

            {tab === "captures" && (
              <div className="flex flex-col gap-5 pb-6">
                {captureError && (
                  <div className="rounded-xl bg-white/10 px-4 py-2.5 text-xs text-amber-300">
                    {captureError}
                  </div>
                )}

                {/* Global Hotkeys */}
                <div className="rounded-2xl bg-white/[0.05] p-5 flex flex-col gap-5">
                  <div className="text-xs font-medium text-white/45 uppercase tracking-wider">
                    {pick(
                      "Raccourcis globaux (actifs en jeu)",
                      "Global hotkeys (active in-game)"
                    )}
                  </div>

                  <HotkeyRecorder
                    label={pick(
                      "Sauvegarder le clip Replay",
                      "Save Replay clip"
                    )}
                    description={pick(
                      "Enregistre les dernières secondes sans quitter votre jeu",
                      "Saves the last seconds without leaving your game"
                    )}
                    value={settings.capture.clip_hotkey}
                    onChange={(v) => void applyCapturePatch({ clip_hotkey: v })}
                  />

                  <div className="border-t border-white/10 pt-5">
                    <HotkeyRecorder
                      label={pick(
                        "Prendre un screenshot",
                        "Take screenshot"
                      )}
                      description={pick(
                        "Capture instantanément tout l'écran en PNG",
                        "Instantly captures the full screen as PNG"
                      )}
                      value={settings.capture.screenshot_hotkey}
                      onChange={(v) =>
                        void applyCapturePatch({ screenshot_hotkey: v })
                      }
                    />
                  </div>

                  <div className="border-t border-white/10 pt-5">
                    <HotkeyRecorder
                      label={pick(
                        "Poser un marqueur sur la timeline",
                        "Place timeline bookmark"
                      )}
                      description={pick(
                        "Ajoute un repère cliquable sur le lecteur (comme Segra)",
                        "Adds a clickable marker on the player (like Segra)"
                      )}
                      value={settings.capture.bookmark_hotkey ?? "F10"}
                      onChange={(v) =>
                        void applyCapturePatch({ bookmark_hotkey: v })
                      }
                    />
                  </div>
                </div>

                {/* On-Screen In-Game Overlay */}
                <div className="rounded-2xl bg-white/[0.05] p-5 flex flex-col gap-5">
                  <div className="text-xs font-medium text-white/45 uppercase tracking-wider">
                    {pick(
                      "Overlay à l'écran en jeu",
                      "In-game screen overlay"
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {pick(
                          "Afficher l'overlay lors d'un clip / auto-clip",
                          "Show overlay on clip / auto-clip"
                        )}
                      </div>
                      <div className="text-xs text-white/50 mt-0.5">
                        {pick(
                          "Affiche une notification transparente non-cliquable par-dessus vos jeux",
                          "Shows a click-through transparent notification over your games"
                        )}
                      </div>
                    </div>
                    <CorbelSwitch
                      on={settings.capture.overlay_enabled ?? true}
                      label={pick(
                        "Afficher l'overlay",
                        "Show overlay"
                      )}
                      onChange={(v) =>
                        void applyCapturePatch({ overlay_enabled: v })
                      }
                    />
                  </div>

                  <div className="border-t border-white/10 pt-4 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {pick(
                          "Position de l'overlay",
                          "Overlay position"
                        )}
                      </div>
                      <div className="text-xs text-white/50 mt-0.5">
                        {pick(
                          "Coin de l'écran où apparaît la notification",
                          "Screen corner where the notification appears"
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="inline-flex rounded-full bg-white/[0.06] p-1 gap-1">
                        {(
                          [
                            ["top-right", pick("Haut-Droite", "Top-Right")],
                            ["top-left", pick("Haut-Gauche", "Top-Left")],
                            ["bottom-right", pick("Bas-Droite", "Bottom-Right")],
                            ["bottom-left", pick("Bas-Gauche", "Bottom-Left")],
                          ] as [OverlayPosition, string][]
                        ).map(([pos, label]) => {
                          const on =
                            (settings.capture.overlay_position ?? "top-right") === pos;
                          return (
                            <button
                              key={pos}
                              type="button"
                              onClick={() =>
                                void applyCapturePatch({ overlay_position: pos })
                              }
                              className={`px-3 h-7 rounded-full text-xs font-semibold transition ${
                                on
                                  ? "bg-white text-zinc-950"
                                  : "text-white/65 hover:text-white"
                              }`}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        onClick={() => void api.testOverlayNotification()}
                        className="px-3.5 h-7 rounded-full bg-white/[0.1] hover:bg-white/[0.18] text-xs font-semibold text-white transition"
                      >
                        {pick("Tester", "Test")}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Video Quality & Buffer Parameters */}
                <div className="rounded-2xl bg-white/[0.05] p-5 flex flex-col gap-5">
                  <div className="text-xs font-medium text-white/45 uppercase tracking-wider">
                    {pick(
                      "Qualité & Buffer vidéo",
                      "Video Quality & Buffer"
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {pick("Durée du Replay", "Replay duration")}
                      </div>
                      <div className="text-xs text-white/50 mt-0.5">
                        {pick(
                          "Fenêtre enregistrée en continu",
                          "Continuously recorded window"
                        )}
                      </div>
                    </div>
                    <div className="inline-flex rounded-full bg-white/[0.06] p-1 gap-1">
                      {[15, 30, 60, 120].map((sec) => {
                        const on = settings.capture.replay_duration === sec;
                        return (
                          <button
                            key={sec}
                            type="button"
                            onClick={() =>
                              void applyCapturePatch({ replay_duration: sec })
                            }
                            className={`px-3.5 h-7 rounded-full text-xs font-semibold transition ${
                              on
                                ? "bg-white text-zinc-950"
                                : "text-white/65 hover:text-white"
                            }`}
                          >
                            {sec}s
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="border-t border-white/10 pt-4 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {pick("Fréquence d'images", "Frame rate")}
                      </div>
                      <div className="text-xs text-white/50 mt-0.5">
                        {pick(
                          "60 FPS recommandé avec NVENC / QSV",
                          "60 FPS recommended with NVENC / QSV"
                        )}
                      </div>
                    </div>
                    <div className="inline-flex rounded-full bg-white/[0.06] p-1 gap-1">
                      {[30, 60, 120].map((fps) => {
                        const on = settings.capture.fps === fps;
                        return (
                          <button
                            key={fps}
                            type="button"
                            onClick={() => void applyCapturePatch({ fps })}
                            className={`px-4 h-7 rounded-full text-xs font-semibold transition ${
                              on
                                ? "bg-white text-zinc-950"
                                : "text-white/65 hover:text-white"
                            }`}
                          >
                            {fps} FPS
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="border-t border-white/10 pt-4 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {pick(
                          "Codec vidéo matériel",
                          "Hardware video codec"
                        )}
                      </div>
                      <div className="text-xs text-white/50 mt-0.5">
                        {pick(
                          "HEVC / AV1 (NVENC RTX 40) pour des clips ultra nets et légers",
                          "HEVC / AV1 (NVENC RTX 40) for crisp, lightweight clips"
                        )}
                      </div>
                    </div>
                    <div className="inline-flex rounded-full bg-white/[0.06] p-1 gap-1">
                      {(
                        [
                          ["h264", "H.264"],
                          ["hevc", "HEVC"],
                          ["av1", "AV1"],
                        ] as [VideoCodec, string][]
                      ).map(([id, label]) => {
                        const on = (settings.capture.codec ?? "h264") === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() =>
                              void applyCapturePatch({ codec: id })
                            }
                            className={`px-3.5 h-7 rounded-full text-xs font-semibold transition ${
                              on
                                ? "bg-white text-zinc-950"
                                : "text-white/65 hover:text-white"
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="border-t border-white/10 pt-4 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {pick("Qualité d'encodage", "Encoding quality")}
                      </div>
                      <div className="text-xs text-white/50 mt-0.5">
                        {pick(
                          "Compromis poids du fichier / netteté",
                          "File size vs sharpness balance"
                        )}
                      </div>
                    </div>
                    <div className="inline-flex rounded-full bg-white/[0.06] p-1 gap-1">
                      {(
                        [
                          ["low", pick("Basse", "Low")],
                          ["medium", pick("Moyenne", "Medium")],
                          ["high", pick("Haute", "High")],
                        ] as const
                      ).map(([id, label]) => {
                        const on = settings.capture.quality === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() =>
                              void applyCapturePatch({ quality: id })
                            }
                            className={`px-3.5 h-7 rounded-full text-xs font-semibold transition ${
                              on
                                ? "bg-white text-zinc-950"
                                : "text-white/65 hover:text-white"
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="border-t border-white/10 pt-4 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {pick("Résolution", "Resolution")}
                      </div>
                      <div className="text-xs text-white/50 mt-0.5">
                        {pick(
                          "Résolution de sortie des clips",
                          "Output resolution for clips"
                        )}
                      </div>
                    </div>
                    <div className="inline-flex rounded-full bg-white/[0.06] p-1 gap-1">
                      {(
                        [
                          ["native", pick("Native", "Native")],
                          ["1440p", "1440p"],
                          ["1080p", "1080p"],
                          ["720p", "720p"],
                        ] as const
                      ).map(([id, label]) => {
                        const on = settings.capture.resolution === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() =>
                              void applyCapturePatch({ resolution: id })
                            }
                            className={`px-3.5 h-7 rounded-full text-xs font-semibold transition ${
                              on
                                ? "bg-white text-zinc-950"
                                : "text-white/65 hover:text-white"
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Folder & Behavior Switches */}
                <div className="rounded-2xl bg-white/[0.05] p-5 flex flex-col gap-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-white">
                        {pick(
                          "Dossier de sauvegarde",
                          "Save folder"
                        )}
                      </div>
                      <div className="text-xs text-white/50 mt-0.5 truncate">
                        {settings.capture.custom_captures_dir ||
                          pick(
                            "Dossier local par défaut de l'application",
                            "Default local application folder"
                          )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleBrowseCapturesDir()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-xs font-medium text-white transition"
                      >
                        <FolderOpen className="w-3.5 h-3.5" />
                        <span>{pick("Choisir", "Choose")}</span>
                      </button>
                      {settings.capture.custom_captures_dir && (
                        <button
                          type="button"
                          onClick={() =>
                            void applyCapturePatch({ custom_captures_dir: "" })
                          }
                          title={pick("Réinitialiser", "Reset")}
                          className="w-8 h-8 rounded-full flex items-center justify-center text-white/60 hover:text-white hover:bg-white/10 transition"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="border-t border-white/10 pt-4 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {pick("Inclure le curseur", "Include cursor")}
                      </div>
                      <div className="text-xs text-white/50 mt-0.5">
                        {pick(
                          "Affiche le pointeur de la souris dans les clips et screenshots",
                          "Shows the mouse pointer in clips and screenshots"
                        )}
                      </div>
                    </div>
                    <CorbelSwitch
                      on={settings.capture.include_cursor}
                      label={pick("Inclure le curseur", "Include cursor")}
                      onChange={(v) =>
                        void applyCapturePatch({ include_cursor: v })
                      }
                    />
                  </div>

                  <div className="border-t border-white/10 pt-4 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {pick(
                          "Démarrer le Replay au lancement",
                          "Start Replay on launch"
                        )}
                      </div>
                      <div className="text-xs text-white/50 mt-0.5">
                        {pick(
                          "Active automatiquement le tampon vidéo dès l'ouverture",
                          "Automatically enables the video buffer on startup"
                        )}
                      </div>
                    </div>
                    <CorbelSwitch
                      on={settings.capture.auto_start_replay}
                      label={pick(
                        "Démarrer le Replay au lancement",
                        "Start Replay on launch"
                      )}
                      onChange={(v) =>
                        void applyCapturePatch({ auto_start_replay: v })
                      }
                    />
                  </div>

                  <div className="border-t border-white/10 pt-4 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {pick(
                          "Source audio des clips",
                          "Clip audio source"
                        )}
                      </div>
                      <div className="text-xs text-white/50 mt-0.5">
                        {pick(
                          "Enregistre le son système / jeu en stéréo (AAC 128 kbps)",
                          "Records system / game audio in stereo (AAC 128 kbps)"
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void applyCapturePatch({ audio_device: "auto" })}
                        className={`px-3.5 h-7 rounded-full text-xs font-semibold transition ${
                          (settings.capture.audio_device ?? "auto") === "auto"
                            ? "bg-white text-zinc-950"
                            : "bg-white/[0.06] text-white/65 hover:text-white"
                        }`}
                      >
                        {pick("Auto (Son PC)", "Auto (PC Audio)")}
                      </button>
                      {audioDevices.slice(0, 4).map((dev) => {
                        const on = settings.capture.audio_device === dev;
                        const shortLabel = dev.length > 26 ? `${dev.slice(0, 24)}…` : dev;
                        return (
                          <button
                            key={dev}
                            type="button"
                            title={dev}
                            onClick={() => void applyCapturePatch({ audio_device: dev })}
                            className={`px-3 h-7 rounded-full text-xs font-semibold transition ${
                              on
                                ? "bg-white text-zinc-950"
                                : "bg-white/[0.06] text-white/65 hover:text-white"
                            }`}
                          >
                            {shortLabel}
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => void applyCapturePatch({ audio_device: "none" })}
                        className={`px-3.5 h-7 rounded-full text-xs font-semibold transition ${
                          settings.capture.audio_device === "none"
                            ? "bg-white text-zinc-950"
                            : "bg-white/[0.06] text-white/65 hover:text-white"
                        }`}
                      >
                        {pick("Muet", "Muted")}
                      </button>
                    </div>
                  </div>

                  <div className="border-t border-white/10 pt-4 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {pick(
                          "Microphone (Double piste mixée)",
                          "Microphone (Dual mixed track)"
                        )}
                      </div>
                      <div className="text-xs text-white/50 mt-0.5">
                        {pick(
                          "Ajoute votre voix dans les clips en plus du son du jeu",
                          "Adds your voice to clips alongside game audio"
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void applyCapturePatch({ mic_device: "none" })}
                        className={`px-3.5 h-7 rounded-full text-xs font-semibold transition ${
                          (settings.capture.mic_device ?? "none") === "none"
                            ? "bg-white text-zinc-950"
                            : "bg-white/[0.06] text-white/65 hover:text-white"
                        }`}
                      >
                        {pick("Désactivé", "Disabled")}
                      </button>
                      {audioDevices
                        .filter((d) =>
                          /mic|micro|voicemod|fifine|headset|casque/i.test(d)
                        )
                        .slice(0, 4)
                        .map((dev) => {
                          const on = settings.capture.mic_device === dev;
                          const shortLabel =
                            dev.length > 26 ? `${dev.slice(0, 24)}…` : dev;
                          return (
                            <button
                              key={dev}
                              type="button"
                              title={dev}
                              onClick={() =>
                                void applyCapturePatch({ mic_device: dev })
                              }
                              className={`px-3 h-7 rounded-full text-xs font-semibold transition ${
                                on
                                  ? "bg-white text-zinc-950"
                                  : "bg-white/[0.06] text-white/65 hover:text-white"
                              }`}
                            >
                              {shortLabel}
                            </button>
                          );
                        })}
                    </div>
                  </div>

                  {(settings.capture.mic_device ?? "none") !== "none" && (
                    <div className="border-t border-white/10 pt-4 flex items-center justify-between gap-4">
                      <div>
                        <div className="text-sm font-semibold text-white">
                          {pick(
                            "Suppression de bruit du microphone",
                            "Microphone noise suppression"
                          )}
                        </div>
                        <div className="text-xs text-white/50 mt-0.5">
                          {pick(
                            "Filtre passe-haut + débruitage FFmpeg en temps réel",
                            "Real-time FFmpeg high-pass filter + denoising"
                          )}
                        </div>
                      </div>
                      <CorbelSwitch
                        on={settings.capture.mic_noise_suppression ?? true}
                        label={pick(
                          "Suppression de bruit micro",
                          "Mic noise suppression"
                        )}
                        onChange={(v) =>
                          void applyCapturePatch({ mic_noise_suppression: v })
                        }
                      />
                    </div>
                  )}

                  <div className="border-t border-white/10 pt-4 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {pick(
                          "Limite de stockage automatique",
                          "Automatic storage limit"
                        )}
                      </div>
                      <div className="text-xs text-white/50 mt-0.5">
                        {pick(
                          "Supprime les anciens clips non épinglés au-delà du quota",
                          "Deletes old unpinned clips above the quota"
                        )}
                      </div>
                    </div>
                    <div className="inline-flex rounded-full bg-white/[0.06] p-1 gap-1">
                      {[
                        [0, pick("Illimité", "Unlimited")],
                        [5, "5 GB"],
                        [10, "10 GB"],
                        [25, "25 GB"],
                        [50, "50 GB"],
                      ].map(([gb, label]) => {
                        const on = (settings.capture.max_storage_gb ?? 0) === gb;
                        return (
                          <button
                            key={String(gb)}
                            type="button"
                            onClick={() =>
                              void applyCapturePatch({ max_storage_gb: Number(gb) })
                            }
                            className={`px-3 h-7 rounded-full text-xs font-semibold transition ${
                              on
                                ? "bg-white text-zinc-950"
                                : "text-white/65 hover:text-white"
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="border-t border-white/10 pt-4 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {pick(
                          "Son de confirmation",
                          "Confirmation sound"
                        )}
                      </div>
                      <div className="text-xs text-white/50 mt-0.5">
                        {pick(
                          `Joue un discret signal sonore quand ${settings.capture.screenshot_hotkey || "F8"}/${settings.capture.clip_hotkey || "F9"} capture en jeu`,
                          `Plays a subtle chime when ${settings.capture.screenshot_hotkey || "F8"}/${settings.capture.clip_hotkey || "F9"} captures in-game`
                        )}
                      </div>
                    </div>
                    <CorbelSwitch
                      on={settings.capture.sound_feedback}
                      label={pick(
                        "Son de confirmation",
                        "Confirmation sound"
                      )}
                      onChange={(v) =>
                        void applyCapturePatch({ sound_feedback: v })
                      }
                    />
                  </div>
                </div>

                {/* Medal-inspired Auto-Clip Engine */}
                <div className="rounded-2xl bg-white/[0.05] p-5 flex flex-col gap-5">
                  <div className="text-xs font-medium text-white/45 uppercase tracking-wider">
                    {pick(
                      "Auto-Capture intelligente (style Medal)",
                      "Smart Auto-Capture (Medal style)"
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {pick(
                          "Démarrer le Replay automatiquement en jeu",
                          "Auto-start Replay in game"
                        )}
                      </div>
                      <div className="text-xs text-white/50 mt-0.5">
                        {pick(
                          "Active le buffer GPU (DDA + NVENC) dès qu'un jeu démarre et l'arrête à la fermeture",
                          "Starts GPU buffer (DDA + NVENC) on game launch and stops on exit"
                        )}
                      </div>
                    </div>
                    <CorbelSwitch
                      on={settings.capture.auto_record_on_game}
                      label={pick(
                        "Démarrer le Replay automatiquement en jeu",
                        "Auto-start Replay in game"
                      )}
                      onChange={(v) =>
                        void applyCapturePatch({ auto_record_on_game: v })
                      }
                    />
                  </div>

                  <div className="border-t border-white/10 pt-4 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {pick(
                          "Auto-Clip sur succès Steam",
                          "Auto-Clip on Steam achievement"
                        )}
                      </div>
                      <div className="text-xs text-white/50 mt-0.5">
                        {pick(
                          "Détecte les succès débloqués et sauvegarde le moment automatiquement",
                          "Detects unlocked achievements and saves the moment automatically"
                        )}
                      </div>
                    </div>
                    <CorbelSwitch
                      on={settings.capture.auto_clip_achievements}
                      label={pick(
                        "Auto-Clip sur succès Steam",
                        "Auto-Clip on Steam achievement"
                      )}
                      onChange={(v) =>
                        void applyCapturePatch({ auto_clip_achievements: v })
                      }
                    />
                  </div>

                  <div className="border-t border-white/10 pt-4 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {pick(
                          "Auto-Clip CS2 (Multi-kills via GSI)",
                          "CS2 Auto-Clip (Multi-kills via GSI)"
                        )}
                      </div>
                      <div className="text-xs text-white/50 mt-0.5">
                        {pick(
                          "100 % officiel & VAC-safe : clip automatique sur 2K, 3K, 4K ou ACE",
                          "100% official & VAC-safe: auto-clip on 2K, 3K, 4K or ACE"
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          void api
                            .installCs2Gsi()
                            .then(() =>
                              setCaptureError(
                                pick(
                                  "Config CS2 GSI installée (redémarrez CS2 si ouvert).",
                                  "CS2 GSI config installed (restart CS2 if running)."
                                )
                              )
                            )
                            .catch((e) => setCaptureError(String(e)));
                        }}
                        className="px-3.5 py-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-xs font-medium text-white transition"
                      >
                        {pick(
                          "Installer config CS2",
                          "Install CS2 config"
                        )}
                      </button>
                      <CorbelSwitch
                        on={settings.capture.auto_clip_cs2_gsi}
                        label="Auto-Clip CS2"
                        onChange={(v) =>
                          void applyCapturePatch({ auto_clip_cs2_gsi: v })
                        }
                      />
                    </div>
                  </div>

                  <div className="border-t border-white/10 pt-4 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {pick(
                          "Auto-Clip Dota 2 (GSI officiel)",
                          "Dota 2 Auto-Clip (official GSI)"
                        )}
                      </div>
                      <div className="text-xs text-white/50 mt-0.5">
                        {pick(
                          "Détecte Double Kill, Triple Kill, Ultra Kill, Rampage et séries de kills",
                          "Detects Double Kill, Triple Kill, Ultra Kill, Rampage & killstreaks"
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          void api
                            .installDota2Gsi()
                            .then(() =>
                              setCaptureError(
                                pick(
                                  "Config Dota 2 GSI installée (redémarrez Dota 2 si ouvert).",
                                  "Dota 2 GSI config installed (restart Dota 2 if running)."
                                )
                              )
                            )
                            .catch((e) => setCaptureError(String(e)));
                        }}
                        className="px-3.5 py-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-xs font-medium text-white transition"
                      >
                        {pick(
                          "Installer config Dota 2",
                          "Install Dota 2 config"
                        )}
                      </button>
                      <CorbelSwitch
                        on={settings.capture.auto_clip_dota2_gsi}
                        label="Auto-Clip Dota 2"
                        onChange={(v) =>
                          void applyCapturePatch({ auto_clip_dota2_gsi: v })
                        }
                      />
                    </div>
                  </div>

                  {platform?.ocr && (
<div className="border-t border-white/10 pt-4 flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <div className="text-sm font-semibold text-white">
                          {pick(
                            "Auto-Clip Universel (OCR natif Windows)",
                            "Universal Auto-Clip (Windows native OCR)"
                          )}
                        </div>
                        <div className="text-xs text-white/50 mt-0.5">
                          {pick(
                            "Analyse les segments terminés sans impact FPS ni injection anti-cheat (100 % externe)",
                            "Analyzes completed segments with zero FPS impact and no anti-cheat injection (100% external)"
                          )}
                        </div>
                      </div>
                      <CorbelSwitch
                        on={settings.capture.auto_clip_ocr}
                        label="Auto-Clip OCR"
                        onChange={(v) =>
                          void applyCapturePatch({ auto_clip_ocr: v })
                        }
                      />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        "Valorant",
                        "Overwatch 2",
                        "Apex Legends",
                        "Fortnite",
                        "Rocket League",
                        "LoL",
                        pick("+ tous les jeux", "+ all games"),
                      ].map((g) => (
                        <span
                          key={g}
                          className="px-2.5 py-0.5 rounded-full bg-white/[0.06] text-[10px] font-medium text-white/65"
                        >
                          {g}
                        </span>
                      ))}
                    </div>
                  </div>
)}

                  <div className="border-t border-white/10 pt-4 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {pick(
                          "Auto-Clip League of Legends (Riot Live API)",
                          "League of Legends Auto-Clip (Riot Live API)"
                        )}
                      </div>
                      <div className="text-xs text-white/50 mt-0.5">
                        {pick(
                          "Détecte Multikill, ACE, Baron, Dragon et First Blood via l'API officielle Riot",
                          "Detects Multikill, ACE, Baron, Dragon & First Blood via official Riot API"
                        )}
                      </div>
                    </div>
                    <CorbelSwitch
                      on={settings.capture.auto_clip_lol_api}
                      label="Auto-Clip League of Legends"
                      onChange={(v) =>
                        void applyCapturePatch({ auto_clip_lol_api: v })
                      }
                    />
                  </div>

                  <div className="border-t border-white/10 pt-4 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {pick(
                          "Cooldown entre 2 Auto-Clips",
                          "Cooldown between Auto-Clips"
                        )}
                      </div>
                      <div className="text-xs text-white/50 mt-0.5">
                        {pick(
                          "Évite les doublons lors d'une même action",
                          "Prevents duplicates during the same play"
                        )}
                      </div>
                    </div>
                    <div className="inline-flex rounded-full bg-white/[0.06] p-1 gap-1">
                      {[15, 25, 45, 60].map((sec) => {
                        const on =
                          (settings.capture.auto_clip_cooldown_secs ?? 25) === sec;
                        return (
                          <button
                            key={sec}
                            type="button"
                            onClick={() =>
                              void applyCapturePatch({
                                auto_clip_cooldown_secs: sec,
                              })
                            }
                            className={`px-3.5 h-7 rounded-full text-xs font-semibold transition ${
                              on
                                ? "bg-white text-zinc-950"
                                : "text-white/65 hover:text-white"
                            }`}
                          >
                            {sec}s
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {tab === "boost" && (
              <div className="flex flex-col gap-5 pb-6">
                {/* Single Editorial Hero Surface */}
                <div className="rounded-2xl bg-white/[0.04] border border-white/[0.07] p-6 flex flex-col gap-6">
                  {/* Top Row: Score Ring + Title + Preset Switcher */}
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      {(() => {
                        const score = boostStatus?.optimization_score ?? 0;
                        const r = 23;
                        const c = 2 * Math.PI * r;
                        const offset = c * (1 - Math.min(100, Math.max(0, score)) / 100);
                        return (
                          <div className="relative w-14 h-14 flex items-center justify-center shrink-0">
                            <svg
                              viewBox="0 0 56 56"
                              className="w-14 h-14 -rotate-90"
                              aria-hidden="true"
                            >
                              <circle
                                cx="28"
                                cy="28"
                                r={r}
                                fill="none"
                                stroke="rgba(255,255,255,0.08)"
                                strokeWidth="2.5"
                              />
                              <motion.circle
                                cx="28"
                                cy="28"
                                r={r}
                                fill="none"
                                stroke="rgba(255,255,255,0.9)"
                                strokeWidth="2.5"
                                strokeLinecap="round"
                                strokeDasharray={c}
                                initial={{ strokeDashoffset: c }}
                                animate={{ strokeDashoffset: offset }}
                                transition={{ duration: 0.65, ease: CALM }}
                              />
                            </svg>
                            <span className="absolute text-base font-semibold tracking-tight text-white tabular-nums">
                              {boostStatus ? score : "—"}
                            </span>
                          </div>
                        );
                      })()}

                      <div>
                        <div className="flex items-center gap-2.5">
                          <h3 className="text-base font-semibold tracking-tight text-white">
                            UNIFY HyperBoost
                          </h3>
                          <span className="inline-flex items-center gap-1.5 text-xs text-white/60">
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                boostStatus?.realtime_loop_active || boostStatus?.active
                                  ? "bg-emerald-400"
                                  : "bg-white/30"
                              }`}
                            />
                            <span>
                              {boostStatus?.realtime_loop_active
                                ? pick("Temps réel actif", "Real-time active")
                                : boostStatus?.active
                                  ? pick("Actif", "Active")
                                  : pick("Prêt", "Ready")}
                            </span>
                          </span>
                        </div>
                        <p className="text-xs text-white/45 mt-1">
                          {boostStatus
                            ? `${boostStatus.cpu_topology.label} · ${boostStatus.power_plan_name}`
                            : "Optimisation système Win32 · 100% compatible anti-cheats"}
                        </p>
                      </div>
                    </div>

                    <div className="inline-flex rounded-full bg-black/45 border border-white/[0.08] p-1 gap-0.5">
                      {(
                        [
                          ["balanced", pick("Équilibré", "Balanced")],
                          ["competitive", pick("Compétitif", "Competitive")],
                          ["extreme", pick("Extrême", "Extreme")],
                        ] as [BoostPreset, string][]
                      ).map(([id, label]) => {
                        const on = (boostCfg.profile ?? "competitive") === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => void onApplyBoostPreset(id)}
                            className={`px-3.5 h-7 rounded-full text-xs font-medium transition ${
                              on
                                ? "bg-white text-zinc-950 font-semibold"
                                : "text-white/55 hover:text-white"
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Borderless 4-Column Telemetry Strip */}
                  {boostStatus && (
                    <div className={`grid grid-cols-2 ${platform?.timer_resolution ? "lg:grid-cols-4" : "lg:grid-cols-3"} gap-6 py-5 border-y border-white/[0.07]`}>
                      {platform?.timer_resolution && (
                      <div className="flex flex-col gap-1">
                        <span className="text-[11px] text-white/45">{pick("Horloge", "Clock")}</span>
                        <div className="text-2xl font-semibold tracking-tight text-white tabular-nums">
                          {boostStatus.timer_resolution_ms.toFixed(2)}{" "}
                          <span className="text-xs font-normal text-white/45">ms</span>
                        </div>
                        <span className="text-[11px] text-white/40">
                          {boostStatus.timer_resolution_ms <= 1.2
                            ? "Haute précision"
                            : "Standard Windows"}
                        </span>
                      </div>
                      )}

                      <div className="flex flex-col gap-1.5">
                        <span className="text-[11px] text-white/45">{pick("Mémoire libre", "Free memory")}</span>
                        <div className="text-2xl font-semibold tracking-tight text-white tabular-nums">
                          {boostStatus.ram_available_gb.toFixed(1)}{" "}
                          <span className="text-xs font-normal text-white/40">
                            / {boostStatus.ram_total_gb.toFixed(1)} Go
                          </span>
                        </div>
                        <div className="h-[2px] w-full rounded-full bg-white/[0.08] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-white/80 transition-all duration-300"
                            style={{
                              width: `${Math.min(100, Math.max(4, Math.round(boostStatus.ram_used_pct)))}%`,
                            }}
                          />
                        </div>
                        <span className="text-[11px] text-white/40">
                          {boostStatus.ram_freed_mb > 0
                            ? `+${boostStatus.ram_freed_mb} Mo libérés`
                            : `${Math.round(boostStatus.ram_used_pct)}% utilisée`}
                        </span>
                      </div>

                      <div className="flex flex-col gap-1">
                        <span className="text-[11px] text-white/45">{pick("Processeur", "Processor")}</span>
                        <div className="text-2xl font-semibold tracking-tight text-white tabular-nums">
                          {Math.round(boostStatus.cpu_usage_pct)}
                          <span className="text-xs font-normal text-white/45">%</span>
                        </div>
                        <span className="text-[11px] text-white/40 truncate">
                          {boostStatus.boosted_pids_count} prioritaire ·{" "}
                          {boostStatus.eco_qos_apps_count} {platform?.os === "windows" ? "EcoQoS" : "idle I/O"}
                        </span>
                      </div>

                      <div className="flex flex-col gap-2">
                        <span className="text-[11px] text-white/45">
                          {platform?.os === "windows" ? "Windows & DirectX" : pick("Système", "System")}
                        </span>
                        <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
                          {(
                            [
                              platform?.windows_game_mode ? ["Mode Jeu", boostStatus.game_mode_enabled] : null,
                              platform?.directx ? ["HAGS", boostStatus.hags_enabled] : null,
                              platform?.directx ? ["DirectFlip", boostStatus.direct_flip_enabled] : null,
                              platform?.power_profile && platform.os !== "windows"
                                ? ["Performance", boostStatus.game_mode_enabled]
                                : null,
                              platform?.mouse_accel ? ["Raw Mouse", boostStatus.mouse_accel_disabled] : null,
                            ].filter(Boolean) as [string, boolean][]
                          ).map(([label, enabled]) => (
                            <span
                              key={label}
                              className={`inline-flex items-center gap-1.5 ${
                                enabled ? "text-white/85" : "text-white/35"
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                  enabled ? "bg-white" : "bg-white/20"
                                }`}
                              />
                              <span className="truncate">{label}</span>
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Clean Inline Footer Controls */}
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <CorbelSwitch
                        on={boostCfg.realtime_boost ?? true}
                        label="Mode Boost Temps Réel"
                        onChange={(next) =>
                          void applyBoostPatch({ realtime_boost: next })
                        }
                      />
                      <div>
                        <div className="text-sm font-medium text-white">
                          Boost temps réel continu
                        </div>
                        <div className="text-xs text-white/45">
                          {pick(
                            "Priorise la fenêtre active et isole l'arrière-plan toutes les 1.5s",
                            "Prioritizes the active window and isolates background apps every 1.5s"
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={runningBoost}
                        onClick={async () => {
                          setRunningBoost(true);
                          try {
                            const st = await api.runManualBoost();
                            setBoostStatus(st);
                            onRefreshBoostStatus?.();
                          } finally {
                            setRunningBoost(false);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-4 h-8 rounded-full bg-white text-zinc-950 font-semibold text-xs hover:bg-zinc-100 transition disabled:opacity-50"
                      >
                        <Zap className="w-3.5 h-3.5" />
                        <span>{runningBoost ? pick("En cours...", "Running...") : pick("Optimiser", "Optimize")}</span>
                      </button>

                      {boostStatus?.active && (
                        <button
                          type="button"
                          onClick={async () => {
                            const st = await api.restoreBoost();
                            setBoostStatus(st);
                            onRefreshBoostStatus?.();
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-xs font-medium text-white/80 hover:text-white transition"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>{pick("Restaurer", "Restore")}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={cleaningCache}
                        onClick={async () => {
                          setCleaningCache(true);
                          try {
                            const res = await api.cleanShaderAndTempCache();
                            setCleanResult(res);
                          } finally {
                            setCleaningCache(false);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-xs font-medium text-white/80 hover:text-white transition disabled:opacity-50"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>{cleaningCache ? pick("Nettoyage...", "Cleaning...") : pick("Caches GPU", "GPU caches")}</span>
                      </button>

                      {(platform?.windows_game_mode || platform?.mouse_accel) && (
                      <button
                        type="button"
                        disabled={applyingBaseline}
                        onClick={async () => {
                          setApplyingBaseline(true);
                          try {
                            const st = await api.applyWindowsGamingBaseline();
                            setBoostStatus(st);
                            onRefreshBoostStatus?.();
                          } finally {
                            setApplyingBaseline(false);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-xs font-medium text-white/80 hover:text-white transition disabled:opacity-50"
                      >
                        <span>{applyingBaseline ? "..." : platform?.os === "windows" ? pick("Tweaks Windows", "Windows tweaks") : pick("Appliquer les tweaks", "Apply tweaks")}</span>
                      </button>
                      )}
                    </div>
                  </div>

                  {/* Quiet Single-Line Status Caption */}
                  {cleanResult ? (
                    <div className="text-xs text-emerald-300/90">
                      {pick(
                        `Caches nettoyés · ${cleanResult.files_removed} fichier(s) · ${cleanResult.freed_mb} Mo récupérés`,
                        `Caches cleaned · ${cleanResult.files_removed} file(s) · ${cleanResult.freed_mb} MB freed`
                      )}
                      {cleanResult.sources_cleaned.length > 0
                        ? ` (${cleanResult.sources_cleaned.join(", ")})`
                        : ""}
                    </div>
                  ) : boostStatus && boostStatus.contained_apps.length > 0 ? (
                    <div className="text-xs text-white/40 truncate">
                      {pick(
                        "Arrière-plan isolé (EcoQoS) :",
                        "Contained background (EcoQoS):"
                      )}{" "}
                      {boostStatus.contained_apps
                        .slice(0, 4)
                        .map((n) => n.replace(/\.exe$/i, ""))
                        .join(", ")}
                      {boostStatus.eco_qos_apps_count > 4
                        ? ` (+${boostStatus.eco_qos_apps_count - 4} ${pick("autres", "more")})`
                        : ""}
                    </div>
                  ) : null}
                </div>

                {/* Clean Grouped Switches Surface */}
                <div className="rounded-2xl bg-white/[0.04] border border-white/[0.07] overflow-hidden">
                  <div className="px-6 pt-5 pb-2 text-[11px] font-medium uppercase tracking-wider text-white/35">
                    {pick(
                      "Processeur & Ordonnancement",
                      "Processor & Scheduling"
                    )}
                  </div>

                  <div className="px-6 py-3.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-medium text-white">
                        {pick(
                          "Activer UNIFY Boost au lancement d'un jeu",
                          "Enable UNIFY Boost on game launch"
                        )}
                      </div>
                      <div className="text-xs text-white/45 mt-0.5">
                        {pick(
                          "Applique les réglages dès le lancement et restaure à la fermeture",
                          "Applies tweaks on launch and restores them on exit"
                        )}
                      </div>
                    </div>
                    <CorbelSwitch
                      on={boostCfg.auto_boost_on_launch}
                      label={pick("Activer UNIFY Boost", "Enable UNIFY Boost")}
                      onChange={(next) =>
                        void applyBoostPatch({ auto_boost_on_launch: next })
                      }
                    />
                  </div>

                  <div className="px-6 py-3.5 border-t border-white/[0.06] flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-medium text-white">
                        {pick(
                          "Affinité P-Cores / CCD0 (CPU Sets)",
                          "P-Cores / CCD0 Affinity (CPU Sets)"
                        )}
                      </div>
                      <div className="text-xs text-white/45 mt-0.5">
                        {pick(
                          "Place le jeu sur les cœurs haute performance et l'arrière-plan sur les E-Cores",
                          "Places the game on performance cores and background apps on E-Cores"
                        )}
                      </div>
                    </div>
                    <CorbelSwitch
                      on={boostCfg.cpu_sets_optimization ?? true}
                      label="CPU Sets P-Cores"
                      onChange={(next) =>
                        void applyBoostPatch({ cpu_sets_optimization: next })
                      }
                    />
                  </div>

                  {platform?.eco_qos && (
<div className="px-6 py-3.5 border-t border-white/[0.06] flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-medium text-white">
                        {pick(
                          "Isolation EcoQoS Windows 11",
                          "Windows 11 EcoQoS Isolation"
                        )}
                      </div>
                      <div className="text-xs text-white/45 mt-0.5">
                        {pick(
                          "Isole les apps en arrière-plan tout en empêchant Windows de brider le jeu",
                          "Throttles background apps while preventing Windows from throttling the game"
                        )}
                      </div>
                    </div>
                    <CorbelSwitch
                      on={boostCfg.eco_qos_background ?? true}
                      label="EcoQoS"
                      onChange={(next) =>
                        void applyBoostPatch({ eco_qos_background: next })
                      }
                    />
                  </div>
)}

                  <div className="px-6 py-3.5 border-t border-white/[0.06] flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-medium text-white">
                        {pick(
                          "Gouverneur ProBalance dynamique",
                          "Dynamic ProBalance Governor"
                        )}
                      </div>
                      <div className="text-xs text-white/45 mt-0.5">
                        {pick(
                          "Contient automatiquement les pics CPU en arrière-plan (Discord et OBS préservés)",
                          "Automatically restrains background CPU spikes (Discord & OBS preserved)"
                        )}
                      </div>
                    </div>
                    <CorbelSwitch
                      on={boostCfg.pro_balance_dynamic ?? true}
                      label="ProBalance"
                      onChange={(next) =>
                        void applyBoostPatch({ pro_balance_dynamic: next })
                      }
                    />
                  </div>

                  <div className="px-6 py-3.5 border-t border-white/[0.06] flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-medium text-white">
                        {pick(
                          "Priorité CPU Haute sur le jeu actif",
                          "High CPU Priority on active game"
                        )}
                      </div>
                      <div className="text-xs text-white/45 mt-0.5">
                        {pick(
                          "Alloue davantage de cycles CPU pour réduire les micro-freezes",
                          "Allocates more CPU cycles to reduce micro-stutters"
                        )}
                      </div>
                    </div>
                    <CorbelSwitch
                      on={boostCfg.high_cpu_priority}
                      label={pick("Priorité CPU haute", "High CPU priority")}
                      onChange={(next) =>
                        void applyBoostPatch({ high_cpu_priority: next })
                      }
                    />
                  </div>

                  <div className="px-6 pt-5 pb-2 border-t border-white/[0.07] text-[11px] font-medium uppercase tracking-wider text-white/35">
                    {pick(
                      "Latence & Graphismes",
                      "Latency & Graphics"
                    )}
                  </div>

                  {platform?.timer_resolution && (
<div className="px-6 py-3.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-medium text-white">
                        {pick(
                          "Horloge haute précision (0.50 ms)",
                          "High-precision timer (0.50 ms)"
                        )}
                      </div>
                      <div className="text-xs text-white/45 mt-0.5">
                        {pick(
                          "Améliore le frame-pacing et diminue la latence d'ordonnancement",
                          "Improves frame-pacing and reduces scheduling latency"
                        )}
                      </div>
                    </div>
                    <CorbelSwitch
                      on={boostCfg.high_res_timer ?? true}
                      label="Timer 0.5ms"
                      onChange={(next) =>
                        void applyBoostPatch({ high_res_timer: next })
                      }
                    />
                  </div>
)}

                  {platform?.directx && (
<div className="px-6 py-3.5 border-t border-white/[0.06] flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-medium text-white">
                        {pick(
                          "DirectFlip + GPU dédié haute performance",
                          "DirectFlip + High-Performance Discrete GPU"
                        )}
                      </div>
                      <div className="text-xs text-white/45 mt-0.5">
                        {pick(
                          "Réduit la latence fenêtrée DX10/DX11 et force le GPU dédié par jeu",
                          "Reduces DX10/DX11 windowed latency and enforces discrete GPU per game"
                        )}
                      </div>
                    </div>
                    <CorbelSwitch
                      on={boostCfg.directx_gpu_optimizations ?? true}
                      label="DirectFlip"
                      onChange={(next) =>
                        void applyBoostPatch({ directx_gpu_optimizations: next })
                      }
                    />
                  </div>
)}

                  {platform?.power_profile && (
<div className="px-6 py-3.5 border-t border-white/[0.06] flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-medium text-white">
                        {pick(
                          "Plan d'alimentation Haute Performance",
                          "High Performance Power Plan"
                        )}
                      </div>
                      <div className="text-xs text-white/45 mt-0.5">
                        {pick(
                          "Bascule temporairement Windows sur Performances élevées/optimales",
                          "Temporarily switches Windows to High/Ultimate Performance"
                        )}
                      </div>
                    </div>
                    <CorbelSwitch
                      on={boostCfg.high_performance_power}
                      label={pick("Plan haute performance", "High performance plan")}
                      onChange={(next) =>
                        void applyBoostPatch({ high_performance_power: next })
                      }
                    />
                  </div>
)}

                  <div className="px-6 pt-5 pb-2 border-t border-white/[0.07] text-[11px] font-medium uppercase tracking-wider text-white/35">
                    {pick(
                      "Mémoire & Windows",
                      "Memory & Windows"
                    )}
                  </div>

                  {platform?.ram_trim && (
<div className="px-6 py-3.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-medium text-white">
                        {pick("RAM Guard intelligent", "Smart RAM Guard")}
                      </div>
                      <div className="text-xs text-white/45 mt-0.5">
                        {pick(
                          "Libère la RAM au lancement puis uniquement si la mémoire disponible devient faible",
                          "Frees RAM on launch, then only when available memory gets low"
                        )}
                      </div>
                    </div>
                    <CorbelSwitch
                      on={boostCfg.trim_ram_on_launch}
                      label="RAM Guard"
                      onChange={(next) =>
                        void applyBoostPatch({ trim_ram_on_launch: next })
                      }
                    />
                  </div>
)}

                  <div className="px-6 py-3.5 border-t border-white/[0.06] flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-medium text-white">
                        {pick(
                          "Mode Concentration (navigateurs & apps connues)",
                          "Focus Mode (browsers & known apps)"
                        )}
                      </div>
                      <div className="text-xs text-white/45 mt-0.5">
                        {pick(
                          "Contient Chrome, Edge, Spotify, OneDrive et helpers RGB pendant vos parties",
                          "Restrains Chrome, Edge, Spotify, OneDrive & RGB helpers during gameplay"
                        )}
                      </div>
                    </div>
                    <CorbelSwitch
                      on={boostCfg.throttle_background_apps}
                      label="Focus Mode"
                      onChange={(next) =>
                        void applyBoostPatch({ throttle_background_apps: next })
                      }
                    />
                  </div>

                  {platform?.windows_game_mode && (
<div className="px-6 py-3.5 border-t border-white/[0.06] flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-medium text-white">
                        {pick(
                          "Mode Jeu Windows automatique",
                          "Automatic Windows Game Mode"
                        )}
                      </div>
                      <div className="text-xs text-white/45 mt-0.5">
                        {pick(
                          "Vérifie et active le Game Mode natif de Windows 11",
                          "Verifies and enables native Windows 11 Game Mode"
                        )}
                      </div>
                    </div>
                    <CorbelSwitch
                      on={boostCfg.enable_windows_game_mode}
                      label="Game Mode"
                      onChange={(next) =>
                        void applyBoostPatch({ enable_windows_game_mode: next })
                      }
                    />
                  </div>
)}

                  {platform?.game_dvr && (
<div className="px-6 py-3.5 border-t border-white/[0.06] flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-medium text-white">
                        {pick(
                          "Désactiver Xbox Game DVR en arrière-plan",
                          "Disable background Xbox Game DVR"
                        )}
                      </div>
                      <div className="text-xs text-white/45 mt-0.5">
                        {pick(
                          "Coupe la capture cachée Windows Game Bar si vous utilisez UNIFY Replay",
                          "Disables hidden Windows Game Bar capture when using UNIFY Replay"
                        )}
                      </div>
                    </div>
                    <CorbelSwitch
                      on={boostCfg.disable_game_dvr}
                      label="Xbox Game DVR"
                      onChange={(next) =>
                        void applyBoostPatch({ disable_game_dvr: next })
                      }
                    />
                  </div>
)}

                  {platform?.mouse_accel && (
<div className="px-6 py-3.5 border-t border-white/[0.06] flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-medium text-white">
                        {pick(
                          "Désactiver l'accélération souris Windows (1:1)",
                          "Disable Windows mouse acceleration (1:1)"
                        )}
                      </div>
                      <div className="text-xs text-white/45 mt-0.5">
                        {pick(
                          "Désactive « Améliorer la précision du pointeur » pour une visée constante",
                          "Turns off 'Enhance pointer precision' for consistent aim"
                        )}
                      </div>
                    </div>
                    <CorbelSwitch
                      on={boostCfg.disable_mouse_accel ?? false}
                      label="Désactiver accélération souris"
                      onChange={(next) =>
                        void applyBoostPatch({ disable_mouse_accel: next })
                      }
                    />
                  </div>
)}
                </div>
              </div>
            )}

            {tab === "local" && (
              <div className="flex flex-col gap-6">
                <form
                  onSubmit={submitCustomGame}
                  className="rounded-2xl bg-white/[0.05] p-5 flex flex-col gap-4"
                >
                  <div className="text-xs font-semibold text-white/70">
                    {pick(
                      "Ajouter un exécutable (.exe)",
                      "Add an executable (.exe)"
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={gameName}
                      onChange={(e) => setGameName(e.target.value)}
                      placeholder={pick("Nom du jeu", "Game name")}
                      className="px-3.5 py-2.5 rounded-xl bg-white/[0.06] text-xs text-white placeholder:text-white/35 focus:outline-none focus:bg-white/[0.1]"
                    />

                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={exePath}
                        onChange={(e) => setExePath(e.target.value)}
                        placeholder={pick(
                          "Chemin vers le .exe",
                          "Path to .exe"
                        )}
                        className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-white/[0.06] text-xs text-white placeholder:text-white/35 focus:outline-none focus:bg-white/[0.1]"
                      />
                      <button
                        type="button"
                        onClick={() => void handleBrowseExe()}
                        title={pick("Parcourir", "Browse")}
                        className="px-3 py-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-white shrink-0 transition"
                      >
                        <FolderOpen className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={heroUrl}
                        onChange={(e) => setHeroUrl(e.target.value)}
                        placeholder={pick(
                          "Fond Hero (URL ou image locale)",
                          "Hero background (URL or local image)"
                        )}
                        className="flex-1 min-w-0 px-3.5 py-2 rounded-xl bg-white/[0.06] text-xs text-white placeholder:text-white/35 focus:outline-none focus:bg-white/[0.1]"
                      />
                      <button
                        type="button"
                        onClick={() => void handleBrowseImage("hero")}
                        className="px-3 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-white shrink-0 transition"
                      >
                        <FolderOpen className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={coverUrl}
                        onChange={(e) => setCoverUrl(e.target.value)}
                        placeholder={pick(
                          "Jaquette (URL ou image locale)",
                          "Cover art (URL or local image)"
                        )}
                        className="flex-1 min-w-0 px-3.5 py-2 rounded-xl bg-white/[0.06] text-xs text-white placeholder:text-white/35 focus:outline-none focus:bg-white/[0.1]"
                      />
                      <button
                        type="button"
                        onClick={() => void handleBrowseImage("cover")}
                        className="px-3 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-white shrink-0 transition"
                      >
                        <FolderOpen className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {formError && (
                    <p className="text-xs text-amber-300">{formError}</p>
                  )}

                  <div>
                    <button
                      type="submit"
                      disabled={addingGame}
                      className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-white text-zinc-950 font-semibold text-xs hover:bg-zinc-100 transition disabled:opacity-60"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>
                        {addingGame
                          ? pick("Ajout...", "Adding...")
                          : pick("Ajouter", "Add")}
                      </span>
                    </button>
                  </div>
                </form>

                {settings.custom_games.length > 0 && (
                  <div className="rounded-2xl bg-white/[0.05] p-5 flex flex-col gap-2.5">
                    <div className="text-xs font-semibold text-white/70 mb-1">
                      {pick("Jeux ajoutés", "Added games")}{" "}
                      ({settings.custom_games.length})
                    </div>
                    {settings.custom_games.map((cg) => (
                      <div
                        key={cg.id}
                        className="flex items-center justify-between gap-3 py-2.5 px-3 rounded-xl bg-white/[0.04]"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-white truncate">
                            {cg.name}
                          </div>
                          <div className="text-[11px] text-white/45 truncate">
                            {cg.exe_path}
                          </div>
                        </div>
                        <button
                          onClick={() => void onRemoveCustomGame(cg.id)}
                          title={pick("Supprimer", "Delete")}
                          className="w-7 h-7 rounded-full flex items-center justify-center text-white/45 hover:text-white hover:bg-white/12 transition shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === "appearance" && (
              <div className="flex flex-col gap-5 pb-6">
                {/* Palette & Visual Atmosphere */}
                <div className="rounded-2xl bg-white/[0.05] p-5 flex flex-col gap-5">
                  <div className="text-xs font-medium text-white/45 uppercase tracking-wider">
                    {pick(
                      "Couleurs & Atmosphère",
                      "Colors & Atmosphere"
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {pick(
                          "Palette des graphiques d'activité",
                          "Activity charts palette"
                        )}
                      </div>
                      <div className="text-xs text-white/50 mt-0.5">
                        {pick(
                          "Appliquée aux barres et calendriers d'activité",
                          "Applied to activity bars and heatmaps"
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {PALETTES.map((p) => {
                        const on = (settings.accent_palette ?? "mono") === p.id;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() =>
                              void onUpdatePreferences({ accent_palette: p.id })
                            }
                            className={`flex items-center gap-2.5 rounded-xl p-2 pr-3 text-xs font-semibold transition ${
                              on
                                ? "bg-white/15 ring-1 ring-white/70 text-white"
                                : "bg-white/[0.05] text-white/70 hover:bg-white/10"
                            }`}
                          >
                            <span className="grid h-7 w-7 flex-none grid-cols-2 overflow-hidden rounded-lg">
                              {p.sw.map((c) => (
                                <i key={c} style={{ background: c }} />
                              ))}
                            </span>
                            <span>{p.label}</span>
                            {on && <Check className="w-3.5 h-3.5 ml-auto" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="border-t border-white/10 pt-4 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {pick(
                          "Intensité du verre (liste de jeux)",
                          "Glass intensity (game list)"
                        )}
                      </div>
                      <div className="text-xs text-white/50 mt-0.5">
                        {pick(
                          "Transparence et contraste des cartes à droite de l'accueil",
                          "Transparency and contrast of home right-side cards"
                        )}
                      </div>
                    </div>
                    <div className="inline-flex rounded-full bg-white/[0.06] p-1 gap-1">
                      {(
                        [
                          ["subtle", pick("Subtil", "Subtle")],
                          ["normal", pick("Normal", "Normal")],
                          ["strong", pick("Prononcé", "Strong")],
                        ] as [GlassIntensity, string][]
                      ).map(([id, label]) => {
                        const on = (settings.glass_intensity ?? "normal") === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() =>
                              void onUpdatePreferences({ glass_intensity: id })
                            }
                            className={`px-3.5 h-7 rounded-full text-xs font-semibold transition ${
                              on
                                ? "bg-white text-zinc-950"
                                : "text-white/65 hover:text-white"
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="border-t border-white/10 pt-4 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {pick(
                          "Vignette d'arrière-plan (Hero)",
                          "Background vignette (Hero)"
                        )}
                      </div>
                      <div className="text-xs text-white/50 mt-0.5">
                        {pick(
                          "Contrôle l'assombrissement du fond pour la lisibilité du logo",
                          "Controls background darkening for logo readability"
                        )}
                      </div>
                    </div>
                    <div className="inline-flex rounded-full bg-white/[0.06] p-1 gap-1">
                      {(
                        [
                          ["light", pick("Légère", "Light")],
                          ["normal", pick("Normale", "Normal")],
                          ["dark", pick("Sombre", "Dark")],
                        ] as [HeroVignette, string][]
                      ).map(([id, label]) => {
                        const on = (settings.hero_vignette ?? "normal") === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() =>
                              void onUpdatePreferences({ hero_vignette: id })
                            }
                            className={`px-3.5 h-7 rounded-full text-xs font-semibold transition ${
                              on
                                ? "bg-white text-zinc-950"
                                : "text-white/65 hover:text-white"
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="border-t border-white/10 pt-4 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {pick(
                          "Nombre de jeux dans le dock rapide",
                          "Games count in quick dock"
                        )}
                      </div>
                      <div className="text-xs text-white/50 mt-0.5">
                        {pick(
                          "Inclut automatiquement tous vos favoris (jusqu'à 16) puis les jeux récents",
                          "Automatically includes all favorites (up to 16) then recent games"
                        )}
                      </div>
                    </div>
                    <div className="inline-flex rounded-full bg-white/[0.06] p-1 gap-1">
                      {[6, 8, 10, 12, 16].map((count) => {
                        const on = (settings.right_list_count ?? 6) === count;
                        return (
                          <button
                            key={count}
                            type="button"
                            onClick={() =>
                              void onUpdatePreferences({ right_list_count: count })
                            }
                            className={`px-3.5 h-7 rounded-full text-xs font-semibold transition ${
                              on
                                ? "bg-white text-zinc-950"
                                : "text-white/65 hover:text-white"
                            }`}
                          >
                            {count}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Interface Elements */}
                <div className="rounded-2xl bg-white/[0.05] p-5 flex flex-col gap-5">
                  <div className="text-xs font-medium text-white/45 uppercase tracking-wider">
                    {pick(
                      "Éléments de l'interface",
                      "Interface elements"
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {pick(
                          "Dock de jeux rapide (en haut)",
                          "Quick game dock (top)"
                        )}
                      </div>
                      <div className="text-xs text-white/50 mt-0.5">
                        {pick(
                          "Accès rapide à vos jeux favoris et récents en haut à droite",
                          "Quick access to favorite and recent games at top right"
                        )}
                      </div>
                    </div>
                    <CorbelSwitch
                      on={settings.show_favorites_bar ?? true}
                      label={pick(
                        "Afficher le dock de jeux rapide",
                        "Show quick game dock"
                      )}
                      onChange={(next) =>
                        void onUpdatePreferences({ show_favorites_bar: next })
                      }
                    />
                  </div>

                  <div className="border-t border-white/10 pt-4 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {pick(
                          "Pilule profil Steam (en haut)",
                          "Steam profile pill (top)"
                        )}
                      </div>
                      <div className="text-xs text-white/50 mt-0.5">
                        {pick(
                          "Affiche votre avatar et statut Steam en ligne",
                          "Shows your Steam avatar and online status"
                        )}
                      </div>
                    </div>
                    <CorbelSwitch
                      on={settings.show_profile_pill ?? true}
                      label={pick(
                        "Afficher le profil Steam",
                        "Show Steam profile"
                      )}
                      onChange={(next) =>
                        void onUpdatePreferences({ show_profile_pill: next })
                      }
                    />
                  </div>

                  <div className="border-t border-white/10 pt-4 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {pick(
                          "Dock amis Steam (à droite)",
                          "Steam friends dock (right)"
                        )}
                      </div>
                      <div className="text-xs text-white/50 mt-0.5">
                        {pick(
                          "Affiche la pilule verticale des amis connectés",
                          "Shows the vertical pill of online friends"
                        )}
                      </div>
                    </div>
                    <CorbelSwitch
                      on={settings.show_friends ?? true}
                      label={pick(
                        "Afficher le dock amis Steam",
                        "Show Steam friends dock"
                      )}
                      onChange={(next) =>
                        void onUpdatePreferences({ show_friends: next })
                      }
                    />
                  </div>

                  <div className="border-t border-white/10 pt-4 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {pick(
                          "Mode Low-End / Performance (sans animations)",
                          "Low-End / Performance Mode (no animations)"
                        )}
                      </div>
                      <div className="text-xs text-white/50 mt-0.5">
                        {pick(
                          "Coupe toutes les animations (Framer Motion, survols, flous) pour les petits PC portables",
                          "Disables all animations (Framer Motion, hover transitions, blur) for low-end laptops"
                        )}
                      </div>
                    </div>
                    <CorbelSwitch
                      on={settings.reduced_motion ?? false}
                      label={pick(
                        "Mode Low-End / Performance",
                        "Low-End / Performance Mode"
                      )}
                      onChange={(next) =>
                        void onUpdatePreferences({ reduced_motion: next })
                      }
                    />
                  </div>
                </div>
              </div>
            )}

            {tab === "system" && (
              <div className="flex flex-col gap-5 pb-6">
                {/* Language Selector */}
                <div className="rounded-2xl bg-white/[0.05] p-5 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-medium text-white/45 uppercase tracking-wider">
                      {pick("Langue", "Language")}
                    </div>
                    <div className="text-xs text-white/50 mt-1">
                      {pick(
                        "Langue de l'interface de UNIFY",
                        "UNIFY interface language"
                      )}
                    </div>
                  </div>
                  <div className="inline-flex rounded-full bg-white/[0.06] p-1 gap-1">
                    {LANGUAGE_OPTIONS.map((opt) => {
                      const on = lang === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => void onUpdatePreferences({ language: opt.id })}
                          className={`px-3.5 h-7 rounded-full text-xs font-semibold transition ${
                            on
                              ? "bg-white text-zinc-950"
                              : "text-white/65 hover:text-white"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Library & Launch Behavior */}
                <div className="rounded-2xl bg-white/[0.05] p-5 flex flex-col gap-5">
                  <div className="text-xs font-medium text-white/45 uppercase tracking-wider">
                    {pick("Bibliothèque & Lancement", "Library & Launch")}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {pick("Tri par défaut des jeux", "Default game sorting")}
                      </div>
                      <div className="text-xs text-white/50 mt-0.5">
                        {pick("Ordre d'affichage utilisé sur l'accueil et la grille", "Display order used on home and the grid")}
                      </div>
                    </div>
                    <div className="inline-flex rounded-full bg-white/[0.06] p-1 gap-1">
                      {(
                        [
                          ["recent", pick("Récents", "Recent")],
                          ["playtime", pick("Temps", "Time")],
                          ["name", "A–Z"],
                          ["size", pick("Taille", "Size")],
                        ] as [LibrarySortMode, string][]
                      ).map(([id, label]) => {
                        const on = (settings.default_sort ?? "recent") === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() =>
                              void onUpdatePreferences({ default_sort: id })
                            }
                            className={`px-3.5 h-7 rounded-full text-xs font-semibold transition ${
                              on
                                ? "bg-white text-zinc-950"
                                : "text-white/65 hover:text-white"
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="border-t border-white/10 pt-4 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {pick(
                          "Masquer les jeux jamais lancés (liste rapide)",
                          "Hide unplayed games (quick list)"
                        )}
                      </div>
                      <div className="text-xs text-white/50 mt-0.5">
                        {pick(
                          "Conserve uniquement vos jeux actifs à droite de l'accueil",
                          "Keeps only your active games on the right of home"
                        )}
                      </div>
                    </div>
                    <CorbelSwitch
                      on={settings.hide_unplayed_quick ?? false}
                      label={pick(
                        "Masquer les jeux jamais lancés",
                        "Hide unplayed games"
                      )}
                      onChange={(next) =>
                        void onUpdatePreferences({ hide_unplayed_quick: next })
                      }
                    />
                  </div>

                  <div className="border-t border-white/10 pt-4 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {pick(
                          "Réduire le launcher au lancement d'un jeu",
                          "Minimize launcher on game launch"
                        )}
                      </div>
                      <div className="text-xs text-white/50 mt-0.5">
                        {pick(
                          "Minimise automatiquement la fenêtre quand vous cliquez sur JOUER",
                          "Automatically minimizes the window when you click PLAY"
                        )}
                      </div>
                    </div>
                    <CorbelSwitch
                      on={settings.minimize_on_launch ?? false}
                      label={pick(
                        "Réduire au lancement",
                        "Minimize on launch"
                      )}
                      onChange={(next) =>
                        void onUpdatePreferences({ minimize_on_launch: next })
                      }
                    />
                  </div>

                  <div className="border-t border-white/10 pt-4 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {pick(
                          "Fréquence de détection des jeux actifs",
                          "Active game detection frequency"
                        )}
                      </div>
                      <div className="text-xs text-white/50 mt-0.5">
                        {pick(
                          "Intervalle de vérification des processus en cours",
                          "Check interval for running processes"
                        )}
                      </div>
                    </div>
                    <div className="inline-flex rounded-full bg-white/[0.06] p-1 gap-1">
                      {[3, 5, 10].map((sec) => {
                        const on = (settings.process_poll_secs ?? 3) === sec;
                        return (
                          <button
                            key={sec}
                            type="button"
                            onClick={() =>
                              void onUpdatePreferences({ process_poll_secs: sec })
                            }
                            className={`px-3.5 h-7 rounded-full text-xs font-semibold transition ${
                              on
                                ? "bg-white text-zinc-950"
                                : "text-white/65 hover:text-white"
                            }`}
                          >
                            {sec}s
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Intégrations Discord */}
                <div className="rounded-2xl bg-white/[0.05] p-5 flex flex-col gap-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs font-medium text-white/45 uppercase tracking-wider">
                      {pick(
                        "Intégrations Discord",
                        "Discord Integrations"
                      )}
                    </div>
                    {rpcStatus && (
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium ${
                          rpcStatus.connected
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "bg-white/[0.08] text-white/60"
                        }`}
                      >
                        {rpcStatus.status}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {pick(
                          "Discord Rich Presence intégré",
                          "Built-in Discord Rich Presence"
                        )}
                      </div>
                      <div className="text-xs text-white/50 mt-0.5">
                        {pick(
                          "Toujours actif automatiquement sur votre profil Discord (Dans UNIFY + jeu en cours)",
                          "Always active automatically on your Discord profile (In UNIFY + current game)"
                        )}
                      </div>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/15 text-emerald-300 shrink-0">
                      {pick("Toujours actif", "Always active")}
                    </span>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-medium text-white/75">
                      {pick(
                        "URL Webhook Discord (envoi clips 1 clic)",
                        "Discord Webhook URL (1-click clip sharing)"
                      )}
                    </label>
                    <input
                      type="url"
                      value={webhookUrl}
                      onChange={(e) => setWebhookUrl(e.target.value)}
                      placeholder="https://discord.com/api/webhooks/..."
                      className="h-9 px-3.5 rounded-xl bg-white/[0.06] border border-white/10 text-xs text-white placeholder:text-white/30 focus:outline-none focus:border-white/30 transition"
                    />
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={savingDiscord}
                      onClick={async () => {
                        setSavingDiscord(true);
                        try {
                          await onUpdateDiscordSettings(true, "", webhookUrl);
                          const st = await api.getDiscordRpcStatus();
                          setRpcStatus(st);
                        } finally {
                          setSavingDiscord(false);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white text-zinc-950 font-semibold text-xs hover:bg-zinc-100 transition disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>
                        {savingDiscord
                          ? pick(
                              "Enregistrement...",
                              "Saving..."
                            )
                          : pick(
                              "Enregistrer Webhook",
                              "Save Webhook"
                            )}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Plateformes & Maintenance */}
                <div className="rounded-2xl bg-white/[0.05] p-5 flex flex-col gap-5">
                  <div className="text-xs font-medium text-white/45 uppercase tracking-wider">
                    {pick(
                      "Plateformes & Maintenance",
                      "Platforms & Maintenance"
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white">
                        {pick(
                          "Installation Steam détectée",
                          "Detected Steam installation"
                        )}
                      </div>
                      <div className="text-xs text-white/55 mt-0.5 truncate">
                        {steamPath ??
                          pick("Non détecté", "Not detected")}
                        {steamGamesCount > 0
                          ? ` · ${steamGamesCount} ${pick("jeux", "games")}`
                          : ""}
                        {profile
                          ? ` · ${pick("Compte actif", "Active account")} : ${profile.persona_name}`
                          : ""}
                      </div>
                    </div>
                    <button
                      onClick={onRescanSteam}
                      className="shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white text-zinc-950 font-semibold text-xs hover:bg-zinc-100 transition"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>{pick("Rescanner", "Rescan")}</span>
                    </button>
                  </div>

                  <div className="border-t border-white/10 pt-4 flex flex-wrap items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white">
                        {pick(
                          "Installation Epic Games détectée",
                          "Detected Epic Games installation"
                        )}
                      </div>
                      <div className="text-xs text-white/55 mt-0.5 truncate">
                        {epicPath ??
                          pick("Non détecté", "Not detected")}
                        {epicPath
                          ? ` · ${epicGamesCount} ${pick("jeu(x) détecté(s)", "game(s) detected")}`
                          : ""}
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-white/10 pt-4 flex flex-wrap items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white">
                        {pick(
                          "Autres launchers PC (Riot, Battle.net, Ubisoft, EA, GOG, Xbox)",
                          "Other PC launchers (Riot, Battle.net, Ubisoft, EA, GOG, Xbox)"
                        )}
                      </div>
                      <div className="text-xs text-white/55 mt-0.5 truncate">
                        {otherPlatformsList.length > 0
                          ? otherPlatformsList
                              .map((p) => `${p.label} (${p.count})`)
                              .join(" · ")
                          : pick(
                              "Aucun jeu tiers détecté",
                              "No third-party games detected"
                            )}
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-white/10 pt-4 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {pick(
                          "Fonds d'écran personnalisés",
                          "Custom wallpapers"
                        )}
                      </div>
                      <div className="text-xs text-white/50 mt-0.5">
                        {customHeroCount > 0
                          ? pick(
                              `${customHeroCount} fond(s) personnalisé(s) enregistré(s)`,
                              `${customHeroCount} custom wallpaper(s) saved`
                            )
                          : pick(
                              "Aucun fond personnalisé enregistré",
                              "No custom wallpapers saved"
                            )}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={customHeroCount === 0}
                      onClick={() => void onResetCustomHeroes()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-xs font-semibold text-white transition disabled:opacity-40"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{pick("Réinitialiser", "Reset")}</span>
                    </button>
                  </div>

                  <div className="border-t border-white/10 pt-4 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {pick(
                          "Données & configuration locale",
                          "Local data & configuration"
                        )}
                      </div>
                      <div className="text-xs text-white/50 mt-0.5">
                        {pick(
                          "Ouvrir le dossier contenant settings.json et vos journaux",
                          "Open the folder containing settings.json and logs"
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void api.openAppDataFolder()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-xs font-semibold text-white transition"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      <span>
                        {pick(
                          "Ouvrir le dossier",
                          "Open folder"
                        )}
                      </span>
                    </button>
                  </div>

                  <div className="border-t border-white/10 pt-4 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        {pick(
                          "Désinstaller UNIFY",
                          "Uninstall UNIFY"
                        )}
                      </div>
                      <div className="text-xs text-white/50 mt-0.5">
                        {pick(
                          "Supprime les données locales et désinstalle l'application",
                          "Removes local data and uninstalls the application"
                        )}
                      </div>
                    </div>
                    {confirmUninstall ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmUninstall(false)}
                          className="px-3.5 py-2 rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-xs font-medium text-white/80 transition"
                        >
                          {pick("Annuler", "Cancel")}
                        </button>
                        <button
                          type="button"
                          onClick={() => void api.uninstallApp()}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-rose-500 hover:bg-rose-400 text-xs font-semibold text-white transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>
                            {pick(
                              "Confirmer la désinstallation",
                              "Confirm uninstall"
                            )}
                          </span>
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmUninstall(true)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-rose-500/15 hover:bg-rose-500/25 text-xs font-semibold text-rose-300 border border-rose-500/25 transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>
                          {pick(
                            "Désinstaller",
                            "Uninstall"
                          )}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
      </div>
    </motion.section>
  );
}
