import React from "react";
import { Cpu, WifiOff } from "lucide-react";
import { useOnlineStatus } from "../hooks/useOnlineStatus";

interface OfflineIndicatorProps {
  localReady?: boolean;
}

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({ localReady = false }) => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-4 left-4 z-40 flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium shadow-sm ${
        localReady
          ? "border-blue-300 bg-blue-50 text-blue-950 dark:border-blue-700/60 dark:bg-blue-950/90 dark:text-blue-100"
          : "border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-700/60 dark:bg-amber-950/90 dark:text-amber-100"
      }`}
    >
      {localReady ? (
        <Cpu className="h-3.5 w-3.5 shrink-0 text-blue-700 dark:text-blue-300" aria-hidden="true" />
      ) : (
        <WifiOff
          className="h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-300"
          aria-hidden="true"
        />
      )}
      <span>
        {localReady
          ? "Offline mode — proofing locally with Gemini Nano."
          : "Offline mode — drafts save locally; live proofing resumes when online."}
      </span>
    </div>
  );
};
