import { formatAppVersion, getAppVersion } from "@/lib/version";

/**
 * Small build stamp shown on every page. Reading the environment on the server means the
 * value always matches the running image, even when the page itself is statically rendered
 * (the Docker build passes the same values to the build and runtime stages).
 */
export function AppVersionBadge() {
  const app = getAppVersion();
  const detail =
    app.origin === "image"
      ? `commit ${app.commit}${app.buildTime ? ` · built ${app.buildTime}` : ""}`
      : "local development build";
  return (
    <span
      className="block text-center text-xs text-slate-400"
      data-app-version={formatAppVersion(app)}
      title={detail}
    >
      {formatAppVersion(app)}
    </span>
  );
}
