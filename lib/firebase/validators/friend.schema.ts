import { z } from "zod";

export const FriendEntrySchema = z.object({
  name: z.string().trim().min(1, "Friend name is required").max(100),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Invalid email address")
    .max(200)
    .optional()
    .nullable()
    .or(z.literal("")),
});

export const FriendPatchSchema = FriendEntrySchema.partial();

export const FriendConnectionStatusSchema = z.enum(["connected", "pending", "local"]);

export const FriendRecordSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string().nullable(),
  isContinuumUser: z.boolean(),
  connectionStatus: FriendConnectionStatusSchema.optional(),
  photoURL: z.string().nullable().optional(),
  createdAt: z.number(),
  updatedAt: z.number().optional(),
});

export const SharedSplitSchema = z.object({
  id: z.string(),
  ownerUid: z.string(),
  ownerEmail: z.string(),
  ownerName: z.string().nullable().optional(),
  expenseId: z.string(),
  title: z.string(),
  totalAmount: z.number(),
  friendShare: z.number(),
  category: z.string().nullable().optional(),
  date: z.string().nullable().optional(),
  status: z.enum(["open", "settled"]),
  settledAt: z.number().nullable().optional(),
  settledBy: z.enum(["owner", "friend"]).nullable().optional(),
  createdAt: z.number(),
  updatedAt: z.number(),
});

export const FriendRequestSchema = z.object({
  id: z.string(),
  fromUid: z.string(),
  fromEmail: z.string(),
  fromName: z.string().nullable().optional(),
  fromPhotoURL: z.string().nullable().optional(),
  createdAt: z.number(),
});

export type FriendEntry = z.infer<typeof FriendEntrySchema>;
export type FriendPatch = z.infer<typeof FriendPatchSchema>;
export type FriendRecord = z.infer<typeof FriendRecordSchema>;
export type Friend = FriendRecord;
export type SharedSplit = z.infer<typeof SharedSplitSchema>;
export type FriendRequest = z.infer<typeof FriendRequestSchema>;
