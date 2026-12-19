export async function register() {
  // The condition must stay inside the `=== "nodejs"` branch: Next also compiles this
  // file for the Edge runtime and webpack only removes the import when it sits in the
  // matching branch. Otherwise better-sqlite3's Node builtins break the Edge build.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    if (process.env.NEXT_PHASE === "phase-production-build") return;
    if (process.env.npm_lifecycle_event === "build") return;
    await import("./instrumentation-node");
  }
}
