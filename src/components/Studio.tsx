import React, { useRef, useEffect, useState } from 'react';
import * as Tone from 'tone';
import WaveSurfer from 'wavesurfer.js';
import { 
  Play, Pause, Square, Mic, Save, RotateCcw, 
  Volume2, Music, Settings, Sliders, ChevronLeft 
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface StudioProps {
  audioUrl: string;
  onExit: () => void;
  onSave: (finalBlob: Blob) => void;
}

export function Studio({ audioUrl, onExit, onSave }: StudioProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const waveformRef = useRef<HTMLDivElement>(null);
  const wavesurfer = useRef<WaveSurfer | null>(null);
  
  // Recording states
  const [isRecording, setIsRecording] = useState(false);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const mediaRecorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);

  // Playback states
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  // Mixer values
  const [masterVolume, setMasterVolume] = useState(0); // dB
  const [vocalVolume, setVocalVolume] = useState(0); // dB
  const [eqHigh, setEqHigh] = useState(0);
  const [eqMid, setEqMid] = useState(0);
  const [eqLow, setEqLow] = useState(0);

  // Audio Nodes (Tone.js)
  const masterPlayer = useRef<Tone.Player | null>(null);
  const vocalPlayer = useRef<Tone.Player | null>(null);
  const masterVolumeNode = useRef<Tone.Volume | null>(null);
  const vocalVolumeNode = useRef<Tone.Volume | null>(null);
  const eq = useRef<Tone.EQ3 | null>(null);
  const compressor = useRef<Tone.Compressor | null>(null);

  useEffect(() => {
    // Initialize Tone.js nodes
    masterVolumeNode.current = new Tone.Volume(0).toDestination();
    vocalVolumeNode.current = new Tone.Volume(0).toDestination();
    eq.current = new Tone.EQ3(0, 0, 0).toDestination();
    compressor.current = new Tone.Compressor(-30, 3).toDestination();

    // Link nodes: Player -> Volume -> EQ -> Compressor -> Destination
    masterPlayer.current = new Tone.Player(audioUrl).connect(masterVolumeNode.current);
    masterVolumeNode.current.connect(eq.current);
    eq.current.connect(compressor.current);

    // Initialize WaveSurfer
    if (waveformRef.current) {
      wavesurfer.current = WaveSurfer.create({
        container: waveformRef.current,
        waveColor: 'rgba(99, 102, 241, 0.4)',
        progressColor: '#6366f1',
        cursorColor: '#fff',
        barWidth: 2,
        barRadius: 3,
        height: 100,
        normalize: true,
      });

      wavesurfer.current.load(audioUrl);
      
      wavesurfer.current.on('ready', () => {
        setDuration(wavesurfer.current?.getDuration() || 0);
      });

      wavesurfer.current.on('audioprocess', () => {
        setCurrentTime(wavesurfer.current?.getCurrentTime() || 0);
      });

      wavesurfer.current.on('interaction', () => {
        const time = wavesurfer.current?.getCurrentTime() || 0;
        masterPlayer.current?.seek(time);
        vocalPlayer.current?.seek(time);
      });
    }

    return () => {
      wavesurfer.current?.destroy();
      masterPlayer.current?.dispose();
      vocalPlayer.current?.dispose();
      masterVolumeNode.current?.dispose();
      vocalVolumeNode.current?.dispose();
      eq.current?.dispose();
      compressor.current?.dispose();
    };
  }, [audioUrl]);

  // Sync mixer values with Tone.js nodes
  useEffect(() => {
    if (masterVolumeNode.current) masterVolumeNode.current.volume.value = masterVolume;
    if (vocalVolumeNode.current) vocalVolumeNode.current.volume.value = vocalVolume;
    if (eq.current) {
      eq.current.high.value = eqHigh;
      eq.current.mid.value = eqMid;
      eq.current.low.value = eqLow;
    }
  }, [masterVolume, vocalVolume, eqHigh, eqMid, eqLow]);

  const togglePlay = async () => {
    if (Tone.getContext().state !== 'running') {
      await Tone.start();
    }

    if (isPlaying) {
      Tone.Transport.stop();
      masterPlayer.current?.stop();
      vocalPlayer.current?.stop();
      wavesurfer.current?.pause();
    } else {
      const time = wavesurfer.current?.getCurrentTime() || 0;
      Tone.Transport.seconds = time;
      
      masterPlayer.current?.start(undefined, time);
      if (recordedUrl && vocalPlayer.current) {
        vocalPlayer.current.start(undefined, time);
      }
      
      Tone.Transport.start();
      wavesurfer.current?.play();
    }
    setIsPlaying(!isPlaying);
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaRecorder.current = new MediaRecorder(stream);
      chunks.current = [];

      mediaRecorder.current.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.current.push(e.data);
      };

      mediaRecorder.current.onstop = () => {
        const blob = new Blob(chunks.current, { type: 'audio/webm' });
        const url = URL.createObjectURL(blob);
        setRecordedUrl(url);
        setRecordedBlob(blob);
        
        // Initialize vocal player with recorded audio
        if (vocalPlayer.current) vocalPlayer.current.dispose();
        vocalPlayer.current = new Tone.Player(url).connect(vocalVolumeNode.current);
      };

      // Sync start with master
      mediaRecorder.current.start();
      setIsRecording(true);
      
      if (!isPlaying) {
        togglePlay();
      }
    } catch (err) {
      console.error("Failed to start recording", err);
    }
  };

  const stopRecording = () => {
    if (mediaRecorder.current && isRecording) {
      mediaRecorder.current.stop();
      setIsRecording(false);
      // Stop playback too
      if (isPlaying) togglePlay();
    }
  };

  const handleSave = async () => {
    if (!masterPlayer.current?.buffer) return;

    const offlineCtx = new OfflineAudioContext(2, duration * 44100, 44100);
    
    // Create master source
    const masterSource = offlineCtx.createBufferSource();
    masterSource.buffer = masterPlayer.current.buffer.get() as AudioBuffer;
    
    // Apply master volume and EQ
    const mVol = offlineCtx.createGain();
    mVol.gain.value = Tone.dbToGain(masterVolume);
    
    masterSource.connect(mVol).connect(offlineCtx.destination);
    
    // Create vocal source if exists
    if (recordedBlob && vocalPlayer.current?.buffer) {
      const vocalSource = offlineCtx.createBufferSource();
      vocalSource.buffer = vocalPlayer.current.buffer.get() as AudioBuffer;
      
      const vVol = offlineCtx.createGain();
      vVol.gain.value = Tone.dbToGain(vocalVolume);
      
      vocalSource.connect(vVol).connect(offlineCtx.destination);
      vocalSource.start(0);
    }

    masterSource.start(0);
    const renderedBuffer = await offlineCtx.startRendering();
    
    // Convert buffer to wav blob
    const blob = await audioBufferToWavBlob(renderedBuffer);
    onSave(blob);
  };

  const audioBufferToWavBlob = async (buffer: AudioBuffer): Promise<Blob> => {
    const numOfChan = buffer.numberOfChannels;
    const length = buffer.length * numOfChan * 2 + 44;
    const bufferArr = new ArrayBuffer(length);
    const view = new DataView(bufferArr);
    const channels = [];
    let i, sample, offset = 0, pos = 0;

    // write WAVE header
    const setUint32 = (data: number) => { view.setUint32(pos, data, true); pos += 4; };
    const setUint16 = (data: number) => { view.setUint16(pos, data, true); pos += 2; };

    setUint32(0x46464952); // "RIFF"
    setUint32(length - 8); // file length - 8
    setUint32(0x45564157); // "WAVE"

    setUint32(0x20746d66); // "fmt " chunk
    setUint32(16); // length = 16
    setUint16(1); // PCM (uncompressed)
    setUint16(numOfChan);
    setUint32(buffer.sampleRate);
    setUint32(buffer.sampleRate * 2 * numOfChan); // avg. bytes/sec
    setUint16(numOfChan * 2); // block-align
    setUint16(16); // 16-bit (hardcoded)

    setUint32(0x61746164); // "data" - chunk
    setUint32(length - pos - 4); // chunk length

    // write interleaved data
    for (i = 0; i < buffer.numberOfChannels; i++) channels.push(buffer.getChannelData(i));

    while (pos < length) {
      for (i = 0; i < numOfChan; i++) {             // interleave channels
        sample = Math.max(-1, Math.min(1, channels[i][offset])); // clamp
        sample = (sample < 0 ? sample * 0x8000 : sample * 0x7FFF) | 0; // scale to 16nd-bit signed int
        view.setInt16(pos, sample, true);          // write 16-bit sample
        pos += 2;
      }
      offset++;                                     // next source sample
    }

    return new Blob([bufferArr], { type: "audio/wav" });
  };

  const formatTime = (time: number) => {
    const mins = Math.floor(time / 60);
    const secs = Math.floor(time % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="flex flex-col h-screen bg-zinc-950 text-white font-sans selection:bg-indigo-500/30">
      {/* Header */}
      <header className="flex items-center justify-between px-6 py-4 bg-zinc-900 border-b border-zinc-800">
        <div className="flex items-center gap-4">
          <button 
            onClick={onExit}
            className="p-2 hover:bg-zinc-800 rounded-lg transition-colors text-zinc-400 hover:text-white"
          >
            <ChevronLeft size={24} />
          </button>
          <div>
            <h1 className="text-xl font-bold tracking-tight">Audio Studio</h1>
            <p className="text-xs text-zinc-500">Mastering & Recording Suite</p>
          </div>
        </div>
        
        <div className="flex items-center gap-3">
          <button 
            onClick={handleSave}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 rounded-full text-sm font-bold transition-all shadow-lg shadow-indigo-500/20"
          >
            <Save size={16} />
            Export Mix
          </button>
        </div>
      </header>

      {/* Main Studio Area */}
      <main className="flex-1 overflow-hidden flex flex-col">
        {/* Timeline Section */}
        <div className="flex-1 bg-zinc-950 p-6 flex flex-col gap-6 overflow-y-auto">
          {/* Master Track */}
          <div className="bg-zinc-900/50 rounded-2xl border border-zinc-800/50 p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <Music size={20} className="text-indigo-400" />
                <h3 className="font-bold text-zinc-200">Main Track (AI Generated)</h3>
              </div>
              <span className="text-xs font-mono text-zinc-500">
                {formatTime(currentTime)} / {formatTime(duration)}
              </span>
            </div>
            <div ref={waveformRef} className="w-full" />
          </div>

          {/* Vocal/Recording Track */}
          <div className="bg-zinc-900/50 rounded-2xl border border-zinc-800/50 p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <Mic size={20} className="text-pink-400" />
                <h3 className="font-bold text-zinc-200">Vocals (Recorded)</h3>
              </div>
              {isRecording && (
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                  <span className="text-xs font-bold text-red-500 uppercase tracking-widest">Recording</span>
                </div>
              )}
            </div>
            {recordedUrl ? (
              <div className="h-20 flex items-center justify-center bg-zinc-950/50 rounded-xl border border-dashed border-zinc-800">
                <div className="flex items-center gap-4">
                  <div className="flex-1 h-1 bg-pink-500/20 rounded-full relative overflow-hidden w-64">
                    <motion.div 
                      className="absolute inset-0 bg-pink-500"
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: currentTime / duration }}
                      originX={0}
                    />
                  </div>
                  <button 
                    onClick={() => { setRecordedUrl(null); setRecordedBlob(null); }}
                    className="p-2 hover:bg-zinc-800 rounded-lg transition-colors text-zinc-500 hover:text-red-400"
                  >
                    <RotateCcw size={16} />
                  </button>
                </div>
              </div>
            ) : (
              <div className="h-24 flex items-center justify-center bg-zinc-950/20 rounded-xl border border-dashed border-zinc-800">
                <p className="text-sm text-zinc-600">No vocal track. Hit Record to start.</p>
              </div>
            )}
          </div>
        </div>

        {/* Console / Controls */}
        <div className="bg-zinc-900 border-t border-zinc-800 p-8 flex gap-12">
          {/* Transport */}
          <div className="flex flex-col gap-4 min-w-[200px]">
            <h4 className="text-[10px] font-bold text-zinc-500 uppercase tracking-[0.2em]">Transport</h4>
            <div className="flex items-center gap-4">
              <button 
                onClick={togglePlay}
                className="w-16 h-16 rounded-full bg-white text-black flex items-center justify-center hover:scale-105 transition-transform active:scale-95"
              >
                {isPlaying ? <Pause size={32} fill="black" /> : <Play size={32} fill="black" className="ml-1" />}
              </button>
              <button 
                onClick={isRecording ? stopRecording : startRecording}
                className={`w-16 h-16 rounded-full flex items-center justify-center transition-all ${isRecording ? 'bg-red-500 text-white animate-pulse' : 'bg-zinc-800 text-zinc-400 hover:text-red-400 border border-zinc-700'}`}
              >
                {isRecording ? <Square size={28} fill="white" /> : <Mic size={28} />}
              </button>
            </div>
          </div>

          {/* Mixer */}
          <div className="flex-1 flex gap-12">
            <div className="flex flex-col gap-4 flex-1">
              <h4 className="text-[10px] font-bold text-zinc-500 uppercase tracking-[0.2em]">Master Mixer</h4>
              <div className="flex gap-8">
                <div className="flex flex-col items-center gap-3">
                  <div className="h-32 w-2 bg-zinc-800 rounded-full relative">
                    <input 
                      type="range" 
                      min="-40" 
                      max="10" 
                      step="1"
                      value={masterVolume}
                      onChange={(e) => setMasterVolume(Number(e.target.value))}
                      className="absolute inset-0 opacity-0 cursor-pointer h-full w-full [writing-mode:bt-lr]"
                      style={{ transform: 'rotate(-90deg)', transformOrigin: 'center' }}
                    />
                    <motion.div 
                      className="absolute bottom-0 w-full bg-indigo-500 rounded-full"
                      style={{ height: `${((masterVolume + 40) / 50) * 100}%` }}
                    />
                  </div>
                  <span className="text-[10px] font-bold text-zinc-500">MASTER</span>
                </div>
                <div className="flex flex-col items-center gap-3">
                  <div className="h-32 w-2 bg-zinc-800 rounded-full relative">
                    <input 
                      type="range" 
                      min="-40" 
                      max="10" 
                      step="1"
                      value={vocalVolume}
                      onChange={(e) => setVocalVolume(Number(e.target.value))}
                      className="absolute inset-0 opacity-0 cursor-pointer h-full w-full"
                      style={{ transform: 'rotate(-90deg)', transformOrigin: 'center' }}
                    />
                    <motion.div 
                      className="absolute bottom-0 w-full bg-pink-500 rounded-full"
                      style={{ height: `${((vocalVolume + 40) / 50) * 100}%` }}
                    />
                  </div>
                  <span className="text-[10px] font-bold text-zinc-500">VOCALS</span>
                </div>
              </div>
            </div>

            {/* Mastering Section */}
            <div className="flex flex-col gap-4 flex-1">
              <h4 className="text-[10px] font-bold text-zinc-500 uppercase tracking-[0.2em]">Mastering EQ</h4>
              <div className="flex gap-12">
                <div className="flex-1 space-y-4">
                  <div className="space-y-1">
                    <div className="flex justify-between text-[10px] font-medium text-zinc-400">
                      <span>HIGH</span>
                      <span>{eqHigh}dB</span>
                    </div>
                    <input 
                      type="range" min="-12" max="12" step="0.5" value={eqHigh}
                      onChange={(e) => setEqHigh(Number(e.target.value))}
                      className="w-full accent-indigo-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[10px] font-medium text-zinc-400">
                      <span>MID</span>
                      <span>{eqMid}dB</span>
                    </div>
                    <input 
                      type="range" min="-12" max="12" step="0.5" value={eqMid}
                      onChange={(e) => setEqMid(Number(e.target.value))}
                      className="w-full accent-indigo-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[10px] font-medium text-zinc-400">
                      <span>LOW</span>
                      <span>{eqLow}dB</span>
                    </div>
                    <input 
                      type="range" min="-12" max="12" step="0.5" value={eqLow}
                      onChange={(e) => setEqLow(Number(e.target.value))}
                      className="w-full accent-indigo-500"
                    />
                  </div>
                </div>
                
                <div className="w-px bg-zinc-800" />
                
                <div className="flex flex-col justify-center gap-4">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-full bg-zinc-800 flex items-center justify-center">
                      <Sliders size={14} className="text-zinc-500" />
                    </div>
                    <div className="text-[10px] font-bold">COMPRESSION</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 rounded bg-indigo-500" />
                    <span className="text-[10px] text-zinc-400">HARD LIMITER</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
      
      {/* Interaction overlay if not running */}
      <AnimatePresence>
        {Tone.getContext().state !== 'running' && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-8 text-center"
          >
            <div className="max-w-md">
              <h2 className="text-3xl font-black mb-4">Initialize Audio Engine</h2>
              <p className="text-zinc-400 mb-8 leading-relaxed">
                To start producing music, we need to activate the audio engine. 
                This ensures high-fidelity playback and real-time recording.
              </p>
              <button 
                onClick={async () => { await Tone.start(); setCurrentTime(0); }}
                className="px-12 py-4 bg-white text-black font-black rounded-full text-lg hover:scale-105 transition-transform"
              >
                ENTER STUDIO
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
