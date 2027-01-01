let pool: HTMLAudioElement[] = [];
let cursor = 0;
let soundUrl: string | undefined;

function makeTapUrl(): string {
  const rate = 22050;
  const count = Math.floor(rate * 0.14);
  const bytes = new Uint8Array(44 + count * 2);
  const view = new DataView(bytes.buffer);
  const write = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) bytes[offset + i] = text.charCodeAt(i);
  };
  write(0, "RIFF"); view.setUint32(4, 36 + count * 2, true);
  write(8, "WAVE"); write(12, "fmt "); view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  write(36, "data"); view.setUint32(40, count * 2, true);
  let phase = 0;
  for (let i = 0; i < count; i++) {
    const t = i / rate;
    phase += 2 * Math.PI * (710 + 650 * t / 0.14) / rate;
    const envelope = Math.min(1, t / 0.006) * Math.exp(-t * 27);
    const sample = Math.sin(phase) + 0.22 * Math.sin(phase * 2);
    view.setInt16(44 + i * 2, Math.max(-32767, Math.min(32767, sample * envelope * 19000)), true);
  }
  return URL.createObjectURL(new Blob([bytes], { type: "audio/wav" }));
}

export function playTapEffect(): Promise<boolean> {
  try {
    if (!soundUrl) soundUrl = makeTapUrl();
    if (!pool.length) {
      pool = Array.from({ length: 4 }, () => {
        const audio = new Audio(soundUrl);
        audio.preload = "auto";
        audio.setAttribute("playsinline", "");
        audio.volume = 0.75;
        return audio;
      });
    }
    const audio = pool[cursor++ % pool.length];
    audio.currentTime = 0;
    return audio.play().then(() => true, () => false);
  } catch { return Promise.resolve(false); }
}
