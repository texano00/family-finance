import { describe, expect, it } from "vitest";
import enMessages from "../../messages/en.json";
import itMessages from "../../messages/it.json";

function flatten(value: unknown, prefix = "", out: Record<string, string> = {}) {
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    const full = prefix ? `${prefix}.${key}` : key;
    if (typeof child === "string") out[full] = child;
    else if (child && typeof child === "object") flatten(child, full, out);
  }
  return out;
}

describe("translation catalogs", () => {
  const enKeys = flatten(enMessages);
  const itKeys = flatten(itMessages);

  it("have identical key sets", () => {
    expect(Object.keys(itKeys).sort()).toEqual(Object.keys(enKeys).sort());
  });

  it("declare the same interpolation arguments", () => {
    const args = (message: string) =>
      [...message.matchAll(/\{\s*([a-zA-Z0-9_]+)/g)].map((match) => match[1]).sort();
    for (const [key, value] of Object.entries(enKeys)) {
      expect(args(itKeys[key]), key).toEqual(args(value));
    }
  });

  it("contain no empty values", () => {
    for (const [key, value] of Object.entries(enKeys)) {
      expect(value.trim(), key).not.toBe("");
      expect(itKeys[key].trim(), key).not.toBe("");
    }
  });
});
