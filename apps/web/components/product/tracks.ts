export type Track = {
  id: string;
  name: string;
  artist: string;
  color: string;
  seconds: number;
  bpm: number;
  notes: number[];
};

export const tracks: [Track, ...Track[]] = [
  { id: "midnight", name: "Midnight Circuit", artist: "Prism SOUND LAB", color: "from-fuchsia-500/40 to-indigo-950", seconds: 198, bpm: 118, notes: [45, 48, 52, 55, 43, 47, 50, 55] },
  { id: "dream", name: "Digital Dream", artist: "Prism SOUND LAB", color: "from-cyan-500/40 to-indigo-950", seconds: 184, bpm: 96, notes: [48, 55, 57, 60, 53, 57, 60, 64] },
  { id: "afterglow", name: "Afterglow Transmission", artist: "Prism SOUND LAB", color: "from-amber-500/40 to-rose-950", seconds: 213, bpm: 104, notes: [46, 53, 55, 58, 48, 55, 60, 63] },
  { id: "violet", name: "Violet Skyline", artist: "Prism SOUND LAB", color: "from-violet-500/40 to-indigo-950", seconds: 176, bpm: 126, notes: [50, 53, 57, 62, 48, 52, 55, 60] },
];

export const audioFilters = ["normal", "Bassboost", "Nightcore", "8D"] as const;
export type AudioFilter = typeof audioFilters[number];

export function formatTime(seconds: number) {
  const rounded = Math.floor(seconds);
  return `${Math.floor(rounded / 60)}:${String(rounded % 60).padStart(2, "0")}`;
}

export function playBeat(context: AudioContext, track: Track, step: number, volume: number, filter: AudioFilter) {
  if (volume === 0) return;
  const now = context.currentTime;
  const tone = context.createOscillator();
  const envelope = context.createGain();
  const panner = context.createStereoPanner();
  const midi = track.notes[step % track.notes.length] ?? 48;
  const frequency = 440 * 2 ** ((midi - 69) / 12);
  tone.type = filter === "Bassboost" ? "triangle" : "sine";
  tone.frequency.value = frequency * (filter === "Nightcore" ? 2 : 1);
  panner.pan.value = filter === "8D" ? Math.sin(step * 0.55) * 0.85 : 0;
  envelope.gain.setValueAtTime(0, now);
  envelope.gain.linearRampToValueAtTime(volume * (filter === "Bassboost" ? 0.18 : 0.12), now + 0.025);
  envelope.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
  envelope.gain.linearRampToValueAtTime(0, now + 0.4);
  tone.connect(envelope).connect(panner).connect(context.destination);
  tone.start(now);
  tone.stop(now + 0.4);
}
