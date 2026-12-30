import { z } from "zod";

export const BillingCycleSchema = z.enum(["weekly", "monthly", "quarterly", "yearly", "custom"]);
export const CustomIntervalUnitSchema = z.enum(["days", "weeks", "months", "years"]);
export const SubscriptionTypeSchema = z.enum(["expense", "income"]);
export const CurrencySymbolSchema = z.enum(["₹", "$", "€", "£", "¥", "AED", "QAR"]);

export const FamilyMemberSchema = z.object({
  name: z.string().min(1, "Member name is required").max(80),
  email: z.string().email("Valid member email is required").max(160),
  share: z.number().nonnegative().nullable().optional(),
  paidForCycle: z.string().nullable().optional(),
});

export const SubscriptionSchema = z.object({
  id: z.string(),
  name: z.string().min(1, "Name is required"),
  cost: z.number().nonnegative(),
  currency: CurrencySymbolSchema.nullable().optional(),
  billingCycle: BillingCycleSchema,
  customIntervalValue: z.number().int().min(1).max(3650).nullable().optional(),
  customIntervalUnit: CustomIntervalUnitSchema.nullable().optional(),
  nextBillingDate: z.string(),
  icon: z.string().nullable(),
  type: SubscriptionTypeSchema.optional(),
  autoPost: z.boolean().optional(),
  category: z.string().nullable().optional(),
  tags: z.array(z.string()).optional(),
  isFamilyPlan: z.boolean().optional(),
  sendMemberEmails: z.boolean().optional(),
  familyMembers: z.array(FamilyMemberSchema).max(10).optional(),
  lastAutoPostedDate: z.string().nullable().optional(),
  createdAt: z.number(),
});

export type BillingCycle = z.infer<typeof BillingCycleSchema>;
export type CustomIntervalUnit = z.infer<typeof CustomIntervalUnitSchema>;
export type CurrencySymbol = z.infer<typeof CurrencySymbolSchema>;
export type SubscriptionType = z.infer<typeof SubscriptionTypeSchema>;
export type FamilyMember = z.infer<typeof FamilyMemberSchema>;
export type Subscription = z.infer<typeof SubscriptionSchema>;

export interface SharedSubscription {
  id: string;
  sourceKey: string;
  subscriptionId: string;
  ownerUid: string;
  ownerEmail: string;
  name: string;
  icon: string | null;
  totalCost: number;
  memberShare: number;
  totalMembers: number;
  currency?: z.infer<typeof CurrencySymbolSchema> | null;
  billingCycle: BillingCycle;
  customIntervalValue?: number | null;
  customIntervalUnit?: CustomIntervalUnit | null;
  nextBillingDate: string;
  paidForCycle?: string | null;
  category?: string | null;
  updatedAt: number;
}
