import { useEffect, useRef, useState } from 'react';
import { useAppStore } from '../../lib/store';
import { useTtsStore } from '../../lib/tts';
import { drawHologram, type Mode } from './hologram';

const THEMES = {
  arc: '#5aa8ff', ember: '#ff9a4d', aurora: '#4de3a3',
  nebula: '#b58cff', crimson: '#ff5a6e', ghost: '#c9d6ea',
};
type Theme = keyof typeof THEMES;

function savedTheme(): Theme {
  const t = localStorage.getItem('orion-theme') as Theme;
  return t in THEMES ? t : 'arc';
}

/** The hologram and his words, as one piece. */
export function OrionStage() {
  const stream = useAppStore((s) => s.streamState);
  const messages = useAppStore((s) => s.messages);
  const tts = useTtsStore((s) => s.state);
  const [theme, setTheme] = useState<Theme>(savedTheme);
  const canvas = useRef<HTMLCanvasElement>(null);

  const mode: Mode =
    tts === 'speaking' ? 'speaking'
    : stream.isStreaming && !stream.content ? 'thinking'
    : stream.isStreaming ? 'speaking'
    : 'standing by';
  const live = useRef({ mode, color: THEMES[theme] });
  live.current = { mode, color: THEMES[theme] };

  useEffect(() => {
    localStorage.setItem('orion-theme', theme);
    const root = document.documentElement.style;
    root.setProperty('--color-accent', THEMES[theme]);
    root.setProperty('--color-accent-glow', `${THEMES[theme]}73`);
    root.setProperty('--color-accent-subtle', `${THEMES[theme]}1f`);
  }, [theme]);

  useEffect(() => (canvas.current ? drawHologram(canvas.current, () => live.current) : undefined), []);

  const last = messages[messages.length - 1];
  const reply = stream.isStreaming ? stream.content : last?.role === 'assistant' ? last.content : '';
  const words = reply.replace(/<think>[\s\S]*?(<\/think>|$)/g, '').replace(/[*#`_]/g, '').trim();
  const caption = words.length > 220 ? `…${words.slice(-220)}` : words;
  const color = THEMES[theme];

  return (
    <section className="orion-stage" aria-label={`Orion is ${mode}`}>
      <canvas ref={canvas} />
      <div className="orion-top">
        <span>Orion, {mode}</span>
        <div>
          {(Object.keys(THEMES) as Theme[]).map((t) => (
            <button key={t} type="button" title={t} aria-label={`${t} colour`} aria-pressed={t === theme}
              onClick={() => setTheme(t)} style={{ background: THEMES[t], outline: t === theme ? '2px solid #fff' : 'none' }} />
          ))}
        </div>
      </div>
      {caption && <p className="orion-caption" style={{ borderColor: color, textShadow: `0 0 12px ${color}` }}>{caption}</p>}
    </section>
  );
}
