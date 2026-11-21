import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDatabase, type TestDatabase } from "../setup";
import { seedFamily } from "../factory";
import { changeRole, listFamilyDirectory, removeMember } from "@/server/services/members";
import { createSession } from "@/server/auth/session-store";
import { sessions } from "@/server/db/schema";

let testDb: TestDatabase;

beforeEach(() => {
  testDb = createTestDatabase();
});

describe("member administration", () => {
  it("promotes and demotes members", () => {
    const family = seedFamily(testDb.db, { members: ["Ada", "Bob"] });
    const [ada, bob] = family.members;
    changeRole(testDb.db, family.familyId, bob.membershipId, "admin");
    expect(listFamilyDirectory(testDb.db, family.familyId).members.find((m) => m.id === bob.membershipId)?.role).toBe("admin");
    changeRole(testDb.db, family.familyId, ada.membershipId, "member");
    expect(listFamilyDirectory(testDb.db, family.familyId).members.find((m) => m.id === ada.membershipId)?.role).toBe("member");
  });

  it("refuses to demote or remove the last admin", () => {
    const family = seedFamily(testDb.db, { members: ["Ada", "Bob"] });
    const [ada] = family.members;
    expect(() => changeRole(testDb.db, family.familyId, ada.membershipId, "member")).toThrow(
      "LAST_ADMIN"
    );
    expect(() => removeMember(testDb.db, family.familyId, ada.membershipId)).toThrow(
      "LAST_ADMIN"
    );
  });

  it("removes a member, keeps the record, and revokes sessions", () => {
    const family = seedFamily(testDb.db, { members: ["Ada", "Bob"] });
    const [, bob] = family.members;
    const sessionId = createSession(testDb.db, bob.userId);

    removeMember(testDb.db, family.familyId, bob.membershipId);

    const directory = listFamilyDirectory(testDb.db, family.familyId);
    expect(directory.members.find((m) => m.id === bob.membershipId)?.status).toBe("removed");
    expect(testDb.db.select().from(sessions).where(eq(sessions.id, sessionId)).get()).toBeUndefined();
  });

  it("reports invitation status in the directory", () => {
    const family = seedFamily(testDb.db);
    const directory = listFamilyDirectory(testDb.db, family.familyId);
    expect(directory.members).toHaveLength(2);
    expect(directory.invitations).toHaveLength(0);
  });
});
