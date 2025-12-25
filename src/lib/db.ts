import Database from "@tauri-apps/plugin-sql";
import { invoke } from "@tauri-apps/api/core";
import type {
  BreakSession,
  DailyTotal,
  BreakHistoryItem,
  WorkDaySession,
} from "../types/break";
import { isTauriAvailable } from "./tauri-check";

let db: Database | null = null;

export async function initDatabase(): Promise<Database> {
  if (!isTauriAvailable()) {
    throw new Error(
      'Tauri is not available. Please run the app using "npm run tauri dev" instead of "npm run dev"'
    );
  }
  if (!db) {
    db = await Database.load("sqlite:break_counter.db");
  }
  return db;
}

export async function startBreakSession(): Promise<number> {
  const database = await initDatabase();
  let timestamp: string;
  if (isTauriAvailable()) {
    timestamp = await invoke<string>("get_current_utc_timestamp");
  } else {
    // Fallback: use JavaScript Date
    timestamp = new Date().toISOString();
  }
  const date = timestamp.split("T")[0]; // Extract YYYY-MM-DD from ISO timestamp

  const result = await database.execute(
    "INSERT INTO break_sessions (start_time, date) VALUES ($1, $2)",
    [timestamp, date]
  );

  return result.lastInsertId as number;
}

export async function endBreakSession(sessionId: number): Promise<void> {
  const database = await initDatabase();
  let endTime: string;
  if (isTauriAvailable()) {
    endTime = await invoke<string>("get_current_utc_timestamp");
  } else {
    // Fallback: use JavaScript Date
    endTime = new Date().toISOString();
  }

  const session = await getSessionById(sessionId);
  if (!session) {
    throw new Error("Session not found");
  }

  let duration: number;
  if (isTauriAvailable()) {
    duration = await invoke<number>("parse_and_calculate_duration", {
      start: session.start_time,
      end: endTime,
    });
  } else {
    // Fallback: calculate in JavaScript
    const start = new Date(session.start_time);
    const end = new Date(endTime);
    duration = Math.max(
      0,
      Math.floor((end.getTime() - start.getTime()) / 1000)
    );
  }

  await database.execute(
    "UPDATE break_sessions SET end_time = $1, duration_seconds = $2 WHERE id = $3",
    [endTime, duration, sessionId]
  );

  // Update daily total - only add duration if it's positive
  if (duration > 0) {
    await updateDailyTotal(session.date, duration);
  }
}

async function getSessionById(id: number): Promise<BreakSession | null> {
  const database = await initDatabase();
  const result = await database.select<BreakSession[]>(
    "SELECT * FROM break_sessions WHERE id = $1",
    [id]
  );
  return result.length > 0 ? result[0] : null;
}

export async function getCurrentSession(): Promise<BreakSession | null> {
  const database = await initDatabase();
  const result = await database.select<BreakSession[]>(
    "SELECT * FROM break_sessions WHERE end_time IS NULL ORDER BY start_time DESC LIMIT 1"
  );
  return result.length > 0 ? result[0] : null;
}

export async function calculateElapsedTime(startTime: string): Promise<number> {
  if (!isTauriAvailable()) {
    // Fallback: calculate in JavaScript
    const start = new Date(startTime);
    const now = new Date();
    const diff = Math.max(
      0,
      Math.floor((now.getTime() - start.getTime()) / 1000)
    );
    return diff;
  }
  return await invoke<number>("calculate_elapsed_seconds", { startTime });
}

export async function getDailyTotal(date: string): Promise<DailyTotal | null> {
  const database = await initDatabase();
  const result = await database.select<DailyTotal[]>(
    "SELECT * FROM daily_totals WHERE date = $1",
    [date]
  );
  return result.length > 0 ? result[0] : null;
}

async function updateDailyTotal(
  date: string,
  additionalSeconds: number
): Promise<void> {
  const database = await initDatabase();
  const existing = await getDailyTotal(date);

  if (existing) {
    await database.execute(
      "UPDATE daily_totals SET total_seconds = total_seconds + $1, session_count = session_count + 1 WHERE date = $2",
      [additionalSeconds, date]
    );
  } else {
    await database.execute(
      "INSERT INTO daily_totals (date, total_seconds, session_count) VALUES ($1, $2, 1)",
      [date, additionalSeconds]
    );
  }
}

export async function getBreakHistory(
  limit: number = 30,
  offset: number = 0
): Promise<BreakHistoryItem[]> {
  const database = await initDatabase();

  // Get daily totals with pagination
  const dailyTotals = await database.select<DailyTotal[]>(
    "SELECT * FROM daily_totals ORDER BY date DESC LIMIT $1 OFFSET $2",
    [limit, offset]
  );

  // Get sessions for each day
  const history: BreakHistoryItem[] = [];
  for (const total of dailyTotals) {
    const sessions = await database.select<BreakSession[]>(
      "SELECT * FROM break_sessions WHERE date = $1 ORDER BY start_time DESC",
      [total.date]
    );

    history.push({
      date: total.date,
      total_seconds: total.total_seconds,
      session_count: total.session_count,
      sessions,
    });
  }

  return history;
}

export async function resetCurrentDay(): Promise<void> {
  const database = await initDatabase();
  const today = new Date().toISOString().split("T")[0];

  // Delete today's sessions
  await database.execute("DELETE FROM break_sessions WHERE date = $1", [today]);

  // Delete today's daily total
  await database.execute("DELETE FROM daily_totals WHERE date = $1", [today]);
}

export async function getAllSessionsForDate(
  date: string
): Promise<BreakSession[]> {
  const database = await initDatabase();
  return await database.select<BreakSession[]>(
    "SELECT * FROM break_sessions WHERE date = $1 ORDER BY start_time DESC",
    [date]
  );
}

export async function startWorkDay(): Promise<number> {
  const database = await initDatabase();
  let timestamp: string;
  if (isTauriAvailable()) {
    timestamp = await invoke<string>("get_current_utc_timestamp");
  } else {
    // Fallback: use JavaScript Date
    timestamp = new Date().toISOString();
  }
  const date = timestamp.split("T")[0]; // Extract YYYY-MM-DD from ISO timestamp

  // Check if work day already exists for today
  const existing = await getCurrentWorkDay();
  if (existing) {
    return existing.id;
  }

  const result = await database.execute(
    "INSERT INTO work_day_sessions (start_time, date) VALUES ($1, $2)",
    [timestamp, date]
  );

  return result.lastInsertId as number;
}

export async function getCurrentWorkDay(): Promise<WorkDaySession | null> {
  const database = await initDatabase();
  const today = new Date().toISOString().split("T")[0];
  const result = await database.select<WorkDaySession[]>(
    "SELECT * FROM work_day_sessions WHERE date = $1 LIMIT 1",
    [today]
  );
  return result.length > 0 ? result[0] : null;
}

export async function calculateWorkTime(
  workDayStart: string,
  breakTimeSeconds: number
): Promise<number> {
  let elapsedSeconds: number;

  if (isTauriAvailable()) {
    elapsedSeconds = await invoke<number>("calculate_elapsed_seconds", {
      startTime: workDayStart,
    });
  } else {
    // Fallback: calculate in JavaScript
    const start = new Date(workDayStart);
    const now = new Date();
    elapsedSeconds = Math.max(
      0,
      Math.floor((now.getTime() - start.getTime()) / 1000)
    );
  }

  // Work time = elapsed time - break time
  return Math.max(0, elapsedSeconds - breakTimeSeconds);
}

// Maintenance functions

/**
 * Delete all data for a specific date (break sessions, daily totals, work day)
 */
export async function deleteDay(date: string): Promise<void> {
  const database = await initDatabase();

  // Delete break sessions for the date
  await database.execute("DELETE FROM break_sessions WHERE date = $1", [date]);

  // Delete daily total for the date
  await database.execute("DELETE FROM daily_totals WHERE date = $1", [date]);

  // Delete work day session for the date
  await database.execute("DELETE FROM work_day_sessions WHERE date = $1", [
    date,
  ]);
}

/**
 * Reset/end the current work day
 */
export async function resetWorkDay(): Promise<void> {
  const database = await initDatabase();
  const today = new Date().toISOString().split("T")[0];

  await database.execute("DELETE FROM work_day_sessions WHERE date = $1", [
    today,
  ]);
}

/**
 * Update work day start time
 */
export async function updateWorkDayStartTime(
  date: string,
  newStartTime: string
): Promise<void> {
  const database = await initDatabase();

  await database.execute(
    "UPDATE work_day_sessions SET start_time = $1 WHERE date = $2",
    [newStartTime, date]
  );
}

/**
 * Delete a specific break session
 */
export async function deleteBreakSession(sessionId: number): Promise<void> {
  const database = await initDatabase();

  // Get session to know which date to recalculate
  const session = await getSessionById(sessionId);
  if (!session) {
    throw new Error("Session not found");
  }

  // Delete the session
  await database.execute("DELETE FROM break_sessions WHERE id = $1", [
    sessionId,
  ]);

  // Recalculate daily total
  await recalculateDailyTotal(session.date);
}

/**
 * Update a break session's start and/or end time
 */
export async function updateBreakSession(
  sessionId: number,
  startTime?: string,
  endTime?: string | null
): Promise<void> {
  const database = await initDatabase();

  const session = await getSessionById(sessionId);
  if (!session) {
    throw new Error("Session not found");
  }

  const newStartTime = startTime || session.start_time;
  const newEndTime = endTime !== undefined ? endTime : session.end_time;

  // Calculate duration if end time is provided
  let duration: number | null = null;
  if (newEndTime) {
    if (isTauriAvailable()) {
      duration = await invoke<number>("parse_and_calculate_duration", {
        start: newStartTime,
        end: newEndTime,
      });
    } else {
      const start = new Date(newStartTime);
      const end = new Date(newEndTime);
      duration = Math.max(
        0,
        Math.floor((end.getTime() - start.getTime()) / 1000)
      );
    }
  }

  // Update the session
  await database.execute(
    "UPDATE break_sessions SET start_time = $1, end_time = $2, duration_seconds = $3 WHERE id = $4",
    [newStartTime, newEndTime, duration, sessionId]
  );

  // Update date if start time changed
  const newDate = newStartTime.split("T")[0];
  if (newDate !== session.date) {
    await database.execute(
      "UPDATE break_sessions SET date = $1 WHERE id = $2",
      [newDate, sessionId]
    );
  }

  // Recalculate daily totals for both old and new dates
  await recalculateDailyTotal(session.date);
  if (newDate !== session.date) {
    await recalculateDailyTotal(newDate);
  }
}

/**
 * Recalculate daily total for a specific date based on all sessions
 */
async function recalculateDailyTotal(date: string): Promise<void> {
  const database = await initDatabase();

  // Get all completed sessions for the date
  const sessions = await database.select<BreakSession[]>(
    "SELECT * FROM break_sessions WHERE date = $1 AND end_time IS NOT NULL",
    [date]
  );

  let totalSeconds = 0;
  for (const session of sessions) {
    if (session.duration_seconds !== null && session.duration_seconds > 0) {
      totalSeconds += session.duration_seconds;
    } else if (session.end_time) {
      // Calculate if duration not set
      const start = new Date(session.start_time);
      const end = new Date(session.end_time);
      totalSeconds += Math.max(
        0,
        Math.floor((end.getTime() - start.getTime()) / 1000)
      );
    }
  }

  const sessionCount = sessions.length;

  // Update or insert daily total
  const existing = await getDailyTotal(date);
  if (existing) {
    await database.execute(
      "UPDATE daily_totals SET total_seconds = $1, session_count = $2 WHERE date = $3",
      [totalSeconds, sessionCount, date]
    );
  } else if (sessionCount > 0 || totalSeconds > 0) {
    // Only create if there are sessions or time
    await database.execute(
      "INSERT INTO daily_totals (date, total_seconds, session_count) VALUES ($1, $2, $3)",
      [date, totalSeconds, sessionCount]
    );
  } else {
    // Delete if no sessions and no time
    await database.execute("DELETE FROM daily_totals WHERE date = $1", [date]);
  }
}

/**
 * Get work day session for a specific date
 */
export async function getWorkDayByDate(
  date: string
): Promise<WorkDaySession | null> {
  const database = await initDatabase();
  const result = await database.select<WorkDaySession[]>(
    "SELECT * FROM work_day_sessions WHERE date = $1 LIMIT 1",
    [date]
  );
  return result.length > 0 ? result[0] : null;
}
