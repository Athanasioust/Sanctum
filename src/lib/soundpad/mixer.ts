/**
 * The soundpad's audio engine: looping channels that crossfade, and one-shots.
 * Plain TypeScript with no React in it, so its timing can be tested on its own.
 *
 * Each channel holds one current voice (an audio element and its track) plus
 * any older ones still fading out. A voice's volume is its channel level times
 * its fade position, and both are worked out from the time that has passed, not
 * by counting steps: a browser slows a background window's timers, and a fade
 * there must still end on time. Whatever changes mid-fade starts from where the
 * sound is now, so the volume never jumps, and a voice that reaches silence is
 * paused, so nothing plays on unheard.
 */

export type MixerChannel = "music" | "ambience";
const CHANNELS: MixerChannel[] = ["music", "ambience"];

/** How often volumes are updated during a fade. */
const TICK_MS = 40;

/** A value on its way from one number to another. */
class Ramp {
  private from: number;
  private start = 0;
  private duration = 0;

  constructor(private target: number) {
    this.from = target;
  }

  at(now: number): number {
    if (this.duration <= 0) return this.target;
    const progress = Math.min(1, Math.max(0, (now - this.start) / this.duration));
    return this.from + (this.target - this.from) * progress;
  }

  done(now: number): boolean {
    return this.duration <= 0 || now >= this.start + this.duration;
  }

  set(value: number) {
    this.target = value;
    this.duration = 0;
  }

  to(target: number, duration: number, now: number) {
    this.from = this.at(now);
    this.target = target;
    this.start = now;
    this.duration = duration;
  }

  scale(factor: number) {
    this.from *= factor;
    this.target *= factor;
  }
}

type Voice = {
  url: string;
  element: HTMLAudioElement;
  /** Fade position: 0 silent, 1 fully in. */
  fade: Ramp;
  /** The channel volume this voice plays at. */
  level: Ramp;
  /** Should be heard, as opposed to fading out or paused. */
  wanted: boolean;
  /** Numbers each start, so an answer to an earlier one is ignored. */
  attempt: number;
};

type Channel = { volume: number; current: Voice | null; leaving: Voice[] };

export class SoundMixer {
  private channels: Record<MixerChannel, Channel> = {
    music: { volume: 0.6, current: null, leaving: [] },
    ambience: { volume: 0.4, current: null, leaving: [] },
  };
  private shots = new Set<HTMLAudioElement>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private fadeMs = 2000;
  private onError: (channel: MixerChannel | "sfx") => void = () => {};

  constructor(
    private options: {
      createAudio?: () => HTMLAudioElement;
      now?: () => number;
    } = {},
  ) {}

  /** Called when a track or effect can't be played: its file is missing or unreadable. */
  setErrorHandler(handler: (channel: MixerChannel | "sfx") => void) {
    this.onError = handler;
  }

  /** Length of a full fade. 0 switches at once. Fades under way keep theirs. */
  setFade(seconds: number) {
    this.fadeMs = Math.max(0, seconds) * 1000;
  }

  /**
   * Bring a track in on its channel, fading out whatever was there. The track
   * already on the channel carries on from where it is. `volume` also moves the
   * channel's volume, as part of the fade.
   */
  play(name: MixerChannel, url: string, volume?: number) {
    const channel = this.channels[name];
    const now = this.now();
    if (volume !== undefined) channel.volume = volume;

    if (channel.current?.url !== url) {
      if (channel.current) this.sendOff(channel, channel.current);
      // Changing back mid-fade picks the same recording up again.
      const returning = channel.leaving.find((v) => v.url === url);
      if (returning) channel.leaving = channel.leaving.filter((v) => v !== returning);
      channel.current = returning ?? this.createVoice(url, channel.volume);
    }
    const voice = channel.current!;
    voice.level.to(channel.volume, this.fadeMs, now);
    this.bringIn(name, voice);
    this.update();
  }

  /** Fade a channel out, keeping its track and position for `play`. */
  pause(name: MixerChannel) {
    const { current } = this.channels[name];
    if (current) this.fadeOut(current);
    this.update();
  }

  /** Fade a channel out and take its track off. */
  clear(name: MixerChannel) {
    const channel = this.channels[name];
    if (channel.current) this.sendOff(channel, channel.current);
    channel.current = null;
    this.update();
  }

  /** The fader. Follows the hand at once, mid-fade too. */
  setVolume(name: MixerChannel, volume: number) {
    const channel = this.channels[name];
    const before = channel.volume;
    channel.volume = volume;
    // Scaled, not set: during a fade each voice can be at a level of its own.
    if (before > 0) {
      for (const voice of this.voices(channel)) voice.level.scale(volume / before);
    } else {
      channel.current?.level.set(volume);
    }
    this.update();
  }

  /** Fire a one-shot. Several can overlap. */
  fire(url: string, volume: number) {
    const shot = this.createAudio();
    shot.src = url;
    shot.volume = clamp(volume);
    this.shots.add(shot);
    const forget = () => this.shots.delete(shot);
    shot.addEventListener("ended", forget);
    shot.play().catch(() => {
      // Already forgotten means it was stopped, which is no error.
      if (forget()) this.onError("sfx");
    });
  }

  /** Silence, now: no fades. Channels keep their tracks. */
  stopAll() {
    for (const name of CHANNELS) {
      const channel = this.channels[name];
      channel.leaving.forEach(release);
      channel.leaving = [];
      if (channel.current) {
        channel.current.wanted = false;
        channel.current.fade.set(0);
      }
    }
    const shots = [...this.shots];
    this.shots.clear();
    for (const shot of shots) shot.pause();
    this.update();
  }

  /** Stop and let go of every element. The mixer can be used again after. */
  dispose() {
    this.stopAll();
    for (const name of CHANNELS) {
      const channel = this.channels[name];
      if (channel.current) release(channel.current);
      channel.current = null;
    }
    this.stopTimer();
  }

  /* ---------------------------------------------------------------------- */

  private now(): number {
    return this.options.now ? this.options.now() : performance.now();
  }

  private createAudio(): HTMLAudioElement {
    return this.options.createAudio ? this.options.createAudio() : new Audio();
  }

  private createVoice(url: string, level: number): Voice {
    const element = this.createAudio();
    element.loop = true;
    element.preload = "auto";
    element.volume = 0;
    element.src = url;
    return { url, element, fade: new Ramp(0), level: new Ramp(level), wanted: false, attempt: 0 };
  }

  private voices(channel: Channel): Voice[] {
    return channel.current ? [channel.current, ...channel.leaving] : channel.leaving;
  }

  private bringIn(name: MixerChannel, voice: Voice) {
    if (voice.wanted) return;
    voice.wanted = true;
    if (!voice.element.paused) {
      this.fadeTo(voice, 1);
      return;
    }
    // From silence, the fade waits for the sound: a big file takes a moment.
    if (this.fadeMs === 0) voice.fade.set(1);
    const attempt = ++voice.attempt;
    const stillMine = () => voice.wanted && voice.attempt === attempt;
    voice.element.volume = clamp(this.volumeOf(voice));
    voice.element.play().then(
      () => {
        if (!stillMine()) return;
        this.fadeTo(voice, 1);
        this.update();
      },
      () => {
        if (!stillMine()) return;
        const channel = this.channels[name];
        if (channel.current === voice) channel.current = null;
        channel.leaving = channel.leaving.filter((v) => v !== voice);
        release(voice);
        this.onError(name);
      },
    );
  }

  private fadeOut(voice: Voice) {
    if (!voice.wanted) return;
    voice.wanted = false;
    this.fadeTo(voice, 0);
  }

  private sendOff(channel: Channel, voice: Voice) {
    this.fadeOut(voice);
    channel.leaving.push(voice);
  }

  /** Part of the way there takes that part of the time. */
  private fadeTo(voice: Voice, target: number) {
    const now = this.now();
    voice.fade.to(target, this.fadeMs * Math.abs(target - voice.fade.at(now)), now);
  }

  private volumeOf(voice: Voice): number {
    const now = this.now();
    // An equal-power curve: two tracks crossing over don't dip in the middle.
    return voice.level.at(now) * Math.sin((voice.fade.at(now) * Math.PI) / 2);
  }

  /** Set every volume for this moment, retire what has gone silent, and keep time. */
  private update() {
    const now = this.now();
    let moving = false;
    for (const name of CHANNELS) {
      const channel = this.channels[name];
      for (const voice of this.voices(channel)) {
        voice.element.volume = clamp(this.volumeOf(voice));
        const silent = !voice.wanted && voice.fade.done(now);
        if (silent && voice === channel.current) voice.element.pause();
        else if (silent) {
          release(voice);
          channel.leaving = channel.leaving.filter((v) => v !== voice);
        } else if (!voice.fade.done(now) || !voice.level.done(now)) moving = true;
      }
    }
    if (!moving) this.stopTimer();
    else this.timer ??= setInterval(() => this.update(), TICK_MS);
  }

  private stopTimer() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}

function release(voice: Voice) {
  voice.wanted = false;
  voice.element.pause();
  voice.element.removeAttribute("src");
}

function clamp(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
}
