import React, { useState, useEffect, useRef } from 'react';
import {
  Play,
  Pause,
  Square,
  RotateCcw,
  Volume2,
  Sparkles,
  Sliders,
  Music,
  Layers,
  Download,
  Zap,
  Cpu,
  Split,
  Plus,
  Upload,
  X,
  FileAudio
} from 'lucide-react';

interface AudioClip {
  id: string;
  name: string;
  start: number; // in seconds (0 to 32)
  length: number; // in seconds
  audioBuffer?: AudioBuffer;
}

interface AudioTrack {
  id: string;
  name: string;
  type: 'vocals' | 'bass' | 'drums' | 'keys' | 'fx';
  color: string;
  colorBorder: string;
  waveformColor: string;
  volume: number; // 0 to 1
  pan: number; // -1 to 1
  isMuted: boolean;
  isSolo: boolean;
  isArmed: boolean;
  clips: AudioClip[];
}

const COLOR_PALETTE = [
  { name: 'Cyan', bg: 'bg-[#00F2FE]/20', border: 'border-[#00F2FE]', wave: '#00F2FE' },
  { name: 'Gold', bg: 'bg-[#F59E0B]/20', border: 'border-[#F59E0B]', wave: '#F59E0B' },
  { name: 'Purple', bg: 'bg-[#8B5CF6]/20', border: 'border-[#8B5CF6]', wave: '#8B5CF6' },
  { name: 'Rose', bg: 'bg-rose-500/20', border: 'border-rose-400', wave: '#FB7185' },
  { name: 'Emerald', bg: 'bg-emerald-500/20', border: 'border-emerald-400', wave: '#34D399' },
];

const NOTE_FREQS: Record<string, { note: string; freq: number }> = {
  a: { note: 'C4', freq: 261.63 },
  w: { note: 'C#4', freq: 277.18 },
  s: { note: 'D4', freq: 293.66 },
  e: { note: 'D#4', freq: 311.13 },
  d: { note: 'E4', freq: 329.63 },
  f: { note: 'F4', freq: 349.23 },
  t: { note: 'F#4', freq: 369.99 },
  g: { note: 'G4', freq: 392.0 },
  y: { note: 'G#4', freq: 415.3 },
  h: { note: 'A4', freq: 440.0 },
  u: { note: 'A#4', freq: 466.16 },
  j: { note: 'B4', freq: 493.88 },
  k: { note: 'C5', freq: 523.25 },
};

export default function SunoStudioApp() {
  // Transport State
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLooping, setIsLooping] = useState(true);
  const [bpm, setBpm] = useState(140);
  const [currentTime, setCurrentTime] = useState(0);
  const [masterVolume, setMasterVolume] = useState(0.85);
  const [activeTab, setActiveTab] = useState<'timeline' | 'synth' | 'plugins' | 'generator'>('timeline');

  // AI Prompt State
  const [aiPrompt, setAiPrompt] = useState('Gospel Trap anthem, minor 9th Rhodes keys, heavy 808 glide, soulful choir hook');
  const [isGenerating, setIsGenerating] = useState(false);
  const [genProgress, setGenProgress] = useState(0);

  // Synth State
  const [activeNote, setActiveNote] = useState<string | null>(null);
  const [synthWaveform, setSynthWaveform] = useState<OscillatorType>('sawtooth');
  const [filterCutoff, setFilterCutoff] = useState(1800);
  const [reverbWet, setReverbWet] = useState(0.4);

  // New Stem Modal State
  const [showAddStemModal, setShowAddStemModal] = useState(false);
  const [newStemName, setNewStemName] = useState('');
  const [newStemType, setNewStemType] = useState<'vocals' | 'bass' | 'drums' | 'keys' | 'fx'>('vocals');
  const [newStemColor, setNewStemColor] = useState('Cyan');

  // Clip Resizing & Dragging State
  const [activeDrag, setActiveDrag] = useState<{
    trackId: string;
    clipId: string;
    action: 'move' | 'resize-left' | 'resize-right';
    startX: number;
    initialStart: number;
    initialLength: number;
  } | null>(null);

  // Web Audio Context & Node Registry
  const audioCtxRef = useRef<AudioContext | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);
  const trackNodesRef = useRef<Map<string, { gain: GainNode; pan?: StereoPannerNode }>>(new Map());
  const lastBeatTimeRef = useRef<number>(-1);

  // Initial Tracks
  const [tracks, setTracks] = useState<AudioTrack[]>([
    {
      id: 'track-1',
      name: 'Lead Vocals (Marcus / Dante)',
      type: 'vocals',
      color: 'bg-[#00F2FE]/20',
      colorBorder: 'border-[#00F2FE]',
      waveformColor: '#00F2FE',
      volume: 0.9,
      pan: 0,
      isMuted: false,
      isSolo: false,
      isArmed: false,
      clips: [
        { id: 'c1', start: 0, length: 16, name: 'Be Spent Verse 1' },
        { id: 'c2', start: 16, length: 16, name: 'Hook: Not Saved' },
      ],
    },
    {
      id: 'track-2',
      name: 'Soul Choir & Harmonies',
      type: 'vocals',
      color: 'bg-[#F59E0B]/20',
      colorBorder: 'border-[#F59E0B]',
      waveformColor: '#F59E0B',
      volume: 0.75,
      pan: -0.2,
      isMuted: false,
      isSolo: false,
      isArmed: false,
      clips: [{ id: 'c3', start: 8, length: 24, name: 'Choir Pad Stems' }],
    },
    {
      id: 'track-3',
      name: '808 Sub-Bass & 808 Glide',
      type: 'bass',
      color: 'bg-[#8B5CF6]/20',
      colorBorder: 'border-[#8B5CF6]',
      waveformColor: '#8B5CF6',
      volume: 0.95,
      pan: 0,
      isMuted: false,
      isSolo: false,
      isArmed: false,
      clips: [
        { id: 'c4', start: 4, length: 12, name: 'Sub Pattern A' },
        { id: 'c5', start: 16, length: 16, name: 'Drop 808 Glide' },
      ],
    },
    {
      id: 'track-4',
      name: 'Trap Drum Kit (Kick/Snare/Hi-Hat)',
      type: 'drums',
      color: 'bg-rose-500/20',
      colorBorder: 'border-rose-400',
      waveformColor: '#FB7185',
      volume: 0.85,
      pan: 0,
      isMuted: false,
      isSolo: false,
      isArmed: false,
      clips: [
        { id: 'c6', start: 4, length: 12, name: 'Trap Percussion' },
        { id: 'c7', start: 16, length: 16, name: 'Full Beat Drop' },
      ],
    },
    {
      id: 'track-5',
      name: 'Rhodes Keys & Ambient Plucks',
      type: 'keys',
      color: 'bg-emerald-500/20',
      colorBorder: 'border-emerald-400',
      waveformColor: '#34D399',
      volume: 0.7,
      pan: 0.25,
      isMuted: false,
      isSolo: false,
      isArmed: false,
      clips: [
        { id: 'c8', start: 0, length: 16, name: 'E-Minor 9th Chords' },
        { id: 'c9', start: 16, length: 16, name: 'Arp Pluck Layer' },
      ],
    },
  ]);

  // Web Audio Context Initialization
  function getAudioContext(): AudioContext {
    if (!audioCtxRef.current) {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;

      const master = ctx.createGain();
      master.gain.setValueAtTime(masterVolume, ctx.currentTime);
      master.connect(ctx.destination);
      masterGainRef.current = master;
    }
    if (audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume();
    }
    return audioCtxRef.current;
  }

  // Sync Master Volume
  useEffect(() => {
    if (masterGainRef.current && audioCtxRef.current) {
      masterGainRef.current.gain.setValueAtTime(masterVolume, audioCtxRef.current.currentTime);
    }
  }, [masterVolume]);

  // Audio Track Nodes Routing
  function getTrackNodes(track: AudioTrack) {
    const ctx = getAudioContext();
    if (!trackNodesRef.current.has(track.id)) {
      const gain = ctx.createGain();
      let panNode: StereoPannerNode | undefined;
      try {
        if (ctx.createStereoPanner) {
          panNode = ctx.createStereoPanner();
          gain.connect(panNode);
          if (masterGainRef.current) panNode.connect(masterGainRef.current);
        } else {
          if (masterGainRef.current) gain.connect(masterGainRef.current);
        }
      } catch {
        if (masterGainRef.current) gain.connect(masterGainRef.current);
      }
      trackNodesRef.current.set(track.id, { gain, pan: panNode });
    }

    const nodes = trackNodesRef.current.get(track.id)!;
    const hasSolo = tracks.some((t) => t.isSolo);
    let effectiveVolume = track.volume;
    if (track.isMuted) effectiveVolume = 0;
    else if (hasSolo && !track.isSolo) effectiveVolume = 0;

    nodes.gain.gain.setValueAtTime(effectiveVolume, ctx.currentTime);
    if (nodes.pan) {
      nodes.pan.pan.setValueAtTime(track.pan, ctx.currentTime);
    }
    return nodes;
  }

  // REAL SYNTHESIZED AUDIBLE SOUND GENERATION
  function playAudibleBeat(timeInSeconds: number) {
    const ctx = getAudioContext();
    const beatSeconds = 60 / bpm;
    const currentBeat = Math.floor(timeInSeconds / beatSeconds);

    if (currentBeat === lastBeatTimeRef.current) return;
    lastBeatTimeRef.current = currentBeat;

    const barBeat = currentBeat % 4; // 0, 1, 2, 3
    const now = ctx.currentTime;

    tracks.forEach((track) => {
      const activeClip = track.clips.find(
        (c) => timeInSeconds >= c.start && timeInSeconds < c.start + c.length
      );
      if (!activeClip) return;

      const trackNode = getTrackNodes(track);

      // Play custom uploaded AudioBuffer if present
      if (activeClip.audioBuffer) {
        if (currentBeat % 8 === 0) {
          try {
            const src = ctx.createBufferSource();
            src.buffer = activeClip.audioBuffer;
            src.connect(trackNode.gain);
            src.start(now);
          } catch {}
        }
        return;
      }

      // Audible Synthesizers for Default Stems:
      if (track.type === 'drums') {
        // Kick on beats 0 & 2
        if (barBeat === 0 || barBeat === 2) {
          const kickOsc = ctx.createOscillator();
          const kickGain = ctx.createGain();
          kickOsc.frequency.setValueAtTime(140, now);
          kickOsc.frequency.exponentialRampToValueAtTime(38, now + 0.12);
          kickGain.gain.setValueAtTime(0.7, now);
          kickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
          kickOsc.connect(kickGain);
          kickGain.connect(trackNode.gain);
          kickOsc.start(now);
          kickOsc.stop(now + 0.2);
        }
        // Snare on beats 1 & 3
        if (barBeat === 1 || barBeat === 3) {
          const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 0.12, ctx.sampleRate);
          const output = noiseBuffer.getChannelData(0);
          for (let i = 0; i < noiseBuffer.length; i++) {
            output[i] = Math.random() * 2 - 1;
          }
          const whiteNoise = ctx.createBufferSource();
          whiteNoise.buffer = noiseBuffer;
          const snareFilter = ctx.createBiquadFilter();
          snareFilter.type = 'highpass';
          snareFilter.frequency.setValueAtTime(800, now);
          const snareGain = ctx.createGain();
          snareGain.gain.setValueAtTime(0.4, now);
          snareGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
          whiteNoise.connect(snareFilter);
          snareFilter.connect(snareGain);
          snareGain.connect(trackNode.gain);
          whiteNoise.start(now);
        }
      } else if (track.type === 'bass') {
        const bassFreqs = [55, 65.4, 73.4, 49]; // A1, C2, D2, G1
        const freq = bassFreqs[Math.floor((currentBeat / 4) % bassFreqs.length)];
        const bassOsc = ctx.createOscillator();
        const bassGain = ctx.createGain();
        bassOsc.type = 'sine';
        bassOsc.frequency.setValueAtTime(freq, now);
        bassGain.gain.setValueAtTime(0.6, now);
        bassGain.gain.exponentialRampToValueAtTime(0.001, now + beatSeconds * 0.9);
        bassOsc.connect(bassGain);
        bassGain.connect(trackNode.gain);
        bassOsc.start(now);
        bassOsc.stop(now + beatSeconds);
      } else if (track.type === 'keys') {
        const chordPitches = [329.63, 392.0, 493.88, 587.33]; // E4, G4, B4, D5
        chordPitches.forEach((p, idx) => {
          const kOsc = ctx.createOscillator();
          const kGain = ctx.createGain();
          kOsc.type = 'triangle';
          kOsc.frequency.setValueAtTime(p, now + idx * 0.02);
          kGain.gain.setValueAtTime(0.15, now);
          kGain.gain.exponentialRampToValueAtTime(0.001, now + beatSeconds * 1.8);
          kOsc.connect(kGain);
          kGain.connect(trackNode.gain);
          kOsc.start(now);
          kOsc.stop(now + beatSeconds * 2);
        });
      } else if (track.type === 'vocals') {
        if (barBeat === 0 || barBeat === 2) {
          const vOsc = ctx.createOscillator();
          const vGain = ctx.createGain();
          vOsc.type = 'sawtooth';
          vOsc.frequency.setValueAtTime(440, now);
          const vFilter = ctx.createBiquadFilter();
          vFilter.type = 'bandpass';
          vFilter.frequency.setValueAtTime(1200, now);
          vFilter.Q.setValueAtTime(6, now);
          vGain.gain.setValueAtTime(0.2, now);
          vGain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
          vOsc.connect(vFilter);
          vFilter.connect(vGain);
          vGain.connect(trackNode.gain);
          vOsc.start(now);
          vOsc.stop(now + 0.4);
        }
      }
    });
  }

  // Play Virtual Keyboard Synth Note
  function triggerSynthNote(freq: number, noteName: string) {
    const ctx = getAudioContext();
    setActiveNote(noteName);

    const osc = ctx.createOscillator();
    osc.type = synthWaveform;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterCutoff, ctx.currentTime);
    filter.Q.setValueAtTime(4, ctx.currentTime);

    const gain = ctx.createGain();
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(masterVolume * 0.4, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);

    osc.connect(filter);
    filter.connect(gain);
    if (masterGainRef.current) gain.connect(masterGainRef.current);
    else gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.95);

    setTimeout(() => {
      setActiveNote((prev) => (prev === noteName ? null : prev));
    }, 250);
  }

  // Keyboard musical typing listener
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const key = e.key.toLowerCase();
      if (NOTE_FREQS[key]) {
        e.preventDefault();
        triggerSynthNote(NOTE_FREQS[key].freq, NOTE_FREQS[key].note);
      } else if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [synthWaveform, filterCutoff, masterVolume, isPlaying, bpm]);

  // Timeline playback loop
  useEffect(() => {
    if (!isPlaying) {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      lastBeatTimeRef.current = -1;
      return;
    }

    let lastTime = performance.now();
    const loopDuration = 32;

    function loop(now: number) {
      const delta = (now - lastTime) / 1000;
      lastTime = now;

      setCurrentTime((prev) => {
        let next = prev + delta;
        if (next >= loopDuration) {
          next = isLooping ? 0 : loopDuration;
          if (!isLooping) setIsPlaying(false);
        }
        playAudibleBeat(next);
        return next;
      });

      animFrameRef.current = requestAnimationFrame(loop);
    }

    animFrameRef.current = requestAnimationFrame(loop);
    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [isPlaying, isLooping, bpm, tracks]);

  function togglePlay() {
    getAudioContext();
    setIsPlaying((p) => !p);
  }

  function handleStop() {
    setIsPlaying(false);
    setCurrentTime(0);
    lastBeatTimeRef.current = -1;
  }

  // Custom File Audio Upload
  async function handleAudioFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    const ctx = getAudioContext();
    const arrayBuffer = await file.arrayBuffer();
    try {
      const decoded = await ctx.decodeAudioData(arrayBuffer);
      const stemId = `track-${Date.now()}`;
      const colorDef = COLOR_PALETTE[tracks.length % COLOR_PALETTE.length];

      const newTrack: AudioTrack = {
        id: stemId,
        name: file.name.replace(/\.[^/.]+$/, ''),
        type: 'vocals',
        color: colorDef.bg,
        colorBorder: colorDef.border,
        waveformColor: colorDef.wave,
        volume: 0.9,
        pan: 0,
        isMuted: false,
        isSolo: false,
        isArmed: false,
        clips: [
          {
            id: `clip-${Date.now()}`,
            name: file.name,
            start: 0,
            length: Math.min(32, Math.round(decoded.duration)),
            audioBuffer: decoded,
          },
        ],
      };

      setTracks((prev) => [...prev, newTrack]);
      setShowAddStemModal(false);
    } catch {
      alert('Could not decode audio file. Please try a standard WAV or MP3 file.');
    }
  }

  // Create Custom Synthetic Stem
  function handleCreateCustomStem() {
    if (!newStemName.trim()) return;
    const colorDef = COLOR_PALETTE.find((c) => c.name === newStemColor) || COLOR_PALETTE[0];
    const stemId = `track-${Date.now()}`;

    const newTrack: AudioTrack = {
      id: stemId,
      name: newStemName.trim(),
      type: newStemType,
      color: colorDef.bg,
      colorBorder: colorDef.border,
      waveformColor: colorDef.wave,
      volume: 0.85,
      pan: 0,
      isMuted: false,
      isSolo: false,
      isArmed: false,
      clips: [
        {
          id: `clip-${Date.now()}`,
          name: `${newStemName.trim()} Layer`,
          start: 0,
          length: 16,
        },
      ],
    };

    setTracks((prev) => [...prev, newTrack]);
    setNewStemName('');
    setShowAddStemModal(false);
  }

  // MOUSE DRAG / RESIZE LOGIC FOR CLIPS
  function handleClipMouseDown(
    e: React.MouseEvent,
    trackId: string,
    clipId: string,
    action: 'move' | 'resize-left' | 'resize-right'
  ) {
    e.stopPropagation();
    const track = tracks.find((t) => t.id === trackId);
    const clip = track?.clips.find((c) => c.id === clipId);
    if (!clip) return;

    setActiveDrag({
      trackId,
      clipId,
      action,
      startX: e.clientX,
      initialStart: clip.start,
      initialLength: clip.length,
    });
  }

  function handleMouseMove(e: React.MouseEvent) {
    if (!activeDrag) return;

    const timelineEl = document.getElementById('timeline-lane-container');
    if (!timelineEl) return;
    const rect = timelineEl.getBoundingClientRect();
    const secondsPerPixel = 32 / rect.width;
    const deltaSeconds = (e.clientX - activeDrag.startX) * secondsPerPixel;

    setTracks((prevTracks) =>
      prevTracks.map((t) => {
        if (t.id !== activeDrag.trackId) return t;
        return {
          ...t,
          clips: t.clips.map((c) => {
            if (c.id !== activeDrag.clipId) return c;

            if (activeDrag.action === 'resize-right') {
              const newLen = Math.max(1, Math.min(32 - c.start, activeDrag.initialLength + deltaSeconds));
              return { ...c, length: Math.round(newLen * 10) / 10 };
            } else if (activeDrag.action === 'resize-left') {
              const newStart = Math.max(0, Math.min(activeDrag.initialStart + activeDrag.initialLength - 1, activeDrag.initialStart + deltaSeconds));
              const newLen = activeDrag.initialLength - (newStart - activeDrag.initialStart);
              return { ...c, start: Math.round(newStart * 10) / 10, length: Math.round(newLen * 10) / 10 };
            } else if (activeDrag.action === 'move') {
              const newStart = Math.max(0, Math.min(32 - c.length, activeDrag.initialStart + deltaSeconds));
              return { ...c, start: Math.round(newStart * 10) / 10 };
            }
            return c;
          }),
        };
      })
    );
  }

  function handleMouseUp() {
    setActiveDrag(null);
  }

  const formattedTime = () => {
    const mins = Math.floor(currentTime / 60);
    const secs = Math.floor(currentTime % 60);
    const ms = Math.floor((currentTime % 1) * 100);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(ms).padStart(2, '0')}`;
  };

  const playheadPercent = (currentTime / 32) * 100;

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      className="flex flex-col h-screen w-screen bg-[#08040F] text-[#F8FAFC] select-none font-sans overflow-hidden"
    >
      {/* 1. TOP TRANSPORT BAR */}
      <header className="h-14 bg-[#0F0A17] border-b border-[rgba(139,92,246,0.25)] flex items-center justify-between px-5 shrink-0 z-30">
        {/* Studio Brand + Add Stem Button */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowAddStemModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 bg-[#F59E0B] text-black font-bold text-xs rounded-lg hover:bg-[#FBBF24] transition-all shadow-[0_0_12px_rgba(245,158,11,0.25)]"
          >
            <Plus className="w-4 h-4 stroke-[3]" />
            <span>+ Add Stem</span>
          </button>

          <div className="h-4 w-px bg-white/10" />

          <div>
            <div className="text-xs font-bold tracking-wider text-[#F59E0B] flex items-center gap-2">
              SUNO STUDIO 2.0 <span className="text-[9px] bg-[#00F2FE]/10 text-[#00F2FE] px-1.5 py-0.2 rounded font-mono">AUDIBLE WORKSTATION</span>
            </div>
            <div className="text-[10px] text-[#94A3B8] font-mono">Real Web Audio Synthesis & Resizable Clips</div>
          </div>
        </div>

        {/* Transport Controls */}
        <div className="flex items-center gap-2 bg-[#08040F] border border-[rgba(139,92,246,0.25)] p-1.5 rounded-xl">
          <button
            onClick={handleStop}
            className="p-2 rounded-lg text-[#94A3B8] hover:text-white hover:bg-white/5 transition-all"
            title="Stop & Reset"
          >
            <Square className="w-4 h-4 fill-current" />
          </button>
          <button
            onClick={togglePlay}
            className={`px-4 py-1.5 rounded-lg font-bold text-xs flex items-center gap-1.5 transition-all shadow-md ${
              isPlaying
                ? 'bg-[#00F2FE] text-black shadow-[0_0_15px_#00F2FE]'
                : 'bg-[#F59E0B] text-black shadow-[0_0_15px_rgba(245,158,11,0.3)] hover:bg-[#FBBF24]'
            }`}
          >
            {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
            <span>{isPlaying ? 'PAUSE' : 'PLAY SOUND'}</span>
          </button>
          <button
            onClick={() => setIsLooping(!isLooping)}
            className={`p-2 rounded-lg transition-all ${
              isLooping ? 'text-[#00F2FE] bg-[#00F2FE]/10' : 'text-[#94A3B8] hover:text-white'
            }`}
            title="Toggle Loop"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <div className="h-4 w-px bg-white/10 mx-1" />

          {/* Timecode Clock */}
          <div className="font-mono text-sm font-bold tracking-wider text-[#00F2FE] px-2 bg-black/40 rounded py-1 border border-white/5">
            {formattedTime()}
          </div>

          <div className="h-4 w-px bg-white/10 mx-1" />

          {/* BPM & Signature */}
          <div className="flex items-center gap-1.5 px-2">
            <span className="text-[10px] text-[#94A3B8] font-mono">BPM</span>
            <input
              type="number"
              value={bpm}
              onChange={(e) => setBpm(Number(e.target.value))}
              className="w-14 bg-black/40 border border-white/10 rounded px-1.5 py-0.5 text-xs text-center font-mono text-[#F59E0B] font-bold"
            />
            <span className="text-[10px] text-[#94A3B8] font-mono ml-1">4/4</span>
          </div>

          <div className="h-4 w-px bg-white/10 mx-1" />

          {/* Master VU Meter */}
          <div className="flex items-center gap-1 px-2">
            <Volume2 className="w-3.5 h-3.5 text-[#94A3B8]" />
            <div className="flex gap-0.5 items-end h-5 w-8">
              <div
                className="w-3 bg-gradient-to-t from-emerald-500 via-[#F59E0B] to-rose-500 rounded-sm transition-all duration-75"
                style={{ height: isPlaying ? `${Math.min(100, Math.random() * 45 + 55)}%` : '15%' }}
              />
              <div
                className="w-3 bg-gradient-to-t from-emerald-500 via-[#F59E0B] to-rose-500 rounded-sm transition-all duration-75"
                style={{ height: isPlaying ? `${Math.min(100, Math.random() * 45 + 50)}%` : '15%' }}
              />
            </div>
          </div>
        </div>

        {/* View Mode Tabs */}
        <div className="flex items-center gap-1 bg-[#08040F] border border-[rgba(139,92,246,0.25)] p-1 rounded-xl">
          <button
            onClick={() => setActiveTab('timeline')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
              activeTab === 'timeline' ? 'bg-[#00F2FE] text-black shadow-[0_0_10px_#00F2FE]' : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Multitrack DAW</span>
          </button>
          <button
            onClick={() => setActiveTab('synth')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
              activeTab === 'synth' ? 'bg-[#00F2FE] text-black shadow-[0_0_10px_#00F2FE]' : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            <Music className="w-3.5 h-3.5" />
            <span>Virtual Synth (MIDI)</span>
          </button>
          <button
            onClick={() => setActiveTab('plugins')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
              activeTab === 'plugins' ? 'bg-[#00F2FE] text-black shadow-[0_0_10px_#00F2FE]' : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>FX Plugins</span>
          </button>
          <button
            onClick={() => setActiveTab('generator')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
              activeTab === 'generator' ? 'bg-[#F59E0B] text-black shadow-[0_0_12px_#F59E0B]' : 'text-[#F59E0B] hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>AI Stems Generator</span>
          </button>
        </div>
      </header>

      {/* 2. MAIN WORKSPACE */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* TAB 1: MULTITRACK TIMELINE */}
        {activeTab === 'timeline' && (
          <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
            {/* Timeline Ruler */}
            <div className="h-7 bg-[#0F0A17] border-b border-[rgba(139,92,246,0.2)] flex items-center shrink-0">
              <div className="w-72 border-r border-[rgba(139,92,246,0.2)] px-4 text-[10px] text-[#94A3B8] font-mono uppercase tracking-wider flex items-center justify-between">
                <span>STEMS / CHANNELS</span>
                <span>PAN / VOL</span>
              </div>
              <div id="timeline-ruler" className="flex-1 relative h-full flex items-center text-[10px] font-mono text-[#94A3B8]/60 overflow-hidden">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="flex-1 border-r border-white/5 pl-2">
                    BAR {i * 4 + 1}
                  </div>
                ))}
                {/* Playhead */}
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-[#00F2FE] shadow-[0_0_8px_#00F2FE] z-20 pointer-events-none"
                  style={{ left: `${playheadPercent}%` }}
                >
                  <div className="w-2.5 h-2.5 bg-[#00F2FE] -translate-x-[4px] rotate-45" />
                </div>
              </div>
            </div>

            {/* Tracks List */}
            <div className="flex-1 overflow-y-auto min-h-0 divide-y divide-[rgba(139,92,246,0.15)] bg-[#08040F]">
              {tracks.map((track) => (
                <div key={track.id} className="h-24 flex items-center hover:bg-white/[0.02] transition-colors">
                  {/* Left Mixer Strip */}
                  <div className="w-72 h-full bg-[#0F0A17] border-r border-[rgba(139,92,246,0.2)] p-3 flex flex-col justify-between shrink-0">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className={`w-2.5 h-2.5 rounded-full ${track.colorBorder} border-2`} style={{ backgroundColor: track.waveformColor }} />
                        <span className="text-xs font-bold text-[#F8FAFC] truncate max-w-[150px]">{track.name}</span>
                      </div>
                      <span className="text-[10px] font-mono uppercase text-[#94A3B8]/60">{track.type}</span>
                    </div>

                    {/* Mute, Solo, Arm */}
                    <div className="flex items-center gap-1.5 my-1">
                      <button
                        onClick={() => {
                          setTracks((prev) =>
                            prev.map((t) => (t.id === track.id ? { ...t, isMuted: !t.isMuted } : t))
                          );
                        }}
                        className={`w-6 h-5 rounded text-[10px] font-bold font-mono transition-all ${
                          track.isMuted ? 'bg-rose-500 text-black shadow-[0_0_6px_#f43f5e]' : 'bg-black/40 text-[#94A3B8] hover:text-white'
                        }`}
                      >
                        M
                      </button>
                      <button
                        onClick={() => {
                          setTracks((prev) =>
                            prev.map((t) => (t.id === track.id ? { ...t, isSolo: !t.isSolo } : t))
                          );
                        }}
                        className={`w-6 h-5 rounded text-[10px] font-bold font-mono transition-all ${
                          track.isSolo ? 'bg-[#F59E0B] text-black shadow-[0_0_6px_#F59E0B]' : 'bg-black/40 text-[#94A3B8] hover:text-white'
                        }`}
                      >
                        S
                      </button>
                      <button
                        onClick={() => {
                          setTracks((prev) =>
                            prev.map((t) => (t.id === track.id ? { ...t, isArmed: !t.isArmed } : t))
                          );
                        }}
                        className={`w-6 h-5 rounded text-[10px] font-bold font-mono transition-all ${
                          track.isArmed ? 'bg-red-500 text-white animate-pulse' : 'bg-black/40 text-[#94A3B8] hover:text-white'
                        }`}
                      >
                        R
                      </button>

                      {/* Pan Slider */}
                      <div className="flex-1 flex items-center gap-1 ml-2">
                        <span className="text-[9px] font-mono text-[#94A3B8]">PAN</span>
                        <input
                          type="range"
                          min="-1"
                          max="1"
                          step="0.1"
                          value={track.pan}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setTracks((prev) =>
                              prev.map((t) => (t.id === track.id ? { ...t, pan: val } : t))
                            );
                          }}
                          className="w-14 h-1 bg-white/10 rounded accent-[#00F2FE]"
                        />
                      </div>
                    </div>

                    {/* Volume Fader */}
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min="0"
                        max="1"
                        step="0.05"
                        value={track.volume}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setTracks((prev) =>
                            prev.map((t) => (t.id === track.id ? { ...t, volume: val } : t))
                          );
                        }}
                        className="w-full h-1.5 bg-black/40 rounded-lg appearance-none cursor-pointer accent-[#F59E0B]"
                      />
                      <span className="text-[10px] font-mono text-[#94A3B8] w-8 text-right">
                        {Math.round(track.volume * 100)}%
                      </span>
                    </div>
                  </div>

                  {/* Right Audio Waveform Lane (Resizable Clips) */}
                  <div id="timeline-lane-container" className="flex-1 h-full relative overflow-hidden bg-[#08040F] p-2 flex items-center">
                    {/* Background Grid */}
                    <div className="absolute inset-0 flex pointer-events-none">
                      {Array.from({ length: 8 }).map((_, i) => (
                        <div key={i} className="flex-1 border-r border-white/[0.04]" />
                      ))}
                    </div>

                    {/* Clips with Left/Right Resizers */}
                    {track.clips.map((clip) => {
                      const leftPercent = (clip.start / 32) * 100;
                      const widthPercent = (clip.length / 32) * 100;

                      return (
                        <div
                          key={clip.id}
                          style={{
                            left: `${leftPercent}%`,
                            width: `${widthPercent}%`,
                          }}
                          className={`absolute h-18 rounded-lg border backdrop-blur-md overflow-hidden flex items-center shadow-lg transition-all ${
                            track.color
                          } ${track.colorBorder}`}
                        >
                          {/* Left Trim/Resize Handle */}
                          <div
                            onMouseDown={(e) => handleClipMouseDown(e, track.id, clip.id, 'resize-left')}
                            className="w-3 h-full bg-white/10 hover:bg-[#00F2FE]/50 cursor-ew-resize flex items-center justify-center shrink-0"
                            title="Drag to trim left start"
                          >
                            <div className="w-0.5 h-6 bg-white/40" />
                          </div>

                          {/* Middle Drag / Waveform Body */}
                          <div
                            onMouseDown={(e) => handleClipMouseDown(e, track.id, clip.id, 'move')}
                            className="flex-1 h-full p-2 flex flex-col justify-between cursor-move overflow-hidden"
                            title="Drag to move clip along timeline"
                          >
                            <div className="flex items-center justify-between text-[11px] font-semibold text-white/90">
                              <span className="truncate">{clip.name}</span>
                              <span className="text-[9px] font-mono text-white/50">{clip.length}s</span>
                            </div>

                            {/* Waveform Bars */}
                            <div className="flex items-center gap-0.5 h-8 overflow-hidden opacity-85">
                              {Array.from({ length: 48 }).map((_, barIdx) => {
                                const seed = (barIdx * 19 + clip.name.length * 5) % 100;
                                const h = Math.max(15, (seed / 100) * 100);
                                return (
                                  <div
                                    key={barIdx}
                                    style={{
                                      height: `${h}%`,
                                      backgroundColor: track.waveformColor,
                                    }}
                                    className="flex-1 rounded-full opacity-80"
                                  />
                                );
                              })}
                            </div>
                          </div>

                          {/* Right Extend/Resize Handle */}
                          <div
                            onMouseDown={(e) => handleClipMouseDown(e, track.id, clip.id, 'resize-right')}
                            className="w-3 h-full bg-white/10 hover:bg-[#F59E0B]/50 cursor-ew-resize flex items-center justify-center shrink-0"
                            title="Drag to extend or shrink length"
                          >
                            <div className="w-0.5 h-6 bg-white/40" />
                          </div>
                        </div>
                      );
                    })}

                    {/* Playhead Overlay */}
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-[#00F2FE] shadow-[0_0_8px_#00F2FE] z-10 pointer-events-none"
                      style={{ left: `${playheadPercent}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 2: VIRTUAL SYNTH (MIDI) */}
        {activeTab === 'synth' && (
          <div className="flex-1 flex flex-col p-6 overflow-y-auto bg-[#08040F]">
            <div className="max-w-4xl mx-auto w-full space-y-6">
              <div className="bg-[#0F0A17] border border-[rgba(139,92,246,0.3)] rounded-2xl p-6 shadow-2xl">
                <div className="flex items-center justify-between mb-6 pb-4 border-b border-white/10">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#00F2FE]/10 border border-[#00F2FE]/30 flex items-center justify-center text-[#00F2FE]">
                      <Cpu className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-[#F8FAFC]">WAVETABLE SYNTHESIZER (MIDI)</h2>
                      <p className="text-xs text-[#94A3B8]">Play live with computer keys (A, W, S, E, D, F, T, G, Y, H, U, J, K)</p>
                    </div>
                  </div>
                  <div className="px-3 py-1 bg-[#00F2FE]/10 text-[#00F2FE] border border-[#00F2FE]/30 rounded-lg text-xs font-mono font-bold">
                    LATENCY: 4.2ms (REALTIME)
                  </div>
                </div>

                {/* Synth Parameter Knobs */}
                <div className="grid grid-cols-4 gap-6 mb-8">
                  <div className="bg-[#08040F] p-4 rounded-xl border border-white/5">
                    <span className="text-xs font-bold text-[#F59E0B] uppercase tracking-wider block mb-2">Oscillator Wave</span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(['sawtooth', 'square', 'sine', 'triangle'] as OscillatorType[]).map((w) => (
                        <button
                          key={w}
                          onClick={() => setSynthWaveform(w)}
                          className={`px-2 py-1.5 rounded text-xs font-mono capitalize transition-all ${
                            synthWaveform === w ? 'bg-[#00F2FE] text-black font-bold' : 'bg-white/5 text-[#94A3B8] hover:text-white'
                          }`}
                        >
                          {w}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="bg-[#08040F] p-4 rounded-xl border border-white/5">
                    <div className="flex justify-between items-center mb-2">
                      <span className="text-xs font-bold text-[#00F2FE] uppercase tracking-wider">Lowpass Filter</span>
                      <span className="text-xs font-mono text-[#94A3B8]">{filterCutoff} Hz</span>
                    </div>
                    <input
                      type="range"
                      min="200"
                      max="8000"
                      step="100"
                      value={filterCutoff}
                      onChange={(e) => setFilterCutoff(Number(e.target.value))}
                      className="w-full accent-[#00F2FE]"
                    />
                  </div>

                  <div className="bg-[#08040F] p-4 rounded-xl border border-white/5">
                    <div className="flex justify-between items-center mb-2">
                      <span className="text-xs font-bold text-[#8B5CF6] uppercase tracking-wider">Room Space</span>
                      <span className="text-xs font-mono text-[#94A3B8]">{Math.round(reverbWet * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={reverbWet}
                      onChange={(e) => setReverbWet(Number(e.target.value))}
                      className="w-full accent-[#8B5CF6]"
                    />
                  </div>

                  <div className="bg-[#08040F] p-4 rounded-xl border border-white/5">
                    <div className="flex justify-between items-center mb-2">
                      <span className="text-xs font-bold text-[#F59E0B] uppercase tracking-wider">Synth Master</span>
                      <span className="text-xs font-mono text-[#94A3B8]">{Math.round(masterVolume * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={masterVolume}
                      onChange={(e) => setMasterVolume(Number(e.target.value))}
                      className="w-full accent-[#F59E0B]"
                    />
                  </div>
                </div>

                {/* Piano Keys */}
                <div className="flex justify-center p-4 bg-black/60 rounded-2xl border border-white/10 shadow-inner overflow-x-auto">
                  <div className="relative flex">
                    {[
                      { key: 'a', note: 'C4' },
                      { key: 's', note: 'D4' },
                      { key: 'd', note: 'E4' },
                      { key: 'f', note: 'F4' },
                      { key: 'g', note: 'G4' },
                      { key: 'h', note: 'A4' },
                      { key: 'j', note: 'B4' },
                      { key: 'k', note: 'C5' },
                    ].map(({ key, note }) => {
                      const isActive = activeNote === note;
                      return (
                        <div
                          key={note}
                          onMouseDown={() => triggerSynthNote(NOTE_FREQS[key].freq, note)}
                          className={`w-14 h-44 rounded-b-lg border-2 border-slate-700 mx-0.5 flex flex-col justify-end p-2 cursor-pointer transition-all duration-75 shadow-lg select-none ${
                            isActive
                              ? 'bg-[#00F2FE] text-black shadow-[0_0_20px_#00F2FE] scale-95'
                              : 'bg-gradient-to-b from-slate-200 to-white text-black hover:bg-slate-100'
                          }`}
                        >
                          <span className="text-xs font-bold text-center">{note}</span>
                          <span className="text-[10px] font-mono text-center uppercase opacity-60">[{key}]</span>
                        </div>
                      );
                    })}

                    {[
                      { key: 'w', note: 'C#4', left: '38px' },
                      { key: 'e', note: 'D#4', left: '98px' },
                      { key: 't', note: 'F#4', left: '218px' },
                      { key: 'y', note: 'G#4', left: '278px' },
                      { key: 'u', note: 'A#4', left: '338px' },
                    ].map(({ key, note, left }) => {
                      const isActive = activeNote === note;
                      return (
                        <div
                          key={note}
                          style={{ left }}
                          onMouseDown={() => triggerSynthNote(NOTE_FREQS[key].freq, note)}
                          className={`absolute top-0 w-9 h-28 rounded-b-md border border-black z-20 flex flex-col justify-end p-1.5 cursor-pointer transition-all duration-75 select-none ${
                            isActive
                              ? 'bg-[#F59E0B] text-black shadow-[0_0_15px_#F59E0B] scale-95'
                              : 'bg-gradient-to-b from-slate-800 to-black text-white hover:bg-slate-900'
                          }`}
                        >
                          <span className="text-[10px] font-bold text-center leading-tight">{note}</span>
                          <span className="text-[8px] font-mono text-center uppercase opacity-60">[{key}]</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: FX PLUGINS */}
        {activeTab === 'plugins' && (
          <div className="flex-1 p-6 overflow-y-auto bg-[#08040F]">
            <div className="max-w-4xl mx-auto space-y-6">
              <h2 className="text-base font-bold text-[#F8FAFC] flex items-center gap-2">
                <Sliders className="w-5 h-5 text-[#00F2FE]" />
                <span>STUDIO AUDIO PROCESSING RACK</span>
              </h2>

              <div className="grid grid-cols-2 gap-6">
                <div className="bg-[#0F0A17] border border-[rgba(139,92,246,0.25)] rounded-xl p-5 shadow-xl">
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-sm font-bold text-[#F59E0B]">Convolution Reverb 2.0</span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400">ACTIVE</span>
                  </div>
                  <div className="space-y-4">
                    <div>
                      <div className="flex justify-between text-xs text-[#94A3B8] mb-1">
                        <span>Room Decay</span>
                        <span className="font-mono">2.8s</span>
                      </div>
                      <input type="range" className="w-full accent-[#F59E0B]" defaultValue="65" />
                    </div>
                  </div>
                </div>

                <div className="bg-[#0F0A17] border border-[rgba(139,92,246,0.25)] rounded-xl p-5 shadow-xl">
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-sm font-bold text-[#00F2FE]">Sidechain Compressor</span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400">PUMPING 808</span>
                  </div>
                  <div className="space-y-4">
                    <div>
                      <div className="flex justify-between text-xs text-[#94A3B8] mb-1">
                        <span>Threshold</span>
                        <span className="font-mono">-18 dB</span>
                      </div>
                      <input type="range" className="w-full accent-[#00F2FE]" defaultValue="45" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: AI GENERATOR */}
        {activeTab === 'generator' && (
          <div className="flex-1 p-6 overflow-y-auto bg-[#08040F]">
            <div className="max-w-3xl mx-auto space-y-6">
              <div className="bg-[#0F0A17] border border-[rgba(139,92,246,0.3)] rounded-2xl p-6 shadow-2xl">
                <div className="flex items-center gap-3 mb-6">
                  <div className="w-10 h-10 rounded-xl bg-[#F59E0B]/10 border border-[#F59E0B]/30 flex items-center justify-center text-[#F59E0B]">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-[#F8FAFC]">AI STEM GENERATION & SEPARATION</h2>
                    <p className="text-xs text-[#94A3B8]">Describe your track or split full audio into isolated multitrack stems</p>
                  </div>
                </div>

                <div className="space-y-4 mb-6">
                  <label className="text-xs font-semibold text-[#F59E0B] uppercase tracking-wider block">
                    Style & Arrangement Prompt
                  </label>
                  <textarea
                    value={aiPrompt}
                    onChange={(e) => setAiPrompt(e.target.value)}
                    rows={3}
                    className="w-full bg-[#08040F] border border-[rgba(139,92,246,0.25)] rounded-xl p-4 text-xs text-[#F8FAFC] focus:outline-none focus:border-[#00F2FE] transition-colors resize-none leading-relaxed"
                  />
                </div>

                {isGenerating ? (
                  <div className="space-y-3 p-4 bg-black/40 rounded-xl border border-[#00F2FE]/30">
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-[#00F2FE] font-semibold flex items-center gap-2">
                        <Zap className="w-4 h-4 animate-spin text-[#00F2FE]" />
                        Synthesizing Multitrack Stems...
                      </span>
                      <span className="font-mono text-[#F59E0B] font-bold">{genProgress}%</span>
                    </div>
                    <div className="w-full bg-white/10 rounded-full h-2 overflow-hidden">
                      <div
                        className="bg-gradient-to-r from-[#8B5CF6] via-[#00F2FE] to-[#F59E0B] h-full transition-all duration-200"
                        style={{ width: `${genProgress}%` }}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="flex gap-4">
                    <button
                      onClick={() => {
                        setIsGenerating(true);
                        setGenProgress(0);
                        const inv = setInterval(() => {
                          setGenProgress((p) => {
                            if (p >= 100) {
                              clearInterval(inv);
                              setIsGenerating(false);
                              return 100;
                            }
                            return p + 20;
                          });
                        }, 200);
                      }}
                      className="flex-1 py-3 bg-[#F59E0B] text-black font-bold text-xs rounded-xl hover:bg-[#FBBF24] transition-all shadow-[0_0_20px_rgba(245,158,11,0.3)] flex items-center justify-center gap-2"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>GENERATE MULTITRACK STEMS</span>
                    </button>
                    <button
                      onClick={() => alert('Splitting audio into Vocals, Drums, Bass, and Other...')}
                      className="px-6 py-3 bg-[#08040F] border border-[#00F2FE]/40 text-[#00F2FE] font-bold text-xs rounded-xl hover:bg-[#00F2FE]/10 transition-all flex items-center gap-2"
                    >
                      <Split className="w-4 h-4" />
                      <span>SPLIT STEMS (4-WAY)</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 3. MODAL: ADD CUSTOM STEM / UPLOAD AUDIO FILE */}
      {showAddStemModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#0F0A17] border border-[rgba(139,92,246,0.3)] rounded-2xl p-6 w-full max-w-lg shadow-2xl">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-white/10">
              <h3 className="text-base font-bold text-[#F8FAFC] flex items-center gap-2">
                <Plus className="w-5 h-5 text-[#F59E0B]" />
                <span>Add Stem to Session</span>
              </h3>
              <button
                onClick={() => setShowAddStemModal(false)}
                className="text-[#94A3B8] hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Option A: Upload Real Audio File */}
            <div className="mb-6 p-4 bg-[#08040F] border-2 border-dashed border-[#00F2FE]/40 rounded-xl text-center">
              <Upload className="w-8 h-8 text-[#00F2FE] mx-auto mb-2" />
              <h4 className="text-sm font-bold text-[#F8FAFC] mb-1">Upload Your Own Audio / Stem</h4>
              <p className="text-xs text-[#94A3B8] mb-4">Upload WAV, MP3, or AI stem files from your computer to play real audio</p>
              <label className="px-5 py-2.5 bg-[#00F2FE] text-black font-bold text-xs rounded-lg cursor-pointer hover:bg-[#00F2FE]/90 transition-all shadow-[0_0_12px_rgba(0,242,254,0.3)] inline-flex items-center gap-2">
                <FileAudio className="w-4 h-4" />
                <span>Choose Audio File</span>
                <input
                  type="file"
                  accept="audio/*"
                  onChange={handleAudioFileUpload}
                  className="hidden"
                />
              </label>
            </div>

            {/* Option B: Create Custom Synth Stem */}
            <div className="space-y-4 pt-2">
              <div className="flex items-center gap-2">
                <div className="h-px bg-white/10 flex-1" />
                <span className="text-[10px] font-mono text-[#94A3B8] uppercase">OR CREATE CUSTOM TRACK</span>
                <div className="h-px bg-white/10 flex-1" />
              </div>

              <div>
                <label className="text-xs font-semibold text-[#F8FAFC] block mb-1.5">Track / Stem Name</label>
                <input
                  type="text"
                  value={newStemName}
                  onChange={(e) => setNewStemName(e.target.value)}
                  placeholder="e.g. My Vocal Take, Moog Bass, Custom Beat"
                  className="w-full bg-[#08040F] border border-[rgba(139,92,246,0.25)] rounded-lg px-3.5 py-2 text-xs text-[#F8FAFC] focus:outline-none focus:border-[#00F2FE]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-[#F8FAFC] block mb-1.5">Category</label>
                  <select
                    value={newStemType}
                    onChange={(e: any) => setNewStemType(e.target.value)}
                    className="w-full bg-[#08040F] border border-[rgba(139,92,246,0.25)] rounded-lg px-3 py-2 text-xs text-[#00F2FE] focus:outline-none"
                  >
                    <option value="vocals">Vocals</option>
                    <option value="bass">Bass / 808</option>
                    <option value="drums">Drums / Percussion</option>
                    <option value="keys">Keys / Synth</option>
                    <option value="fx">Sound FX</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#F8FAFC] block mb-1.5">Color Accent</label>
                  <select
                    value={newStemColor}
                    onChange={(e) => setNewStemColor(e.target.value)}
                    className="w-full bg-[#08040F] border border-[rgba(139,92,246,0.25)] rounded-lg px-3 py-2 text-xs text-[#F59E0B] focus:outline-none"
                  >
                    {COLOR_PALETTE.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  onClick={() => setShowAddStemModal(false)}
                  className="px-4 py-2 bg-transparent text-xs text-[#94A3B8] hover:text-white"
                >
                  Cancel
                </button>
                <button
                  onClick={handleCreateCustomStem}
                  disabled={!newStemName.trim()}
                  className="px-5 py-2 bg-[#F59E0B] text-black font-bold text-xs rounded-lg hover:bg-[#FBBF24] transition-all disabled:opacity-50"
                >
                  Create Stem Track
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 4. BOTTOM STATUS BAR */}
      <footer className="h-10 bg-[#0F0A17] border-t border-[rgba(139,92,246,0.25)] flex items-center justify-between px-6 text-xs text-[#94A3B8] font-mono shrink-0">
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1.5 text-emerald-400">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            AUDIO ENGINE READY (32-BIT / 48kHz)
          </span>
          <span>|</span>
          <span>STREAMS: {tracks.length} ACTIVE STEMS</span>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => alert('Exporting Master 32-bit / 48kHz WAV to local downloads...')}
            className="flex items-center gap-1 text-[#00F2FE] hover:underline"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Master (WAV)</span>
          </button>
          <span>|</span>
          <button
            onClick={() => alert('Packaging isolated stems into master ZIP...')}
            className="flex items-center gap-1 text-[#F59E0B] hover:underline"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Export Stems (ZIP)</span>
          </button>
        </div>
      </footer>
    </div>
  );
}
