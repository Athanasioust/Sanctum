"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import { useT } from "@/components/i18n/i18n-provider";
import { api } from "@/lib/client";
import { globalKeyBlocked } from "@/lib/keyboard";
import { SoundMixer, type MixerChannel } from "@/lib/soundpad/mixer";
import { DEFAULT_FADE_SECONDS } from "@/lib/soundpad/settings";
import type { SoundHotkey } from "@/lib/validators";
import type { MixerState, SoundAsset, SoundCategory, Soundscape } from "@/db/schema";

/**
 * The soundpad: what is loaded and playing, its library and its number keys.
 *
 * It lives in the campaign layout rather than on the soundpad page, because a
 * layout survives navigation between campaign routes: mounting it on a page
 * would cut the music off the moment the DM opened the combat tracker. The
 * sound itself comes from `SoundMixer`.
 */

/** The looping channels. SFX are fired, not held, so they have no track. */
export const LOOP_CHANNELS: MixerChannel[] = ["music", "ambience"];

export type ChannelState = {
  asset: SoundAsset | null;
  volume: number;
  playing: boolean;
};
type Channels = Record<SoundCategory, ChannelState>;

export type HotkeyTarget = { type: "sound" | "soundscape"; id: number };
type HotkeyOwner = HotkeyTarget & { name: string };

type SoundpadValue = {
  channels: Channels;
  /** Load a track into its channel and start it. Passing null stops the channel. */
  play: (category: MixerChannel, asset: SoundAsset | null) => void;
  toggle: (category: MixerChannel) => void;
  setVolume: (category: SoundCategory, volume: number) => void;
  /** Fire a one-shot sound effect. */
  fire: (asset: SoundAsset) => void;
  /** Bring in a saved set of tracks and volumes. */
  loadSoundscape: (scape: Soundscape) => void;
  stopAll: () => void;
  /** True while any looping channel is playing. Drives the nav indicator. */
  anyPlaying: boolean;
  /** Crossfade length in seconds; 0 switches at once. */
  fadeSeconds: number;
  setFadeSeconds: (seconds: number) => void;
  /** Every number key in use, and what it plays. */
  hotkeys: Map<string, HotkeyOwner>;
  hotkeyFor: (target: HotkeyTarget) => string | null;
  assignHotkey: (target: HotkeyTarget, key: SoundHotkey | null) => Promise<void>;
  /** Tell every open soundpad that the library changed. */
  libraryChanged: () => void;
};

type LoadedSoundpad = {
  assets: SoundAsset[];
  soundscapes: Soundscape[];
  mixer: MixerState | null;
  fadeSeconds: number;
};

const INITIAL: Channels = {
  music: { asset: null, volume: 0.6, playing: false },
  ambience: { asset: null, volume: 0.4, playing: false },
  sfx: { asset: null, volume: 0.8, playing: false },
};

/** Wait this long after the last change before saving, so a dragged fader saves once. */
const SAVE_DELAY_MS = 600;

/** Dispatched when the sound library changes, for lists kept outside this context. */
export const SOUND_LIBRARY_CHANGED_EVENT = "sanctum:sound-library-changed";

/** Between the main window and a popped-out soundpad. */
type WindowMessage = { type: "library" | "popout-open" | "popout-closed" | "anyone-there" } | { type: "hotkey"; key: string };

const SoundpadContext = createContext<SoundpadValue | null>(null);

/** Read the soundpad. Returns null outside a campaign layout. */
export function useSoundpad(): SoundpadValue | null {
  return useContext(SoundpadContext);
}

/** Up to 1.4 the mixer was kept here, where the desktop app lost it on every launch. */
const oldStorageKey = (campaignId: number) => `sanctum:soundpad:${campaignId}`;

function readOldMixer(campaignId: number): MixerState | null {
  try {
    const old = JSON.parse(window.localStorage.getItem(oldStorageKey(campaignId)) ?? "null");
    if (!old) return null;
    const volume = (c: SoundCategory) => clampVolume(old[c]?.volume ?? INITIAL[c].volume);
    const assetId = (c: SoundCategory) => (Number.isInteger(old[c]?.assetId) ? old[c].assetId : null);
    return {
      music: { assetId: assetId("music"), volume: volume("music") },
      ambience: { assetId: assetId("ambience"), volume: volume("ambience") },
      sfx: { volume: volume("sfx") },
    };
  } catch {
    // Unreadable: start from the defaults.
    return null;
  }
}

export function SoundpadProvider({
  campaignId,
  popout = false,
  children,
}: {
  campaignId: number;
  /** This is the popped-out soundpad, which plays for the main window too. */
  popout?: boolean;
  children: React.ReactNode;
}) {
  const t = useT();
  const [channels, setChannels] = useState<Channels>(INITIAL);
  const [library, setLibrary] = useState<Pick<LoadedSoundpad, "assets" | "soundscapes">>({
    assets: [],
    soundscapes: [],
  });
  const [fadeSeconds, setFade] = useState(DEFAULT_FADE_SECONDS);

  // The same channels, readable the moment they change: two quick key presses
  // can both arrive before React has drawn the first.
  const now = useRef(INITIAL);
  const update = useCallback((category: SoundCategory, patch: Partial<ChannelState>) => {
    now.current = { ...now.current, [category]: { ...now.current[category], ...patch } };
    setChannels(now.current);
  }, []);

  const [mixer] = useState(() => new SoundMixer());
  useEffect(() => {
    mixer.setErrorHandler((channel) => {
      if (channel !== "sfx") update(channel, { playing: false });
      toast.error(t("soundpad.cantPlay"), { id: "soundpad-error" });
    });
  }, [mixer, update, t]);

  /* ------------------------------ Remembering ----------------------------- */

  const unsaved = useRef<{ mixer?: MixerState; fadeSeconds?: number }>({});
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const saveNow = useCallback(() => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = null;
    const body = unsaved.current;
    if (!body.mixer && body.fadeSeconds === undefined) return;
    unsaved.current = {};
    // `keepalive` lets the last save finish while the window closes.
    void fetch("/api/soundpad", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ campaignId, ...body }),
      keepalive: true,
    }).catch(() => {
      // Not worth interrupting the session for; the next change saves again.
    });
  }, [campaignId]);

  const saveSoon = useCallback(
    (change: { mixer?: MixerState; fadeSeconds?: number }) => {
      Object.assign(unsaved.current, change);
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(saveNow, SAVE_DELAY_MS);
    },
    [saveNow],
  );

  const saveMixer = useCallback(() => {
    const { music, ambience, sfx } = now.current;
    saveSoon({
      mixer: {
        music: { assetId: music.asset?.id ?? null, volume: music.volume },
        ambience: { assetId: ambience.asset?.id ?? null, volume: ambience.volume },
        sfx: { volume: sfx.volume },
      },
    });
  }, [saveSoon]);

  // Put the mixer back as it was left. Nothing plays until the DM presses play.
  useEffect(() => {
    let cancelled = false;
    api
      .get<LoadedSoundpad>(`/api/soundpad?campaignId=${campaignId}`)
      .then((loaded) => {
        if (cancelled) return;
        setLibrary({ assets: loaded.assets, soundscapes: loaded.soundscapes });
        if (unsaved.current.fadeSeconds === undefined) {
          setFade(loaded.fadeSeconds);
          mixer.setFade(loaded.fadeSeconds);
        }
        // Already in use before this arrived: leave it be.
        if (unsaved.current.mixer || now.current !== INITIAL) return;
        const old = loaded.mixer ? null : readOldMixer(campaignId);
        const saved = loaded.mixer ?? old;
        if (saved) {
          for (const category of LOOP_CHANNELS) {
            const { assetId, volume } = saved[category];
            const asset = loaded.assets.find((a) => a.id === assetId) ?? null;
            mixer.setVolume(category, volume);
            update(category, { asset, volume });
          }
          update("sfx", { volume: saved.sfx.volume });
        }
        if (old) {
          saveMixer();
          saveNow();
          window.localStorage.removeItem(oldStorageKey(campaignId));
        }
      })
      .catch(() => {
        // Without the library, channels simply start empty.
      });
    return () => {
      cancelled = true;
    };
  }, [campaignId, mixer, update, saveMixer, saveNow]);

  // Leaving the campaign stops everything, so audio never leaks into another
  // campaign's session.
  useEffect(() => {
    window.addEventListener("pagehide", saveNow);
    return () => {
      window.removeEventListener("pagehide", saveNow);
      saveNow();
      mixer.dispose();
    };
  }, [mixer, saveNow]);

  /* -------------------------------- Playing ------------------------------- */

  const play = useCallback(
    (category: MixerChannel, asset: SoundAsset | null) => {
      if (asset) mixer.play(category, asset.url);
      else mixer.clear(category);
      update(category, { asset, playing: asset !== null });
      saveMixer();
    },
    [mixer, update, saveMixer],
  );

  const toggle = useCallback(
    (category: MixerChannel) => {
      const { asset, playing } = now.current[category];
      if (!asset) return;
      if (playing) {
        mixer.pause(category);
        update(category, { playing: false });
      } else {
        play(category, asset);
      }
    },
    [mixer, update, play],
  );

  const setVolume = useCallback(
    (category: SoundCategory, value: number) => {
      const volume = clampVolume(value);
      if (category !== "sfx") mixer.setVolume(category, volume);
      update(category, { volume });
      saveMixer();
    },
    [mixer, update, saveMixer],
  );

  const fire = useCallback(
    (asset: SoundAsset) => mixer.fire(asset.url, now.current.sfx.volume),
    [mixer],
  );

  const loadSoundscape = useCallback(
    (scape: Soundscape) => {
      for (const category of LOOP_CHANNELS) {
        const track = scape.tracks.find((s) => s.category === category);
        const asset = library.assets.find((a) => a.id === track?.soundAssetId);
        if (track && asset) {
          const volume = clampVolume(track.volume);
          mixer.play(category, asset.url, volume);
          update(category, { asset, volume, playing: true });
        } else {
          // Channels the soundscape doesn't mention go quiet, so switching
          // scenes doesn't leave the last one's rain under the new music.
          mixer.clear(category);
          update(category, { asset: null, playing: false });
        }
      }
      saveMixer();
      toast.success(t("soundpad.playing").replace("{name}", scape.name), { id: "soundpad" });
    },
    [mixer, library.assets, update, saveMixer, t],
  );

  const stopAll = useCallback(() => {
    mixer.stopAll();
    for (const category of LOOP_CHANNELS) update(category, { playing: false });
  }, [mixer, update]);

  const setFadeSeconds = useCallback(
    (seconds: number) => {
      setFade(seconds);
      mixer.setFade(seconds);
      saveSoon({ fadeSeconds: seconds });
    },
    [mixer, saveSoon],
  );

  /* ------------------------------ Number keys ----------------------------- */

  const hotkeys = useMemo(() => {
    const map = new Map<string, HotkeyOwner>();
    for (const s of library.assets) if (s.hotkey) map.set(s.hotkey, { type: "sound", id: s.id, name: s.name });
    for (const s of library.soundscapes) {
      if (s.hotkey) map.set(s.hotkey, { type: "soundscape", id: s.id, name: s.name });
    }
    return map;
  }, [library]);

  const hotkeyFor = useCallback(
    ({ type, id }: HotkeyTarget) => {
      for (const [key, owner] of hotkeys) if (owner.type === type && owner.id === id) return key;
      return null;
    },
    [hotkeys],
  );

  const pressHotkey = useCallback(
    (key: string) => {
      const owner = hotkeys.get(key);
      if (owner?.type === "soundscape") {
        const scape = library.soundscapes.find((s) => s.id === owner.id);
        if (scape) loadSoundscape(scape);
        return;
      }
      const asset = library.assets.find((a) => a.id === owner?.id);
      if (!asset) return;
      if (asset.category === "sfx") {
        fire(asset);
        return;
      }
      const { asset: loaded, playing } = now.current[asset.category];
      const pausing = playing && loaded?.id === asset.id;
      if (pausing) toggle(asset.category);
      else play(asset.category, asset);
      toast.success(t(pausing ? "soundpad.paused" : "soundpad.playing").replace("{name}", asset.name), {
        id: "soundpad",
      });
    },
    [hotkeys, library, loadSoundscape, fire, toggle, play, t],
  );

  const reloadLibrary = useCallback(async () => {
    try {
      const { assets, soundscapes } = await api.get<LoadedSoundpad>(`/api/soundpad?campaignId=${campaignId}`);
      setLibrary({ assets, soundscapes });
      window.dispatchEvent(new Event(SOUND_LIBRARY_CHANGED_EVENT));
    } catch {
      // Leave the last known library in place.
    }
  }, [campaignId]);

  // While the soundpad is popped out, that window does the playing, so number
  // keys pressed in the main window are passed on to it.
  const link = useRef<BroadcastChannel | null>(null);
  const popoutOpen = useRef(false);
  const latest = useRef({ pressHotkey, reloadLibrary });
  useEffect(() => {
    latest.current = { pressHotkey, reloadLibrary };
  });
  useEffect(() => {
    const channel = new BroadcastChannel(`sanctum:soundpad:${campaignId}`);
    const send = (message: WindowMessage) => channel.postMessage(message);
    const close = () => send({ type: "popout-closed" });
    link.current = channel;
    channel.onmessage = ({ data }: MessageEvent<WindowMessage>) => {
      if (data.type === "library") void latest.current.reloadLibrary();
      else if (data.type === "popout-open") popoutOpen.current = true;
      else if (data.type === "popout-closed") popoutOpen.current = false;
      else if (popout && data.type === "anyone-there") send({ type: "popout-open" });
      else if (popout && data.type === "hotkey") latest.current.pressHotkey(data.key);
    };
    send({ type: popout ? "popout-open" : "anyone-there" });
    if (popout) window.addEventListener("pagehide", close);
    return () => {
      if (popout) {
        window.removeEventListener("pagehide", close);
        close();
      }
      channel.close();
      link.current = null;
    };
  }, [campaignId, popout]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      // By position, not character: on many layouts the digits need Shift.
      const key = /^Digit(\d)$/.exec(event.code)?.[1];
      if (!key || event.shiftKey || globalKeyBlocked(event)) return;
      if (!popout && popoutOpen.current) link.current?.postMessage({ type: "hotkey", key } satisfies WindowMessage);
      else latest.current.pressHotkey(key);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [popout]);

  const libraryChanged = useCallback(() => {
    link.current?.postMessage({ type: "library" } satisfies WindowMessage);
    void reloadLibrary();
  }, [reloadLibrary]);

  const assignHotkey = useCallback(
    async (target: HotkeyTarget, key: SoundHotkey | null) => {
      try {
        const { movedFrom } = await api.put<{ movedFrom: string | null }>("/api/soundpad/hotkey", {
          campaignId,
          ...target,
          key,
        });
        libraryChanged();
        if (movedFrom && key) {
          toast.info(t("soundpad.hotkeyMoved").replace("{key}", key).replace("{name}", movedFrom));
        }
      } catch {
        toast.error(t("soundpad.hotkeyFailed"));
      }
    },
    [campaignId, libraryChanged, t],
  );

  const value = useMemo<SoundpadValue>(
    () => ({
      channels,
      play,
      toggle,
      setVolume,
      fire,
      loadSoundscape,
      stopAll,
      anyPlaying: LOOP_CHANNELS.some((c) => channels[c].playing),
      fadeSeconds,
      setFadeSeconds,
      hotkeys,
      hotkeyFor,
      assignHotkey,
      libraryChanged,
    }),
    [
      channels, play, toggle, setVolume, fire, loadSoundscape, stopAll,
      fadeSeconds, setFadeSeconds, hotkeys, hotkeyFor, assignHotkey, libraryChanged,
    ],
  );

  return <SoundpadContext.Provider value={value}>{children}</SoundpadContext.Provider>;
}

function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return 0.6;
  return Math.max(0, Math.min(1, value));
}
