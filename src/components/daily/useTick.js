import { useEffect, useState } from 'react';

// Liefert jede Sekunde die aktuelle Zeit, solange `enabled` ist (für Live-Countdowns).
export default function useTick(enabled, intervalMs = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!enabled) return undefined;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [enabled, intervalMs]);
  return enabled ? now : Date.now();
}
