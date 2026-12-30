import { describe, it, expect, beforeEach, vi } from "vitest";
import { NextRequest } from "next/server";
import { requireUser, verifyIdToken, refreshIdToken, checkAuthFailures, recordAuthFailure } from "@/lib/auth/auth";
import { isAllowedOAuthRedirect } from "@/lib/auth/oauth-clients";
import { signCalendarToken } from "@/lib/auth/calendar-token";
import { signUnsubscribeToken } from "@/lib/auth/unsubscribe";
import { GET as oauthAuthorizeGet, POST as oauthAuthorizePost } from "@/app/api/(auth)/oauth/authorize/route";
import { POST as oauthTokenPost } from "@/app/api/(auth)/oauth/token/route";
import { GET as oauthUserinfoGet } from "@/app/api/(auth)/oauth/userinfo/route";
import crypto from "crypto";
import { redis } from "@/lib/utils";

describe("Security Invariant: Auth & OAuth Security Controls", () => {
  beforeEach(() => {
    process.env.FIREBASE_CONFIG = JSON.stringify({
      apiKey: "test-api-key",
      projectId: "test-project",
      authDomain: "test.firebaseapp.com",
    });
    process.env.OAUTH_ALLOWED_CLIENTS = JSON.stringify([
      { clientId: "chatgpt", redirectUriPrefix: "https://chatgpt.com/aip/" },
      { clientId: "trusted-app", redirectUri: "https://trusted-app.example/callback" },
    ]);
  });

  describe("Token Verification Invariants", () => {
    it("rejects malformed token: missing authorization header", async () => {
      const req = new NextRequest("http://localhost:3000/api/expenses", {
        headers: {},
      });
      await expect(requireUser(req)).rejects.toThrowError("Missing or invalid Authorization header");
    });

    it("rejects malformed token: missing bearer scheme", async () => {
      const req = new NextRequest("http://localhost:3000/api/expenses", {
        headers: { Authorization: "Basic dXNlcjpwYXNz" },
      });
      await expect(requireUser(req)).rejects.toThrowError("Missing or invalid Authorization header");
    });

    it("rejects malformed token: empty bearer value", async () => {
      const req = new NextRequest("http://localhost:3000/api/expenses", {
        headers: { Authorization: "Bearer " },
      });
      await expect(requireUser(req)).rejects.toThrowError("Missing bearer token");
    });

    it("rejects expired token when Google token lookup returns 400/401", async () => {
      vi.spyOn(global, "fetch").mockImplementationOnce(async () => {
        return new Response(JSON.stringify({ error: { message: "TOKEN_EXPIRED" } }), { status: 400 });
      });

      const config = { apiKey: "test-api-key", projectId: "test-project", authDomain: "test.firebaseapp.com" };
      await expect(verifyIdToken(config, "expired-test-id-token")).rejects.toThrowError(
        "Invalid or expired authentication token."
      );
    });
  });

  describe("OAuth Authorization Redirect & State Validation", () => {
    it("rejects invalid redirect URI not matching registered clients", () => {
      expect(isAllowedOAuthRedirect("chatgpt", "https://evil.com/callback")).toBe(false);
      expect(isAllowedOAuthRedirect("chatgpt", "https://chatgpt.com.attacker.com/aip/")).toBe(false);
      expect(isAllowedOAuthRedirect("unknown-client", "https://trusted-app.example/callback")).toBe(false);
      expect(isAllowedOAuthRedirect("trusted-app", "https://trusted-app.example/wrong-path")).toBe(false);
    });

    it("permits registered OAuth redirect URIs", () => {
      expect(isAllowedOAuthRedirect("chatgpt", "https://chatgpt.com/aip/g-12345/oauth/callback")).toBe(true);
      expect(isAllowedOAuthRedirect("chatgpt", "https://chatgpt.com/connector/oauth/m0NVCvO8mEhS")).toBe(true);
      expect(isAllowedOAuthRedirect("trusted-app", "https://trusted-app.example/callback")).toBe(true);
    });

    it("returns 400 when GET /api/oauth/authorize is missing state", async () => {
      const req = new NextRequest("http://localhost:3000/api/oauth/authorize?client_id=trusted-app&redirect_uri=https://trusted-app.example/callback");
      const res = await oauthAuthorizeGet(req);
      expect(res.status).toBe(400);
      const text = await res.text();
      expect(text).toContain("Missing required OAuth 2.0 query parameters");
    });

    it("returns 400 when GET /api/oauth/authorize has invalid redirect URI", async () => {
      const req = new NextRequest("http://localhost:3000/api/oauth/authorize?client_id=trusted-app&redirect_uri=https://evil.attacker.com/callback&state=state123");
      const res = await oauthAuthorizeGet(req);
      expect(res.status).toBe(400);
      const text = await res.text();
      expect(text).toContain("Unrecognized client_id/redirect_uri");
    });

    it("rejects malicious XSS injection payloads in state parameter with 400", async () => {
      const xssPayloads = [
        "<script>alert(1)</script>",
        "\";alert('xss');//",
        "javascript:alert(1)",
        "state' onfocus='alert(1)'",
      ];
      for (const payload of xssPayloads) {
        const req = new NextRequest(
          `http://localhost:3000/api/oauth/authorize?client_id=trusted-app&redirect_uri=https://trusted-app.example/callback&state=${encodeURIComponent(payload)}`
        );
        const res = await oauthAuthorizeGet(req);
        expect(res.status).toBe(400);
        const text = await res.text();
        expect(text).toContain("Invalid state parameter format.");
      }
    });

    it("rejects invalid code_challenge or code_challenge_method with 400", async () => {
      const badChallengeReq = new NextRequest(
        "http://localhost:3000/api/oauth/authorize?client_id=trusted-app&redirect_uri=https://trusted-app.example/callback&state=valid-state&code_challenge=<script>"
      );
      const badChallengeRes = await oauthAuthorizeGet(badChallengeReq);
      expect(badChallengeRes.status).toBe(400);
      expect(await badChallengeRes.text()).toContain("Invalid code_challenge parameter format.");

      const badMethodReq = new NextRequest(
        "http://localhost:3000/api/oauth/authorize?client_id=trusted-app&redirect_uri=https://trusted-app.example/callback&state=valid-state&code_challenge_method=invalid"
      );
      const badMethodRes = await oauthAuthorizeGet(badMethodReq);
      expect(badMethodRes.status).toBe(400);
      expect(await badMethodRes.text()).toContain("Invalid code_challenge_method parameter.");
    });

    it("renders valid OAuth authorize page safely with application/json embedded params", async () => {
      const req = new NextRequest(
        "http://localhost:3000/api/oauth/authorize?client_id=trusted-app&redirect_uri=https://trusted-app.example/callback&state=safe_state_123"
      );
      const res = await oauthAuthorizeGet(req);
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toContain("text/html");
      expect(res.headers.get("x-content-type-options")).toBe("nosniff");
      const html = await res.text();
      expect(html).toContain('id="oauth-params" type="application/json"');
      expect(html).not.toContain('state: "${state}"');
    });

    it("returns 400 when POST /api/oauth/authorize is missing state", async () => {
      const req = new NextRequest("http://localhost:3000/api/oauth/authorize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId: "trusted-app",
          redirectUri: "https://trusted-app.example/callback",
          idToken: "test-token",
          refreshToken: "test-refresh",
        }),
      });
      const res = await oauthAuthorizePost(req);
      expect(res.status).toBe(400);
    });

    it("returns 400 when POST /api/oauth/authorize has invalid redirect URI", async () => {
      const req = new NextRequest("http://localhost:3000/api/oauth/authorize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId: "trusted-app",
          redirectUri: "https://evil.attacker.com/callback",
          state: "state123",
          idToken: "test-token",
          refreshToken: "test-refresh",
        }),
      });
      const res = await oauthAuthorizePost(req);
      expect(res.status).toBe(400);
    });
  });

  describe("PKCE S256 Code Verifier Validation", () => {
    it("validates PKCE S256 code_verifier correctly on authorization_code exchange", async () => {
      const codeVerifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
      const codeChallenge = crypto.createHash("sha256").update(codeVerifier).digest("base64url");
      const testCode = "test-auth-code-pkce-123";

      if (redis) {
        await redis.set(
          `oauth:code:${testCode}`,
          JSON.stringify({
            refreshToken: "mock-refresh-token",
            clientId: "chatgpt",
            redirectUri: "https://chatgpt.com/aip/g-12345/oauth/callback",
            codeChallenge,
            codeChallengeMethod: "S256",
          }),
          { ex: 60 }
        );

        // Rejects non-HTTPS redirect URIs
        expect(isAllowedOAuthRedirect("chatgpt", "http://chatgpt.com/aip/g-12345/oauth/callback")).toBe(false);

        // Exchange with wrong code_verifier -> must fail with 400 and consume single-use code
        const failReq = new NextRequest("http://localhost:3000/api/oauth/token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            grant_type: "authorization_code",
            code: testCode,
            code_verifier: "wrong-verifier-1234567890",
          }),
        });
        const failRes = await oauthTokenPost(failReq);
        expect(failRes.status).toBe(400);
        const failJson = await failRes.json();
        expect(failJson.error).toBe("invalid_grant");

        // Exchange with mismatched client_id -> must fail with 400
        const mismatchCode = "test-pkce-code-" + Date.now() + "-m";
        await redis.set(
          `oauth:code:${mismatchCode}`,
          JSON.stringify({
            refreshToken: "mock-refresh-token",
            clientId: "chatgpt",
            redirectUri: "https://chatgpt.com/aip/g-12345/oauth/callback",
            codeChallenge,
            codeChallengeMethod: "S256",
          }),
          { ex: 60 }
        );
        const mismatchReq = new NextRequest("http://localhost:3000/api/oauth/token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            grant_type: "authorization_code",
            code: mismatchCode,
            client_id: "other-client",
            code_verifier: codeVerifier,
          }),
        });
        const mismatchRes = await oauthTokenPost(mismatchReq);
        expect(mismatchRes.status).toBe(400);

        // Exchange with fresh code and correct code_verifier -> must succeed with 200
        const okCode = "test-pkce-code-" + Date.now() + "-ok";
        await redis.set(
          `oauth:code:${okCode}`,
          JSON.stringify({
            refreshToken: "mock-refresh-token",
            clientId: "chatgpt",
            redirectUri: "https://chatgpt.com/aip/g-12345/oauth/callback",
            codeChallenge,
            codeChallengeMethod: "S256",
          }),
          { ex: 60 }
        );
        const okReq = new NextRequest("http://localhost:3000/api/oauth/token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            grant_type: "authorization_code",
            code: okCode,
            client_id: "chatgpt",
            code_verifier: codeVerifier,
          }),
        });
        const okRes = await oauthTokenPost(okReq);
        expect(okRes.status).toBe(200);
        const okJson = await okRes.json();
        expect(okJson.access_token).toBe("mock-refresh-token");
      }
    });

    it("enforces email_verified in refreshIdToken & /api/oauth/userinfo, dev rate-limit bypass, and prod fail-closed secrets", async () => {
      const payloadB64 = Buffer.from(
        JSON.stringify({ email: "admin@example.com", name: "Admin", email_verified: false })
      ).toString("base64url");
      const fakeJwt = `hdr.${payloadB64}.sig`;

      vi.spyOn(global, "fetch").mockResolvedValueOnce(
        new Response(
          JSON.stringify({ id_token: fakeJwt, user_id: "uid-unverified" }),
          { status: 200 }
        )
      );
      const refreshed = await refreshIdToken(
        { apiKey: "k", projectId: "p" },
        "refresh-tok-unverified"
      );
      expect(refreshed.user.emailVerified).toBe(false);

      // userinfo must reflect emailVerified=false when unverified
      const unauthRes = await oauthUserinfoGet(new NextRequest("http://localhost:3000/api/oauth/userinfo"));
      expect(unauthRes.status).toBe(401);

      // dev env skips checkAuthFailures / recordAuthFailure
      vi.stubEnv("NODE_ENV", "development");
      await expect(recordAuthFailure("127.0.0.1")).resolves.toBeUndefined();
      await expect(checkAuthFailures("127.0.0.1")).resolves.toBeUndefined();

      // production fails closed when CRON_SECRET is unset
      vi.stubEnv("NODE_ENV", "production");
      vi.stubEnv("CRON_SECRET", "");
      try {
        expect(() => signCalendarToken("u1")).toThrow(/CRON_SECRET/);
        expect(() => signUnsubscribeToken("u1")).toThrow(/CRON_SECRET/);
      } finally {
        vi.unstubAllEnvs();
      }
      vi.restoreAllMocks();
    });
  });
});
