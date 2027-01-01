import { useEffect, useRef, useState } from 'react';
import { drawHologram, type Mode } from '../components/Chat/hologram';
import { transcribeAudio } from '../lib/api';
import { streamChat } from '../lib/sse';
import { useAppStore } from '../lib/store';
import { useTtsStore } from '../lib/tts';
import { toSpeakableText } from '../lib/message-text';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function TalkPage() {
  const [mode, setMode] = useState<Mode>('standing by');
  const [heard, setHeard] = useState('');
  const [reply, setReply] = useState('');
  const [problem, setProblem] = useState('');
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef({ mode, level: 0 });
  live.current.mode = mode;
  const session = useRef<AbortController | null>(null);

  const stop = () => {
    session.current?.abort();
    session.current = null;
    useTtsStore.getState().stop();
    window.speechSynthesis?.cancel();
    live.current.level = 0;
    setMode('standing by');
  };

  // Record until the speaker pauses. Returns null if nothing was said.
  const listen = async (stream: MediaStream, signal: AbortSignal) => {
    const audio = new AudioContext();
    const meter = audio.createAnalyser();
    audio.createMediaStreamSource(stream).connect(meter);
    const data = new Float32Array(meter.fftSize);
    const recorder = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => chunks.push(e.data);
    recorder.start();
    const began = Date.now();
    let loud = 0;
    while (!signal.aborted) {
      await wait(60);
      meter.getFloatTimeDomainData(data);
      const level = Math.sqrt(data.reduce((s, v) => s + v * v, 0) / data.length);
      live.current.level = Math.min(1, level * 8);
      const now = Date.now();
      if (level > 0.025) loud = now;
      if ((loud && now - loud > 1300) || now - began > (loud ? 45000 : 20000)) break;
    }
    live.current.level = 0;
    await new Promise((done) => { recorder.onstop = done; recorder.stop(); });
    await audio.close();
    return loud && !signal.aborted ? new Blob(chunks, { type: recorder.mimeType }) : null;
  };

  const say = async (id: string, text: string, signal: AbortSignal) => {
    const tts = useTtsStore.getState();
    await tts.ensureHealth();
    if (useTtsStore.getState().available) {
      await tts.speak(id, text);
      while (!signal.aborted && useTtsStore.getState().state !== 'idle') await wait(150);
      if (useTtsStore.getState().errorId !== id) return;
    }
    // Backup: a British voice built into the computer.
    setProblem('Orion’s own voice isn’t available, so this is your computer’s. Run start.py to install it.');
    const u = new SpeechSynthesisUtterance(toSpeakableText(text));
    u.lang = 'en-GB';
    u.voice = speechSynthesis.getVoices().find((v) => v.lang === 'en-GB') ?? null;
    speechSynthesis.speak(u);
    await wait(200);
    while (!signal.aborted && speechSynthesis.speaking) await wait(150);
  };

  const start = async () => {
    const app = useAppStore.getState();
    const model = app.selectedModel || app.models[0]?.id;
    if (!model) return setProblem('No model yet. Start Ollama, then pick a model in the sidebar.');
    const abort = new AbortController();
    session.current = abort;
    setProblem('');
    let mic: MediaStream | null = null;
    try {
      mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const chat = app.createConversation(model);
      const history: { role: string; content: string }[] = [];
      while (!abort.signal.aborted) {
        setMode('listening');
        const clip = await listen(mic, abort.signal);
        if (!clip) break;
        setMode('thinking');
        const question = (await transcribeAudio(clip)).text.trim();
        if (!question) continue;
        setHeard(question);
        setReply('');
        history.push({ role: 'user', content: question });
        app.addMessage(chat, { id: crypto.randomUUID(), role: 'user', content: question, timestamp: Date.now() });
        let text = '';
        for await (const event of streamChat({ model, stream: true, messages: history.slice(-10) }, abort.signal)) {
          try { text += JSON.parse(event.data).choices?.[0]?.delta?.content ?? ''; } catch { continue; }
          setReply(text.replace(/<think>[\s\S]*?(<\/think>|$)/g, ''));
        }
        text = text.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
        if (!text) throw new Error('the model sent no answer');
        const id = crypto.randomUUID();
        history.push({ role: 'assistant', content: text });
        app.addMessage(chat, { id, role: 'assistant', content: text, timestamp: Date.now() });
        setMode('speaking');
        await say(id, text, abort.signal);
      }
    } catch (err) {
      if (!abort.signal.aborted) setProblem(`Something went wrong: ${(err as Error).message}. Check the server is running and the microphone is allowed.`);
    } finally {
      mic?.getTracks().forEach((t) => t.stop());
      if (session.current === abort) stop();
    }
  };

  useEffect(() => (canvas.current ? drawHologram(canvas.current, () => live.current) : undefined), []);
  useEffect(() => () => stop(), []);
  const on = mode !== 'standing by';

  return (
    <div className="orion-talk">
      <div className="orion-stage"><canvas ref={canvas} /></div>
      <p role="status" className="orion-status">Orion, {mode}</p>
      {heard && <p className="orion-heard">You: {heard}</p>}
      {reply && <p className="orion-reply">{reply}</p>}
      {problem && <p role="alert">{problem}</p>}
      <button type="button" className="orion-mic" data-on={on} onClick={on ? stop : start}>
        {on ? 'Stop' : 'Start talking'}
      </button>
    </div>
  );
}
