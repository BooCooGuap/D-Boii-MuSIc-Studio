import React, { useState, useEffect, useRef, useMemo } from 'react';
import * as Tone from 'tone';
import { motion } from 'motion/react';
import { Instrument, ProjectNote } from '../services/studioService';

interface PianoRollProps {
  instrument: Instrument;
  notes: ProjectNote[];
  onNotesChange: (notes: ProjectNote[]) => void;
  isPlaying: boolean;
  bpm: number;
}

const NOTES = ['B4', 'A#4', 'A4', 'G#4', 'G4', 'F#4', 'F4', 'E4', 'D#4', 'D4', 'C#4', 'C4', 
               'B3', 'A#3', 'A3', 'G#3', 'G3', 'F#3', 'F3', 'E3', 'D#3', 'D3', 'C#3', 'C3'];
const SUB_DIVISIONS = 16; // 16th notes
const MEASURES = 4;
const TOTAL_STEPS = SUB_DIVISIONS * MEASURES;
const CELL_HEIGHT = 32;
const CELL_WIDTH = 32;

// Helper to convert Tone.js time "m:b:s" to step index
const timeToStep = (time: string) => {
  const parts = time.split(':').map(Number);
  if (parts.length < 3) return 0;
  const [m, b, s] = parts;
  return m * 16 + b * 4 + s;
};

// Helper to convert step index to Tone.js time "m:b:s"
const stepToTime = (step: number) => {
  const m = Math.floor(step / 16);
  const b = Math.floor((step % 16) / 4);
  const s = step % 4;
  return `${m}:${b}:${s}`;
};

// Helper to convert duration string (e.g. "16n") to steps
const durationToSteps = (duration: string) => {
  if (duration.endsWith('n')) {
    const val = parseInt(duration);
    return Math.max(1, 16 / val); // 16n = 1 step, 8n = 2 steps, 4n = 4 steps
  }
  return 1;
};

// Helper to convert steps to duration string
const stepsToDuration = (steps: number) => {
  if (steps === 1) return "16n";
  if (steps === 2) return "8n";
  if (steps === 4) return "4n";
  if (steps === 8) return "2n";
  if (steps === 16) return "1m";
  return `${steps * 16}n`; // Fallback for fractional durations
};

export function PianoRoll({ instrument, notes, onNotesChange, isPlaying, bpm }: PianoRollProps) {
  const [currentStep, setCurrentStep] = useState(-1);
  const [selectedNoteIndices, setSelectedNoteIndices] = useState<number[]>([]);
  const [dragState, setDragState] = useState<{
    noteIndex: number;
    type: 'move' | 'resize';
    startStep: number;
    startNoteIndex: number;
    initialStep: number;
    initialDuration: number;
    initialNote: string;
  } | null>(null);

  const synthRef = useRef<Tone.PolySynth | Tone.Sampler | null>(null);

  // Initialize Instrument
  useEffect(() => {
    if (synthRef.current) synthRef.current.dispose();

    if (instrument.type === 'synth') {
      synthRef.current = new Tone.PolySynth(Tone.Synth, instrument.synthParams).toDestination();
    } else if (instrument.type === 'sampler' && instrument.sampleUrls) {
      synthRef.current = new Tone.Sampler({
        urls: instrument.sampleUrls,
        onload: () => console.log(`${instrument.name} loaded`)
      }).toDestination();
    }

    return () => {
      synthRef.current?.dispose();
    };
  }, [instrument]);

  // Sync Transport
  useEffect(() => {
    Tone.Transport.bpm.value = bpm;
    
    const repeat = (time: number) => {
      const step = Math.floor((Tone.Transport.seconds * (bpm / 60) * 4) % TOTAL_STEPS);
      setCurrentStep(step);

      // Play notes for this step
      const stepTimeStr = stepToTime(step);
      const notesToPlay = notes.filter(n => n.time === stepTimeStr);
      
      notesToPlay.forEach(n => {
        synthRef.current?.triggerAttackRelease(n.note, n.duration, time, n.velocity);
      });
    };

    const eventId = Tone.Transport.scheduleRepeat(repeat, "16n");

    return () => {
      Tone.Transport.clear(eventId);
    };
  }, [notes, bpm, instrument]);

  const handleMouseDown = (e: React.MouseEvent, noteIndex: number, type: 'move' | 'resize') => {
    e.stopPropagation();
    
    // Selection logic
    if (e.shiftKey) {
      setSelectedNoteIndices(prev => 
        prev.includes(noteIndex) ? prev.filter(i => i !== noteIndex) : [...prev, noteIndex]
      );
    } else if (!selectedNoteIndices.includes(noteIndex)) {
      setSelectedNoteIndices([noteIndex]);
    }

    const note = notes[noteIndex];
    const initialStep = timeToStep(note.time);
    const initialDuration = durationToSteps(note.duration);
    
    // Get step from mouse position relative to grid
    const rect = (e.currentTarget.closest('.piano-roll-grid') as HTMLElement).getBoundingClientRect();
    const startStep = Math.floor((e.clientX - rect.left) / CELL_WIDTH);
    const startNoteIndex = Math.floor((e.clientY - rect.top) / CELL_HEIGHT);

    setDragState({
      noteIndex,
      type,
      startStep,
      startNoteIndex,
      initialStep,
      initialDuration,
      initialNote: note.note
    });
  };

  const deleteNote = (index: number) => {
    const newNotes = [...notes];
    newNotes.splice(index, 1);
    setSelectedNoteIndices(prev => prev.filter(i => i !== index).map(i => i > index ? i - 1 : i));
    onNotesChange(newNotes);
  };

  const quantizeNotes = () => {
    const indicesToQuantize = selectedNoteIndices.length > 0 
      ? selectedNoteIndices 
      : Array.from({ length: notes.length }, (_, i) => i);

    const newNotes = notes.map((note, i) => {
      if (indicesToQuantize.includes(i)) {
        const steps = durationToSteps(note.duration);
        const quantizedSteps = Math.max(1, Math.round(steps));
        return {
          ...note,
          duration: stepsToDuration(quantizedSteps)
        };
      }
      return note;
    });
    onNotesChange(newNotes);
  };

  useEffect(() => {
    if (!dragState) return;

    const handleMouseMove = (e: MouseEvent) => {
      const grid = document.querySelector('.piano-roll-grid');
      if (!grid) return;
      
      const rect = grid.getBoundingClientRect();
      const currentMouseStep = Math.floor((e.clientX - rect.left) / CELL_WIDTH);
      const currentMouseNoteIndex = Math.floor((e.clientY - rect.top) / CELL_HEIGHT);
      
      const stepDiff = currentMouseStep - dragState.startStep;
      const noteDiff = currentMouseNoteIndex - dragState.startNoteIndex;

      const newNotes = [...notes];
      const note = { ...newNotes[dragState.noteIndex] };

      if (dragState.type === 'move') {
        const newStep = Math.max(0, Math.min(TOTAL_STEPS - 1, dragState.initialStep + stepDiff));
        const newNoteIndex = Math.max(0, Math.min(NOTES.length - 1, NOTES.indexOf(dragState.initialNote) + noteDiff));
        
        note.time = stepToTime(newStep);
        const nextNote = NOTES[newNoteIndex];
        if (note.note !== nextNote) {
            note.note = nextNote;
            // Play sound preview when dragging across pitches
            synthRef.current?.triggerAttackRelease(note.note, "32n");
        }
      } else if (dragState.type === 'resize') {
        const newDurationSteps = Math.max(1, dragState.initialDuration + stepDiff);
        note.duration = stepsToDuration(newDurationSteps);
      }

      newNotes[dragState.noteIndex] = note;
      onNotesChange(newNotes);
    };

    const handleMouseUp = () => {
      setDragState(null);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [dragState, notes, onNotesChange]);

  const onGridClick = (e: React.MouseEvent) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    const step = Math.floor(x / CELL_WIDTH);
    const noteIdx = Math.floor(y / CELL_HEIGHT);
    const noteName = NOTES[noteIdx];
    const timeStr = stepToTime(step);

    const existingIndex = notes.findIndex(n => n.note === noteName && n.time === timeStr);
    if (existingIndex === -1) {
      const newNote: ProjectNote = {
        note: noteName,
        time: timeStr,
        duration: "16n",
        velocity: 0.8
      };
      onNotesChange([...notes, newNote]);
      synthRef.current?.triggerAttackRelease(noteName, "16n");
    }
  };

  return (
    <div className="flex flex-col flex-1 bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden shadow-2xl select-none">
      <div className="flex-1 overflow-auto custom-scrollbar flex relative">
        {/* Piano Keys */}
        <div className="sticky left-0 z-30 w-16 bg-zinc-950 border-r border-zinc-800 shadow-xl">
          {NOTES.map((note) => (
            <div 
              key={note} 
              className={`h-8 flex items-center justify-end pr-2 text-[10px] font-bold border-b border-zinc-900 ${note.includes('#') ? 'bg-zinc-900 text-zinc-500' : 'bg-black text-zinc-300'}`}
              onMouseDown={() => synthRef.current?.triggerAttackRelease(note, "16n")}
            >
              {note}
            </div>
          ))}
        </div>

        {/* Grid and Notes Container */}
        <div className="relative flex-1 bg-zinc-950">
          {/* Header */}
          <div className="h-8 sticky top-0 z-20 bg-zinc-950 border-b border-zinc-800 flex pointer-events-none">
            {Array.from({ length: MEASURES }).map((_, i) => (
              <div key={i} className="min-w-[16rem] border-r border-zinc-800 px-2 text-[10px] font-mono text-zinc-600 flex items-center">
                Measure {i + 1}
              </div>
            ))}
          </div>

          <div 
            className="piano-roll-grid relative pt-0"
            style={{ 
              width: TOTAL_STEPS * CELL_WIDTH,
              height: NOTES.length * CELL_HEIGHT,
              backgroundImage: `
                linear-gradient(to right, #18181b 1px, transparent 1px),
                linear-gradient(to bottom, #18181b 1px, transparent 1px)
              `,
              backgroundSize: `${CELL_WIDTH}px ${CELL_HEIGHT}px`
            }}
            onMouseDown={onGridClick}
          >
            {/* Horizontal highlights for black keys */}
            {NOTES.map((note, i) => note.includes('#') && (
                <div 
                  key={i} 
                  className="absolute left-0 right-0 h-8 bg-black/20 pointer-events-none" 
                  style={{ top: i * CELL_HEIGHT }}
                />
            ))}

            {/* Vertical beat markings */}
            {Array.from({ length: TOTAL_STEPS / 4 }).map((_, i) => (
                <div 
                  key={i} 
                  className={`absolute top-0 bottom-0 w-px pointer-events-none ${i % 4 === 0 ? 'bg-zinc-700/50' : 'bg-zinc-800/30'}`}
                  style={{ left: i * 4 * CELL_WIDTH }}
                />
            ))}

            {/* Notes */}
            {notes.map((note, i) => {
              const step = timeToStep(note.time);
              const noteIdx = NOTES.indexOf(note.note);
              const widthSteps = durationToSteps(note.duration);
              const isSelected = selectedNoteIndices.includes(i);

              return (
                <div
                  key={`${note.note}-${note.time}-${i}`}
                  className={`absolute h-7 mt-0.5 rounded-sm border shadow-sm cursor-grab active:cursor-grabbing group z-10 transition-shadow ${
                    isSelected 
                      ? 'bg-indigo-400 border-white shadow-indigo-500/50 ring-2 ring-white/20' 
                      : 'bg-indigo-600 border-indigo-400 shadow-indigo-900/50'
                  }`}
                  style={{
                    left: step * CELL_WIDTH + 1,
                    top: noteIdx * CELL_HEIGHT + 1,
                    width: widthSteps * CELL_WIDTH - 2,
                  }}
                  onMouseDown={(e) => handleMouseDown(e, i, 'move')}
                  onContextMenu={(e) => { e.preventDefault(); deleteNote(i); }}
                >
                  <div className="absolute inset-y-0 left-1 flex items-center pointer-events-none">
                    <span className="text-[8px] font-bold text-white/50 truncate uppercase">{note.note}</span>
                  </div>
                  
                  {/* Resize handle */}
                  <div 
                    className="absolute right-0 inset-y-0 w-2 cursor-ew-resize hover:bg-white/20 rounded-r-sm"
                    onMouseDown={(e) => handleMouseDown(e, i, 'resize')}
                  />
                </div>
              );
            })}

            {/* Playhead */}
            <motion.div 
               className="absolute top-0 bottom-0 w-px bg-white z-40 pointer-events-none"
               animate={{ x: currentStep * CELL_WIDTH }}
               transition={{ type: "tween", ease: "linear", duration: 0.1 }}
               style={{ 
                 display: currentStep === -1 ? 'none' : 'block',
                 boxShadow: '0 0 10px white, 0 0 20px rgba(99, 102, 241, 0.5)'
               }}
            />
          </div>
        </div>
      </div>
      
      <div className="px-4 py-2 bg-zinc-950 border-t border-zinc-800 flex justify-between items-center bg-zinc-900">
         <div className="flex items-center gap-4">
           <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest hidden sm:inline">Right click to delete • Drag to move/resize • Shift+Click select</span>
           <button 
             onClick={quantizeNotes}
             className="flex items-center gap-1.5 px-3 py-1 bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/30 rounded text-[10px] font-bold text-indigo-400 transition-all uppercase tracking-wider"
           >
             Quantize
           </button>
         </div>
         <div className="flex gap-4">
            <div className="flex items-center gap-2">
                <div className={`w-2 h-2 rounded-full ${selectedNoteIndices.length > 0 ? 'bg-indigo-400 animate-pulse' : 'bg-zinc-700'}`} />
                <span className="text-[10px] text-zinc-400 uppercase font-bold">{selectedNoteIndices.length} Selected</span>
            </div>
         </div>
      </div>
    </div>
  );
}
