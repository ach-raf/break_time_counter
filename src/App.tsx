import { useState } from "react";
import Timer from "./components/Timer";
import History from "./components/History";
import WorkDay from "./components/WorkDay";
import "./App.css";

type View = "timer" | "history" | "workday";

function App() {
  const [currentView, setCurrentView] = useState<View>("timer");

  return (
    <div className="min-h-screen flex flex-col overflow-x-hidden" style={{ backgroundColor: "var(--bg-dark)" }}>
      {/* Navigation Bar */}
      <nav
        className="sticky top-0 z-10"
        style={{
          backgroundColor: "var(--bg)",
          boxShadow: "var(--shadow-m)",
        }}
      >
        <div className="max-w-md mx-auto w-full">
          <div className="flex justify-around">
            <button
              onClick={() => setCurrentView("timer")}
              className={`flex-1 py-4 px-6 text-center font-semibold transition-all relative ${
                currentView === "timer"
                  ? "text-white"
                  : "text-gray-400 hover:text-gray-300"
              }`}
              style={
                currentView === "timer"
                  ? {
                      background:
                        "linear-gradient(to bottom, var(--bg-light), var(--bg))",
                      boxShadow: "var(--shadow-s)",
                      borderBottom: "2px solid var(--accent-primary)",
                    }
                  : {}
              }
            >
              Timer
            </button>
            <button
              onClick={() => setCurrentView("workday")}
              className={`flex-1 py-4 px-6 text-center font-semibold transition-all relative ${
                currentView === "workday"
                  ? "text-white"
                  : "text-gray-400 hover:text-gray-300"
              }`}
              style={
                currentView === "workday"
                  ? {
                      background:
                        "linear-gradient(to bottom, var(--bg-light), var(--bg))",
                      boxShadow: "var(--shadow-s)",
                      borderBottom: "2px solid var(--accent-primary)",
                    }
                  : {}
              }
            >
              Work Day
            </button>
            <button
              onClick={() => setCurrentView("history")}
              className={`flex-1 py-4 px-6 text-center font-semibold transition-all relative ${
                currentView === "history"
                  ? "text-white"
                  : "text-gray-400 hover:text-gray-300"
              }`}
              style={
                currentView === "history"
                  ? {
                      background:
                        "linear-gradient(to bottom, var(--bg-light), var(--bg))",
                      boxShadow: "var(--shadow-s)",
                      borderBottom: "2px solid var(--accent-primary)",
                    }
                  : {}
              }
            >
              History
            </button>
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="flex-grow flex flex-col overflow-x-hidden">
        {currentView === "timer" && <Timer />}
        {currentView === "workday" && <WorkDay />}
        {currentView === "history" && <History />}
      </main>
    </div>
  );
}

export default App;
