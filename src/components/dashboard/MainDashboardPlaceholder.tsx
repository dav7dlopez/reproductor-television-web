"use client";

import { type Dispatch, type SetStateAction, useRef, useDeferredValue, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Loader2, Play, Tv, List, CalendarDays, UserRound, X, Search, Star } from "lucide-react";
import { motion } from "framer-motion";
import { ChannelLogo } from "@/components/channels/ChannelLogo";
import { EpgPanel } from "@/components/epg/EpgPanel";
import { getCurrentProgram, getProgramProgress, formatProgramTime } from "@/lib/epg/epgUtils";
import { filterChannels } from "@/lib/playlist/groupChannels";
import { Button } from "@/components/ui/Button";
import { IPTVPlayer } from "@/components/player/IPTVPlayer";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { getEpgChannelByIptvChannel, getEpgProgramsForIptvChannel, useEpgStore } from "@/store/useEpgStore";
import { useFavoritesStore } from "@/store/useFavoritesStore";
import { usePlayerStore } from "@/store/usePlayerStore";
import { usePlaylistStore } from "@/store/usePlaylistStore";
import { useSessionStore } from "@/store/useSessionStore";
import type { IPTVChannel } from "@/types/channel";
type LeftPanelMode = "country" | "category" | "channels" | "favorites";
const CHANNELS_INITIAL_BATCH = 120;
const CHANNELS_BATCH_SIZE = 160;

function isSameChannel(a?: IPTVChannel, b?: IPTVChannel): boolean {
  if (!a || !b) {
    return false;
  }
  // Prefer deterministic match by source index when available.
  if (a.id === b.id && a.sourceIndex === b.sourceIndex) {
    return true;
  }
  // Fallbacks for edge cases where sourceIndex might differ/reset.
  if (a.streamUrl && b.streamUrl && a.streamUrl === b.streamUrl) {
    return true;
  }
  return a.id === b.id && a.name === b.name;
}

export function MainDashboardPlaceholder() {
  const activeProfile = useSessionStore((state) => state.activeProfile);
  const clearActiveProfile = useSessionStore((state) => state.clearActiveProfile);
  const loadForProfile = usePlaylistStore((state) => state.loadForProfile);
  const playlistStatus = usePlaylistStore((state) => state.status);
  const playlistChannels = usePlaylistStore((state) => state.channels);
  const playlistSource = usePlaylistStore((state) => state.source);
  const selectedCountry = usePlaylistStore((state) => state.selectedCountry);
  const selectedCategory = usePlaylistStore((state) => state.selectedCategory);
  const resetPlayer = usePlayerStore((state) => state.resetPlayer);
  const loadEpgForProfile = useEpgStore((state) => state.loadForProfile);
  const profileDialog = useRef<HTMLDialogElement>(null);
  const [view, setView] = useState<"live" | "channels" | "guide">("live");

  function navigate(target: typeof view) {
    setView(target);
    window.scrollTo(0, 0);
  }

  useEffect(() => {
    if (activeProfile) {
      void loadForProfile(activeProfile);
    }
  }, [activeProfile, loadForProfile]);

  useEffect(() => {
    if (!activeProfile || playlistStatus !== "success" || playlistChannels.length === 0) {
      return;
    }
    const prioritized = filterChannels(playlistChannels, "", selectedCountry, selectedCategory)
      .slice(0, 80)
      .map((channel) => channel.id);
    void loadEpgForProfile(activeProfile, playlistChannels, playlistSource, { prioritizedChannelIds: prioritized });
  }, [activeProfile, loadEpgForProfile, playlistChannels, playlistSource, playlistStatus, selectedCategory, selectedCountry]);

  function handleExit() {
    resetPlayer();
    clearActiveProfile();
  }

  return (
    <main className="tv-shell">
      <header className="tv-header">
        <h1 className="tv-brand"><Play /> DAVID TV</h1>
        <nav aria-label="Principal">
          <button aria-pressed={view === "live"} onClick={() => navigate("live")}><Tv />Directo</button>
          <button aria-pressed={view === "channels"} onClick={() => navigate("channels")}><List />Canales</button>
          <button aria-pressed={view === "guide"} onClick={() => navigate("guide")}><CalendarDays />Guía TV</button>
          <button className="lg:hidden" onClick={() => profileDialog.current?.showModal()}><UserRound />Perfil</button>
        </nav>
        <button className="glass-button flex min-w-0 items-center gap-2 px-4 py-2 text-sm" onClick={() => profileDialog.current?.showModal()}>
          <UserRound size={17} className="shrink-0" /><span className="max-w-40 truncate">{activeProfile?.name || "Perfil"}</span>
        </button>
      </header>
      <dialog ref={profileDialog} className="m-auto w-80 rounded-2xl bg-(--surface-1) p-5 text-inherit backdrop:bg-black/65">
        <div className="mb-5 flex items-center justify-between gap-2">
          <h2 className="truncate text-xl font-bold">{activeProfile?.name}</h2>
          <form method="dialog"><button aria-label="Cerrar" className="p-2"><X /></button></form>
        </div>
        <div className="flex items-center justify-between">
          <ThemeToggle />
          <Button onClick={handleExit} type="button" variant="ghost">Salir</Button>
        </div>
      </dialog>
      <Dashboard view={view} onLive={() => navigate("live")} onGuide={() => navigate("guide")} />
    </main>
  );
}

function Dashboard({ view, onLive, onGuide }: {
  view: "live" | "channels" | "guide";
  onLive: () => void;
  onGuide: () => void;
}) {
  const activeProfile = useSessionStore((state) => state.activeProfile);
  const status = usePlaylistStore((state) => state.status);
  const error = usePlaylistStore((state) => state.error);
  const channels = usePlaylistStore((state) => state.channels);
  const groups = usePlaylistStore((state) => state.groups);
  const selectedChannel = usePlaylistStore((state) => state.selectedChannel);
  const playerChannel = usePlayerStore((state) => state.channel);
  const selectedCountry = usePlaylistStore((state) => state.selectedCountry);
  const selectedCategory = usePlaylistStore((state) => state.selectedCategory);
  const searchQuery = usePlaylistStore((state) => state.searchQuery);
  const setSearchQuery = usePlaylistStore((state) => state.setSearchQuery);
  const selectChannel = usePlaylistStore((state) => state.selectChannel);
  const setPlayerChannel = usePlayerStore((state) => state.setChannel);
  const setSelectedCountry = usePlaylistStore((state) => state.setSelectedCountry);
  const setSelectedCategory = usePlaylistStore((state) => state.setSelectedCategory);
  const [panelMode, setPanelMode] = useState<LeftPanelMode>("channels");
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const favoritesByProfileId = useFavoritesStore((state) => state.byProfileId);
  const toggleFavorite = useFavoritesStore((state) => state.toggleFavorite);

  const selectedGroup = groups.find((group) => group.country === selectedCountry) ?? groups[0];
  const filteredChannels = useMemo(() => filterChannels(channels, deferredSearchQuery, selectedCountry, selectedCategory), [channels, deferredSearchQuery, selectedCategory, selectedCountry]);
  const favoriteChannels = useMemo(() => {
    if (!activeProfile?.id) {
      return [];
    }
    const favoriteEntries = favoritesByProfileId[activeProfile.id] ?? [];
    if (favoriteEntries.length === 0) {
      return [];
    }
    const ids = new Set(favoriteEntries.map((item) => item.id));
    return filteredChannels.filter((channel) => ids.has(`${channel.id}:${channel.sourceIndex}`));
  }, [activeProfile, favoritesByProfileId, filteredChannels]);
  const favoriteIdSet = useMemo(() => new Set(favoriteChannels.map((channel) => `${channel.id}:${channel.sourceIndex}`)), [favoriteChannels]);
  const channelsToRender = panelMode === "favorites" ? favoriteChannels : filteredChannels;
  const [visibleChannelsCount, setVisibleChannelsCount] = useProgressiveChannels();
  const visibleChannels = useMemo(() => channelsToRender.slice(0, visibleChannelsCount), [channelsToRender, visibleChannelsCount]);
  const epgProgramsByChannelId = useEpgStore((state) => state.programsByChannelId);
  const epgMatches = useEpgStore((state) => state.matchesByChannelId);
  const epgChannels = useEpgStore((state) => state.channels);
  const epgStatus = useEpgStore((state) => state.status);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);
  const programs = selectedChannel
    ? getEpgProgramsForIptvChannel(selectedChannel.id, epgProgramsByChannelId, epgMatches)
    : [];
  const nowProgram = getCurrentProgram(programs, now);
  const upcoming = programs.filter((item) => item.stopMs > now).slice(0, 3);

  return (
    <section className="tv-layout" data-view={view}>
      <aside className="tv-list">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-xl font-bold">Canales</h2>
          <span className="truncate text-xs text-(--text-muted)">{[selectedCountry, selectedCategory].filter(Boolean).join(" · ")}</span>
        </div>
        <label className="relative mb-3 block">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={16} />
          <input className="glass-input h-11 w-full rounded-2xl pl-10 pr-4 text-sm" onChange={(event) => { setSearchQuery(event.target.value); setPanelMode("channels"); }} placeholder="Buscar canal" value={searchQuery} />
        </label>

        <div className="mb-2 flex justify-between text-sm">
          {(["channels", "favorites", "country", "category"] as const).map((mode) => (
            <button key={mode} className="tv-filter" aria-pressed={panelMode === mode} onClick={() => setPanelMode(mode)}>
              {{ channels: "Canales", favorites: "Favoritos", country: "País", category: "Categoría" }[mode]}
            </button>
          ))}
        </div>
        <div key={panelMode} className="tv-rows">
          {status === "loading" ? <LoadingState compact /> : null}
          {status === "error" ? <ErrorState message={error} /> : null}
          {status === "success" && panelMode === "country" ? groups.map((group) => (
            <button className={`w-full rounded-2xl border px-3 py-3 text-left text-sm ${selectedCountry === group.country ? "border-sky-300/40 bg-sky-300/14 text-sky-100 light:text-sky-900" : "glass-card text-slate-200 light:text-slate-700"}`} key={group.country} onClick={() => { setSelectedCountry(group.country); setPanelMode("category"); }} type="button">
              {group.country} · {group.totalChannels} canales
            </button>
          )) : null}
          {status === "success" && panelMode === "category" ? selectedGroup?.categories.map((category) => (
            <button className={`w-full rounded-2xl border px-3 py-3 text-left text-sm ${selectedCategory === category.name ? "border-sky-300/40 bg-sky-300/10 text-sky-100 light:text-sky-900" : "glass-card text-slate-200 light:text-slate-700"}`} key={category.name} onClick={() => { setSelectedCategory(category.name); setPanelMode("channels"); }} type="button">
              {category.name} · {category.channels.length}
            </button>
          )) : null}
          {status === "success" && (panelMode === "channels" || panelMode === "favorites") ? visibleChannels.map((channel, index) => (
            <ChannelRow
              channel={channel}
              index={index}
              isFavorite={favoriteIdSet.has(`${channel.id}:${channel.sourceIndex}`)}
              epgMatches={epgMatches}
              epgChannels={epgChannels}
              epgProgramsByChannelId={epgProgramsByChannelId}
              epgStatus={epgStatus}
              onToggleFavorite={() => {
                if (activeProfile?.id) {
                  toggleFavorite(activeProfile.id, channel);
                }
              }}
              isSelected={isSameChannel(selectedChannel, channel) || isSameChannel(playerChannel, channel)}
              key={`${channel.id}-${channel.sourceIndex}`}
              onSelect={() => {
                onLive();
                selectChannel(channel);
                setPlayerChannel(channel);
                if (channel.country !== selectedCountry) {
                  setSelectedCountry(channel.country);
                }
                if (channel.category !== selectedCategory) {
                  setSelectedCategory(channel.category);
                }
              }}
            />
          )) : null}
          {status === "success" && (panelMode === "channels" || panelMode === "favorites") && visibleChannelsCount < channelsToRender.length ? (
            <button className="glass-button w-full rounded-2xl px-3 py-2 text-sm text-slate-200 light:text-slate-800" onClick={() => setVisibleChannelsCount((current) => Math.min(current + CHANNELS_BATCH_SIZE, channelsToRender.length))} type="button">
              Cargar más canales ({channelsToRender.length - visibleChannelsCount} restantes)
            </button>
          ) : null}
          {status === "success" && !selectedGroup ? <EmptyState /> : null}
          {status === "success" && panelMode === "channels" && filteredChannels.length === 0 ? <EmptyState /> : null}
          {status === "success" && panelMode === "favorites" && favoriteChannels.length === 0 ? <EmptyFavoritesState /> : null}
        </div>
      </aside>

      <div className="min-w-0">
        <div className={view === "live" ? "tv-video" : "hidden"}>
          <IPTVPlayer />
        </div>
        {selectedChannel && (
          <div className="my-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm text-(--text-muted)">
                {nowProgram ? selectedChannel.name + " · " + formatProgramTime(nowProgram.startMs) + " – " + formatProgramTime(nowProgram.stopMs) : selectedChannel.category}
              </p>
              <h2 className="text-xl font-bold wrap-anywhere sm:text-2xl">{nowProgram?.title ?? selectedChannel.name}</h2>
              {nowProgram?.description && <p className="mt-1 text-sm text-(--text-secondary) lg:line-clamp-2">{nowProgram.description}</p>}
            </div>
            <button className="glass-button flex shrink-0 items-center gap-2 px-3 py-2 text-sm" onClick={view === "guide" ? onLive : onGuide}>
              {view === "guide" ? <><Tv size={16} /> Directo</> : <><CalendarDays size={16} /> Guía</>}
            </button>
          </div>
        )}
        {view === "live" && upcoming.length > 0 && (
          <section className="hidden lg:block">
            <h2 className="mb-3 text-xl font-bold">Programación</h2>
            <div className="grid grid-cols-3 gap-3">
              {upcoming.map((item) => (
                <article key={item.id} className="rounded-xl bg-(--surface-1) p-4 aria-[current=true]:border-l-4 aria-[current=true]:border-(--accent)" aria-current={item === nowProgram}>
                  <p className="mb-1 text-xs text-(--text-muted)">{formatProgramTime(item.startMs)} {item === nowProgram && " · Ahora"}</p>
                  <h3 className="line-clamp-2 text-sm font-bold">{item.title}</h3>
                </article>
              ))}
            </div>
          </section>
        )}
        <div className={view === "guide" ? "" : "hidden"}>
          <EpgPanel channel={selectedChannel} />
          {!selectedChannel && view === "guide" && <button className="glass-button-primary mt-4 px-4 py-3" onClick={onLive}>Elegir canal</button>}
        </div>
      </div>
    </section>
  );
}

function useProgressiveChannels(): [number, Dispatch<SetStateAction<number>>] {
  const [visibleChannelsCount, setVisibleChannelsCount] = useState(CHANNELS_INITIAL_BATCH);
  return [visibleChannelsCount, setVisibleChannelsCount];
}

function ChannelRow({
  channel,
  index,
  isSelected,
  isFavorite,
  onSelect,
  onToggleFavorite,
  epgProgramsByChannelId,
  epgMatches,
  epgChannels,
  epgStatus,
}: {
  channel: IPTVChannel;
  index: number;
  isSelected: boolean;
  isFavorite: boolean;
  onSelect: () => void;
  onToggleFavorite: () => void;
  epgProgramsByChannelId: ReturnType<typeof useEpgStore.getState>["programsByChannelId"];
  epgMatches: ReturnType<typeof useEpgStore.getState>["matchesByChannelId"];
  epgChannels: ReturnType<typeof useEpgStore.getState>["channels"];
  epgStatus: ReturnType<typeof useEpgStore.getState>["status"];
}) {
  const programs = getEpgProgramsForIptvChannel(channel.id, epgProgramsByChannelId, epgMatches);
  const epgChannel = getEpgChannelByIptvChannel(channel.id, epgChannels, epgMatches);
  const nowProgram = getCurrentProgram(programs);
  return (
    <motion.article
      animate={{ opacity: 1, y: 0 }}
      className="tv-channel"
      data-active={isSelected}
      initial={{ opacity: 0, y: 8 }}
      transition={{ delay: Math.min(index * 0.015, 0.2) }}
    >
      <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={onSelect} type="button" aria-pressed={isSelected}>
        <ChannelLogo channel={channel} epgIcon={epgChannel?.icon} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-bold">{channel.name}</span>
          <span className="block truncate text-xs text-(--text-muted)">
            {epgStatus === "loading" ? "Cargando guía…" : nowProgram?.title ?? channel.category}
          </span>
          {nowProgram && <span className="mt-2 block h-0.5 overflow-hidden rounded-full bg-(--border-soft)">
            <span className="block h-full bg-(--accent)" style={{ width: `${getProgramProgress(nowProgram) * 100}%` }} />
          </span>}
        </span>
      </button>
      <button aria-label={isFavorite ? "Quitar de favoritos" : "Añadir a favoritos"} aria-pressed={isFavorite}
        className="grid size-11 shrink-0 place-items-center text-(--text-muted) aria-pressed:text-(--accent)"
        onClick={onToggleFavorite} type="button">
        <Star size={17} fill={isFavorite ? "currentColor" : "none"} />
      </button>
    </motion.article>
  );
}

function LoadingState({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`grid place-items-center rounded-3xl border border-white/10 bg-white/[0.04] p-6 text-center ${compact ? "min-h-40" : "min-h-72"}`}>
      <div>
        <Loader2 className="mx-auto animate-spin text-sky-200" size={30} />
        <h3 className="mt-4 text-lg font-semibold">Cargando canales</h3>
        <p className="mt-2 max-w-md text-sm text-slate-400">Descargando y normalizando canales desde el perfil activo.</p>
      </div>
    </div>
  );
}

function ErrorState({ message }: { message?: string }) {
  return (
    <div className="rounded-3xl border border-rose-300/25 bg-rose-500/10 p-5 text-rose-50 light:text-rose-800">
      <div className="flex gap-3">
        <AlertTriangle className="mt-0.5 shrink-0" size={20} />
        <div>
          <h3 className="font-semibold">No se pudo cargar la playlist</h3>
          <p className="mt-2 text-sm leading-6 opacity-90">{message}</p>
        </div>
      </div>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-8 text-center">
      <h3 className="text-xl font-semibold">Sin canales para estos filtros</h3>
      <p className="mt-2 text-sm text-slate-400">Prueba con otro país, categoría o búsqueda.</p>
    </div>
  );
}

function EmptyFavoritesState() {
  return (
    <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-8 text-center">
      <h3 className="text-xl font-semibold">Sin favoritos</h3>
      <p className="mt-2 text-sm text-slate-400">Marca canales con la estrella para tenerlos aquí.</p>
    </div>
  );
}
