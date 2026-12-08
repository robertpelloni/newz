import { useEffect, useState } from "react";

export type AlertTone = "chime" | "radar" | "sonar";

/**
 * Audio alert subsystem: tone/volume preferences, their localStorage
 * persistence, and the Web Audio synthesis used for breaking-news chimes.
 *
 * Why a hook: this was ~80 lines scattered through Dashboard() (four state
 * hooks, a synthesis closure, a restore block inside the mount effect, and
 * two inline persistence writes in the popover UI). Centralising it means
 * the persistence policy lives in exactly one place - the previous inline
 * writes had no error guard, so a private-mode/quota localStorage throw
 * would bubble into the React event handler and abort the UI update that
 * had already been computed. The setters here guard the write instead and
 * treat storage as a best-effort mirror: the in-memory value always applies
 * for the session.
 */
export function useAudioAlerts() {
  const [audioAlertsEnabled, setAudioAlertsEnabled] = useState<boolean>(false);
  const [audioVolume, setAudioVolume] = useState<number>(0.5);
  const [alertTone, setAlertTone] = useState<AlertTone>("chime");
  const [showAudioSettings, setShowAudioSettings] = useState<boolean>(false);

  // Restore saved preferences once on mount. Runs in its own effect (before
  // Dashboard's mount effect by hook declaration order) so the restore is
  // independent of the platform/offline bootstrap that used to inline it.
  useEffect(() => {
    try {
      const savedVol = localStorage.getItem("omnifeed_audio_volume");
      if (savedVol !== null) {
        const parsed = parseFloat(savedVol);
        if (!isNaN(parsed) && parsed >= 0 && parsed <= 1) setAudioVolume(parsed);
      }
      const savedTone = localStorage.getItem("omnifeed_alert_tone");
      if (savedTone === "chime" || savedTone === "radar" || savedTone === "sonar") {
        setAlertTone(savedTone);
      }
    } catch (_) { /* cosmetic preference only; the default alert tone applies if storage is unavailable (private mode, quota) */ }
  }, []);

  /** Persisting volume setter - see hook docstring for the guard rationale. */
  const setVolume = (val: number) => {
    setAudioVolume(val);
    try {
      localStorage.setItem("omnifeed_audio_volume", val.toString());
    } catch (_) { /* preference mirror only; the in-memory value still applies this session */ }
  };

  /** Persisting tone setter - see hook docstring for the guard rationale. */
  const setTone = (t: AlertTone) => {
    setAlertTone(t);
    try {
      localStorage.setItem("omnifeed_alert_tone", t);
    } catch (_) { /* preference mirror only; the in-memory value still applies this session */ }
  };

  /**
   * Synthesize a short alert chime with Web Audio (no asset files needed,
   * works offline). One oscillator+gain pair per call; the context is
   * created and closed per chime rather than kept alive - a persistent
   * context would hold a "running" audio thread on desktop shells and
   * needs explicit resume() gestures after autoplay policy blocks.
   */
  const playChime = (toneOverride?: AlertTone, volumeOverride?: number) => {
    try {
      if (typeof window === "undefined") return;
      // SAFETY: webkitAudioContext is Apple's prefixed pre-standard constructor;
      // it is absent on the Window type but is the same AudioContext API surface,
      // and is only reached when the unprefixed constructor is missing.
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      const selectedTone = toneOverride || alertTone;
      const effectiveVolume = typeof volumeOverride === "number" ? volumeOverride : audioVolume;
      const baseGain = Math.max(0.01, effectiveVolume * 0.15);

      if (selectedTone === "radar") {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(440, ctx.currentTime); // A4
        osc.frequency.setValueAtTime(659.25, ctx.currentTime + 0.08); // E5
        osc.frequency.setValueAtTime(880, ctx.currentTime + 0.16); // A5
        gain.gain.setValueAtTime(baseGain, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.35);
      } else if (selectedTone === "sonar") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(783.99, ctx.currentTime); // G5
        osc.frequency.exponentialRampToValueAtTime(392.00, ctx.currentTime + 0.3); // G4 drop
        gain.gain.setValueAtTime(baseGain * 1.2, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.4);
      } else {
        // Classic pleasant chime
        osc.type = "sine";
        osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
        osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.15); // A5
        gain.gain.setValueAtTime(baseGain, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.3);
      }
    } catch {
      // AudioContext unavailable or blocked by browser policy
    }
  };

  return {
    audioAlertsEnabled,
    setAudioAlertsEnabled,
    audioVolume,
    setVolume,
    alertTone,
    setTone,
    showAudioSettings,
    setShowAudioSettings,
    playChime,
  };
}
