import { useEffect, useRef } from 'react';
import { VoiceVisualizer, useVoiceVisualizer } from 'react-voice-visualizer';

type Props = { src: string };

export default function AudioPlayer({ src }: Props) {
  const controls = useVoiceVisualizer();
  const { setPreloadedAudioBlob, error, togglePauseResume, isPausedRecordedAudio, currentAudioTime, duration } = controls as any;
  const fetchedRef = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (fetchedRef.current === src) return;
      try {
        const res = await fetch(src);
        const blob = await res.blob();
        if (!cancelled) setPreloadedAudioBlob?.(blob);
        fetchedRef.current = src;
      } catch {}
    }
    load();
    return () => { cancelled = true; };
  }, [src, setPreloadedAudioBlob]);

  useEffect(() => {
    if (!error) return;
    // eslint-disable-next-line no-console
    console.error('Audio visualizer error', error);
  }, [error]);

  // Ensure only one audio plays at a time across instances
  useEffect(() => {
    const handler = () => {
      // Pause this player if another requested to play
      if (isPausedRecordedAudio === false) {
        togglePauseResume?.();
      }
    };
    window.addEventListener('global-audio-play', handler as EventListener);
    return () => window.removeEventListener('global-audio-play', handler as EventListener);
  }, [togglePauseResume, isPausedRecordedAudio]);

  const onToggle = () => {
    // If currently paused (or undefined initial), we are about to play → pause others first
    if (isPausedRecordedAudio !== false) {
      window.dispatchEvent(new Event('global-audio-play'));
    }
    togglePauseResume?.();
  };

  return (
    <div className="w-[260px]">
      <VoiceVisualizer
        controls={controls as any}
        isDefaultUIShown={false}
        isControlPanelShown={false}
        isAudioProcessingTextShown={false}
        isProgressIndicatorShown
        isProgressIndicatorTimeShown
        backgroundColor="transparent"
        mainBarColor="#7c4dff"
        secondaryBarColor="#a78bfa"
        height={48}
      />
      <div className="mt-1 flex items-center justify-between text-xs">
        <button className="px-2 py-0.5 rounded bg-primary/80 text-white" onClick={onToggle}>
          {isPausedRecordedAudio ? 'Play' : 'Pause'}
        </button>
        <span>{formatTime(currentAudioTime)} / {formatTime(duration)}</span>
      </div>
    </div>
  );
}

function formatTime(sec?: number) {
  const s = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2,'0')}:${String(r).padStart(2,'0')}`;
}


