import { useEffect, useRef, useState } from 'react';

/**
 * Ambient-noise meter with two modes:
 * - Simulated (default): quiet room ~35 dB, speaking ~47 dB, noisy switch ~84 dB.
 * - Live Mic (`liveMic = true`): reads real RMS audio level via Web Audio API AnalyserNode,
 *   falling back to simulated if mic permission is denied or unsupported.
 */
export function useNoiseMeter(noisy: boolean, listening: boolean, liveMic = false): { db: number; liveActive: boolean } {
  const [db, setDb] = useState(noisy ? 84 : 36);
  const [liveActive, setLiveActive] = useState(false);
  const target = useRef(db);

  useEffect(() => {
    if (!liveMic || noisy || typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setLiveActive(false);
      const tick = (): void => {
        const centre = noisy ? 84 : listening ? 47 : 36;
        const spread = noisy ? 7 : listening ? 6 : 4;
        target.current = centre + (Math.random() * 2 - 1) * spread;
        setDb((prev) => Math.round((prev + (target.current - prev) * 0.55) * 10) / 10);
      };
      tick();
      const id = window.setInterval(tick, 320);
      return () => window.clearInterval(id);
    }

    let cancelled = false;
    let rafId = 0;
    let stream: MediaStream | null = null;
    let ctx: AudioContext | null = null;

    void navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then((s) => {
        if (cancelled) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        ctx = new AudioCtx();
        const source = ctx.createMediaStreamSource(s);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        setLiveActive(true);

        const sample = (): void => {
          if (cancelled) return;
          analyser.getByteTimeDomainData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) {
            const v = (data[i] - 128) / 128;
            sum += v * v;
          }
          const rms = Math.sqrt(sum / data.length);
          const estDb = Math.min(95, Math.max(30, Math.round((30 + rms * 130) * 10) / 10));
          setDb((prev) => Math.round((prev + (estDb - prev) * 0.4) * 10) / 10);
          rafId = window.setTimeout(sample, 160);
        };
        sample();
      })
      .catch(() => {
        if (!cancelled) setLiveActive(false);
      });

    return () => {
      cancelled = true;
      if (rafId) window.clearTimeout(rafId);
      stream?.getTracks().forEach((t) => t.stop());
      if (ctx) void ctx.close().catch(() => {});
    };
  }, [noisy, listening, liveMic]);

  return { db, liveActive };
}
