import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDatabase, type TestDatabase } from "../setup";
import { seedFamily } from "../factory";
import {
  acceptInvitation,
  createInvitation,
  findInvitationByToken,
  revokeInvitation,
} from "@/server/services/invitations";
import { invitations, memberships } from "@/server/db/schema";

let testDb: TestDatabase;

beforeEach(() => {
  testDb = createTestDatabase();
});

function create(family: ReturnType<typeof seedFamily>, email: string) {
  return createInvitation(
    testDb.db,
    { familyId: family.familyId, membershipId: family.members[0].membershipId },
    { email }
  );
}

describe("invitations", () => {
  it("creates a personal link and accepts it once", async () => {
    const family = seedFamily(testDb.db);
    const invitation = create(family, "new@example.com");
    expect(invitation.inviteUrl).toContain("/invite/");
    expect(findInvitationByToken(testDb.db, invitation.token)?.status).toBe("pending");

    const accepted = await acceptInvitation(testDb.db, invitation.token, {
      displayName: "New Member",
      password: "password123",
    });
    expect(accepted.sessionId).toBeTruthy();
    const membership = testDb.db
      .select()
      .from(memberships)
      .where(eq(memberships.userId, accepted.userId))
      .get();
    expect(membership?.status).toBe("active");
    expect(membership?.role).toBe("member");
    expect(findInvitationByToken(testDb.db, invitation.token)?.status).toBe("accepted");
  });

  it("rejects a second pending invitation for the same email", () => {
    const family = seedFamily(testDb.db);
    create(family, "dup@example.com");
    expect(() => create(family, "dup@example.com")).toThrow("PENDING_EXISTS");
  });

  it("rejects invitations for an active member", () => {
    const family = seedFamily(testDb.db, { members: ["Ada", "Bob"] });
    expect(() => create(family, family.members[0].email)).toThrow("ALREADY_ACTIVE");
  });

  it("rejects an invitation for a user active in another family", async () => {
    const first = seedFamily(testDb.db, { familyName: "First" });
    const second = seedFamily(testDb.db, { familyName: "Second" });
    const invitation = create(first, "shared@example.com");
    await acceptInvitation(testDb.db, invitation.token, {
      displayName: "Shared",
      password: "password123",
    });
    expect(() => create(second, "shared@example.com")).toThrow("EMAIL_IN_OTHER_FAMILY");
  });

  it("revokes pending invitations and refuses used or expired links", async () => {
    const family = seedFamily(testDb.db);
    const revoked = create(family, "revoked@example.com");
    revokeInvitation(testDb.db, family.familyId, revoked.id);
    expect(findInvitationByToken(testDb.db, revoked.token)?.status).toBe("revoked");
    await expect(
      acceptInvitation(testDb.db, revoked.token, {
        displayName: "Nope",
        password: "password123",
      })
    ).rejects.toThrow("INVALID_INVITATION");

    const expired = create(family, "expired@example.com");
    testDb.db
      .update(invitations)
      .set({ expiresAt: "2020-01-01T00:00:00.000Z" })
      .where(eq(invitations.id, expired.id))
      .run();
    expect(findInvitationByToken(testDb.db, expired.token)?.status).toBe("expired");
    await expect(
      acceptInvitation(testDb.db, expired.token, {
        displayName: "Nope",
        password: "password123",
      })
    ).rejects.toThrow("INVALID_INVITATION");
  });
});
