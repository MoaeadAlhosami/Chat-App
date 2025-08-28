import { useEffect, useRef, useState } from 'react';

export type RecordingState = 'idle' | 'recording' | 'stopped' | 'error';

// Deprecated: replaced by VoiceNoteRecorder based on react-voice-visualizer
export function useRecorder() {
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const [state, setState] = useState<RecordingState>('idle');
  const [elapsedMs, setElapsedMs] = useState(0);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      try { mediaRecorderRef.current?.stop(); } catch {}
    };
  }, []);

  async function start() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream, { mimeType: 'audio/webm' });
      mediaRecorderRef.current = mr;
      chunksRef.current = [];
      setElapsedMs(0);
      setState('recording');
      timerRef.current = window.setInterval(() => setElapsedMs(v => v + 100), 100);

      mr.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };
      mr.start();
    } catch (e) {
      setState('error');
    }
  }

  function cancel() {
    try { mediaRecorderRef.current?.stop(); } catch {}
    mediaRecorderRef.current?.stream.getTracks().forEach(t => t.stop());
    chunksRef.current = [];
    setState('idle');
    if (timerRef.current) window.clearInterval(timerRef.current);
    setElapsedMs(0);
  }

  async function stop(): Promise<Blob | null> {
    return new Promise((resolve) => {
      const mr = mediaRecorderRef.current;
      if (!mr) return resolve(null);
      mr.onstop = () => {
        mr.stream.getTracks().forEach(t => t.stop());
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        chunksRef.current = [];
        setState('stopped');
        if (timerRef.current) window.clearInterval(timerRef.current);
        resolve(blob);
      };
      try { mr.stop(); } catch { resolve(null); }
    });
  }

  function formatElapsed() {
    const totalMs = elapsedMs;
    const mm = String(Math.floor(totalMs / 60000)).padStart(2, '0');
    const ss = String(Math.floor((totalMs % 60000) / 1000)).padStart(2, '0');
    const cs = String(Math.floor((totalMs % 1000) / 10)).padStart(2, '0');
    return `${mm}:${ss},${cs}`;
  }

  return { state, elapsedMs, start, stop, cancel, formatElapsed };
}


