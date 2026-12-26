import { NextRequest, NextResponse } from "next/server";
import { withAdmin } from "@/lib/utils/route-handlers";
import {
  listAllUsers,
  adminListExpenses,
  adminReEncryptExpense,
  adminGetPortfolio,
  adminUpdatePortfolioAssets,
  adminUpdatePortfolioValuationHistory,
} from "@/lib/firebase/firebase-admin";

export const dynamic = "force-dynamic";

export const POST = withAdmin("POST /api/admin/migrate-encryption", async (req: NextRequest) => {
    const cursor = req.nextUrl.searchParams.get("cursor")?.trim() || "";
    const limitRaw = Number.parseInt(req.nextUrl.searchParams.get("limit") || "10", 10);
    const limit = Number.isFinite(limitRaw) ? Math.min(50, Math.max(1, limitRaw)) : 10;

    const allUsers = await listAllUsers();
    allUsers.sort((a, b) => a.uid.localeCompare(b.uid));

    const startIdx = cursor ? allUsers.findIndex((u) => u.uid > cursor) : 0;
    const users = startIdx === -1 ? [] : allUsers.slice(startIdx, startIdx + limit);
    const hasMore = startIdx !== -1 && startIdx + limit < allUsers.length;
    const nextCursor = hasMore && users.length > 0 ? users[users.length - 1]!.uid : null;

    let expensesMigrated = 0;
    let expensesSkipped = 0;
    let portfoliosMigrated = 0;
    let portfoliosSkipped = 0;
    const errors: string[] = [];

    for (const user of users) {
      try {
        const expenses = await adminListExpenses(user.uid);
        for (const exp of expenses) {
          try {
            await adminReEncryptExpense(user.uid, exp.id, {
              title: exp.title,
              amount: exp.amount,
              category: exp.category,
              notes: exp.notes,
            });
            expensesMigrated++;
          } catch (err: any) {
            expensesSkipped++;
            errors.push(`expense ${exp.id} (uid ${user.uid}): ${err.message || "Unknown error"}`);
          }
        }
      } catch (err: any) {
        errors.push(`expenses list for uid ${user.uid}: ${err.message || "Unknown error"}`);
      }

      try {
        const portfolio = await adminGetPortfolio(user.uid);
        const valuationHistory = portfolio?.valuationHistory || {};
        if (portfolio && (portfolio.assets.length > 0 || Object.keys(valuationHistory).length > 0)) {
          if (portfolio.assets.length > 0) await adminUpdatePortfolioAssets(user.uid, portfolio.assets);
          if (Object.keys(valuationHistory).length > 0) {
            await adminUpdatePortfolioValuationHistory(user.uid, valuationHistory);
          }
          portfoliosMigrated++;
        }
      } catch (err: any) {
        portfoliosSkipped++;
        errors.push(`portfolio for uid ${user.uid}: ${err.message || "Unknown error"}`);
      }
    }

    return NextResponse.json({
      success: true,
      usersProcessed: users.length,
      totalUsers: allUsers.length,
      hasMore,
      nextCursor,
      expensesMigrated,
      expensesSkipped,
      portfoliosMigrated,
      portfoliosSkipped,
      errors,
    });
});
