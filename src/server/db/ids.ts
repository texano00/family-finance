import { randomBytes } from "node:crypto";

/** UUIDv7: time-ordered, 48-bit timestamp + randomness. */
export function uuidv7(): string {
  const timestamp = BigInt(Date.now());
  const random = randomBytes(10);
  const bytes = new Uint8Array(16);

  bytes[0] = Number((timestamp >> 40n) & 0xffn);
  bytes[1] = Number((timestamp >> 32n) & 0xffn);
  bytes[2] = Number((timestamp >> 24n) & 0xffn);
  bytes[3] = Number((timestamp >> 16n) & 0xffn);
  bytes[4] = Number((timestamp >> 8n) & 0xffn);
  bytes[5] = Number(timestamp & 0xffn);
  bytes[6] = (random[0] & 0x0f) | 0x70;
  bytes[7] = random[1];
  bytes[8] = (random[2] & 0x3f) | 0x80;
  for (let index = 0; index < 7; index += 1) bytes[9 + index] = random[3 + index];

  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("hex");
}
