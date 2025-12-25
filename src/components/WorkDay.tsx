import { useState, useEffect } from "react";
import {
  startWorkDay,
  getCurrentWorkDay,
  getDailyTotal,
  calculateWorkTime,
  resetWorkDay,
  updateWorkDayStartTime,
  getCurrentSession,
  endBreakSession,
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

export default function WorkDay() {
  const [workDaySession, setWorkDaySession] = useState<WorkDaySession | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [dailyBreakTotal, setDailyBreakTotal] = useState<number>(0);
  const [workTimeSeconds, setWorkTimeSeconds] = useState<number>(0);
  const [isEditingStartTime, setIsEditingStartTime] = useState(false);
  const [editStartTime, setEditStartTime] = useState("");
  
  // Alert states
  const [resetWorkDayAlert, setResetWorkDayAlert] = useState(false);
  const [stopWorkDayAlert, setStopWorkDayAlert] = useState(false);
  const [errorAlert, setErrorAlert] = useState<{
    open: boolean;
    message: string;
  }>({ open: false, message: '' });

  useEffect(() => {
    loadWorkDay();
  }, []);

  async function loadWorkDay() {
    try {
      setLoading(true);
      const session = await getCurrentWorkDay();
      setWorkDaySession(session);

      // Load daily break total
      const today = new Date().toISOString().split("T")[0];
      const dailyTotal = await getDailyTotal(today);
      if (dailyTotal) {
        setDailyBreakTotal(dailyTotal.total_seconds);
      } else {
        setDailyBreakTotal(0);
      }

      // Calculate work time if work day is active
      if (session) {
        const workTime = await calculateWorkTime(
          session.start_time,
          dailyTotal?.total_seconds || 0
        );
        setWorkTimeSeconds(workTime);
      } else {
        setWorkTimeSeconds(0);
      }
    } catch (error) {
      console.error("Error loading work day:", error);
    } finally {
      setLoading(false);
    }
  }

  // Update work time periodically when work day is active
  useEffect(() => {
    if (!workDaySession) return;

    const updateWorkTime = async () => {
      try {
        const today = new Date().toISOString().split("T")[0];
        const dailyTotal = await getDailyTotal(today);
        const breakTime = dailyTotal?.total_seconds || 0;
        const workTime = await calculateWorkTime(
          workDaySession.start_time,
          breakTime
        );
        setWorkTimeSeconds(workTime);
      } catch (error) {
        console.error("Error updating work time:", error);
      }
    };

    // Update immediately
    updateWorkTime();

    // Update every second
    const interval = setInterval(updateWorkTime, 1000);

    return () => clearInterval(interval);
  }, [workDaySession]);

  async function handleStartWorkDay() {
    try {
      await startWorkDay();
      await loadWorkDay();
    } catch (error) {
      console.error("Error starting work day:", error);
    }
  }

  async function handleResetWorkDay() {
    setResetWorkDayAlert(true);
  }

  async function confirmResetWorkDay() {
    try {
      await resetWorkDay();
      await loadWorkDay();
      setResetWorkDayAlert(false);
    } catch (error) {
      console.error("Error resetting work day:", error);
      setResetWorkDayAlert(false);
      setErrorAlert({ open: true, message: "Failed to reset work day. Please try again." });
    }
  }

  function cancelResetWorkDay() {
    setResetWorkDayAlert(false);
  }

  async function handleStopWorkDay() {
    setStopWorkDayAlert(true);
  }

  async function confirmStopWorkDay() {
    try {
      // First, stop any running break session
      const currentSession = await getCurrentSession();
      if (currentSession) {
        await endBreakSession(currentSession.id);
      }
      
      // Then end the work day
      await resetWorkDay();
      await loadWorkDay();
      setStopWorkDayAlert(false);
    } catch (error) {
      console.error("Error stopping work day:", error);
      setStopWorkDayAlert(false);
      setErrorAlert({ open: true, message: "Failed to stop work day. Please try again." });
    }
  }

  function cancelStopWorkDay() {
    setStopWorkDayAlert(false);
  }

  function startEditStartTime() {
    if (workDaySession) {
      const start = new Date(workDaySession.start_time);
      const startLocal = new Date(start.getTime() - start.getTimezoneOffset() * 60000);
      setEditStartTime(startLocal.toISOString().slice(0, 16));
      setIsEditingStartTime(true);
    }
  }

  function cancelEditStartTime() {
    setIsEditingStartTime(false);
    setEditStartTime("");
  }

  async function saveEditStartTime() {
    if (!workDaySession) return;
    
    try {
      const newStartTime = new Date(editStartTime).toISOString();
      await updateWorkDayStartTime(workDaySession.date, newStartTime);
      setIsEditingStartTime(false);
      setEditStartTime("");
      await loadWorkDay();
    } catch (error) {
      console.error("Error updating work day start time:", error);
      setErrorAlert({ open: true, message: "Failed to update work day start time. Please try again." });
    }
  }

  const tauriAvailable = isTauriAvailable();

  if (loading) {
    return (
      <div
        className="flex items-center justify-center min-h-screen"
        style={{ backgroundColor: "var(--bg-dark)" }}
      >
        <div style={{ color: "var(--text-secondary)" }}>Loading...</div>
      </div>
    );
  }

  return (
    <div
      className="flex flex-col items-center justify-center min-h-screen p-6"
      style={{ backgroundColor: "var(--bg-dark)" }}
    >
      {/* Reset Work Day Alert */}
      <Alert
        isOpen={resetWorkDayAlert}
        onClose={cancelResetWorkDay}
        onConfirm={confirmResetWorkDay}
        title="Reset Work Day"
        message="Are you sure you want to reset/end the current work day? This cannot be undone."
        confirmText="Reset"
        cancelText="Cancel"
        variant="danger"
      />
      
      {/* Stop Work Day Alert */}
      <Alert
        isOpen={stopWorkDayAlert}
        onClose={cancelStopWorkDay}
        onConfirm={confirmStopWorkDay}
        title="Stop Work Day"
        message="Are you sure you want to stop the work day? This will end the work day and stop any running break timer."
        confirmText="Stop"
        cancelText="Cancel"
        variant="warning"
      />
      
      {/* Error Alert */}
      <Alert
        isOpen={errorAlert.open}
        onClose={() => setErrorAlert({ open: false, message: '' })}
        onConfirm={() => setErrorAlert({ open: false, message: '' })}
        title="Error"
        message={errorAlert.message}
        confirmText="OK"
        variant="danger"
      />
      
      <div className="w-full max-w-md">
        {/* Tauri Warning Banner */}
        {!tauriAvailable && (
          <div
            className="mb-4 p-4 rounded-lg text-sm"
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

        <div
          className="rounded-3xl p-8 mb-6"
          style={{
            backgroundColor: "var(--bg)",
            boxShadow: "var(--shadow-l)",
          }}
        >
          {workDaySession ? (
            <div className="text-center">
              <div className="flex justify-between items-center mb-2">
                <p
                  className="text-sm"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Work Day Started
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={startEditStartTime}
                    className="px-2 py-1 rounded text-xs"
                    style={{
                      backgroundColor: "rgba(59, 130, 246, 0.1)",
                      color: "rgb(59, 130, 246)",
                      border: "1px solid rgba(59, 130, 246, 0.3)",
                    }}
                    title="Edit start time"
                  >
                    ✏️
                  </button>
                  <button
                    onClick={handleResetWorkDay}
                    className="px-2 py-1 rounded text-xs"
                    style={{
                      backgroundColor: "rgba(239, 68, 68, 0.1)",
                      color: "rgb(239, 68, 68)",
                      border: "1px solid rgba(239, 68, 68, 0.3)",
                    }}
                    title="Reset/End work day"
                  >
                    Reset
                  </button>
                </div>
              </div>
              
              {isEditingStartTime ? (
                <div className="mb-6 space-y-3">
                  <div className="flex flex-col gap-2">
                    <label className="text-xs text-left" style={{ color: "var(--text-secondary)" }}>
                      Start Time
                    </label>
                    <input
                      type="datetime-local"
                      value={editStartTime}
                      onChange={(e) => setEditStartTime(e.target.value)}
                      className="px-3 py-2 rounded-lg text-sm w-full"
                      style={{
                        backgroundColor: "var(--bg-dark)",
                        color: "var(--text-primary)",
                        border: "1px solid rgba(255, 255, 255, 0.1)",
                      }}
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={saveEditStartTime}
                      className="flex-1 px-3 py-2 rounded-lg text-sm font-medium"
                      style={{
                        backgroundColor: "var(--accent-primary)",
                        color: "white",
                      }}
                    >
                      Save
                    </button>
                    <button
                      onClick={cancelEditStartTime}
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
              ) : (
                <p
                  className="text-lg mb-6"
                  style={{ color: "var(--text-primary)" }}
                >
                  {new Date(workDaySession.start_time).toLocaleTimeString(
                    "en-GB",
                    {
                      hour: "2-digit",
                      minute: "2-digit",
                      hour12: false,
                    }
                  )}
                </p>
              )}

              {/* Work Time Display */}
              <div
                className="mb-4 p-4 rounded-xl"
                style={{ backgroundColor: "var(--bg-dark)" }}
              >
                <p
                  className="text-xs mb-2"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Time Worked
                </p>
                <p
                  className="text-3xl font-bold mb-1"
                  style={{ color: "var(--accent-primary)" }}
                >
                  {formatTime(workTimeSeconds)}
                </p>
                <p
                  className="text-xs"
                  style={{ color: "var(--text-tertiary)" }}
                >
                  of 8 hours
                </p>
              </div>

              {/* Break Time Display */}
              <div
                className="mb-4 p-4 rounded-xl"
                style={{ backgroundColor: "var(--bg-dark)" }}
              >
                <p
                  className="text-xs mb-2"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Break Time Today
                </p>
                <p
                  className="text-2xl font-semibold"
                  style={{ color: "var(--accent-warning)" }}
                >
                  {formatTime(dailyBreakTotal)}
                </p>
              </div>

              {/* Progress Indicator */}
              <div className="mt-4">
                <div
                  className="w-full h-2 rounded-full mb-2"
                  style={{ backgroundColor: "var(--bg-light)" }}
                >
                  <div
                    className="h-2 rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.min(
                        100,
                        (workTimeSeconds / (8 * 3600)) * 100
                      )}%`,
                      backgroundColor:
                        workTimeSeconds >= 8 * 3600
                          ? "var(--accent-success)"
                          : "var(--accent-primary)",
                    }}
                  />
                </div>
                <p
                  className="text-xs"
                  style={{ color: "var(--text-tertiary)" }}
                >
                  {Math.round((workTimeSeconds / (8 * 3600)) * 100)}% Complete
                </p>
              </div>

              <p
                className="text-sm mt-4 mb-6"
                style={{ color: "var(--text-tertiary)" }}
              >
                Your work day is active. Check the Timer tab to see your
                progress.
              </p>

              {/* Stop Work Day Button */}
              <button
                onClick={handleStopWorkDay}
                className="w-full py-4 px-6 rounded-2xl text-lg font-bold text-white transform transition-all duration-200 active:scale-[0.98] flex items-center justify-center gap-2"
                style={{
                  background: "linear-gradient(to bottom, oklch(0.7 0.2 25), oklch(0.55 0.2 25))",
                  boxShadow: "var(--shadow-m)",
                  borderTop: "1px solid rgba(255, 255, 255, 0.2)",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background =
                    "linear-gradient(to bottom, oklch(0.75 0.2 25), oklch(0.6 0.2 25))";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background =
                    "linear-gradient(to bottom, oklch(0.7 0.2 25), oklch(0.55 0.2 25))";
                }}
              >
                <span className="text-2xl">⏹</span>
                <span>Stop Work Day</span>
              </button>
            </div>
          ) : (
            <div className="text-center">
              <p
                className="text-lg mb-6"
                style={{ color: "var(--text-primary)" }}
              >
                Start Your Work Day
              </p>
              <p
                className="text-sm mb-8"
                style={{ color: "var(--text-secondary)" }}
              >
                Click the button below to start tracking your 8-hour work day.
                Break time will be automatically subtracted.
              </p>
              <button
                onClick={handleStartWorkDay}
                className="w-full py-6 rounded-2xl text-2xl font-bold text-white transform transition-all duration-200 active:scale-95"
                style={{
                  boxShadow: "var(--shadow-m)",
                  background:
                    "linear-gradient(to bottom, oklch(0.7 0.2 264), oklch(0.55 0.2 264))",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background =
                    "linear-gradient(to bottom, oklch(0.75 0.2 264), oklch(0.6 0.2 264))";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background =
                    "linear-gradient(to bottom, oklch(0.7 0.2 264), oklch(0.55 0.2 264))";
                }}
              >
                Start Work Day
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
