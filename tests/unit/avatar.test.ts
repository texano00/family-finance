import { describe, expect, it } from "vitest";
import { gravatarUrl } from "@/lib/avatar";

describe("gravatarUrl", () => {
  it("hashes normalized emails with MD5", () => {
    const url = gravatarUrl("  Test@Example.com ", 80);
    expect(url).toBe(
      "https://www.gravatar.com/avatar/55502f40dc8b7c769880b10874abc9d0?s=80&d=identicon&r=g"
    );
  });

  it("returns an empty string when no email is available", () => {
    expect(gravatarUrl("")).toBe("");
    expect(gravatarUrl(undefined)).toBe("");
  });
});
