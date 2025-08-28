import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from 'antd';

type Props = {
  onCancel: () => void;
  onStop: (blob: Blob) => void;
};

export default function VoiceNoteRecorder({ onCancel, onStop }: Props) {
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const [isPaused, setIsPaused] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [sending, setSending] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const timerRef = useRef<number | null>(null);
  const [audioLevels, setAudioLevels] = useState<number[]>([]);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animationRef = useRef<number | null>(null);

  useEffect(() => {
    let stream: MediaStream;
    let audioContext: AudioContext;
    
    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        
        // Set up audio context for visualization
        audioContext = new AudioContext();
        const source = audioContext.createMediaStreamSource(stream);
        const analyser = audioContext.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        analyserRef.current = analyser;
        
        // Start MediaRecorder
        const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : 'audio/webm';
        const mr = new MediaRecorder(stream, { mimeType: mime });
        mediaRecorderRef.current = mr;
        chunksRef.current = [];
        setElapsedMs(0);
        setIsRecording(true);
        timerRef.current = window.setInterval(() => setElapsedMs(v => v + 100), 100);

        mr.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunksRef.current.push(e.data); };
        mr.onstop = () => {
          stream.getTracks().forEach(t => t.stop());
          audioContext?.close();
        };
        mr.start();
        
        // Start visualization animation
        startVisualization();
      } catch (err) {
        console.error('Failed to start recording:', err);
        onCancel();
      }
    }
    
    start();
    
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
      try { mediaRecorderRef.current?.stop(); } catch {}
      mediaRecorderRef.current = null;
      setIsRecording(false);
    };
  }, [onCancel]);

  const startVisualization = () => {
    const animate = () => {
      if (!analyserRef.current) return;
      
      const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount);
      analyserRef.current.getByteFrequencyData(dataArray);
      
      // Convert to levels for visualization (take every 2nd value for more bars)
      const levels = [];
      for (let i = 0; i < dataArray.length; i += 2) {
        levels.push(dataArray[i] / 255);
      }
      
      setAudioLevels(levels.slice(0, 64)); // Show 64 bars like the visualizer
      animationRef.current = requestAnimationFrame(animate);
    };
    animate();
  };

  const time = useMemo(() => formatTime(Math.floor(elapsedMs / 1000)), [elapsedMs]);

  async function handleStopAndSend() {
    if (sending) return;
    setSending(true);
    const mr = mediaRecorderRef.current;
    if (!mr) { setSending(false); return; }
    
    await new Promise<void>((resolve) => {
      mr.onstop = () => resolve();
      try { mr.stop(); } catch { resolve(); }
    });
    
    if (timerRef.current) window.clearInterval(timerRef.current);
    if (animationRef.current) cancelAnimationFrame(animationRef.current);
    setIsRecording(false);
    
    const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
    chunksRef.current = [];
    setSending(false);
    
    if (blob.size > 0) {
      onStop(blob);
    }
  }

  return (
    <div className="flex flex-col gap-2 p-2 rounded border border-muted/30 bg-black/10">
      <div className="h-12 flex items-center justify-center px-2 gap-[2px]">
        {audioLevels.length > 0 ? (
          audioLevels.map((level, i) => (
            <div
              key={i}
              className="transition-all duration-75"
              style={{
                width: '3px',
                height: `${Math.max(4, level * 40)}px`,
                backgroundColor: level > 0.1 ? '#7c4dff' : '#a78bfa',
                borderRadius: '1px'
              }}
            />
          ))
        ) : (
          <div className="flex-1 border-t border-dotted border-primary"></div>
        )}
      </div>
      <div className="flex items-center gap-2 text-xs">
        <span className="tabular-nums">{time}</span>
        <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
        <div className="flex-1" />
        <Button onClick={() => {
          const mr = mediaRecorderRef.current;
          if (!mr) return;
          if (isPaused) { 
            try { mr.resume(); setIsPaused(false); } catch {} 
          } else { 
            try { mr.pause(); setIsPaused(true); } catch {} 
          }
        }}>
          {isPaused ? 'Resume' : 'Pause'}
        </Button>
        <Button danger onClick={onCancel}>Cancel</Button>
        <Button type="primary" disabled={!isRecording || sending} onClick={handleStopAndSend}>
          Stop & Send
        </Button>
      </div>
    </div>
  );
}

function formatTime(seconds: number) {
  const s = Math.max(0, Math.floor(seconds || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2,'0')}:${String(r).padStart(2,'0')}`;
}


