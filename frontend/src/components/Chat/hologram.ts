// Web port of the particle hologram from the earlier desktop O.R.I.O.N.
export type Mode = 'standing by' | 'listening' | 'thinking' | 'speaking';
type V = [number, number, number];
const TAU = Math.PI * 2;
const STARS: V[] = [[-.55,.95,1],[.55,.88,.8],[0,1.28,.5],[-.28,.02,.8],[0,.12,.9],[.28,.22,.8],
  [-.45,-.95,.7],[.55,-1,1],[.98,1.04,.45],[1.22,.68,.45],[1.24,.28,.45],[1.08,-.06,.45]];
const LINES = [[2,0],[2,1],[0,3],[1,5],[3,4],[4,5],[3,6],[5,7],[1,8],[8,9],[9,10],[10,11],[11,5]];

const sphere = (n: number): V[] => Array.from({ length: n }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996;
  return [Math.cos(a) * r, y, Math.sin(a) * r];
});

export function drawHologram(el: HTMLCanvasElement, read: () => { mode: Mode; level?: number }) {
  const ctx = el.getContext('2d');
  if (!ctx) return () => {};
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const shell = sphere(1500), nodes = sphere(120), spikes = sphere(90);
  const edges = nodes.flatMap((p, i) => nodes
    .map((q, j) => [Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), j])
    .sort((a, b) => a[0] - b[0]).slice(1, 3)
    .filter(([, j]) => j > i).map(([, j]) => [i, j]));
  const dust = Array.from({ length: 140 }, () => [2 + Math.random() * 1.1, Math.random() * TAU, Math.random() * 2 - 1]);
  let t = 0, yaw = 0, spin = 0, think = 0, speak = 0, last = performance.now(), frame = 0;

  const draw = (now: number) => {
    const dt = still ? 0 : Math.min((now - last) / 1000, 0.05);
    last = now;
    const { mode, level = 0 } = read();
    const color = '#5aa8ff';
    think += ((mode === 'thinking' ? 1 : 0) - think) * 0.08;
    speak += ((mode === 'speaking' ? 1 : 0) - speak) * 0.08;
    t += dt;
    yaw += dt * (0.22 + 0.4 * think + 0.25 * speak);
    spin += dt * (1 + 3 * think + speak);
    const voice = Math.max(level, speak * (0.5 + 0.5 * Math.sin(t * 11) * Math.sin(t * 4.3)));

    const w = el.clientWidth, h = el.clientHeight, d = window.devicePixelRatio || 1;
    if (el.width !== Math.round(w * d) || el.height !== Math.round(h * d)) {
      el.width = Math.round(w * d);
      el.height = Math.round(h * d);
    }
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    const R = Math.min(w / 5.2, h / 5.6), cx = w / 2, cy = h * 0.46;
    const cos = Math.cos(yaw), sin = Math.sin(yaw), ct = Math.cos(0.3), st = Math.sin(0.3);
    const proj = ([x, y, z]: V, turn = true) => {
      const rx = turn ? x * cos + z * sin : x;
      let rz = turn ? z * cos - x * sin : z;
      const ry = y * ct - rz * st;
      rz = y * st + rz * ct;
      const s = 6 / (6 - rz);
      return [cx + rx * R * s, cy - ry * R * s, rz];
    };
    const dot = (p: V, a: number, size = 1.6, c = color, turn = true) => {
      const [x, y, z] = proj(p, turn);
      ctx.globalAlpha = Math.max(0, Math.min(1, a * (0.65 + 0.25 * z)));
      ctx.fillStyle = c;
      ctx.fillRect(x - size / 2, y - size / 2, size, size);
    };
    const line = (pts: V[], a: number, turn = true) => {
      ctx.globalAlpha = a;
      ctx.strokeStyle = color;
      ctx.beginPath();
      pts.forEach((p, i) => {
        const [x, y] = proj(p, turn);
        if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      });
      ctx.stroke();
    };
    const circle = (r: number, at: (a: number) => V, n = 90) => Array.from({ length: n + 1 }, (_, i) => at((i / n) * TAU)).map(
      ([x, y, z]) => [x * r, y * r, z * r] as V);
    const wave = (p: V) => 1 + 0.035 * Math.sin(3 * p[0] + 1.3 * t) * Math.sin(3 * p[1] - 1.7 * t) + 0.1 * voice * (0.5 + 0.5 * Math.sin(5 * p[1] + 7 * t));
    const scale = (p: V, k: number): V => [p[0] * k, p[1] * k, p[2] * k];

    // Core glow
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * (0.9 + 0.3 * voice));
    glow.addColorStop(0, '#fff'); glow.addColorStop(0.12, color); glow.addColorStop(1, 'transparent');
    ctx.globalAlpha = 0.55 + 0.25 * voice;
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // Shell, with a scan band while thinking
    shell.forEach((p, i) => {
      const scan = think * Math.exp(-((p[1] - Math.sin(t * 2)) ** 2) / 0.03);
      dot(scale(p, wave(p)), 0.3 + 0.2 * Math.sin(2 * t + i) + scan, 1.6, i % 3 ? '#3885ff' : '#4ddbff');
    });
    // Globe lines
    [0, 1, 2, 3, 4, 5].forEach((i) => {
      const m = (i * Math.PI) / 6;
      line(circle(1, (a) => [Math.sin(a) * Math.cos(m), Math.cos(a), Math.sin(a) * Math.sin(m)]), 0.16);
    });
    // Data cubes, and lightning while thinking
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05 + t * 0.12, c: V = [2.3 * Math.cos(a), Math.sin(i * 2.1 + t * 0.3) * 1.5, 2.3 * Math.sin(a)];
      const k = (x: number, y: number): V => [c[0] + 0.1 * Math.cos(x * Math.PI / 2 + t), c[1] + y * 0.1, c[2] + 0.1 * Math.sin(x * Math.PI / 2 + t)];
      [-1, 1].forEach((y) => line([0, 1, 2, 3, 4].map((x) => k(x, y)), 0.5));
      [0, 1, 2, 3].forEach((x) => line([k(x, -1), k(x, 1)], 0.5));
    }
    if (think > 0.1) for (let b = 0; b < 3; b++) {
      const from = nodes[Math.floor(Math.random() * 120)], to = nodes[Math.floor(Math.random() * 120)];
      line(Array.from({ length: 8 }, (_, i) => from.map((v, j) => v + (to[j] - v) * (i / 7) + (Math.random() - 0.5) * 0.15) as V), think * 0.8);
    }
    // Mesh and data packets
    edges.forEach(([a, b], i) => {
      const p = nodes[a], q = nodes[b], u = (t * (0.6 + think) + i * 0.37) % 1;
      line([p, q], 0.3);
      dot([p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u, p[2] + (q[2] - p[2]) * u], 0.4 + think + speak, 2.6, '#fff');
    });
    // Orbital rings with bright comet heads
    [[1.62, 0.35, 0.5], [1.98, -0.6, -0.38], [2.36, 1.05, 0.27]].forEach(([r, tilt, sp], i) => {
      for (let j = 0; j < 140; j++) {
        const a = (j / 140) * TAU * Math.sign(sp) + spin * sp + i * 1.7;
        dot([r * Math.cos(a), r * Math.sin(a) * Math.sin(tilt), r * Math.sin(a) * Math.cos(tilt)], 0.12 + 0.9 * (j / 140) ** 3, 2);
      }
    });
    // Voice spikes
    spikes.forEach((p, i) => {
      const len = 0.04 + voice * 0.7 * Math.abs(Math.sin(t * 6 + i)) + think * 0.1;
      line([scale(p, 1.03), scale(p, 1.03 + len)], 0.15 + 0.6 * voice);
    });
    // Audio ring, always facing you
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * TAU, len = 0.05 + voice * 0.4 * Math.abs(Math.sin(a * 3 + t * 9));
      line([[1.62 * Math.cos(a), 1.62 * Math.sin(a), 0], [(1.62 + len) * Math.cos(a), (1.62 + len) * Math.sin(a), 0]], 0.3, false);
    }
    // The constellation Orion; his belt lights up in turn while thinking
    const star = (i: number): V => [STARS[i][0] * 2.3, STARS[i][1] * 2.1, -1];
    LINES.forEach(([a, b]) => line([star(a), star(b)], 0.18, false));
    STARS.forEach((s, i) => {
      const chase = i >= 3 && i <= 5 ? think * Math.max(0, Math.sin(t * 5 - i * 1.2)) : 0;
      dot(star(i), s[2] + chase, 3 + chase * 4, '#fff', false);
    });
    // Dust, and the projector base with ripples
    dust.forEach(([r, a, y]) => dot([r * Math.cos(a + t * 0.15), y * r * 0.5, r * Math.sin(a + t * 0.15)], 0.3));
    ctx.setLineDash([12, 7]);
    ctx.lineDashOffset = spin * 30;
    [1, 1.55, 2.1].forEach((r) => line(circle(r, (a) => [Math.cos(a), -2.35 / r, Math.sin(a)]), 0.5 / r, false));
    ctx.setLineDash([]);
    const ripple = (t * 0.5) % 1;
    line(circle(0.5 + 2.3 * ripple, (a) => [Math.cos(a), -2.35 / (0.5 + 2.3 * ripple), Math.sin(a)]), 0.6 * (1 - ripple), false);

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    frame = requestAnimationFrame(draw);
  };
  frame = requestAnimationFrame(draw);
  return () => cancelAnimationFrame(frame);
}
