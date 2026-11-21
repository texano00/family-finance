import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("deployment documentation", () => {
  const root = process.cwd();
  const doc = fs.readFileSync(path.join(root, "docs", "deployment.md"), "utf8");
  const compose = fs.readFileSync(path.join(root, "docker-compose.yml"), "utf8");

  it("documents only variables that exist in the compose file", () => {
    const names = new Set(
      [...doc.matchAll(/`(DATABASE_PATH|SESSION_SECRET|APP_URL|SMTP_[A-Z_]+)`/g)].map(
        (match) => match[1]
      )
    );
    expect(names.size).toBeGreaterThan(4);
    for (const name of names) {
      expect(compose, name).toContain(name);
    }
  });

  it("uses the published image and a persistent volume", () => {
    expect(compose).toContain("ghcr.io/");
    expect(compose).toContain("/data");
    expect(compose).toContain("healthcheck");
  });
});
