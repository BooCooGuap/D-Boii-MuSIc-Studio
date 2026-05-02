import { 
  collection, 
  getDocs, 
  query, 
  where, 
  setDoc, 
  doc, 
  getDoc,
  serverTimestamp 
} from 'firebase/firestore';
import { db, auth } from '../firebase';
import * as Tone from 'tone';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export interface Instrument {
  id: string;
  name: string;
  category: 'Lead' | 'Pad' | 'Bass' | 'Drums' | 'Keys';
  type: 'synth' | 'sampler';
  sampleUrls?: Record<string, string>;
  synthParams?: any;
  thumbnail?: string;
}

export interface Project {
  id: string;
  userId: string;
  title: string;
  bpm: number;
  tracks: ProjectTrack[];
}

export interface ProjectTrack {
  id: string;
  instrumentId: string;
  notes: ProjectNote[];
  volume: number;
}

export interface ProjectNote {
  time: string; // Tone.js time format like "0:0:0"
  note: string; // e.g. "C4"
  duration: string;
  velocity: number;
}

const INSTRUMENTS_COLLECTION = 'instruments';
const PROJECTS_COLLECTION = 'projects';

export const getInstruments = async (): Promise<Instrument[]> => {
  try {
    const snapshot = await getDocs(collection(db, INSTRUMENTS_COLLECTION));
    return snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Instrument));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, INSTRUMENTS_COLLECTION);
    return [];
  }
};

export const saveProject = async (project: Omit<Project, 'userId'>) => {
  if (!auth.currentUser) throw new Error('Must be signed in to save');
  
  const path = `${PROJECTS_COLLECTION}/${project.id}`;
  try {
    const projectRef = doc(db, PROJECTS_COLLECTION, project.id);
    await setDoc(projectRef, {
      ...project,
      userId: auth.currentUser.uid,
      updatedAt: serverTimestamp()
    }, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
};

export const loadProject = async (projectId: string): Promise<Project | null> => {
  const path = `${PROJECTS_COLLECTION}/${projectId}`;
  try {
    const docRef = doc(db, PROJECTS_COLLECTION, projectId);
    const snap = await getDoc(docRef);
    return snap.exists() ? (snap.data() as Project) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
    return null;
  }
};

// Seed function for some "Best of the Best" instruments if none exist
export const seedInstruments = async () => {
  const existing = await getInstruments();
  if (existing.length > 0) return;

  const defaultInstruments: Partial<Instrument>[] = [
    {
      id: 'super-saw-lead',
      name: 'Super Saw Lead',
      category: 'Lead',
      type: 'synth',
      synthParams: {
        oscillator: { type: 'fatsawtooth', count: 3, spread: 30 },
        envelope: { attack: 0.01, decay: 0.1, sustain: 0.5, release: 0.4 }
      }
    },
    {
      id: 'deep-sub-bass',
      name: 'Deep Sub Bass',
      category: 'Bass',
      type: 'synth',
      synthParams: {
        oscillator: { type: 'sine' },
        envelope: { attack: 0.05, decay: 0.2, sustain: 0.8, release: 0.1 }
      }
    },
    {
      id: 'dreamy-pad',
      name: 'Dreamy Pad',
      category: 'Pad',
      type: 'synth',
      synthParams: {
        oscillator: { type: 'triangle' },
        envelope: { attack: 1.5, decay: 0.5, sustain: 0.7, release: 2.0 }
      }
    },
    {
      id: 'house-kit',
      name: '909 House Kit',
      category: 'Drums',
      type: 'sampler',
      sampleUrls: {
        'C1': 'https://tonejs.github.io/audio/drum-samples/909/kick.mp3',
        'D1': 'https://tonejs.github.io/audio/drum-samples/909/snare.mp3',
        'E1': 'https://tonejs.github.io/audio/drum-samples/909/hihat.mp3'
      }
    },
    {
      id: 'electric-piano',
      name: 'Rhodes EP',
      category: 'Keys',
      type: 'sampler',
      sampleUrls: {
        'C4': 'https://tonejs.github.io/audio/salamander/C4.mp3',
        'D#4': 'https://tonejs.github.io/audio/salamander/Ds4.mp3',
        'F#4': 'https://tonejs.github.io/audio/salamander/Fs4.mp3',
        'A4': 'https://tonejs.github.io/audio/salamander/A4.mp3'
      }
    },
    {
      id: 'acid-bass',
      name: 'Acid Bass (TB-303)',
      category: 'Bass',
      type: 'synth',
      synthParams: {
        oscillator: { type: 'sawtooth' },
        envelope: { attack: 0.001, decay: 0.1, sustain: 0.1, release: 0.1 },
        filter: { Q: 10, type: 'lowpass', rolloff: -24 }
      }
    },
    {
      id: '808-sub',
      name: '808 Boom',
      category: 'Bass',
      type: 'synth',
      synthParams: {
        oscillator: { type: 'sine' },
        envelope: { attack: 0.01, decay: 0.4, sustain: 0, release: 0.4 }
      }
    },
    {
      id: 'lofi-pluck',
      name: 'Lofi Pluck',
      category: 'Lead',
      type: 'synth',
      synthParams: {
        oscillator: { type: 'square' },
        envelope: { attack: 0.005, decay: 0.1, sustain: 0, release: 0.1 }
      }
    },
    {
      id: 'cinematic-strings',
      name: 'Cinematic Strings',
      category: 'Pad',
      type: 'synth',
      synthParams: {
        oscillator: { type: 'triangle' },
        envelope: { attack: 2.0, decay: 1.0, sustain: 0.8, release: 3.0 }
      }
    },
    {
      id: 'glitch-lead',
      name: 'Glitch Lead',
      category: 'Lead',
      type: 'synth',
      synthParams: {
        oscillator: { type: 'pulse', width: 0.2 },
        envelope: { attack: 0.001, decay: 0.05, sustain: 0.1, release: 0.05 }
      }
    },
    {
      id: 'organ-keys',
      name: 'B3 Organ',
      category: 'Keys',
      type: 'synth',
      synthParams: {
        oscillator: { type: 'sine', partials: [1, 0, 0.5, 0, 0.2] },
        envelope: { attack: 0.05, decay: 0, sustain: 1, release: 0.5 }
      }
    },
    {
      id: 'retro-wave-bass',
      name: 'Retro Wave Bass',
      category: 'Bass',
      type: 'synth',
      synthParams: {
        oscillator: { type: 'sawtooth' },
        envelope: { attack: 0.02, decay: 0.3, sustain: 0.4, release: 0.5 }
      }
    }
  ];

  for (const inst of defaultInstruments) {
    try {
      await setDoc(doc(db, INSTRUMENTS_COLLECTION, inst.id!), inst);
    } catch (error) {
      // It's okay if seeding fails if we already have instruments or if it's already seeded
      console.warn(`Seeding failed for ${inst.id}:`, error);
    }
  }
};
