import { describe, it, expect } from "vitest";
import { FriendEntrySchema } from "@/lib/firebase/validators/friend.schema";
import { ExpenseSplitSchema } from "@/lib/firebase/validators/expense.schema";
import { validateExpenseEntry } from "@/lib/firebase/validate";

describe("Friend & Split Schemas", () => {
  it("validates a friend entry with normalized email", () => {
    const parsed = FriendEntrySchema.safeParse({
      name: "  Alex  ",
      email: "  Alex@Example.COM ",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.name).toBe("Alex");
      expect(parsed.data.email).toBe("alex@example.com");
    }
  });

  it("allows friend without email", () => {
    const parsed = FriendEntrySchema.safeParse({
      name: "Sam",
      email: "",
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects empty friend name", () => {
    const parsed = FriendEntrySchema.safeParse({
      name: "   ",
      email: "sam@example.com",
    });
    expect(parsed.success).toBe(false);
  });

  it("validates friend split metadata on ExpenseSplitSchema", () => {
    const parsed = ExpenseSplitSchema.safeParse({
      label: "Alex",
      amount: 250.5,
      friendId: "friend_123",
      friendEmail: "alex@example.com",
      status: "open",
    });
    expect(parsed.success).toBe(true);

    const settled = ExpenseSplitSchema.safeParse({
      label: "Alex",
      amount: 250.5,
      friendId: "friend_123",
      friendEmail: "alex@example.com",
      status: "settled",
      settledAt: 1700000000000,
      settledBy: "friend",
    });
    expect(settled.success).toBe(true);
  });

  it("preserves friend split metadata in validateExpenseEntry", () => {
    const validated = validateExpenseEntry({
      title: "Tea",
      amount: 1000,
      splits: [
        {
          label: "Adithya Krishnan",
          amount: 500,
          friendId: "friend_1",
          friendEmail: "Adi@Example.com",
          status: "open",
        },
      ],
    });

    expect(validated.splits).toEqual([
      {
        label: "Adithya Krishnan",
        amount: 500,
        friendId: "friend_1",
        friendEmail: "adi@example.com",
        status: "open",
      },
    ]);
  });
});
