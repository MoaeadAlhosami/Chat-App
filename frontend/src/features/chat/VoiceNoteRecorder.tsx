import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from 'antd';
import { FiTrash, FiSend, FiPause, FiPlay } from 'react-icons/fi';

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
    <div className="flex flex-col gap-4 p-4 rounded-lg bg-gradient-to-br from-purple-50 to-indigo-50 dark:from-purple-900/20 dark:to-indigo-900/20 border border-purple-200 dark:border-purple-700">
      {/* Waveform Visualization */}
      <div className="h-16 flex items-center justify-center px-4 bg-white/50 dark:bg-black/20 rounded-lg">
        {audioLevels.length > 0 ? (
          <div className="flex items-center gap-[2px] h-full">
            {audioLevels.slice(0, 48).map((level, i) => (
              <div
                key={i}
                className="transition-all duration-75 bg-gradient-to-t from-purple-500 to-purple-300"
                style={{
                  width: '3px',
                  height: `${Math.max(6, level * 50)}px`,
                  borderRadius: '2px',
                  opacity: level > 0.1 ? 1 : 0.4
                }}
              />
            ))}
          </div>
        ) : (
          <div className="flex-1 h-px bg-gradient-to-r from-transparent via-purple-400 to-transparent opacity-50"></div>
        )}
      </div>

      {/* Controls */}
      <div className="flex items-center justify-between">
        {/* Time and Recording Indicator */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 bg-red-500 rounded-full animate-pulse shadow-lg"></div>
            <span className="font-mono text-lg font-semibold text-gray-700 dark:text-gray-300">
              {time}
            </span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2">
          {/* Pause/Resume */}
          <Button
            shape="circle"
            size="large"
            className="w-12 h-12 flex items-center justify-center bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 border-0"
            onClick={() => {
              const mr = mediaRecorderRef.current;
              if (!mr) return;
              if (isPaused) { 
                try { mr.resume(); setIsPaused(false); } catch {} 
              } else { 
                try { mr.pause(); setIsPaused(true); } catch {} 
              }
            }}
            icon={isPaused ? <FiPlay className="w-5 h-5" /> : <FiPause className="w-5 h-5" />}
          />

          {/* Cancel */}
          <Button
            shape="circle"
            size="large"
            danger
            className="w-12 h-12 flex items-center justify-center"
            onClick={onCancel}
            icon={<FiTrash className="w-5 h-5" />}
          />

          {/* Send */}
          <Button
            type="primary"
            shape="circle"
            size="large"
            loading={sending}
            disabled={!isRecording}
            className="w-12 h-12 flex items-center justify-center bg-gradient-to-r from-purple-500 to-indigo-500 hover:from-purple-600 hover:to-indigo-600 border-0"
            onClick={handleStopAndSend}
            icon={!sending && <FiSend className="w-5 h-5" />}
          />
        </div>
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


