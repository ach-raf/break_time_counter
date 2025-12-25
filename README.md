# Pause Counter

A desktop application for tracking work breaks and calculating work time. Built with Tauri, React, and TypeScript.

## Features

- **Break Timer**: Start and stop break sessions with real-time tracking
- **Work Day Tracking**: Monitor work day start time and calculate actual work time (elapsed time minus break time)
- **History**: View past break sessions organized by date with daily totals
- **Data Persistence**: All data is stored locally in SQLite database

## Screenshots

<img src="screenshots/Screenshot_20251225_113716_pause_counter.jpg" alt="Timer View" width="400" height="784">

<img src="screenshots/Screenshot_20251225_113723_pause_counter.jpg" alt="Work Day View" width="400" height="784">

<img src="screenshots/Screenshot_20251225_113728_pause_counter.jpg" alt="History View" width="400" height="784">

<img src="screenshots/Screenshot_20251225_124525_pause_counter.jpg" alt="Break Session Tracking" width="400" height="784">

<img src="screenshots/Screenshot_20251225_130218_pause_counter.jpg" alt="Daily Statistics" width="400" height="784">

## Prerequisites

- Node.js (v18 or higher)
- Rust (latest stable version)
- npm or yarn

## Setup

1. Clone the repository
2. Install dependencies:
   ```bash
   npm install
   ```
3. Run the development version:
   ```bash
   npm run tauri dev
   ```

## Building

Build the application for production:

```bash
npm run tauri build
```

The built application will be in `src-tauri/target/release/bundle/`.

## Usage

### Timer Tab

- Click "Start Break" to begin tracking a break session
- Click "Stop Break" to end the current session
- View elapsed time for the current break and total break time for today

### Work Day Tab

- Click "Start Work Day" to begin tracking your work day
- View calculated work time (total elapsed time minus break time)
- Edit work day start time if needed
- Reset work day to start fresh

### History Tab

- Browse past break sessions organized by date
- View daily break totals and session counts
- Edit or delete individual break sessions
- Delete entire days of data

## Development

The project uses:

- **Frontend**: React 18 with TypeScript and Tailwind CSS
- **Backend**: Rust with Tauri 2
- **Database**: SQLite via Tauri SQL plugin

Run the development server:

```bash
npm run dev
```

Run Tauri in development mode:

```bash
npm run tauri dev
```

## Project Structure

- `src/` - React frontend source code
- `src-tauri/` - Rust backend source code
- `src/components/` - React components (Timer, WorkDay, History)
- `src/lib/` - Database and utility functions
