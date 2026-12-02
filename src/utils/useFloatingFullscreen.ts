import { useState, useRef, useEffect } from 'react';

export interface FloatingFullscreenOptions {
  pureMode?: boolean;
  allowEscExit?: boolean;
}

export function useFloatingFullscreen(
  isFullscreen: boolean,
  onExit: () => void,
  options: FloatingFullscreenOptions = {}
) {
  const { pureMode = false, allowEscExit = true } = options;
  const [showFloatingBar, setShowFloatingBar] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const hoverTimerRef = useRef<number | null>(null);
  const leaveTimerRef = useRef<number | null>(null);

  // When entering standard fullscreen, show a subtle floating hint pill for 2.5s, then fade out.
  // In pureMode, never show the hint pill or floating toolbar.
  useEffect(() => {
    if (isFullscreen && !pureMode) {
      setShowHint(true);
      const timer = window.setTimeout(() => setShowHint(false), 2500);
      return () => clearTimeout(timer);
    } else {
      setShowFloatingBar(false);
      setShowHint(false);
    }
  }, [isFullscreen, pureMode]);

  // Cleanup timers on unmount or mode change
  useEffect(() => {
    return () => {
      if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
      if (leaveTimerRef.current) clearTimeout(leaveTimerRef.current);
    };
  }, [pureMode]);

  // Handle ESC key to exit (unless disabled via esc=0 / lock=1)
  useEffect(() => {
    if (!isFullscreen || !allowEscExit) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onExit();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFullscreen, allowEscExit, onExit]);

  // Mouse enters the top trigger zone: wait 250ms dwell time before revealing
  const handleTopTriggerEnter = () => {
    if (pureMode) return;
    if (leaveTimerRef.current) {
      clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
    hoverTimerRef.current = window.setTimeout(() => {
      setShowFloatingBar(true);
    }, 250);
  };

  // Mouse leaves top trigger zone: cancel dwell timer or start hide grace period
  const handleTopTriggerLeave = () => {
    if (pureMode) return;
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    leaveTimerRef.current = window.setTimeout(() => {
      setShowFloatingBar(false);
    }, 500);
  };

  // Mouse enters the floating bar itself: keep it open
  const handleBarMouseEnter = () => {
    if (pureMode) return;
    if (leaveTimerRef.current) {
      clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
    setShowFloatingBar(true);
  };

  // Mouse leaves floating bar: grace period then hide
  const handleBarMouseLeave = () => {
    if (pureMode) return;
    leaveTimerRef.current = window.setTimeout(() => {
      setShowFloatingBar(false);
    }, 500);
  };

  return {
    showFloatingBar: pureMode ? false : showFloatingBar,
    showHint: pureMode ? false : showHint,
    handleTopTriggerEnter,
    handleTopTriggerLeave,
    handleBarMouseEnter,
    handleBarMouseLeave,
  };
}
