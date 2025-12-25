import { useState, useEffect } from 'react';
import { getBreakHistory, deleteDay, deleteBreakSession, updateBreakSession } from '../lib/db';
import type { BreakHistoryItem, BreakSession } from '../types/break';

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
  const date = new Date(dateString + 'T00:00:00');
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Casablanca',
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const parts = formatter.formatToParts(date);
  const weekday = parts.find(p => p.type === 'weekday')?.value || '';
  const day = parts.find(p => p.type === 'day')?.value || '';
  const month = parts.find(p => p.type === 'month')?.value || '';
  const year = parts.find(p => p.type === 'year')?.value || '';
  return `${weekday} ${day}/${month}/${year}`;
}

function formatSessionTime(startTime: string, endTime: string | null, duration: number | null): string {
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
  return 'In progress';
}

export default function History() {
  const [history, setHistory] = useState<BreakHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingSession, setEditingSession] = useState<number | null>(null);
  const [editStartTime, setEditStartTime] = useState('');
  const [editEndTime, setEditEndTime] = useState('');

  useEffect(() => {
    loadHistory();
  }, []);

  async function loadHistory() {
    try {
      setLoading(true);
      const data = await getBreakHistory(30, 0);
      setHistory(data);
    } catch (error) {
      console.error('Error loading history:', error);
    } finally {
      setLoading(false);
    }
  }

  async function handleDeleteDay(date: string) {
    if (!confirm(`Are you sure you want to delete all data for ${formatDate(date)}? This cannot be undone.`)) {
      return;
    }
    
    try {
      await deleteDay(date);
      await loadHistory();
    } catch (error) {
      console.error('Error deleting day:', error);
      alert('Failed to delete day. Please try again.');
    }
  }

  async function handleDeleteSession(sessionId: number) {
    if (!confirm('Are you sure you want to delete this break session? This cannot be undone.')) {
      return;
    }
    
    try {
      await deleteBreakSession(sessionId);
      await loadHistory();
    } catch (error) {
      console.error('Error deleting session:', error);
      alert('Failed to delete session. Please try again.');
    }
  }

  function startEditSession(session: BreakSession) {
    setEditingSession(session.id);
    // Format times for datetime-local input (YYYY-MM-DDTHH:mm)
    const start = new Date(session.start_time);
    const startLocal = new Date(start.getTime() - start.getTimezoneOffset() * 60000);
    setEditStartTime(startLocal.toISOString().slice(0, 16));
    
    if (session.end_time) {
      const end = new Date(session.end_time);
      const endLocal = new Date(end.getTime() - end.getTimezoneOffset() * 60000);
      setEditEndTime(endLocal.toISOString().slice(0, 16));
    } else {
      setEditEndTime('');
    }
  }

  function cancelEdit() {
    setEditingSession(null);
    setEditStartTime('');
    setEditEndTime('');
  }

  async function saveEditSession(sessionId: number) {
    try {
      const newStartTime = new Date(editStartTime).toISOString();
      const newEndTime = editEndTime ? new Date(editEndTime).toISOString() : null;
      
      await updateBreakSession(sessionId, newStartTime, newEndTime);
      setEditingSession(null);
      setEditStartTime('');
      setEditEndTime('');
      await loadHistory();
    } catch (error) {
      console.error('Error updating session:', error);
      alert('Failed to update session. Please try again.');
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen" style={{ backgroundColor: 'var(--bg-dark)' }}>
        <div style={{ color: 'var(--text-secondary)' }}>Loading history...</div>
      </div>
    );
  }

  if (history.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen p-6" style={{ backgroundColor: 'var(--bg-dark)' }}>
        <div className="text-center">
          <p className="text-lg mb-2" style={{ color: 'var(--text-secondary)' }}>No break history yet</p>
          <p className="text-sm" style={{ color: 'var(--text-tertiary)' }}>Start tracking your breaks to see them here</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen p-4" style={{ backgroundColor: 'var(--bg-dark)' }}>
      <div className="max-w-2xl mx-auto">
        <h2 className="text-2xl font-bold mb-6 pt-4" style={{ color: 'var(--text-primary)' }}>Break History</h2>
        
        <div className="space-y-4">
          {history.map((item) => (
            <div
              key={item.date}
              className="rounded-xl p-6"
              style={{
                backgroundColor: 'var(--bg)',
                boxShadow: 'var(--shadow-m)'
              }}
            >
              {/* Daily Header */}
              <div 
                className="flex justify-between items-center mb-4 pb-3"
                style={{ borderBottom: '1px solid oklch(0.25 0 0)' }}
              >
                <div>
                  <h3 className="text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {formatDate(item.date)}
                  </h3>
                  <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                    {item.session_count} {item.session_count === 1 ? 'session' : 'sessions'}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xl font-bold" style={{ color: 'var(--accent-primary)' }}>
                    {formatTime(item.total_seconds)}
                  </p>
                  <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>Total</p>
                </div>
                <button
                  onClick={() => handleDeleteDay(item.date)}
                  className="ml-4 px-3 py-1.5 rounded-lg text-sm font-medium transition-all"
                  style={{
                    backgroundColor: 'rgba(239, 68, 68, 0.1)',
                    color: 'rgb(239, 68, 68)',
                    border: '1px solid rgba(239, 68, 68, 0.3)'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = 'rgba(239, 68, 68, 0.2)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = 'rgba(239, 68, 68, 0.1)';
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
                      backgroundColor: 'var(--bg-dark)',
                      boxShadow: 'var(--shadow-inset)'
                    }}
                  >
                    {editingSession === session.id ? (
                      <div className="space-y-3">
                        <div className="flex flex-col gap-2">
                          <label className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                            Start Time
                          </label>
                          <input
                            type="datetime-local"
                            value={editStartTime}
                            onChange={(e) => setEditStartTime(e.target.value)}
                            className="px-3 py-2 rounded-lg text-sm"
                            style={{
                              backgroundColor: 'var(--bg)',
                              color: 'var(--text-primary)',
                              border: '1px solid rgba(255, 255, 255, 0.1)'
                            }}
                          />
                        </div>
                        <div className="flex flex-col gap-2">
                          <label className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                            End Time (leave empty if in progress)
                          </label>
                          <input
                            type="datetime-local"
                            value={editEndTime}
                            onChange={(e) => setEditEndTime(e.target.value)}
                            className="px-3 py-2 rounded-lg text-sm"
                            style={{
                              backgroundColor: 'var(--bg)',
                              color: 'var(--text-primary)',
                              border: '1px solid rgba(255, 255, 255, 0.1)'
                            }}
                          />
                        </div>
                        <div className="flex gap-2">
                          <button
                            onClick={() => saveEditSession(session.id)}
                            className="flex-1 px-3 py-2 rounded-lg text-sm font-medium"
                            style={{
                              backgroundColor: 'var(--accent-primary)',
                              color: 'white'
                            }}
                          >
                            Save
                          </button>
                          <button
                            onClick={cancelEdit}
                            className="flex-1 px-3 py-2 rounded-lg text-sm font-medium"
                            style={{
                              backgroundColor: 'rgba(255, 255, 255, 0.1)',
                              color: 'var(--text-primary)'
                            }}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex justify-between items-center">
                        <div className="flex-1">
                          <div className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                            {new Date(session.start_time).toLocaleTimeString('en-GB', {
                              timeZone: 'Africa/Casablanca',
                              hour: '2-digit',
                              minute: '2-digit',
                              hour12: false,
                            })}
                            {session.end_time && (
                              <>
                                {' - '}
                                {new Date(session.end_time).toLocaleTimeString('en-GB', {
                                  timeZone: 'Africa/Casablanca',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                  hour12: false,
                                })}
                              </>
                            )}
                          </div>
                        </div>
                        <div className="text-sm font-semibold mr-2" style={{ color: 'var(--text-primary)' }}>
                          {formatSessionTime(session.start_time, session.end_time, session.duration_seconds)}
                        </div>
                        <div className="flex gap-1">
                          <button
                            onClick={() => startEditSession(session)}
                            className="px-2 py-1 rounded text-xs"
                            style={{
                              backgroundColor: 'rgba(59, 130, 246, 0.1)',
                              color: 'rgb(59, 130, 246)',
                              border: '1px solid rgba(59, 130, 246, 0.3)'
                            }}
                            title="Edit session"
                          >
                            ✏️
                          </button>
                          <button
                            onClick={() => handleDeleteSession(session.id)}
                            className="px-2 py-1 rounded text-xs"
                            style={{
                              backgroundColor: 'rgba(239, 68, 68, 0.1)',
                              color: 'rgb(239, 68, 68)',
                              border: '1px solid rgba(239, 68, 68, 0.3)'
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

