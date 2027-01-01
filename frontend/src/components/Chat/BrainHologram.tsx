import { useEffect, useRef, useState } from 'react';
import { useAppStore } from '../../lib/store';
import { useTtsStore } from '../../lib/tts';

type Mode = 'standing by' | 'thinking' | 'using tools' | 'answering' | 'speaking';
const LOOK: Record<Mode, { hue: number; spin: number; fire: number }> = {
  'standing by': { hue: 192, spin: 0.15, fire: 0.3 },
  thinking: { hue: 210, spin: 0.7, fire: 5 },
  'using tools': { hue: 38, spin: 1.1, fire: 4 },
  answering: { hue: 180, spin: 0.45, fire: 3 },
  speaking: { hue: 188, spin: 0.3, fire: 2 },
};

// Points on two folded hemispheres, plus links between near neighbours.
function buildBrain(n = 650) {
  const pts = Array.from({ length: n }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / n;
    const r = Math.sqrt(1 - y * y);
    const a = i * 2.39996;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const fold = 1 + 0.07 * Math.sin(9 * x + 4 * y) * Math.sin(8 * z + 5 * y);
    return [
      (x * 0.82 + (x >= 0 ? 0.07 : -0.07)) * fold,
      (y < 0 ? y * 0.6 : y * 0.8) * fold,
      z * 1.15 * fold,
    ];
  });
  const links: [number, number][] = [];
  pts.forEach((p, i) => {
    pts
      .map((q, j) => [Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), j])
      .sort((a, b) => a[0] - b[0])
      .slice(1, 4)
      .forEach(([, j]) => j > i && links.push([i, j]));
  });
  return { pts, links };
}

export function BrainHologram() {
  const stream = useAppStore((s) => s.streamState);
  const tts = useTtsStore((s) => s.state);
  const [big, setBig] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);

  const mode: Mode =
    tts === 'speaking' ? 'speaking'
    : !stream.isStreaming ? 'standing by'
    : stream.activeToolCalls.some((t) => t.status === 'running') ? 'using tools'
    : stream.content ? 'answering'
    : 'thinking';
  const modeRef = useRef(mode);
  modeRef.current = mode;

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    const { pts, links } = buildBrain();
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let pulses: { link: number; t: number }[] = [];
    let angle = 0, last = performance.now(), frame = 0, due = 0;

    const draw = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      const { hue, spin, fire } = LOOK[modeRef.current];
      const w = el.clientWidth, h = el.clientHeight, d = devicePixelRatio || 1;
      if (el.width !== w * d || el.height !== h * d) {
        el.width = w * d;
        el.height = h * d;
      }
      ctx.setTransform(d, 0, 0, d, 0, 0);
      ctx.clearRect(0, 0, w, h);
      if (!still) angle += spin * dt;
      const beat = modeRef.current === 'speaking' && !still ? 1 + 0.04 * Math.sin(now / 90) : 1;
      const size = h * 0.4 * beat;
      const cos = Math.cos(angle), sin = Math.sin(angle);
      const P = pts.map(([x, y, z]) => {
        const rx = x * cos + z * sin, rz = z * cos - x * sin;
        const s = 3.5 / (3.5 - rz);
        return [w / 2 + rx * size * s, h / 2 - y * size * s, (rz + 1.3) / 2.6];
      });
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = `hsla(${hue},100%,60%,0.13)`;
      ctx.beginPath();
      links.forEach(([a, b]) => {
        ctx.moveTo(P[a][0], P[a][1]);
        ctx.lineTo(P[b][0], P[b][1]);
      });
      ctx.stroke();
      P.forEach(([x, y, depth]) => {
        ctx.fillStyle = `hsla(${hue},100%,70%,${0.15 + 0.7 * depth})`;
        ctx.fillRect(x - 1, y - 1, 2, 2);
      });
      // Signals travelling between neurons: more of them while it works.
      due += still ? 0 : fire * 12 * dt;
      for (; due >= 1; due--) pulses.push({ link: Math.floor(Math.random() * links.length), t: 0 });
      pulses = pulses.filter((p) => (p.t += dt * 2) < 1);
      ctx.fillStyle = `hsl(${hue},100%,85%)`;
      ctx.shadowColor = `hsl(${hue},100%,60%)`;
      ctx.shadowBlur = 10;
      pulses.forEach((p) => {
        const [a, b] = links[p.link];
        ctx.fillRect(
          P[a][0] + (P[b][0] - P[a][0]) * p.t - 1.5,
          P[a][1] + (P[b][1] - P[a][1]) * p.t - 1.5, 3, 3);
      });
      ctx.shadowBlur = 0;
      // Projector rings under the brain.
      ctx.strokeStyle = `hsla(${hue},100%,60%,0.35)`;
      [1, 1.35].forEach((k, i) => {
        ctx.setLineDash([14, 8 + i * 10]);
        ctx.lineDashOffset = angle * (i ? -60 : 60);
        ctx.beginPath();
        ctx.ellipse(w / 2, h * 0.9, size * k, size * k * 0.13, 0, 0, Math.PI * 2);
        ctx.stroke();
      });
      ctx.setLineDash([]);
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <button
      type="button"
      onClick={() => setBig(!big)}
      aria-label={`Orion is ${mode}. ${big ? 'Shrink' : 'Enlarge'} the core.`}
      className="relative block w-full shrink-0 cursor-pointer"
      style={{ height: big ? '60vh' : 190, background: 'radial-gradient(ellipse at center, #0a2a3f, #02070d 75%)' }}
    >
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
      <span className="absolute left-4 top-3 text-sm" style={{ color: '#9fe8ff' }}>
        Orion, {mode}
      </span>
    </button>
  );
}
