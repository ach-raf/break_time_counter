import { useState, useEffect } from "react";
import {
  getBreakHistory,
  deleteDay,
  deleteBreakSession,
  updateBreakSession,
  getCurrentSession,
  endBreakSession,
} from "../lib/db";
import type { BreakHistoryItem, BreakSession } from "../types/break";
import Alert from "./Alert";

function formatTime(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;

  if (hours > 0) {
    return `${hours}h ${minutes}m ${secs}s`;
  } else if (minutes > 0) {
    return `${minutes}m ${secs}s`;
  } else {
    return `${secs}s`;
  }
}

function formatDate(dateString: string): string {
  const date = new Date(dateString + "T00:00:00");
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Casablanca",
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  const parts = formatter.formatToParts(date);
  const weekday = parts.find((p) => p.type === "weekday")?.value || "";
  const day = parts.find((p) => p.type === "day")?.value || "";
  const month = parts.find((p) => p.type === "month")?.value || "";
  const year = parts.find((p) => p.type === "year")?.value || "";
  return `${weekday} ${day}/${month}/${year}`;
}

function formatSessionTime(
  startTime: string,
  endTime: string | null,
  duration: number | null
): string {
  if (duration !== null) {
    return formatTime(duration);
  }
  if (endTime) {
    // Calculate from timestamps if duration not set
    const start = new Date(startTime);
    const end = new Date(endTime);
    const diff = Math.floor((end.getTime() - start.getTime()) / 1000);
    return formatTime(diff);
  }
  return "In progress";
}

export default function History() {
  const [history, setHistory] = useState<BreakHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingSession, setEditingSession] = useState<number | null>(null);
  const [editStartTime, setEditStartTime] = useState("");
  const [editEndTime, setEditEndTime] = useState("");
  const [alertOpen, setAlertOpen] = useState(false);
  const [alertData, setAlertData] = useState<{
    date: string;
    isToday: boolean;
    hasCurrentSession: boolean;
  } | null>(null);

  // Alert state for error messages and confirmations
  const [errorAlert, setErrorAlert] = useState<{
    open: boolean;
    message: string;
  }>({ open: false, message: "" });

  const [deleteSessionAlert, setDeleteSessionAlert] = useState<{
    open: boolean;
    sessionId: number | null;
  }>({ open: false, sessionId: null });

  useEffect(() => {
    loadHistory();
  }, []);

  async function loadHistory() {
    try {
      setLoading(true);
      const data = await getBreakHistory(30, 0);
      setHistory(data);
    } catch (error) {
      console.error("Error loading history:", error);
    } finally {
      setLoading(false);
    }
  }

  async function handleDeleteDay(date: string) {
    // Check if this is today's date
    const today = new Date().toISOString().split("T")[0];
    const isToday = date === today;

    // Check if there's a current active session
    let hasCurrentSession = false;
    let currentSession = null;
    if (isToday) {
      try {
        currentSession = await getCurrentSession();
        hasCurrentSession = currentSession !== null;
      } catch (error) {
        console.error("Error checking current session:", error);
      }
    }

    // Set up alert data
    setAlertData({
      date,
      isToday,
      hasCurrentSession,
    });
    setAlertOpen(true);
  }

  async function confirmDeleteDay() {
    if (!alertData) return;

    try {
      const { date, isToday, hasCurrentSession } = alertData;

      // If deleting today and there's an active session, end it first
      if (isToday && hasCurrentSession) {
        const currentSession = await getCurrentSession();
        if (currentSession) {
          await endBreakSession(currentSession.id);
        }
      }

      // Delete the day
      await deleteDay(date);

      // Reload history
      await loadHistory();

      // Close alert
      setAlertOpen(false);
      setAlertData(null);

      // Trigger a page reload to update the Timer component
      // This ensures the Timer component reflects the deleted state
      if (isToday) {
        window.location.reload();
      }
    } catch (error) {
      console.error("Error deleting day:", error);
      setAlertOpen(false);
      setAlertData(null);
      setErrorAlert({
        open: true,
        message: "Failed to delete day. Please try again.",
      });
    }
  }

  function cancelDeleteDay() {
    setAlertOpen(false);
    setAlertData(null);
  }

  async function handleDeleteSession(sessionId: number) {
    setDeleteSessionAlert({ open: true, sessionId });
  }

  async function confirmDeleteSession() {
    if (!deleteSessionAlert.sessionId) return;

    try {
      await deleteBreakSession(deleteSessionAlert.sessionId);
      await loadHistory();
      setDeleteSessionAlert({ open: false, sessionId: null });
    } catch (error) {
      console.error("Error deleting session:", error);
      setDeleteSessionAlert({ open: false, sessionId: null });
      setErrorAlert({
        open: true,
        message: "Failed to delete session. Please try again.",
      });
    }
  }

  function cancelDeleteSession() {
    setDeleteSessionAlert({ open: false, sessionId: null });
  }

  function startEditSession(session: BreakSession) {
    setEditingSession(session.id);
    // Format times for datetime-local input (YYYY-MM-DDTHH:mm)
    const start = new Date(session.start_time);
    const startLocal = new Date(
      start.getTime() - start.getTimezoneOffset() * 60000
    );
    setEditStartTime(startLocal.toISOString().slice(0, 16));

    if (session.end_time) {
      const end = new Date(session.end_time);
      const endLocal = new Date(
        end.getTime() - end.getTimezoneOffset() * 60000
      );
      setEditEndTime(endLocal.toISOString().slice(0, 16));
    } else {
      setEditEndTime("");
    }
  }

  function cancelEdit() {
    setEditingSession(null);
    setEditStartTime("");
    setEditEndTime("");
  }

  async function saveEditSession(sessionId: number) {
    try {
      const newStartTime = new Date(editStartTime).toISOString();
      const newEndTime = editEndTime
        ? new Date(editEndTime).toISOString()
        : null;

      await updateBreakSession(sessionId, newStartTime, newEndTime);
      setEditingSession(null);
      setEditStartTime("");
      setEditEndTime("");
      await loadHistory();
    } catch (error) {
      console.error("Error updating session:", error);
      setErrorAlert({
        open: true,
        message: "Failed to update session. Please try again.",
      });
    }
  }

  if (loading) {
    return (
      <div
        className="flex items-center justify-center min-h-screen"
        style={{ backgroundColor: "var(--bg-dark)" }}
      >
        <div style={{ color: "var(--text-secondary)" }}>Loading history...</div>
      </div>
    );
  }

  if (history.length === 0) {
    return (
      <div
        className="flex flex-col items-center justify-center min-h-screen p-6"
        style={{ backgroundColor: "var(--bg-dark)" }}
      >
        <div className="text-center">
          <p
            className="text-lg mb-2"
            style={{ color: "var(--text-secondary)" }}
          >
            No break history yet
          </p>
          <p className="text-sm" style={{ color: "var(--text-tertiary)" }}>
            Start tracking your breaks to see them here
          </p>
        </div>
      </div>
    );
  }

  // Build alert message
  const getAlertMessage = () => {
    if (!alertData) return "";

    const { date, isToday, hasCurrentSession } = alertData;
    const dateFormatted = formatDate(date);

    let message = `You are about to delete all data for ${dateFormatted}.\n\n`;
    message += `This will permanently delete:\n`;
    message += `• All break sessions for this day\n`;
    message += `• The daily total for this day\n`;
    message += `• The work day session for this day\n\n`;

    if (isToday && hasCurrentSession) {
      message += `⚠️ WARNING: This is today's date and you have an active break session running. `;
      message += `The current session will be stopped and deleted immediately.\n\n`;
    } else if (isToday) {
      message += `⚠️ NOTE: This is today's date. Any data for today will be permanently removed.\n\n`;
    }

    message += `This action cannot be undone.`;

    return message;
  };

  return (
    <div
      className="min-h-screen p-4"
      style={{ backgroundColor: "var(--bg-dark)" }}
    >
      {/* Delete Day Alert */}
      <Alert
        isOpen={alertOpen}
        onClose={cancelDeleteDay}
        onConfirm={confirmDeleteDay}
        title="Delete Day Data"
        message={getAlertMessage()}
        confirmText="Delete"
        cancelText="Cancel"
        variant="danger"
      />

      {/* Delete Session Alert */}
      <Alert
        isOpen={deleteSessionAlert.open}
        onClose={cancelDeleteSession}
        onConfirm={confirmDeleteSession}
        title="Delete Break Session"
        message="Are you sure you want to delete this break session? This cannot be undone."
        confirmText="Delete"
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

      <div className="max-w-2xl mx-auto">
        <h2
          className="text-2xl font-bold mb-6 pt-4"
          style={{ color: "var(--text-primary)" }}
        >
          Break History
        </h2>

        <div className="space-y-4">
          {history.map((item) => (
            <div
              key={item.date}
              className="rounded-xl p-6"
              style={{
                backgroundColor: "var(--bg)",
                boxShadow: "var(--shadow-m)",
              }}
            >
              {/* Daily Header */}
              <div
                className="flex justify-between items-center mb-4 pb-3"
                style={{ borderBottom: "1px solid oklch(0.25 0 0)" }}
              >
                <div>
                  <h3
                    className="text-lg font-semibold"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {formatDate(item.date)}
                  </h3>
                  <p
                    className="text-sm"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    {item.session_count}{" "}
                    {item.session_count === 1 ? "session" : "sessions"}
                  </p>
                </div>
                <div className="text-right">
                  <p
                    className="text-xl font-bold"
                    style={{ color: "var(--accent-primary)" }}
                  >
                    {formatTime(item.total_seconds)}
                  </p>
                  <p
                    className="text-xs"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    Total
                  </p>
                </div>
                <button
                  onClick={() => handleDeleteDay(item.date)}
                  className="ml-4 px-3 py-1.5 rounded-lg text-sm font-medium transition-all"
                  style={{
                    backgroundColor: "rgba(239, 68, 68, 0.1)",
                    color: "rgb(239, 68, 68)",
                    border: "1px solid rgba(239, 68, 68, 0.3)",
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor =
                      "rgba(239, 68, 68, 0.2)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor =
                      "rgba(239, 68, 68, 0.1)";
                  }}
                >
                  Delete Day
                </button>
              </div>

              {/* Sessions List */}
              <div className="space-y-2">
                {item.sessions.map((session) => (
                  <div
                    key={session.id}
                    className="py-2 px-3 rounded-lg"
                    style={{
                      backgroundColor: "var(--bg-dark)",
                      boxShadow: "var(--shadow-inset)",
                    }}
                  >
                    {editingSession === session.id ? (
                      <div className="space-y-3">
                        <div className="flex flex-col gap-2">
                          <label
                            className="text-xs"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            Start Time
                          </label>
                          <input
                            type="datetime-local"
                            value={editStartTime}
                            onChange={(e) => setEditStartTime(e.target.value)}
                            className="px-3 py-2 rounded-lg text-sm"
                            style={{
                              backgroundColor: "var(--bg)",
                              color: "var(--text-primary)",
                              border: "1px solid rgba(255, 255, 255, 0.1)",
                            }}
                          />
                        </div>
                        <div className="flex flex-col gap-2">
                          <label
                            className="text-xs"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            End Time (leave empty if in progress)
                          </label>
                          <input
                            type="datetime-local"
                            value={editEndTime}
                            onChange={(e) => setEditEndTime(e.target.value)}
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
                            onClick={() => saveEditSession(session.id)}
                            className="flex-1 px-3 py-2 rounded-lg text-sm font-medium"
                            style={{
                              backgroundColor: "var(--accent-primary)",
                              color: "white",
                            }}
                          >
                            Save
                          </button>
                          <button
                            onClick={cancelEdit}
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
                      <div className="flex justify-between items-center">
                        <div className="flex-1">
                          <div
                            className="text-sm"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            {new Date(session.start_time).toLocaleTimeString(
                              "en-GB",
                              {
                                timeZone: "Africa/Casablanca",
                                hour: "2-digit",
                                minute: "2-digit",
                                hour12: false,
                              }
                            )}
                            {session.end_time && (
                              <>
                                {" - "}
                                {new Date(session.end_time).toLocaleTimeString(
                                  "en-GB",
                                  {
                                    timeZone: "Africa/Casablanca",
                                    hour: "2-digit",
                                    minute: "2-digit",
                                    hour12: false,
                                  }
                                )}
                              </>
                            )}
                          </div>
                        </div>
                        <div
                          className="text-sm font-semibold mr-2"
                          style={{ color: "var(--text-primary)" }}
                        >
                          {formatSessionTime(
                            session.start_time,
                            session.end_time,
                            session.duration_seconds
                          )}
                        </div>
                        <div className="flex gap-1">
                          <button
                            onClick={() => startEditSession(session)}
                            className="px-2 py-1 rounded text-xs"
                            style={{
                              backgroundColor: "rgba(59, 130, 246, 0.1)",
                              color: "rgb(59, 130, 246)",
                              border: "1px solid rgba(59, 130, 246, 0.3)",
                            }}
                            title="Edit session"
                          >
                            ✏️
                          </button>
                          <button
                            onClick={() => handleDeleteSession(session.id)}
                            className="px-2 py-1 rounded text-xs"
                            style={{
                              backgroundColor: "rgba(239, 68, 68, 0.1)",
                              color: "rgb(239, 68, 68)",
                              border: "1px solid rgba(239, 68, 68, 0.3)",
                            }}
                            title="Delete session"
                          >
                            🗑️
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
