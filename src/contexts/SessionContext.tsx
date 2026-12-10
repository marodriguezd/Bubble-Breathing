import React, { createContext, useState, useContext, useCallback } from 'react';

export type SessionPhase = 'idle' | 'breathing' | 'retention' | 'recovery' | 'finished' | 'stats';
export type BreathSubPhase = 'inhale' | 'exhale' | 'idle';
export type RecoverySubPhase = 'inhaling' | 'holding' | 'exhaling' | 'idle';

export interface RoundResult {
  round: number;
  retentionTime: number;
}

interface SessionState {
  phase: SessionPhase;
  currentRound: number;
  currentBreath: number;
  retentionTime: number;
  isPlaying: boolean;
  isPaused: boolean;
  breathSubPhase: BreathSubPhase;
  recoverySubPhase: RecoverySubPhase;
  roundResults: RoundResult[];
  sessionStartTime: number | null;
  getSessionActiveSeconds: () => number;
  setPhase: (phase: SessionPhase) => void;
  setCurrentRound: (round: number | ((prev: number) => number)) => void;
  setCurrentBreath: (breath: number | ((prev: number) => number)) => void;
  setRetentionTime: (time: number | ((prev: number) => number)) => void;
  setIsPlaying: (isPlaying: boolean) => void;
  setIsPaused: (isPaused: boolean) => void;
  togglePause: () => void;
  pauseSession: () => void;
  resumeSession: () => void;
  setBreathSubPhase: (subPhase: BreathSubPhase) => void;
  setRecoverySubPhase: (subPhase: RecoverySubPhase) => void;
  setRoundResults: React.Dispatch<React.SetStateAction<RoundResult[]>>;
  setSessionStartTime: (time: number | null) => void;
  resetSession: () => void;
}

export const SessionContext = createContext<SessionState | null>(null);

export const SessionProvider = ({ children }: { children: React.ReactNode }) => {
  const [phase, setPhase] = useState<SessionPhase>('idle');
  const [currentRound, setCurrentRound] = useState(1);
  const [currentBreath, setCurrentBreath] = useState(0);
  const [retentionTime, setRetentionTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [breathSubPhase, setBreathSubPhase] = useState<BreathSubPhase>('idle');
  const [recoverySubPhase, setRecoverySubPhase] = useState<RecoverySubPhase>('idle');
  const [roundResults, setRoundResults] = useState<RoundResult[]>([]);
  const [sessionStartTime, setSessionStartTime] = useState<number | null>(null);

  const pauseSession = useCallback(() => {
    setIsPaused(true);
  }, []);

  const resumeSession = useCallback(() => {
    setIsPaused(false);
  }, []);

  const togglePause = useCallback(() => {
    setIsPaused(prev => !prev);
  }, []);

  // Accumulated *active* session time (Block 2, audit finding 19): time
  // spent in an active phase while not paused, accumulated from monotonic
  // performance.now() deltas. Kept in refs and read through
  // getSessionActiveSeconds() so consumers (ResultsScreen) can report an
  // honest session duration — pauses excluded — without re-rendering the
  // tree on every frame.
  const activeAccumMsRef = React.useRef(0);
  const activeSegmentStartRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    const isActivePhase = phase === 'breathing' || phase === 'retention' || phase === 'recovery';
    if (isActivePhase && !isPaused) {
      if (activeSegmentStartRef.current === null) {
        activeSegmentStartRef.current = performance.now();
      }
    } else if (activeSegmentStartRef.current !== null) {
      activeAccumMsRef.current += performance.now() - activeSegmentStartRef.current;
      activeSegmentStartRef.current = null;
    }
  }, [phase, isPaused]);

  const getSessionActiveSeconds = useCallback(() => {
    let ms = activeAccumMsRef.current;
    if (activeSegmentStartRef.current !== null) {
      ms += performance.now() - activeSegmentStartRef.current;
    }
    return Math.round(ms / 1000);
  }, []);

  const resetSession = useCallback(() => {
    setPhase('idle');
    setCurrentRound(1);
    setCurrentBreath(0);
    setRetentionTime(0);
    setIsPlaying(false);
    setIsPaused(false);
    setBreathSubPhase('idle');
    setRecoverySubPhase('idle');
    setRoundResults([]);
    setSessionStartTime(null);
    activeAccumMsRef.current = 0;
    activeSegmentStartRef.current = null;
  }, []);

  React.useEffect(() => {
    const isActive = ['breathing', 'retention', 'recovery'].includes(phase);
    window.dispatchEvent(new CustomEvent('zen-session-state', {
      detail: { active: isActive, isPaused, app: 'bubble' }
    }));
  }, [phase, isPaused]);

  React.useEffect(() => {
    const handlePauseSession = (e: Event) => {
      const detail = (e as CustomEvent<{ pause?: boolean; exit?: boolean }>).detail;
      if (detail?.exit) {
        // Hub confirmed exit (Block 2, audit finding 3): full session reset,
        // the same semantics Hydrocicle already had. Timers and audio stop
        // because resetSession() returns phase to 'idle' and clears
        // isPlaying/isPaused; without this, a "cancelled" session kept
        // running (unpaused) in its hidden view.
        resetSession();
        return;
      }
      if (typeof detail?.pause === 'boolean') {
        setIsPaused(detail.pause);
      }
    };
    window.addEventListener('zen-pause-session', handlePauseSession);
    return () => window.removeEventListener('zen-pause-session', handlePauseSession);
  }, [resetSession]);

  return (
    <SessionContext.Provider value={{
      phase, setPhase,
      currentRound, setCurrentRound,
      currentBreath, setCurrentBreath,
      retentionTime, setRetentionTime,
      isPlaying, setIsPlaying,
      isPaused, setIsPaused,
      togglePause, pauseSession, resumeSession,
      breathSubPhase, setBreathSubPhase,
      recoverySubPhase, setRecoverySubPhase,
      roundResults, setRoundResults,
      sessionStartTime, setSessionStartTime,
      getSessionActiveSeconds,
      resetSession
    }}>
      {children}
    </SessionContext.Provider>
  );
};

export const useSession = () => {
  const context = useContext(SessionContext);
  if (!context) throw new Error('useSession must be used within SessionProvider');
  return context;
};
