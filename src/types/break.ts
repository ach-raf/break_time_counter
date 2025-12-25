export interface BreakSession {
  id: number;
  start_time: string;
  end_time: string | null;
  duration_seconds: number | null;
  date: string;
}

export interface DailyTotal {
  id: number;
  date: string;
  total_seconds: number;
  session_count: number;
}

export interface BreakHistoryItem {
  date: string;
  total_seconds: number;
  session_count: number;
  sessions: BreakSession[];
}

export interface WorkDaySession {
  id: number;
  start_time: string;
  date: string;
}

