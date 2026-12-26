// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";
import { getCredentials } from "@/lib/auth/credentials";

describe("Security Invariant: Firebase config cannot be overridden via request headers", () => {
  const originalFirebaseConfig = process.env.FIREBASE_CONFIG;

  beforeEach(() => {
    process.env.FIREBASE_CONFIG = JSON.stringify({
      apiKey: "server-real-key",
      projectId: "server-real-project",
    });
  });

  afterEach(() => {
    if (originalFirebaseConfig === undefined) {
      delete process.env.FIREBASE_CONFIG;
    } else {
      process.env.FIREBASE_CONFIG = originalFirebaseConfig;
    }
  });

  it("ignores caller-supplied x-firebase-config and always uses server FIREBASE_CONFIG", async () => {
    const req = new NextRequest("http://localhost:3000/api/admin/users", {
      headers: {
        "x-firebase-config": JSON.stringify({
          apiKey: "attacker-key",
          projectId: "attacker-project",
        }),
      },
    });

    const creds = await getCredentials(req);
    expect(creds.firebaseConfig).toBe(process.env.FIREBASE_CONFIG);
    expect(creds.firebaseConfig).not.toContain("attacker-project");
  });

  it("returns null when server FIREBASE_CONFIG is unset even if x-firebase-config is provided", async () => {
    delete process.env.FIREBASE_CONFIG;

    const req = new NextRequest("http://localhost:3000/api/admin/users", {
      headers: {
        "x-firebase-config": JSON.stringify({
          apiKey: "attacker-key",
          projectId: "attacker-project",
        }),
      },
    });

    const creds = await getCredentials(req);
    expect(creds.firebaseConfig).toBeNull();
  });
});
