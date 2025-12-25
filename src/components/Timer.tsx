import { useState, useEffect, useRef, useCallback } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  getCurrentSession,
  startBreakSession,
  endBreakSession,
  calculateElapsedTime,
  resetCurrentDay,
  getDailyTotal,
  getCurrentWorkDay,
  calculateWorkTime,
  updateWorkDayStartTime,
} from "../lib/db";
import { isTauriAvailable } from "../lib/tauri-check";
import type { WorkDaySession } from "../types/break";
import Alert from "./Alert";

function formatTime(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  return `${hours.toString().padStart(2, "0")}:${minutes
    .toString()
    .padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
}

export default function Timer() {
  const [isRunning, setIsRunning] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [totalTodaySeconds, setTotalTodaySeconds] = useState(0);
  const [currentSessionId, setCurrentSessionId] = useState<number | null>(null);
  const [lastStartTime, setLastStartTime] = useState<string | null>(null);
  const [workDaySession, setWorkDaySession] = useState<WorkDaySession | null>(
    null
  );
  const [workTimeSeconds, setWorkTimeSeconds] = useState(0);
  const [isEditingWorkDayStart, setIsEditingWorkDayStart] = useState(false);
  const [editWorkDayStartTime, setEditWorkDayStartTime] = useState("");
  const [resetAlert, setResetAlert] = useState(false);
  const [errorAlert, setErrorAlert] = useState<{
    open: boolean;
    message: string;
  }>({ open: false, message: "" });
  const intervalRef = useRef<number | null>(null);
  const workTimeIntervalRef = useRef<number | null>(null);
  const workDaySessionRef = useRef<WorkDaySession | null>(null);
  const totalTodaySecondsRef = useRef<number>(0);
  const isRunningRef = useRef<boolean>(false);
  const elapsedSecondsRef = useRef<number>(0);

  // Define callbacks before useEffects that use them
  const updateElapsedTime = useCallback(async () => {
    if (!lastStartTime) return;

    try {
      const elapsed = await calculateElapsedTime(lastStartTime);
      setElapsedSeconds(elapsed);
    } catch (error) {
      console.error("Error calculating elapsed time:", error);
    }
  }, [lastStartTime]);

  const loadCurrentState = useCallback(async () => {
    try {
      // Check for active session
      const session = await getCurrentSession();
      if (session) {
        setIsRunning(true);
        setCurrentSessionId(session.id);
        setLastStartTime(session.start_time);
        const elapsed = await calculateElapsedTime(session.start_time);
        setElapsedSeconds(elapsed);
      }

      // Load today's total
      const today = new Date().toISOString().split("T")[0];
      const dailyTotal = await getDailyTotal(today);
      if (dailyTotal) {
        setTotalTodaySeconds(dailyTotal.total_seconds);
      }
    } catch (error) {
      console.error("Error loading current state:", error);
    }
  }, []);

  const loadWorkDay = useCallback(async () => {
    try {
      const session = await getCurrentWorkDay();
      setWorkDaySession(session);
    } catch (error) {
      console.error("Error loading work day:", error);
    }
  }, []);

  // Load current session and daily total on mount
  useEffect(() => {
    loadCurrentState();
    loadWorkDay();

    // Set up window focus listener to recalculate on app resume (only if Tauri is available)
    if (isTauriAvailable()) {
      try {
        const appWindow = getCurrentWindow();
        let unlistenFn: (() => void) | null = null;

        appWindow
          .onFocusChanged((focused) => {
            if (focused) {
              // App resumed - recalculate if timer was running
              loadCurrentState();
              loadWorkDay();
            }
          })
          .then((fn) => {
            unlistenFn = fn;
          });

        return () => {
          if (unlistenFn) {
            unlistenFn();
          }
        };
      } catch (error) {
        console.warn("Failed to set up window focus listener:", error);
      }
    }
  }, []);

  // Update elapsed time when running
  useEffect(() => {
    if (isRunning && lastStartTime) {
      // Update immediately
      updateElapsedTime();

      // Then update every second
      intervalRef.current = setInterval(() => {
        updateElapsedTime();
      }, 1000);
    } else {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    }

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [isRunning, lastStartTime, updateElapsedTime]);

  // Keep refs in sync with state
  useEffect(() => {
    workDaySessionRef.current = workDaySession;
  }, [workDaySession]);

  useEffect(() => {
    totalTodaySecondsRef.current = totalTodaySeconds;
  }, [totalTodaySeconds]);

  useEffect(() => {
    isRunningRef.current = isRunning;
  }, [isRunning]);

  useEffect(() => {
    elapsedSecondsRef.current = elapsedSeconds;
  }, [elapsedSeconds]);

  // Update work time when work day is active
  useEffect(() => {
    if (workDaySession) {
      // Update immediately
      const update = async () => {
        try {
          const currentBreakTime =
            totalTodaySecondsRef.current +
            (isRunningRef.current ? elapsedSecondsRef.current : 0);
          const workTime = await calculateWorkTime(
            workDaySession.start_time,
            currentBreakTime
          );
          setWorkTimeSeconds(workTime);
        } catch (error) {
          console.error("Error calculating work time:", error);
        }
      };
      update();

      // Then update every second
      workTimeIntervalRef.current = setInterval(async () => {
        if (workDaySessionRef.current) {
          try {
            const currentBreakTime =
              totalTodaySecondsRef.current +
              (isRunningRef.current ? elapsedSecondsRef.current : 0);
            const workTime = await calculateWorkTime(
              workDaySessionRef.current.start_time,
              currentBreakTime
            );
            setWorkTimeSeconds(workTime);
          } catch (error) {
            console.error("Error calculating work time:", error);
          }
        }
      }, 1000);
    } else {
      if (workTimeIntervalRef.current) {
        clearInterval(workTimeIntervalRef.current);
        workTimeIntervalRef.current = null;
      }
      setWorkTimeSeconds(0);
    }

    return () => {
      if (workTimeIntervalRef.current) {
        clearInterval(workTimeIntervalRef.current);
        workTimeIntervalRef.current = null;
      }
    };
  }, [workDaySession]);

  async function handleStartStop() {
    try {
      if (isRunning) {
        // Stop the break
        if (currentSessionId) {
          await endBreakSession(currentSessionId);
          setIsRunning(false);
          setCurrentSessionId(null);
          setLastStartTime(null);

          // Reload today's total
          const today = new Date().toISOString().split("T")[0];
          const dailyTotal = await getDailyTotal(today);
          if (dailyTotal) {
            setTotalTodaySeconds(dailyTotal.total_seconds);
          }

          // Work time will update automatically via useEffect
        }
      } else {
        // Start a new break
        const sessionId = await startBreakSession();
        const session = await getCurrentSession();
        if (session) {
          setIsRunning(true);
          setCurrentSessionId(sessionId);
          setLastStartTime(session.start_time);
          setElapsedSeconds(0);
        }
      }
    } catch (error) {
      console.error("Error toggling break:", error);
    }
  }

  async function handleReset() {
    setResetAlert(true);
  }

  async function confirmReset() {
    try {
      // End current session if running
      if (isRunning && currentSessionId) {
        await endBreakSession(currentSessionId);
      }

      // Reset today's data
      await resetCurrentDay();

      // Reset state
      setIsRunning(false);
      setCurrentSessionId(null);
      setLastStartTime(null);
      setElapsedSeconds(0);
      setTotalTodaySeconds(0);

      // Reload work day to update work time
      await loadWorkDay();
      setResetAlert(false);
    } catch (error) {
      console.error("Error resetting:", error);
      setResetAlert(false);
      setErrorAlert({
        open: true,
        message: "Failed to reset today's data. Please try again.",
      });
    }
  }

  function cancelReset() {
    setResetAlert(false);
  }

  function startEditWorkDayStart() {
    if (workDaySession) {
      const start = new Date(workDaySession.start_time);
      const startLocal = new Date(
        start.getTime() - start.getTimezoneOffset() * 60000
      );
      setEditWorkDayStartTime(startLocal.toISOString().slice(0, 16));
      setIsEditingWorkDayStart(true);
    }
  }

  function cancelEditWorkDayStart() {
    setIsEditingWorkDayStart(false);
    setEditWorkDayStartTime("");
  }

  async function saveEditWorkDayStart() {
    if (!workDaySession) return;

    try {
      const newStartTime = new Date(editWorkDayStartTime).toISOString();
      await updateWorkDayStartTime(workDaySession.date, newStartTime);
      setIsEditingWorkDayStart(false);
      setEditWorkDayStartTime("");
      await loadWorkDay();
    } catch (error) {
      console.error("Error updating work day start time:", error);
      setErrorAlert({
        open: true,
        message: "Failed to update work day start time. Please try again.",
      });
    }
  }

  const tauriAvailable = isTauriAvailable();

  const EIGHT_HOURS = 8 * 3600; // 28800 seconds
  const timeLeft = Math.max(0, EIGHT_HOURS - workTimeSeconds);
  const isWorkDayComplete = workTimeSeconds >= EIGHT_HOURS;

  return (
    <div
      className="max-w-md mx-auto w-full flex-grow flex flex-col relative h-full"
      style={{ backgroundColor: "var(--bg-dark)" }}
    >
      {/* Reset Alert */}
      <Alert
        isOpen={resetAlert}
        onClose={cancelReset}
        onConfirm={confirmReset}
        title="Reset Today's Data"
        message="Are you sure you want to reset today's break data? This will delete all break sessions for today."
        confirmText="Reset"
        cancelText="Cancel"
        variant="danger"
      />

      {/* Error Alert */}
      <Alert
        isOpen={errorAlert.open}
        onClose={() => setErrorAlert({ open: false, message: "" })}
        onConfirm={() => setErrorAlert({ open: false, message: "" })}
        title="Error"
        message={errorAlert.message}
        confirmText="OK"
        variant="danger"
      />

      {/* Tauri Warning Banner */}
      {!tauriAvailable && (
        <div
          className="m-4 p-4 rounded-lg text-sm"
          style={{
            backgroundColor: "var(--bg)",
            color: "var(--accent-warning)",
            boxShadow: "var(--shadow-m)",
            border: "1px solid var(--accent-warning)",
          }}
        >
          <p className="font-semibold mb-1">⚠️ Tauri Not Available</p>
          <p>
            This app requires Tauri to function properly. Please run it using:
          </p>
          <code
            className="block mt-2 p-2 rounded text-xs"
            style={{ backgroundColor: "var(--bg-dark)" }}
          >
            npm run tauri dev
          </code>
        </div>
      )}

      <main className="flex-grow p-4 flex flex-col gap-6 items-center justify-start pt-6 overflow-x-hidden">
        {/* Work Day Progress Card */}
        {workDaySession && (
          <div
            className="w-full rounded-2xl p-5"
            style={{
              backgroundColor: "var(--bg)",
              boxShadow: "var(--shadow-m)",
              border: "1px solid rgba(255, 255, 255, 0.05)",
            }}
          >
            <div className="flex justify-between items-center mb-4">
              <h3
                className="text-xs uppercase tracking-widest font-bold"
                style={{ color: "var(--text-secondary)", opacity: 0.8 }}
              >
                Work Day Progress
              </h3>
              <button
                onClick={startEditWorkDayStart}
                className="px-2 py-1 rounded text-xs"
                style={{
                  backgroundColor: "rgba(59, 130, 246, 0.1)",
                  color: "rgb(59, 130, 246)",
                  border: "1px solid rgba(59, 130, 246, 0.3)",
                }}
                title="Edit work day start time"
              >
                ✏️
              </button>
            </div>

            {isEditingWorkDayStart && (
              <div
                className="mb-4 space-y-3 p-3 rounded-lg"
                style={{ backgroundColor: "var(--bg-dark)" }}
              >
                <div className="flex flex-col gap-2">
                  <label
                    className="text-xs"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    Work Day Start Time
                  </label>
                  <input
                    type="datetime-local"
                    value={editWorkDayStartTime}
                    onChange={(e) => setEditWorkDayStartTime(e.target.value)}
                    className="px-3 py-2 rounded-lg text-sm"
                    style={{
                      backgroundColor: "var(--bg)",
                      color: "var(--text-primary)",
                      border: "1px solid rgba(255, 255, 255, 0.1)",
                    }}
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={saveEditWorkDayStart}
                    className="flex-1 px-3 py-2 rounded-lg text-sm font-medium"
                    style={{
                      backgroundColor: "var(--accent-primary)",
                      color: "white",
                    }}
                  >
                    Save
                  </button>
                  <button
                    onClick={cancelEditWorkDayStart}
                    className="flex-1 px-3 py-2 rounded-lg text-sm font-medium"
                    style={{
                      backgroundColor: "rgba(255, 255, 255, 0.1)",
                      color: "var(--text-primary)",
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
            <div className="flex justify-between items-center px-2">
              <div
                className="flex flex-col items-center w-1/2 border-r"
                style={{ borderColor: "rgba(255, 255, 255, 0.1)" }}
              >
                <span
                  className="text-[10px] uppercase tracking-wide mb-1"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Time Worked
                </span>
                <span
                  className="text-xl font-bold font-mono tracking-widest"
                  style={{
                    color: isWorkDayComplete
                      ? "var(--accent-success)"
                      : "var(--accent-primary)",
                  }}
                >
                  {formatTime(workTimeSeconds)}
                </span>
              </div>
              <div className="flex flex-col items-center w-1/2">
                <span
                  className="text-[10px] uppercase tracking-wide mb-1"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Time Left
                </span>
                <span
                  className="text-xl font-bold font-mono tracking-widest"
                  style={{ color: "var(--text-primary)" }}
                >
                  {formatTime(timeLeft)}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Total Break Time Today */}
        <div className="flex flex-col items-center mt-2">
          <h2
            className="text-xs font-semibold uppercase tracking-wider mb-2"
            style={{ color: "var(--text-secondary)" }}
          >
            Total Break Time Today
          </h2>
          <div
            className="text-4xl font-bold font-mono tracking-wider"
            style={{ color: "var(--text-primary)" }}
          >
            {formatTime(totalTodaySeconds + (isRunning ? elapsedSeconds : 0))}
          </div>
        </div>

        {/* Current Break Card */}
        <div
          className="w-full rounded-[2rem] p-6 flex flex-col gap-4 items-center mt-2 relative overflow-hidden"
          style={{
            backgroundColor: "var(--bg-light)",
            boxShadow: "var(--shadow-l)",
            border: "1px solid rgba(255, 255, 255, 0.1)",
          }}
        >
          <div className="flex flex-col items-center w-full mt-2">
            <div
              className="px-4 py-2 rounded-full flex items-center gap-2 mb-3"
              style={{
                backgroundColor: "rgba(0, 0, 0, 0.3)",
                border: "1px solid rgba(255, 255, 255, 0.05)",
              }}
            >
              <div
                className="w-2 h-2 rounded-full"
                style={{
                  backgroundColor: isRunning
                    ? "var(--accent-success)"
                    : "var(--text-tertiary)",
                  boxShadow: isRunning
                    ? "0 0 4px var(--accent-success)"
                    : "none",
                  animation: isRunning
                    ? "pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite"
                    : "none",
                }}
              ></div>
              <span
                className="text-xs uppercase tracking-widest font-bold"
                style={{ color: "var(--text-secondary)" }}
              >
                {isRunning ? "On break" : "Not on break"}
              </span>
            </div>
            <div
              className="font-bold font-mono tracking-tighter tabular-nums text-center"
              style={{
                color: "var(--accent-primary)",
                fontSize: "clamp(3rem, 12vw, 4.5rem)",
                lineHeight: "1.1",
                maxWidth: "100%",
                overflow: "hidden",
              }}
            >
              {formatTime(elapsedSeconds)}
            </div>
          </div>

          <div className="w-full flex flex-col gap-3 mt-2">
            {/* Start/Stop Button */}
            <button
              onClick={handleStartStop}
              className="w-full py-4 px-6 rounded-2xl text-xl font-bold text-white transform transition-all duration-200 active:scale-[0.98] flex items-center justify-center gap-3"
              style={{
                background: isRunning
                  ? "linear-gradient(to bottom, oklch(0.7 0.2 25), oklch(0.55 0.2 25))"
                  : "linear-gradient(to bottom, oklch(0.7 0.2 150), oklch(0.55 0.2 150))",
                boxShadow: isRunning ? "var(--shadow-m)" : "var(--shadow-m)",
                borderTop: "1px solid rgba(255, 255, 255, 0.2)",
              }}
              onMouseEnter={(e) => {
                if (isRunning) {
                  e.currentTarget.style.background =
                    "linear-gradient(to bottom, oklch(0.75 0.2 25), oklch(0.6 0.2 25))";
                } else {
                  e.currentTarget.style.background =
                    "linear-gradient(to bottom, oklch(0.75 0.2 150), oklch(0.6 0.2 150))";
                }
              }}
              onMouseLeave={(e) => {
                if (isRunning) {
                  e.currentTarget.style.background =
                    "linear-gradient(to bottom, oklch(0.7 0.2 25), oklch(0.55 0.2 25))";
                } else {
                  e.currentTarget.style.background =
                    "linear-gradient(to bottom, oklch(0.7 0.2 150), oklch(0.55 0.2 150))";
                }
              }}
            >
              <span className="text-3xl">{isRunning ? "⏸" : "▶"}</span>
              <span>{isRunning ? "Stop Break" : "Start Break"}</span>
            </button>

            {/* Reset Button */}
            <button
              onClick={handleReset}
              className="w-full py-4 px-6 rounded-2xl text-lg font-medium transform transition-all duration-200 active:scale-[0.98]"
              style={{
                backgroundColor: "rgba(255, 255, 255, 0.05)",
                color: "var(--text-primary)",
                border: "1px solid rgba(255, 255, 255, 0.05)",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor =
                  "rgba(255, 255, 255, 0.1)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor =
                  "rgba(255, 255, 255, 0.05)";
              }}
            >
              Reset Today
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
