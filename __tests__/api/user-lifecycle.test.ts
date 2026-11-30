// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const mockSession = {
  uid: "user-new-1",
  user: {
    email: "newuser@example.com",
    displayName: "New User",
  },
  config: { projectId: "test-project" },
};

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  getSettings: vi.fn(),
  updateSettings: vi.fn(),
  listExpenses: vi.fn(),
  listWatchlist: vi.fn(),
  listSubscriptions: vi.fn(),
  getPortfolio: vi.fn(),
  listFriends: vi.fn(),
  adminListSharedSplits: vi.fn(),
  adminListFriendRequests: vi.fn(),
  adminPurgeUserData: vi.fn(),
  recordDomainEvent: vi.fn(),
  notifyNewUserRegistration: vi.fn(),
  notifyUserDeletion: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({
  requireUser: mocks.requireUser,
}));

vi.mock("@/lib/firebase", () => ({
  getSettings: mocks.getSettings,
  updateSettings: mocks.updateSettings,
  listExpenses: mocks.listExpenses,
  listWatchlist: mocks.listWatchlist,
  listSubscriptions: mocks.listSubscriptions,
  getPortfolio: mocks.getPortfolio,
  listFriends: mocks.listFriends,
  validateSettingsPatch: vi.fn((b: any) => b),
}));

vi.mock("@/lib/firebase/firebase-admin", () => ({
  adminListSharedSplits: mocks.adminListSharedSplits,
  adminListFriendRequests: mocks.adminListFriendRequests,
  adminPurgeUserData: mocks.adminPurgeUserData,
}));

vi.mock("@/lib/domain-events", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/domain-events")>();
  return {
    ...actual,
    recordDomainEvent: mocks.recordDomainEvent,
  };
});

vi.mock("@/lib/domain-events/client", () => ({
  recordDomainEvent: mocks.recordDomainEvent,
}));

vi.mock("@/lib/alerts", () => ({
  notifyNewUserRegistration: mocks.notifyNewUserRegistration,
  notifyUserDeletion: mocks.notifyUserDeletion,
}));

import { GET as getBootstrap } from "@/app/api/(core)/bootstrap/route";
import { GET as getSettingsRoute, DELETE as deleteSettingsRoute } from "@/app/api/(system)/settings/route";
import { DOMAIN_EVENTS } from "@/lib/domain-events/types";

describe("User Lifecycle Events (/api/bootstrap & /api/settings)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireUser.mockResolvedValue(mockSession);
    mocks.listExpenses.mockResolvedValue([]);
    mocks.listWatchlist.mockResolvedValue([]);
    mocks.listSubscriptions.mockResolvedValue([]);
    mocks.getPortfolio.mockResolvedValue({ assets: [] });
    mocks.listFriends.mockResolvedValue([]);
    mocks.adminListSharedSplits.mockResolvedValue([]);
    mocks.adminListFriendRequests.mockResolvedValue([]);
    mocks.updateSettings.mockResolvedValue(undefined);
    mocks.adminPurgeUserData.mockResolvedValue(undefined);
  });

  it("emits USER_CREATED and Discord registration alert on /api/bootstrap for a new user", async () => {
    mocks.getSettings
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ timeFilter: "all", salaryDay: 1 });

    const req = new NextRequest("http://localhost/api/bootstrap");
    const res = await getBootstrap(req);

    expect(res.status).toBe(200);
    expect(mocks.updateSettings).toHaveBeenCalledTimes(1);
    expect(mocks.recordDomainEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: DOMAIN_EVENTS.USER_CREATED,
        userId: mockSession.uid,
        userEmail: mockSession.user.email,
      })
    );
    expect(mocks.notifyNewUserRegistration).toHaveBeenCalledWith({
      uid: mockSession.uid,
      email: mockSession.user.email,
      displayName: mockSession.user.displayName,
    });
  });

  it("does not emit USER_CREATED on /api/bootstrap for an existing user", async () => {
    mocks.getSettings.mockResolvedValue({ timeFilter: "all", salaryDay: 1 });

    const req = new NextRequest("http://localhost/api/bootstrap");
    const res = await getBootstrap(req);

    expect(res.status).toBe(200);
    expect(mocks.updateSettings).not.toHaveBeenCalled();
    expect(mocks.recordDomainEvent).not.toHaveBeenCalled();
    expect(mocks.notifyNewUserRegistration).not.toHaveBeenCalled();
  });

  it("emits USER_CREATED and Discord registration alert on /api/settings when settings do not exist", async () => {
    mocks.getSettings
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ timeFilter: "all", salaryDay: 1 });

    const req = new NextRequest("http://localhost/api/settings");
    const res = await getSettingsRoute(req);

    expect(res.status).toBe(200);
    expect(mocks.recordDomainEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: DOMAIN_EVENTS.USER_CREATED,
        userId: mockSession.uid,
      })
    );
    expect(mocks.notifyNewUserRegistration).toHaveBeenCalledTimes(1);
  });

  it("emits USER_DELETED, notifies Discord, and purges user data on DELETE /api/settings", async () => {
    const req = new NextRequest("http://localhost/api/settings", { method: "DELETE" });
    const res = await deleteSettingsRoute(req);

    expect(res.status).toBe(200);
    expect(mocks.recordDomainEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: DOMAIN_EVENTS.USER_DELETED,
        userId: mockSession.uid,
      })
    );
    expect(mocks.notifyUserDeletion).toHaveBeenCalledWith({
      uid: mockSession.uid,
      email: mockSession.user.email,
    });
    expect(mocks.adminPurgeUserData).toHaveBeenCalledWith(mockSession.uid);
  });
});
