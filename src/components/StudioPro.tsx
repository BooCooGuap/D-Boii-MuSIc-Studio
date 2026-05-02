import React, { useState, useEffect } from 'react';
import * as Tone from 'tone';
import { 
  Play, Pause, Square, Save, RotateCcw, 
  ChevronLeft, Music, Activity, Database, 
  Search, Filter, Plus, Trash2, Volume2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { PianoRoll } from './PianoRoll';
import { 
  Instrument, Project, ProjectTrack, ProjectNote, 
  getInstruments, saveProject, seedInstruments 
} from '../services/studioService';

interface StudioProProps {
  onExit: () => void;
}

export function StudioPro({ onExit }: StudioProProps) {
  const [instruments, setInstruments] = useState<Instrument[]>([]);
  const [activeTrackIndex, setActiveTrackIndex] = useState(0);
  const [tracks, setTracks] = useState<ProjectTrack[]>([
    { id: 'track-1', instrumentId: 'super-saw-lead', notes: [], volume: 0 }
  ]);
  const [bpm, setBpm] = useState(128);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeLibraryTab, setActiveLibraryTab] = useState<'all' | 'Lead' | 'Pad' | 'Bass' | 'Drums' | 'Keys'>('all');
  
  // Mobile responsive states
  const [leftSidebarOpen, setLeftSidebarOpen] = useState(false);
  const [rightSidebarOpen, setRightSidebarOpen] = useState(false);

  useEffect(() => {
    const init = async () => {
      await seedInstruments();
      const insts = await getInstruments();
      setInstruments(insts);
      setIsLoading(false);
    };
    init();
  }, []);

  const togglePlay = async () => {
    if (Tone.getContext().state !== 'running') {
      await Tone.start();
    }

    if (isPlaying) {
      Tone.Transport.stop();
    } else {
      Tone.Transport.start();
    }
    setIsPlaying(!isPlaying);
  };

  const handleNotesChange = (newNotes: ProjectNote[]) => {
    const newTracks = [...tracks];
    newTracks[activeTrackIndex].notes = newNotes;
    setTracks(newTracks);
  };

  const activeTrack = tracks[activeTrackIndex];
  const activeInstrument = instruments.find(i => i.id === activeTrack?.instrumentId) || instruments[0];

  const addTrack = () => {
    const newTrack: ProjectTrack = {
      id: `track-${tracks.length + 1}`,
      instrumentId: instruments[0]?.id || '',
      notes: [],
      volume: 0
    };
    setTracks([...tracks, newTrack]);
    setActiveTrackIndex(tracks.length);
  };

  const removeTrack = (index: number) => {
    if (tracks.length === 1) return;
    const newTracks = tracks.filter((_, i) => i !== index);
    setTracks(newTracks);
    setActiveTrackIndex(Math.max(0, index - 1));
  };

  const changeInstrument = (trackIndex: number, instId: string) => {
    const newTracks = [...tracks];
    newTracks[trackIndex].instrumentId = instId;
    setTracks(newTracks);
  };

  const handleSaveProject = async () => {
    const project: Omit<Project, 'userId'> = {
      id: 'studio-session-1', 
      title: 'Studio Session',
      bpm,
      tracks
    };

    try {
      await saveProject(project);
      alert('Project saved to the cloud!');
    } catch (error) {
      console.error('Save failed:', error);
      alert('Failed to save project. Check console for details.');
    }
  };

  const filteredInstruments = instruments.filter(inst => {
    const matchesSearch = inst.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          inst.category.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesTab = activeLibraryTab === 'all' || inst.category === activeLibraryTab;
    return matchesSearch && matchesTab;
  });

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-zinc-950 text-white">
        <Activity className="animate-spin text-indigo-500 mb-4" size={48} />
        <p className="text-zinc-500 font-mono tracking-widest text-xs uppercase">Initializing Cloud Laboratory...</p>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-zinc-950 text-white selection:bg-indigo-500/30 font-sans overflow-hidden">
      {/* Sidebar Overlay for Mobile */}
      <AnimatePresence>
        {(leftSidebarOpen || rightSidebarOpen) && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => { setLeftSidebarOpen(false); setRightSidebarOpen(false); }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-30 lg:hidden"
          />
        )}
      </AnimatePresence>

      {/* Sidebar: Tracks & Mixer */}
      <aside className={`
        fixed inset-y-0 left-0 z-40 w-80 bg-zinc-900 border-r border-zinc-800 flex flex-col transition-transform duration-300 lg:translate-x-0 lg:static lg:block
        ${leftSidebarOpen ? 'translate-x-0' : '-translate-x-full'}
      `}>
        <div className="p-6 border-b border-zinc-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button onClick={onExit} className="p-1 hover:bg-zinc-800 rounded">
              <ChevronLeft size={20} />
            </button>
            <h2 className="font-black tracking-tight text-lg">Tracks</h2>
          </div>
          <button onClick={addTrack} className="p-2 bg-indigo-600 hover:bg-indigo-500 rounded-lg transition-colors">
            <Plus size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {tracks.map((track, i) => (
            <div 
              key={track.id}
              onClick={() => { setActiveTrackIndex(i); if(window.innerWidth < 1024) setLeftSidebarOpen(false); }}
              className={`p-4 rounded-xl cursor-pointer border transition-all ${activeTrackIndex === i ? 'bg-indigo-600/10 border-indigo-500 shadow-lg shadow-indigo-500/5' : 'bg-zinc-800/50 border-zinc-700/50 hover:bg-zinc-800 hover:border-zinc-700'}`}
            >
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <div className={`w-2 h-2 rounded-full ${activeTrackIndex === i ? 'bg-indigo-400' : 'bg-zinc-600'}`} />
                  <span className="font-bold text-sm uppercase tracking-wide">Track {i + 1}</span>
                </div>
                <button 
                  onClick={(e) => { e.stopPropagation(); removeTrack(i); }}
                  className="text-zinc-600 hover:text-red-400 p-1"
                >
                  <Trash2 size={14} />
                </button>
              </div>

              <select 
                value={track.instrumentId}
                onChange={(e) => changeInstrument(i, e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded px-2 py-1 text-xs text-zinc-300 outline-none focus:border-indigo-500 cursor-pointer"
              >
                {instruments.map(inst => (
                  <option key={inst.id} value={inst.id}>{inst.name}</option>
                ))}
              </select>

              <div className="mt-4 flex items-center gap-3">
                <Volume2 size={12} className="text-zinc-500" />
                <div className="flex-1 h-1 bg-zinc-950 rounded-full overflow-hidden">
                  <div className="h-full bg-zinc-700 w-3/4" />
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="p-6 bg-zinc-950 border-t border-zinc-800 hidden lg:block">
          <div className="flex items-center justify-between text-xs font-mono text-zinc-500 mb-4">
            <span>MASTER PEAK</span>
            <span>-3.4 dB</span>
          </div>
          <div className="h-2 bg-zinc-900 rounded-full overflow-hidden flex gap-0.5 p-0.5">
            <div className="h-full bg-green-500 w-[70%]" />
            <div className="h-full bg-yellow-400 w-[15%]" />
            <div className="h-full bg-red-500 w-[5%]" />
          </div>
        </div>
      </aside>

      {/* Main Content: Piano Roll & Controls */}
      <main className="flex-1 flex flex-col overflow-hidden min-w-0">
        {/* Header / Transport */}
        <header className="h-auto lg:h-20 bg-zinc-900 border-b border-zinc-800 flex flex-col lg:flex-row items-center justify-between px-4 lg:px-8 py-4 lg:py-0 gap-4">
          <div className="flex items-center justify-between w-full lg:w-auto gap-4 lg:gap-8">
            <div className="flex items-center gap-2">
              <button 
                onClick={() => setLeftSidebarOpen(true)}
                className="lg:hidden p-2 bg-zinc-800 rounded-lg text-zinc-400"
              >
                <Activity size={20} />
              </button>
              <button 
                onClick={togglePlay}
                className="w-10 h-10 lg:w-12 lg:h-12 rounded-full bg-white text-black flex items-center justify-center hover:scale-105 active:scale-95 transition-all shadow-xl shadow-white/10"
              >
                {isPlaying ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" className="ml-0.5" />}
              </button>
              <button 
                onClick={() => { Tone.Transport.stop(); setIsPlaying(false); }}
                className="w-10 h-10 lg:w-12 lg:h-12 rounded-full bg-zinc-800 text-zinc-400 flex items-center justify-center hover:text-white transition-colors"
              >
                <Square size={18} fill="currentColor" />
              </button>
            </div>

            <div className="flex items-center gap-3 lg:gap-4 py-1.5 px-3 lg:px-4 bg-zinc-950 rounded-xl border border-zinc-800">
              <div className="flex flex-col">
                <span className="text-[8px] lg:text-[10px] font-bold text-zinc-500 uppercase tracking-widest">Tempo</span>
                <div className="flex items-center gap-1 lg:gap-2">
                   <input 
                    type="number" 
                    value={bpm} 
                    onChange={(e) => setBpm(Number(e.target.value))}
                    className="w-8 lg:w-12 bg-transparent text-sm lg:text-lg font-bold outline-none"
                   />
                   <span className="text-[10px] text-zinc-600">BPM</span>
                </div>
              </div>
              <div className="w-px h-6 lg:h-8 bg-zinc-800" />
              <div className="flex flex-col">
                <span className="text-[8px] lg:text-[10px] font-bold text-zinc-500 uppercase tracking-widest">Sig</span>
                <span className="text-sm lg:text-lg font-bold">4/4</span>
              </div>
            </div>

            <button 
              onClick={() => setRightSidebarOpen(true)}
              className="lg:hidden p-2 bg-zinc-800 rounded-lg text-zinc-400"
            >
              <Database size={20} />
            </button>
          </div>

          <div className="flex items-center gap-4 w-full lg:w-auto">
            <button 
              onClick={handleSaveProject}
              className="flex-1 lg:flex-none flex items-center justify-center gap-2 px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 rounded-full font-bold transition-all shadow-lg shadow-indigo-500/20 text-sm"
            >
              <Save size={18} />
              Save Project
            </button>
          </div>
        </header>

        {/* Workspace */}
        <div className="flex-1 p-4 lg:p-8 flex flex-col gap-4 lg:gap-6 overflow-hidden">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3 lg:gap-4 overflow-hidden">
              <div className="p-2 lg:p-3 bg-zinc-900 rounded-xl border border-zinc-800 flex-shrink-0">
                <Music size={20} className="text-indigo-400 lg:w-6 lg:h-6" />
              </div>
              <div className="overflow-hidden">
                <h3 className="text-lg lg:text-xl font-black tracking-tight truncate">{activeInstrument?.name}</h3>
                <p className="text-[10px] text-zinc-500 uppercase tracking-widest font-mono truncate">Channel {activeTrackIndex + 1} • {activeInstrument?.category}</p>
              </div>
            </div>
            
            <div className="hidden sm:flex gap-2">
              <button className="px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded-lg text-xs font-bold flex items-center gap-2">
                <Database size={14} />
                Samples
              </button>
              <button className="px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded-lg text-xs font-bold flex items-center gap-2">
                <Activity size={14} />
                FX
              </button>
            </div>
          </div>

          {activeTrack && activeInstrument && (
            <PianoRoll 
              instrument={activeInstrument} 
              notes={activeTrack.notes} 
              onNotesChange={handleNotesChange}
              isPlaying={isPlaying}
              bpm={bpm}
            />
          )}
        </div>
      </main>

      {/* Library Drawer (Right) */}
      <aside className={`
        fixed inset-y-0 right-0 z-40 w-80 lg:w-96 bg-zinc-900 border-l border-zinc-800 flex flex-col transition-transform duration-300 lg:translate-x-0 lg:static lg:block
        ${rightSidebarOpen ? 'translate-x-0' : 'translate-x-full'}
      `}>
        <div className="p-6 border-b border-zinc-800">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-black tracking-tight text-lg">Cloud Library</h2>
            <button 
              onClick={() => setRightSidebarOpen(false)}
              className="lg:hidden p-1 text-zinc-500"
            >
              <ChevronLeft size={20} className="rotate-180" />
            </button>
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" size={16} />
            <input 
              type="text" 
              placeholder="Search 5,000+ instruments..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl pl-10 pr-4 py-2 text-sm outline-none focus:border-indigo-500 transition-colors"
            />
          </div>
        </div>

        <div className="flex p-2 gap-1 border-b border-zinc-800 overflow-x-auto no-scrollbar">
          {(['all', 'Lead', 'Pad', 'Bass', 'Drums', 'Keys'] as const).map(tab => (
            <button 
              key={tab}
              onClick={() => setActiveLibraryTab(tab)}
              className={`flex-none px-3 py-2 rounded-lg text-[10px] font-bold uppercase tracking-widest transition-colors ${activeLibraryTab === tab ? 'bg-zinc-800 text-white' : 'text-zinc-500 hover:text-zinc-300'}`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <div className="text-[10px] font-bold text-zinc-600 uppercase tracking-widest px-2 flex justify-between items-center">
            <span>{activeLibraryTab === 'all' ? 'All Instruments' : `${activeLibraryTab}s`}</span>
            <span className="text-[9px] opacity-60 font-mono">{filteredInstruments.length} found</span>
          </div>
          
          {filteredInstruments.map((inst) => (
            <div 
              key={inst.id}
              className="group p-3 bg-zinc-950/50 hover:bg-zinc-800 rounded-xl border border-zinc-800 transition-all cursor-pointer"
              onClick={() => { changeInstrument(activeTrackIndex, inst.id); if(window.innerWidth < 1024) setRightSidebarOpen(false); }}
            >
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 lg:w-12 lg:h-12 rounded-lg bg-zinc-900 flex items-center justify-center border border-zinc-800 group-hover:border-indigo-500/50 flex-shrink-0">
                  <Music size={18} className="text-zinc-600 group-hover:text-indigo-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="font-bold text-sm truncate">{inst.name}</h4>
                  <p className="text-[10px] text-zinc-600 uppercase font-mono tracking-tighter truncate">{inst.type} • {inst.category}</p>
                </div>
                <div className="lg:opacity-0 lg:group-hover:opacity-100 transition-opacity">
                  <Plus size={16} className="text-indigo-400" />
                </div>
              </div>
            </div>
          ))}

          {/* Prompt for More */}
          <div className="p-6 text-center border-t border-zinc-800/50 mt-8">
            <Database className="mx-auto text-zinc-700 mb-3" size={32} />
            <h5 className="font-bold text-zinc-400 text-sm mb-1">Expand Your Studio</h5>
            <p className="text-xs text-zinc-600 mb-4">Access our full cloud storage of 12,000+ premium samples and VSTs.</p>
            <button className="w-full py-2 bg-zinc-800 hover:bg-zinc-700 rounded-lg text-xs font-bold transition-colors">
              Refresh Metadata
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}
