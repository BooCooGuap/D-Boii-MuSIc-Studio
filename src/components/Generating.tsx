import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';

const TRIVIA = [
  "Did you know? The first Digital Audio Workstation (DAW), Soundstream, was developed back in 1977.",
  "The 'Abbey Road' studios in London are the most famous recording studios in the world, once home to The Beatles.",
  "Auto-Tune was originally invented to map underground oil deposits using seismic data before being used for vocals.",
  "The Roland TR-808 drum machine was a commercial failure when released in 1980, but became the foundation of hip hop.",
  "Digital audio is sampled at 44.1kHz because it was slightly higher than the 40kHz needed for human hearing (Nyquist Theorem).",
  "A 'Cardioid' microphone pattern is named after its heart-shaped sensitivity area.",
  "The 'Wall of Sound' production technique was created by Phil Spector to sound great on AM radio.",
  "Prince's 'Purple Rain' was recorded live at a club, then polished in the studio.",
  "The first MP3 was a recording of Suzanne Vega's 'Tom's Diner', used as a benchmark for compression quality.",
  "Mixing is about balance and space, while mastering is about final polishing and commercial loudness parity.",
  "Mastering engineers often use linear-phase EQs to prevent phase smear in the ultra-low frequencies."
];

export function Generating() {
  const [triviaIndex, setTriviaIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setTriviaIndex((prev) => (prev + 1) % TRIVIA.length);
    }, 6000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-zinc-950 text-white p-8">
      <div className="relative w-24 h-24 mb-12">
        <div className="absolute inset-0 border-4 border-zinc-800 rounded-full"></div>
        <div className="absolute inset-0 border-4 border-purple-500 border-t-transparent rounded-full animate-spin"></div>
      </div>
      <h2 className="text-4xl font-bold mb-6 tracking-tight">Composing your track...</h2>
      
      <div className="bg-zinc-900 p-8 rounded-2xl border border-zinc-800 max-w-2xl w-full flex items-center justify-center min-h-[160px] relative overflow-hidden">
        <AnimatePresence mode="wait">
          <motion.p
            key={triviaIndex}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.5 }}
            className="text-zinc-300 text-lg text-center font-medium leading-relaxed absolute px-8"
          >
            {TRIVIA[triviaIndex]}
          </motion.p>
        </AnimatePresence>
      </div>
      
      <p className="mt-8 text-zinc-500 text-sm">This may take a minute or two as the AI generates the full audio track.</p>
    </div>
  );
}
