import { useEffect, useMemo, useRef, useState } from 'react';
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
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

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
        streamRef.current = stream;
        audioCtxRef.current = audioContext;
        
        // Start MediaRecorder
        const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : 'audio/webm';
        const mr = new MediaRecorder(stream, { mimeType: mime });
        mediaRecorderRef.current = mr;
        chunksRef.current = [];
        setElapsedMs(0);
        setIsRecording(true);
        
        mr.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunksRef.current.push(e.data); };
        // Do not override onstop later; we'll always stop tracks explicitly
        mr.onstop = () => {
          try { stream.getTracks().forEach(t => t.stop()); } catch {}
          try { audioContext?.close(); } catch {}
        };
        mr.start();
        
        // Start timer and visualization
        startTimer();
        startVisualization();
      } catch (err) {
        console.error('Failed to start recording:', err);
        onCancel();
      }
    }
    
    start();
    
    return () => {
      stopTimer();
      stopVisualization();
      try { mediaRecorderRef.current?.stop(); } catch {}
      try { streamRef.current?.getTracks().forEach(t => t.stop()); } catch {}
      try { audioCtxRef.current?.close(); } catch {}
      mediaRecorderRef.current = null;
      streamRef.current = null;
      audioCtxRef.current = null;
      setIsRecording(false);
    };
  }, [onCancel]);

  // Timer control functions
  const startTimer = () => {
    if (timerRef.current) return; // Already running
    timerRef.current = window.setInterval(() => {
      setElapsedMs(prev => prev + 100);
    }, 100);
  };

  const stopTimer = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  // Visualization control functions
  const startVisualization = () => {
    if (animationRef.current) return; // Already running
    const animate = () => {
      if (!analyserRef.current) {
        animationRef.current = null;
        return;
      }
      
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

  const stopVisualization = () => {
    if (animationRef.current) {
      cancelAnimationFrame(animationRef.current);
      animationRef.current = null;
    }
    // Set static levels when paused
    setAudioLevels(new Array(64).fill(0.1));
  };

  const resumeVisualization = () => {
    // Force restart visualization after pause
    if (animationRef.current) {
      cancelAnimationFrame(animationRef.current);
      animationRef.current = null;
    }
    
    // Ensure AudioContext is running
    if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(console.error);
    }
    
    // Small delay to ensure MediaRecorder has resumed
    setTimeout(() => {
      startVisualization();
    }, 50);
  };

  const time = useMemo(() => formatTime(Math.floor(elapsedMs / 1000)), [elapsedMs]);

  async function handleStopAndSend() {
    if (sending) return;
    setSending(true);
    const mr = mediaRecorderRef.current;
    if (!mr) { setSending(false); return; }
    
    // Stop timer and visualization first
    stopTimer();
    stopVisualization();
    
    // Wait until recorder fully stops without overwriting previous onstop
    await new Promise<void>((resolve) => {
      const onStopped = () => { mr.removeEventListener('stop', onStopped as any); resolve(); };
      mr.addEventListener('stop', onStopped as any);
      try { mr.stop(); } catch { resolve(); }
    });

    try { streamRef.current?.getTracks().forEach(t => t.stop()); } catch {}
    try { audioCtxRef.current?.close(); } catch {}
    setIsRecording(false);
    setIsPaused(false);

    const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
    chunksRef.current = [];
    setSending(false);
    
    if (blob.size > 0) {
      onStop(blob);
    }
  }

  return (
    <div className="flex flex-col gap-3 p-3 rounded-xl bg-gradient-to-br from-purple-50 to-indigo-50 dark:from-purple-900/20 dark:to-indigo-900/20 border border-purple-200 dark:border-purple-700 shadow-sm">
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
            <div className="w-3 h-3 bg-purple-500 rounded-full animate-pulse shadow-lg"></div>
            <span className="font-mono text-sm font-semibold text-purple-700 dark:text-purple-300">
              {time}
            </span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2">
          {/* Pause/Resume */}
          <button
            className="w-10 h-10 rounded-full bg-purple-100 hover:bg-purple-200 dark:bg-purple-800 dark:hover:bg-purple-700 flex items-center justify-center transition-colors"
            onClick={() => {
              const mr = mediaRecorderRef.current;
              if (!mr) return;
              
              if (isPaused) {
                // Resume recording
                setIsPaused(false);
                try { mr.resume(); } catch {}
                startTimer();
                resumeVisualization();
              } else {
                // Pause recording
                setIsPaused(true);
                try { mr.pause(); } catch {}
                stopTimer();
                stopVisualization();
              }
            }}
          >
            {isPaused ? <FiPlay className="w-4 h-4 text-purple-600 dark:text-purple-300" /> : <FiPause className="w-4 h-4 text-purple-600 dark:text-purple-300" />}
          </button>

          {/* Cancel */}
          <button
            className="w-10 h-10 rounded-full bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 flex items-center justify-center transition-colors"
            onClick={onCancel}
          >
            <FiTrash className="w-4 h-4 text-gray-600 dark:text-gray-300" />
          </button>

          {/* Send */}
          <button
            disabled={!isRecording || sending}
            className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
              !isRecording || sending
                ? 'bg-gray-200 text-gray-400 cursor-not-allowed'
                : 'bg-gradient-to-r from-purple-500 to-purple-600 hover:from-purple-600 hover:to-purple-700 text-white'
            }`}
            onClick={handleStopAndSend}
          >
            {sending ? (
              <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
            ) : (
              <FiSend className="w-4 h-4" />
            )}
          </button>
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


