import React, { createContext, useState, useEffect, useContext } from 'react';
import { computeStreaks } from '../utils/streak';

export interface SessionHistory {
  id: string;
  date: string;
  retentionSeconds: number;
  rounds: number;
  speed: string;
  sensations?: string[];
  retentionTimes?: number[];
}

export interface HistoryState {
  history: SessionHistory[];
  currentStreak: number;
  longestStreak: number;
  addSession: (session: Omit<SessionHistory, 'id' | 'date'>) => string;
  updateSession: (id: string, updates: Partial<SessionHistory>) => void;
  removeSession: (id: string) => void;
  clearHistory: () => void;
}

export const HistoryContext = createContext<HistoryState | null>(null);

const HISTORY_KEY = 'bubbleBreathingHistory';

// Protected load (same pattern as SettingsContext): a corrupt or
// non-array payload must never crash the provider during render. The
// raw payload is quarantined under `<key>_quarantine` (first copy only)
// before falling back to an empty history.
const loadHistory = (): SessionHistory[] => {
  const saved = localStorage.getItem(HISTORY_KEY);
  if (!saved) return [];
  try {
    const parsed = JSON.parse(saved);
    if (Array.isArray(parsed)) return parsed;
    throw new Error(`Stored ${HISTORY_KEY} is not an array`);
  } catch (e) {
    console.error(e);
    try {
      const quarantineKey = `${HISTORY_KEY}_quarantine`;
      if (!localStorage.getItem(quarantineKey)) {
        localStorage.setItem(quarantineKey, saved);
      }
    } catch {
      // Quarantine is best-effort: never throw while recovering.
    }
    return [];
  }
};

export const HistoryProvider = ({ children }: { children: React.ReactNode }) => {
  const [history, setHistory] = useState<SessionHistory[]>(loadHistory);

  const [currentStreak, setCurrentStreak] = useState(0);
  const [longestStreak, setLongestStreak] = useState(0);

  useEffect(() => {
    localStorage.setItem('bubbleBreathingHistory', JSON.stringify(history));
    window.dispatchEvent(new CustomEvent('subapp-sync', { detail: { type: 'history', app: 'bubble' } }));
    window.dispatchEvent(new CustomEvent('zen-sync'));
    
    // Calculate streaks by civil days (see utils/streak.ts): equivalent to
    // the hub's computeStoreStreak and safe across DST transitions.
    const { currentStreak: current, longestStreak: longest } = computeStreaks(history.map(h => h.date));
    setCurrentStreak(current);
    setLongestStreak(longest);

  }, [history]);

  const addSession = (session: Omit<SessionHistory, 'id' | 'date'>): string => {
    const id = Date.now().toString();
    const newSession: SessionHistory = {
      ...session,
      id,
      date: new Date().toISOString(),
    };
    setHistory(prev => [newSession, ...prev]);
    return id;
  };

  const updateSession = (id: string, updates: Partial<SessionHistory>) => {
    setHistory(prev => prev.map(session => session.id === id ? { ...session, ...updates } : session));
  };

  const removeSession = (id: string) => {
    setHistory(prev => prev.filter(session => session.id !== id));
  };

  const clearHistory = () => {
    setHistory([]);
    setCurrentStreak(0);
    setLongestStreak(0);
  };

  return (
    <HistoryContext.Provider value={{ history, currentStreak, longestStreak, addSession, updateSession, removeSession, clearHistory }}>
      {children}
    </HistoryContext.Provider>
  );
};

export const useHistory = () => {
  const context = useContext(HistoryContext);
  if (!context) throw new Error('useHistory must be used within HistoryProvider');
  return context;
};
