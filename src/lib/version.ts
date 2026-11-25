/**
 * Build identity baked into the container image by `.github/workflows/publish-image.yml`
 * (see the `ARG` block in the `Dockerfile`). Values are read on the server so a running
 * container reports exactly which image it is; a local checkout falls back to "local".
 */
export interface AppVersion {
  version: string;
  commit: string;
  shortCommit: string;
  buildTime: string;
  origin: "image" | "local";
}

const UNKNOWN = "unknown";

export function getAppVersion(): AppVersion {
  const version = process.env.APP_VERSION?.trim() || "dev";
  const commit = process.env.GIT_COMMIT?.trim() || UNKNOWN;
  const buildTime = process.env.BUILD_TIME?.trim() || "";
  const known = commit !== UNKNOWN;
  return {
    version,
    commit,
    shortCommit: known ? commit.slice(0, 7) : UNKNOWN,
    buildTime,
    origin: known ? "image" : "local",
  };
}

/** Compact label for the UI, e.g. `v0.1.0 · 0c5772d` or `v0.1.0 · local`. */
export function formatAppVersion(app: AppVersion = getAppVersion()): string {
  return `v${app.version} · ${app.origin === "image" ? app.shortCommit : "local"}`;
}
