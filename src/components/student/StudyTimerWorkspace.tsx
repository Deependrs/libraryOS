"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, Pause, Play, RotateCcw, SkipForward, Volume2, VolumeX } from "lucide-react";
import { StudyTimer3DCanvas } from "@/components/student/StudyTimer3DCanvas";

type TimerMode = "FOCUS" | "SHORT_BREAK" | "LONG_BREAK" | "CUSTOM";

interface PersistedTimerState {
  mode: TimerMode;
  durationsMin: Record<TimerMode, number>;
  isRunning: boolean;
  endTimestampMs: number | null;
  remainingMsWhenPaused: number;
  completedFocusSessions: number;
  soundEnabled: boolean;
}

const STORAGE_KEY = "chapteratoz_study_timer_v1";

const DEFAULT_DURATIONS: Record<TimerMode, number> = {
  FOCUS: 25,
  SHORT_BREAK: 5,
  LONG_BREAK: 15,
  CUSTOM: 40,
};

const MODE_LABELS: Record<TimerMode, string> = {
  FOCUS: "Focus Session",
  SHORT_BREAK: "Short Break",
  LONG_BREAK: "Long Break",
  CUSTOM: "Custom Duration",
};

const MODE_COLORS: Record<TimerMode, string> = {
  FOCUS: "#365CFF",
  SHORT_BREAK: "#62B9F0",
  LONG_BREAK: "#7551E8",
  CUSTOM: "#F39A43",
};

function playOptionalCompletionChime() {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(523.25, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(783.99, ctx.currentTime + 0.25);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.65);
  } catch {
    // ignore audio playback restrictions
  }
}

export function StudyTimerWorkspace() {
  const [mode, setMode] = useState<TimerMode>("FOCUS");
  const [durationsMin, setDurationsMin] = useState<Record<TimerMode, number>>(DEFAULT_DURATIONS);
  const [isRunning, setIsRunning] = useState(false);
  const [endTimestampMs, setEndTimestampMs] = useState<number | null>(null);
  const [remainingMs, setRemainingMs] = useState(DEFAULT_DURATIONS.FOCUS * 60_000);
  const [completedFocusSessions, setCompletedFocusSessions] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [justCompletedMode, setJustCompletedMode] = useState<TimerMode | null>(null);
  const hydratedRef = useRef(false);

  // Restore saved timestamp-accurate session from localStorage
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as PersistedTimerState;
        if (parsed && parsed.durationsMin) {
          setMode(parsed.mode);
          setDurationsMin(parsed.durationsMin);
          setCompletedFocusSessions(Number(parsed.completedFocusSessions || 0));
          setSoundEnabled(Boolean(parsed.soundEnabled));
          if (parsed.isRunning && parsed.endTimestampMs) {
            const left = Math.max(0, parsed.endTimestampMs - Date.now());
            if (left > 0) {
              setEndTimestampMs(parsed.endTimestampMs);
              setRemainingMs(left);
              setIsRunning(true);
            } else {
              // Timer finished while tab was closed
              setIsRunning(false);
              setEndTimestampMs(null);
              setRemainingMs(0);
              setJustCompletedMode(parsed.mode);
              if (parsed.mode === "FOCUS" || parsed.mode === "CUSTOM") {
                setCompletedFocusSessions((prev) => prev + 1);
              }
            }
          } else {
            setRemainingMs(
              Math.max(
                0,
                parsed.remainingMsWhenPaused ?? parsed.durationsMin[parsed.mode] * 60_000
              )
            );
          }
        }
      }
    } catch {
      // ignore corrupted local storage
    } finally {
      hydratedRef.current = true;
    }
  }, []);

  // Persist timer state whenever controls change
  useEffect(() => {
    if (!hydratedRef.current) return;
    try {
      const payload: PersistedTimerState = {
        mode,
        durationsMin,
        isRunning,
        endTimestampMs,
        remainingMsWhenPaused: remainingMs,
        completedFocusSessions,
        soundEnabled,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage quota
    }
  }, [mode, durationsMin, isRunning, endTimestampMs, remainingMs, completedFocusSessions, soundEnabled]);

  // Accurate wall-clock Date.now() loop (resilient to JS throttling or inactive tabs)
  useEffect(() => {
    if (!isRunning || !endTimestampMs) return;

    const tick = () => {
      const left = Math.max(0, endTimestampMs - Date.now());
      setRemainingMs(left);
      if (left <= 0) {
        setIsRunning(false);
        setEndTimestampMs(null);
        setJustCompletedMode(mode);
        if (mode === "FOCUS" || mode === "CUSTOM") {
          setCompletedFocusSessions((c) => c + 1);
        }
        if (soundEnabled) {
          playOptionalCompletionChime();
        }
      }
    };

    tick();
    const id = window.setInterval(tick, 250);
    const onVisibility = () => {
      if (!document.hidden) tick();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [isRunning, endTimestampMs, mode, soundEnabled]);

  const totalDurationMs = Math.max(60_000, durationsMin[mode] * 60_000);
  const elapsedFraction = Math.min(1, Math.max(0, 1 - remainingMs / totalDurationMs));

  const formattedClock = useMemo(() => {
    const totalSec = Math.ceil(remainingMs / 1000);
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }, [remainingMs]);

  function selectMode(nextMode: TimerMode) {
    setIsRunning(false);
    setEndTimestampMs(null);
    setJustCompletedMode(null);
    setMode(nextMode);
    setRemainingMs(durationsMin[nextMode] * 60_000);
  }

  function handleStartOrResume() {
    setJustCompletedMode(null);
    const baseMs = remainingMs > 0 ? remainingMs : durationsMin[mode] * 60_000;
    setRemainingMs(baseMs);
    setEndTimestampMs(Date.now() + baseMs);
    setIsRunning(true);
  }

  function handlePause() {
    if (!endTimestampMs) return;
    setRemainingMs(Math.max(0, endTimestampMs - Date.now()));
    setEndTimestampMs(null);
    setIsRunning(false);
  }

  function handleReset() {
    setIsRunning(false);
    setEndTimestampMs(null);
    setJustCompletedMode(null);
    setRemainingMs(durationsMin[mode] * 60_000);
  }

  function handleSkip() {
    const nextMode: TimerMode = mode === "FOCUS" || mode === "CUSTOM" ? "SHORT_BREAK" : "FOCUS";
    selectMode(nextMode);
  }

  function handleDurationChange(nextMinutesRaw: number) {
    const mins = Math.max(1, Math.min(180, Math.round(nextMinutesRaw || 1)));
    setDurationsMin((prev) => ({ ...prev, [mode]: mins }));
    if (!isRunning) {
      setRemainingMs(mins * 60_000);
      setJustCompletedMode(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Mode Selector Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[1.75rem] border border-white/85 bg-white/70 backdrop-blur-xl p-3 sm:p-4 shadow-xs">
        <div className="flex flex-wrap gap-2">
          {(["FOCUS", "SHORT_BREAK", "LONG_BREAK", "CUSTOM"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => selectMode(m)}
              className={`rounded-full border px-4 py-2 text-xs font-bold transition ${
                mode === m
                  ? "border-[#365CFF] bg-[#365CFF] text-white shadow-xs"
                  : "border-[#E8E8E6] bg-white/85 text-[#646A75] hover:border-[#365CFF] hover:text-[#202B50]"
              }`}
            >
              {MODE_LABELS[m]}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 text-xs">
          <span className="rounded-full border border-[#E8E8E6] bg-white px-3.5 py-1.5 font-bold text-[#202B50]">
            Completed Sessions: <span className="text-[#365CFF]">{completedFocusSessions}</span>
          </span>
          <button
            type="button"
            onClick={() => setSoundEnabled((prev) => !prev)}
            aria-label={soundEnabled ? "Disable completion sound" : "Enable completion sound"}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#E8E8E6] bg-white px-3 font-semibold text-[#646A75] hover:text-[#202B50] transition"
          >
            {soundEnabled ? (
              <Volume2 className="h-4 w-4 text-[#365CFF]" />
            ) : (
              <VolumeX className="h-4 w-4" />
            )}
            <span className="hidden sm:inline">{soundEnabled ? "Chime On" : "Sound Off"}</span>
          </button>
        </div>
      </div>

      {/* Central Floating 3D Ring + Translucent Glass Clock Dial */}
      <div className="relative mx-auto max-w-2xl overflow-hidden rounded-[2.5rem] border border-white/85 bg-white/55 backdrop-blur-xl p-6 sm:p-10 shadow-[0_28px_72px_-26px_rgba(32,43,80,0.18)] min-h-[380px] sm:min-h-[430px] flex flex-col items-center justify-center text-center">
        <StudyTimer3DCanvas
          progress={elapsedFraction}
          isRunning={isRunning}
          modeColorHex={MODE_COLORS[mode]}
        />

        <div className="relative z-10 flex flex-col items-center gap-5 w-full max-w-md rounded-3xl border border-white/90 bg-white/72 backdrop-blur-md p-6 sm:p-8 shadow-sm">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#E8E8E6] bg-white px-3.5 py-1 font-mono text-[11px] font-bold uppercase tracking-wider text-[#365CFF]">
            {MODE_LABELS[mode]}
          </span>

          <div
            className="font-mono text-6xl sm:text-7xl font-extrabold tracking-tight tabular-nums text-[#202B50]"
            aria-live="off"
          >
            {formattedClock}
          </div>

          {/* Session Progress Bar */}
          <div className="w-full space-y-1.5">
            <div className="h-2 w-full overflow-hidden rounded-full bg-[#E8E8E6]">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${Math.round(elapsedFraction * 100)}%`,
                  backgroundColor: MODE_COLORS[mode],
                }}
              />
            </div>
            <div className="flex items-center justify-between font-mono text-[10px] font-semibold text-[#646A75]">
              <span>{Math.round(elapsedFraction * 100)}% Complete</span>
              <span>Target: {durationsMin[mode]} min</span>
            </div>
          </div>

          {justCompletedMode && (
            <div className="w-full rounded-2xl border border-[#C9EA45] bg-[#C9EA45]/25 px-4 py-3 text-xs font-bold text-[#202B50] flex flex-col gap-2">
              <div className="inline-flex items-center justify-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-[#365CFF]" />
                {MODE_LABELS[justCompletedMode]} Completed!
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => selectMode(justCompletedMode === "FOCUS" ? "SHORT_BREAK" : "FOCUS")}
                  className="rounded-full bg-[#365CFF] px-4 py-1.5 text-white hover:bg-[#2a4de0]"
                >
                  {justCompletedMode === "FOCUS" ? "Start 5m Break" : "Start Focus Session"}
                </button>
              </div>
            </div>
          )}

          {/* Primary Timer Controls */}
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            {!isRunning ? (
              <button
                type="button"
                onClick={handleStartOrResume}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-full bg-[#365CFF] px-7 text-sm font-bold text-white shadow-[0_12px_24px_-8px_rgba(54,92,255,0.5)] hover:bg-[#2a4de0] transition"
              >
                <Play className="h-4 w-4 fill-white" />
                {remainingMs > 0 && remainingMs < durationsMin[mode] * 60_000 ? "Resume" : "Start"}
              </button>
            ) : (
              <button
                type="button"
                onClick={handlePause}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-full bg-[#202B50] px-7 text-sm font-bold text-white hover:bg-[#365CFF] transition"
              >
                <Pause className="h-4 w-4" />
                Pause
              </button>
            )}

            <button
              type="button"
              onClick={handleReset}
              aria-label="Reset timer"
              className="inline-flex min-h-[46px] items-center gap-1.5 rounded-full border border-[#E8E8E6] bg-white px-4 text-xs font-bold text-[#202B50] hover:border-[#365CFF] transition"
            >
              <RotateCcw className="h-4 w-4" /> Reset
            </button>

            <button
              type="button"
              onClick={handleSkip}
              aria-label="Skip session"
              className="inline-flex min-h-[46px] items-center gap-1.5 rounded-full border border-[#E8E8E6] bg-white px-4 text-xs font-bold text-[#646A75] hover:border-[#7551E8] hover:text-[#202B50] transition"
            >
              <SkipForward className="h-4 w-4" /> Skip
            </button>
          </div>

          {/* Customisable Duration Control */}
          <div className="flex items-center justify-center gap-2.5 pt-2 border-t border-[#E8E8E6] w-full text-xs text-[#646A75]">
            <label htmlFor="timer-duration-mins" className="font-semibold">
              Set {MODE_LABELS[mode]} (mins):
            </label>
            <input
              id="timer-duration-mins"
              type="number"
              min={1}
              max={180}
              disabled={isRunning}
              value={durationsMin[mode]}
              onChange={(e) => handleDurationChange(Number(e.target.value))}
              className="w-20 rounded-xl border border-[#E8E8E6] bg-white px-2.5 py-1.5 text-center font-bold text-[#202B50] disabled:opacity-50"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
