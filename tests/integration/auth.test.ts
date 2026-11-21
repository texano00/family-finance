import { beforeEach, describe, expect, it } from "vitest";
import { createTestDatabase, type TestDatabase } from "../setup";
import { login, signup } from "@/server/services/auth";
import { findSessionUser } from "@/server/auth/session-store";

let testDb: TestDatabase;

beforeEach(() => {
  testDb = createTestDatabase();
});

describe("authentication", () => {
  it("signs up with a hashed password and a session", async () => {
    const result = await signup(testDb.db, {
      email: "ada@example.com",
      displayName: "Ada",
      password: "password123",
    });
    expect(result.sessionId).toBeTruthy();
    expect(findSessionUser(testDb.db, result.sessionId)?.email).toBe("ada@example.com");
  });

  it("rejects a duplicate email", async () => {
    const input = { email: "ada@example.com", displayName: "Ada", password: "password123" };
    await signup(testDb.db, input);
    await expect(signup(testDb.db, input)).rejects.toThrow("EMAIL_TAKEN");
  });

  it("logs in with valid credentials and rejects invalid ones", async () => {
    await signup(testDb.db, {
      email: "ada@example.com",
      displayName: "Ada",
      password: "password123",
    });
    const ok = await login(testDb.db, { email: "ada@example.com", password: "password123" });
    expect(ok.sessionId).toBeTruthy();
    await expect(
      login(testDb.db, { email: "ada@example.com", password: "wrong-password" })
    ).rejects.toThrow("INVALID_CREDENTIALS");
  });
});
