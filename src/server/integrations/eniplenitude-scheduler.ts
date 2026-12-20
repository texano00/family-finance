import { getDb } from "@/server/db/client";
import { runDueCoopalleanzaSyncs } from "@/server/services/coopalleanza";
import { runDueEniplenitudeSyncs } from "@/server/services/eniplenitude";
import { runDueUnipolmoveSyncs } from "@/server/services/unipolmove";

const globalScheduler = globalThis as unknown as {
  __eniplenitudeScheduler?: ReturnType<typeof setInterval>;
};

const INTERVAL_MS = 5 * 60 * 1000;

export function startEniplenitudeScheduler(): void {
  if (globalScheduler.__eniplenitudeScheduler) return;

  const run = async () => {
    try {
      await runDueEniplenitudeSyncs(getDb());
    } catch (error) {
      console.error("EniPlenitude scheduler tick failed", error);
    }
    try {
      await runDueCoopalleanzaSyncs(getDb());
    } catch (error) {
      console.error("CoopAlleanza scheduler tick failed", error);
    }
    try {
      await runDueUnipolmoveSyncs(getDb());
    } catch (error) {
      console.error("UnipolMove scheduler tick failed", error);
    }
  };

  const timer = setInterval(run, INTERVAL_MS);
  timer.unref?.();
  globalScheduler.__eniplenitudeScheduler = timer;
  const initial = setTimeout(run, 10_000);
  initial.unref?.();
}
