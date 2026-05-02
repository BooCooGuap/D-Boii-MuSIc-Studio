/**
 * Main Application Component
 * 
 * This file orchestrates the different states of the Lyria Rhythm game.
 * It handles the transitions between the main menu, the song library, 
 * the generation loading screen, the active gameplay, and the results screen.
 * 
 * Use Cases:
 * - Start a new game (quick or full duration).
 * - Select a pre-generated song from the library.
 * - View game results and restart.
 */

import React, { useState } from 'react';
import { Menu } from './components/Menu';
import { Generating } from './components/Generating';
import { Game } from './components/Game';
import { Result } from './components/Result';
import { generateSong } from './services/audioService';
import { generateBeatmap, generatePrompt, getStructure } from './game/beatmap';
import { Note, GameResult, DurationMode, GenerationOptions } from './types';
import { LibrarySong } from './game/songs';

import { Studio } from './components/Studio';
import { StudioPro } from './components/StudioPro';

type AppState = 'menu' | 'generating' | 'loading' | 'playing' | 'studio' | 'studioPro' | 'result';

import { GoogleAuthProvider, signInWithPopup, onAuthStateChanged, User } from 'firebase/auth';
import { auth } from './firebase';

/**
 * The root App component that manages the global state of the game.
 */
export default function App() {
  const [appState, setAppState] = useState<AppState>('menu');
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [beatmap, setBeatmap] = useState<Note[]>([]);
  const [gameResult, setGameResult] = useState<GameResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [hasKey, setHasKey] = useState<boolean>(true);
  const [user, setUser] = useState<User | null>(null);

  React.useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
    });

    const checkKey = async () => {
      if (window.aistudio?.hasSelectedApiKey) {
        try {
          const has = await window.aistudio.hasSelectedApiKey();
          setHasKey(has);
        } catch (e) {
          console.error("Failed to check API key", e);
        }
      }
    };
    checkKey();

    return () => unsubscribe();
  }, []);

  const handleSignIn = async () => {
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
    } catch (error) {
      console.error("Sign in failed", error);
      setErrorMsg("Sign in failed: " + (error as Error).message);
    }
  };

  const handleSelectKey = async () => {
    if (window.aistudio?.openSelectKey) {
      try {
        await window.aistudio.openSelectKey();
        setHasKey(true);
      } catch (e) {
        console.error("Failed to open select key dialog", e);
      }
    }
  };

  /**
   * Starts the generation process for a new song.
   * 
   * @param options - The selected generation options.
   * @param modeGoal - Whether to open in 'studio' or 'playing' mode.
   */
  const handleStart = async (options: GenerationOptions, modeGoal: 'playing' | 'studio' = 'playing') => {
    console.info("handleStart called", { options, modeGoal });
    setErrorMsg(null);

    setAppState('generating');
    
    try {
      const structure = getStructure(options);
      const prompt = generatePrompt(structure, options);
      const { url, blob } = await generateSong(prompt, options.mode, (text) => {
        // We no longer update UI with raw text, but we keep the callback for debugging/logging
        console.debug("Generation progress:", text);
      });
      
      const map = generateBeatmap(structure, options);
      
      setAudioUrl(url);
      setAudioBlob(blob);
      setBeatmap(map);
      setAppState(modeGoal);
    } catch (error) {
      console.error("Error generating song:", error);
      const err = error as Error;
      if (err.message.includes("Requested entity was not found") || err.message.includes("PERMISSION_DENIED") || err.message.includes("403")) {
        setHasKey(false);
      }
      setErrorMsg('Failed to generate song: ' + err.message);
      setAppState('menu');
    }
  };

  /**
   * Selects a pre-generated song from the library to play immediately.
   * 
   * @param song - The selected library song object.
   */
  const handleSelectLibrarySong = async (song: LibrarySong) => {
    console.info("handleSelectLibrarySong called", { songId: song.id, songTitle: song.title });
    setAppState('loading');
    setErrorMsg(null);

    try {
      const response = await fetch(song.beatmapUrl);
      if (!response.ok) {
        throw new Error(`Failed to fetch beatmap: ${response.statusText}`);
      }
      const beatmapData: Note[] = await response.json();
      
      // Ensure no notes in the first 3 seconds for library songs as well
      const filteredBeatmap = beatmapData.filter(n => n.time >= 3);
      
      setAudioUrl(song.audioUrl);
      setAudioBlob(null);
      setBeatmap(filteredBeatmap);
      setAppState('playing');
    } catch (error) {
      console.error("Error loading library song:", error);
      setErrorMsg('Failed to load song: ' + (error as Error).message);
      setAppState('menu');
    }
  };

  /**
   * Handles the completion of the game and displays the results.
   * 
   * @param result - The final game statistics (score, combo, accuracy).
   */
  const handleGameComplete = (result: GameResult) => {
    console.info("handleGameComplete called", { result });
    setGameResult({
      ...result,
      audioBlob: audioBlob || undefined,
      beatmap: beatmap
    });
    setAppState('result');
  };

  /**
   * Replays the current track.
   */
  const handleReplay = () => {
    console.info("handleReplay called");
    // Reset the beatmap notes' hit/missed states
    const resetBeatmap = beatmap.map(note => ({ ...note, hit: false, missed: false }));
    setBeatmap(resetBeatmap);
    setGameResult(null);
    setAppState('playing');
  };

  /**
   * Resets the game state to return to the main menu.
   */
  const handleRestart = () => {
    console.info("handleRestart called");
    setAppState('menu');
    setAudioUrl(null);
    setAudioBlob(null);
    setBeatmap([]);
    setGameResult(null);
  };

  return (
    <>
      {appState === 'menu' && (
        <Menu 
          onStart={handleStart} 
          onOpenProStudio={() => setAppState('studioPro')}
          onSelectLibrarySong={handleSelectLibrarySong} 
          errorMsg={errorMsg} 
          hasKey={hasKey} 
          onSelectKey={handleSelectKey} 
          user={user}
          onSignIn={handleSignIn}
        />
      )}
      {appState === 'generating' && <Generating />}
      {appState === 'loading' && (
        <div className="flex flex-col items-center justify-center min-h-screen bg-zinc-950 text-white p-8">
          <div className="relative w-16 h-16 mb-8">
            <div className="absolute inset-0 border-4 border-zinc-800 rounded-full"></div>
            <div className="absolute inset-0 border-4 border-purple-500 border-t-transparent rounded-full animate-spin"></div>
          </div>
          <h2 className="text-2xl font-bold tracking-tight">Loading track...</h2>
        </div>
      )}
      {appState === 'playing' && audioUrl && <Game audioUrl={audioUrl} beatmap={beatmap} onComplete={handleGameComplete} />}
      {appState === 'studioPro' && <StudioPro onExit={handleRestart} />}
      {appState === 'studio' && audioUrl && (
        <Studio 
          audioUrl={audioUrl} 
          onExit={handleRestart} 
          onSave={(blob) => {
            setAudioBlob(blob);
            setAppState('result');
            // Mock result for studio export
            setGameResult({
              score: 0,
              combo: 0,
              maxCombo: 0,
              perfects: 0,
              greats: 0,
              goods: 0,
              misses: 0,
              audioBlob: blob
            });
          }} 
        />
      )}
      {appState === 'result' && gameResult && (
        <Result 
          result={gameResult} 
          onReplay={handleReplay} 
          onMenu={handleRestart} 
          onOpenStudio={() => setAppState('studio')}
        />
      )}
    </>
  );
}
