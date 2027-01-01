import { useEffect, useRef, useState } from 'react';
import { useAppStore } from '../../lib/store';
import { useTtsStore } from '../../lib/tts';
import { drawHologram, type Mode } from './hologram';

/** The hologram and his words, as one piece. */
export function OrionStage() {
  const stream = useAppStore((s) => s.streamState);
  const messages = useAppStore((s) => s.messages);
  const tts = useTtsStore((s) => s.state);
  const canvas = useRef<HTMLCanvasElement>(null);

  const mode: Mode =
    tts === 'speaking' ? 'speaking'
    : stream.isStreaming && !stream.content ? 'thinking'
    : stream.isStreaming ? 'speaking'
    : 'standing by';
  const live = useRef({ mode });
  live.current = { mode };
  useEffect(() => (canvas.current ? drawHologram(canvas.current, () => live.current) : undefined), []);

  const last = messages[messages.length - 1];
  const reply = stream.isStreaming ? stream.content : last?.role === 'assistant' ? last.content : '';
  const words = reply.replace(/<think>[\s\S]*?(<\/think>|$)/g, '').replace(/[*#`_]/g, '').trim();
  const caption = words.length > 220 ? `…${words.slice(-220)}` : words;

  return (
    <section className="orion-stage" aria-label={`Orion is ${mode}`}>
      <canvas ref={canvas} />
      <div className="orion-top">
        <span>Orion, {mode}</span>
      </div>
      {caption && <p className="orion-caption">{caption}</p>}
    </section>
  );
}
