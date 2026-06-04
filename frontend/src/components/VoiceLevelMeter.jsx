import { useEffect, useRef, useState } from 'react';

export default function VoiceLevelMeter({ stream, label }) {
  const [level, setLevel] = useState(0);
  const analyzerRef = useRef(null);

  useEffect(() => {
    if (!stream) return;
    const audioCtx = new AudioContext();
    const analyser = audioCtx.createAnalyser();
    const source = audioCtx.createMediaStreamSource(stream);
    source.connect(analyser);
    analyser.fftSize = 256;
    const buffer = new Uint8Array(analyser.frequencyBinCount);
    analyzerRef.current = analyser;
    let frameId = 0;

    const update = () => {
      analyser.getByteFrequencyData(buffer);
      const average = buffer.reduce((sum, value) => sum + value, 0) / buffer.length;
      setLevel(Math.min(1, average / 128));
      frameId = requestAnimationFrame(update);
    };
    update();

    return () => {
      cancelAnimationFrame(frameId);
      analyser.disconnect();
      audioCtx.close();
    };
  }, [stream]);

  const barCount = 8;
  const activeBars = Math.round(level * barCount);

  return (
    <div>
      <div className="flex items-center justify-between text-sm text-slate-300">
        <span>{label}</span>
        <span className="text-cyan-300">{Math.round(level * 100)}%</span>
      </div>
      <div className="mt-3 flex gap-1">
        {Array.from({ length: barCount }).map((_, index) => (
          <div key={index} className={`h-3 w-full rounded-full ${index < activeBars ? 'bg-emerald-400' : 'bg-slate-700'}`} />
        ))}
      </div>
    </div>
  );
}
