import { NextRequest, NextResponse } from "next/server";
import { ApiError, cacheInvalidate, env } from "@/lib/utils";
import { withAdmin } from "@/lib/utils/route-handlers";
import { getAdminDb } from "@/lib/firebase/firebase-admin";
import { notifyProClaimDecision } from "@/lib/alerts";

export const dynamic = "force-dynamic";

export const GET = withAdmin("GET /api/admin/pro-requests", async (req: NextRequest) => {
    const db = getAdminDb();

    const url = new URL(req.url);
    const statusFilter = url.searchParams.get("status") || "pending";

    const snap = await db.collection("pro_claims").orderBy("submittedAt", "desc").limit(200).get();
    let claims = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    if (statusFilter !== "all") {
      claims = claims.filter((c: any) => c.status === statusFilter);
    }

    return NextResponse.json({ claims });
});

export const POST = withAdmin("POST /api/admin/pro-requests", async (req: NextRequest, session) => {

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      throw new ApiError(400, "Invalid JSON body");
    }

    if (!body || typeof body !== "object") throw new ApiError(400, "Invalid body");
    const { claimId, action } = body as Record<string, unknown>;

    if (!claimId || typeof claimId !== "string") throw new ApiError(400, "claimId is required");
    if (!action || !["approve", "deny"].includes(action as string)) {
      throw new ApiError(400, "action must be 'approve' or 'deny'");
    }

    const db = getAdminDb();
    const claimRef = db.collection("pro_claims").doc(claimId);
    const claimDoc = await claimRef.get();

    if (!claimDoc.exists) throw new ApiError(404, "Claim not found");

    const claimData = claimDoc.data()!;
    if (claimData.status !== "pending") {
      throw new ApiError(409, `Claim is already ${claimData.status}`);
    }

    await claimRef.update({
      status: action === "approve" ? "approved" : "denied",
      reviewedAt: Date.now(),
    });

    if (action === "approve") {
      const uid = claimData.uid as string;
      const settingsRef = db.collection("users").doc(uid).collection("settings").doc("preferences");
      const settingsSnap = await settingsRef.get();

      if (settingsSnap.exists) {
        await settingsRef.set({ isPro: true, updatedAt: Date.now() }, { merge: true });
      } else {
        const legacyRef = db.collection("settings").doc(uid);
        const legacySnap = await legacyRef.get();
        if (legacySnap.exists) {
          await settingsRef.set(
            {
              ...legacySnap.data(),
              isPro: true,
              updatedAt: Date.now(),
            },
            { merge: true }
          );
        } else {
          await settingsRef.set(
            {
              isPro: true,
              timeFilter: "all",
              salaryDay: 1,
              monthlySalary: 0,
              additionalIncome: 0,
              updatedAt: Date.now(),
            },
            { merge: true }
          );
        }
      }

      await cacheInvalidate("admin:pro-users:v1").catch(() => {});
      try {
        const rawConfig = env.FIREBASE_CONFIG;
        if (rawConfig) {
          const { projectId } = JSON.parse(rawConfig) as { projectId?: string };
          if (projectId) await cacheInvalidate(`settings:${projectId}:${uid}`);
        }
      } catch {
      }
    }

    notifyProClaimDecision({
      uid: claimData.uid as string,
      email: claimData.email as string || null,
      action: action as "approve" | "deny",
      adminEmail: session.user.email,
    });

    return NextResponse.json({
      success: true,
      message: action === "approve"
        ? "Pro access granted! The user's account has been upgraded."
        : "Claim denied.",
    });
});
