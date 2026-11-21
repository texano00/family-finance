import type { AppDatabase } from "@/server/db/client";
import { families, memberships, users } from "@/server/db/schema";
import { uuidv7 } from "@/server/db/ids";

export interface SeededMember {
  membershipId: string;
  userId: string;
  displayName: string;
  email: string;
  role: "admin" | "member";
}

export function seedFamily(
  db: AppDatabase,
  options: { currency?: string; members?: string[]; familyName?: string } = {}
): { familyId: string; currency: string; members: SeededMember[] } {
  const currency = options.currency ?? "EUR";
  const names = options.members ?? ["Ada", "Bob"];
  const familyId = uuidv7();
  const now = new Date().toISOString();

  const userIds = names.map((displayName, index) => {
    const userId = uuidv7();
    db.insert(users)
      .values({
        id: userId,
        email: `${displayName.toLowerCase()}-${index}-${userId.slice(-8)}@example.com`,
        displayName,
        passwordHash: "not-used",
        createdAt: now,
        updatedAt: now,
      })
      .run();
    return userId;
  });

  db.insert(families)
    .values({
      id: familyId,
      name: options.familyName ?? "Test family",
      currency,
      createdByUserId: userIds[0],
      createdAt: now,
    })
    .run();

  const created: SeededMember[] = names.map((displayName, index) => {
    const membershipId = uuidv7();
    db.insert(memberships)
      .values({
        id: membershipId,
        familyId,
        userId: userIds[index],
        role: index === 0 ? "admin" : "member",
        status: "active",
        joinedAt: now,
        removedAt: null,
      })
      .run();
    return {
      membershipId,
      userId: userIds[index],
      displayName,
      email: `${displayName.toLowerCase()}-${index}-${userIds[index].slice(-8)}@example.com`,
      role: index === 0 ? "admin" : "member",
    };
  });

  return { familyId, currency, members: created };
}

export function contextFor(
  familyId: string,
  currency: string,
  member: SeededMember
): { familyId: string; currency: string; membershipId: string } {
  return { familyId, currency, membershipId: member.membershipId };
}
