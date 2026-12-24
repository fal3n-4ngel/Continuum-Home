import { NextRequest, NextResponse } from "next/server";
import { getCredentials, parseFirebaseConfig } from "@/lib/auth/credentials";
import { verifyIdToken, refreshIdToken } from "@/lib/auth/auth";
import { redis, encrypt, toErrorResponse } from "@/lib/utils";
import { isAllowedOAuthRedirect } from "@/lib/auth/oauth-clients";
import crypto from "crypto";

export const dynamic = "force-dynamic";

function safeJsonSerialize(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");
}

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const clientId = searchParams.get("client_id");
  const redirectUri = searchParams.get("redirect_uri");
  const state = searchParams.get("state");
  const codeChallenge = searchParams.get("code_challenge") || "";
  const codeChallengeMethod = searchParams.get("code_challenge_method") || "";

  if (!clientId || !redirectUri || !state) {
    return new NextResponse("Missing required OAuth 2.0 query parameters (client_id, redirect_uri, state).", { status: 400 });
  }

  if (!/^[a-zA-Z0-9_\-\.:+=~\/%]{1,2048}$/.test(state)) {
    return new NextResponse("Invalid state parameter format.", { status: 400 });
  }

  if (codeChallenge && !/^[a-zA-Z0-9_\-]{43,128}$/.test(codeChallenge)) {
    return new NextResponse("Invalid code_challenge parameter format.", { status: 400 });
  }

  if (codeChallengeMethod && codeChallengeMethod !== "S256" && codeChallengeMethod !== "plain") {
    return new NextResponse("Invalid code_challenge_method parameter.", { status: 400 });
  }

  if (!isAllowedOAuthRedirect(clientId, redirectUri)) {
    return new NextResponse("Unrecognized client_id/redirect_uri — this client is not registered.", { status: 400 });
  }

  const creds = await getCredentials(req);
  const firebaseConfig = parseFirebaseConfig(creds);

  if (!firebaseConfig.authDomain) {
    firebaseConfig.authDomain = `${firebaseConfig.projectId}.firebaseapp.com`;
  }

  const html = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Authorize ChatGPT — Continuum</title>
      <style>
        body {
          background-color: #f4f3ec;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
          color: #1c1b18;
          display: flex;
          align-items: center;
          justify-content: center;
          height: 100vh;
          margin: 0;
          padding: 20px;
          box-sizing: border-box;
        }
        .card {
          width: 100%;
          max-width: 420px;
          background-color: #ffffff;
          border: 1px solid #eae8e0;
          border-radius: 12px;
          padding: 32px;
          box-shadow: 0 4px 20px rgba(28, 27, 24, 0.03);
          box-sizing: border-box;
          text-align: center;
        }
        .logo {
          font-family: Georgia, serif;
          font-size: 24px;
          font-weight: bold;
          margin-bottom: 24px;
          font-style: italic;
        }
        .title {
          font-size: 18px;
          font-weight: 600;
          margin: 0 0 8px 0;
        }
        .subtitle {
          font-size: 13px;
          color: #7c7a72;
          margin: 0 0 24px 0;
          line-height: 1.5;
        }
        .user-badge {
          display: flex;
          align-items: center;
          gap: 12px;
          background-color: #fcfbfa;
          border: 1px solid #eae8e0;
          border-radius: 8px;
          padding: 12px;
          margin-bottom: 24px;
          text-align: left;
        }
        .user-avatar {
          width: 36px;
          height: 36px;
          border-radius: 50%;
          background-color: #f4f3ec;
          object-cover: cover;
        }
        .user-details {
          min-width: 0;
        }
        .user-name {
          font-size: 13.5px;
          font-weight: 600;
          color: #1c1b18;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .user-email {
          font-size: 11.5px;
          color: #7c7a72;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .btn {
          width: 100%;
          border: none;
          border-radius: 6px;
          padding: 12px;
          font-size: 13.5px;
          font-weight: 600;
          cursor: pointer;
          transition: background-color 0.15s;
          box-sizing: border-box;
        }
        .btn-primary {
          background-color: #1c1b18;
          color: #ffffff;
          margin-bottom: 12px;
        }
        .btn-primary:hover {
          background-color: #2e2d27;
        }
        .btn-secondary {
          background-color: transparent;
          color: #1c1b18;
        }
        .btn-secondary:hover {
          background-color: #fcfbfa;
        }
        .loader {
          font-size: 13px;
          color: #7c7a72;
          font-style: italic;
        }
        .error {
          font-size: 12.5px;
          color: #b3666b;
          background-color: #b3666b10;
          border: 1px solid #b3666b30;
          padding: 10px;
          border-radius: 6px;
          margin-bottom: 16px;
        }
      </style>
      <!-- Firebase App & Auth SDK Scripts -->
      <script src="https://www.gstatic.com/firebasejs/10.8.0/firebase-app-compat.js"></script>
      <script src="https://www.gstatic.com/firebasejs/10.8.0/firebase-auth-compat.js"></script>
    </head>
    <body>
      <div class="card" id="consent-card">
        <div class="logo">Continuum</div>

        <div id="loading" class="loader">Verifying login status…</div>

        <div id="auth-panel" style="display: none;">
          <h2 class="title">Sign In Required</h2>
          <p class="subtitle">Please sign in to authorize ChatGPT to connect with your dashboard data.</p>
          <button id="login-btn" class="btn btn-primary">Sign In with Google</button>
        </div>

        <div id="consent-panel" style="display: none;">
          <h2 class="title">Connect to ChatGPT</h2>
          <p class="subtitle">Authorize ChatGPT to retrieve expenses, subscriptions, portfolio data, and read/write notes.</p>

          <div class="user-badge">
            <img id="u-avatar" class="user-avatar" src="" style="display:none;" />
            <div id="u-avatar-placeholder" class="user-avatar" style="display: flex; align-items: center; justify-content: center; font-weight: bold; color: #7c7a72;">U</div>
            <div class="user-details">
              <div id="u-name" class="user-name">Loading user…</div>
              <div id="u-email" class="user-email">email@domain.com</div>
            </div>
          </div>

          <div id="err-box" class="error" style="display: none;"></div>

          <button id="allow-btn" class="btn btn-primary">Authorize Access</button>
          <button id="cancel-btn" class="btn btn-secondary">Cancel</button>
        </div>
      </div>

      <script id="firebase-config" type="application/json">${safeJsonSerialize(firebaseConfig)}</script>
      <script id="oauth-params" type="application/json">${safeJsonSerialize({
        clientId,
        redirectUri,
        state,
        codeChallenge,
        codeChallengeMethod,
      })}</script>

      <script>
        const configEl = document.getElementById('firebase-config');
        const config = JSON.parse(configEl ? configEl.textContent || '{}' : '{}');
        firebase.initializeApp(config);
        const auth = firebase.auth();

        const oauthParamsEl = document.getElementById('oauth-params');
        const oauthParams = JSON.parse(oauthParamsEl ? oauthParamsEl.textContent || '{}' : '{}');

        const loadingDiv = document.getElementById('loading');
        const authPanel = document.getElementById('auth-panel');
        const consentPanel = document.getElementById('consent-panel');
        const errBox = document.getElementById('err-box');

        let currentUser = null;

        // Consume a pending redirect result first — the popup-blocked fallback path.
        auth.getRedirectResult().catch(() => { /* no pending redirect */ });

        auth.onAuthStateChanged(async (user) => {
          loadingDiv.style.display = 'none';
          if (user) {
            currentUser = user;

            // Set User Details
            document.getElementById('u-name').innerText = user.displayName || 'Authorized User';
            document.getElementById('u-email').innerText = user.email;

            if (user.photoURL) {
              const avatar = document.getElementById('u-avatar');
              avatar.src = user.photoURL;
              avatar.style.display = 'block';
              document.getElementById('u-avatar-placeholder').style.display = 'none';
            }

            authPanel.style.display = 'none';
            consentPanel.style.display = 'block';
          } else {
            consentPanel.style.display = 'none';
            authPanel.style.display = 'block';
          }
        });

        document.getElementById('login-btn').onclick = () => {
          const provider = new firebase.auth.GoogleAuthProvider();
          auth.signInWithPopup(provider).catch(err => {
            if (err.code === 'auth/popup-blocked' || err.code === 'auth/cancelled-popup-request') {
              auth.signInWithRedirect(provider);
            } else {
              alert("Login Failed: " + err.message);
            }
          });
        };

        document.getElementById('cancel-btn').onclick = () => {
          window.close();
        };

        document.getElementById('allow-btn').onclick = async () => {
          if (!currentUser) return;

          document.getElementById('allow-btn').innerText = "Authorizing…";
          document.getElementById('allow-btn').disabled = true;
          errBox.style.display = 'none';

          try {
            const idToken = await currentUser.getIdToken(true);

            // Fetch refresh token from Firebase SDK internals
            // Firebase stores tokens in auth.currentUser.refreshToken
            const refreshToken = currentUser.refreshToken;

            const res = await fetch('/api/oauth/authorize', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                idToken,
                refreshToken,
                clientId: oauthParams.clientId,
                redirectUri: oauthParams.redirectUri,
                state: oauthParams.state,
                codeChallenge: oauthParams.codeChallenge,
                codeChallengeMethod: oauthParams.codeChallengeMethod
              })
            });

            const data = await res.json();
            if (res.ok && data.redirectUrl) {
              window.location.href = data.redirectUrl;
            } else {
              throw new Error(data.error || "Authentication handshake failed.");
            }
          } catch (err) {
            errBox.innerText = err.message;
            errBox.style.display = 'block';
            document.getElementById('allow-btn').innerText = "Authorize Access";
            document.getElementById('allow-btn').disabled = false;
          }
        };
      </script>
    </body>
    </html>
  `;

  return new NextResponse(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
    },
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { idToken, refreshToken, clientId, redirectUri, state, codeChallenge, codeChallengeMethod } = body;

    if (!idToken || !refreshToken || !clientId || !redirectUri || !state) {
      return NextResponse.json({ error: "Missing required parameters." }, { status: 400 });
    }

    if (!/^[a-zA-Z0-9_\-\.:+=~\/%]{1,2048}$/.test(state)) {
      return NextResponse.json({ error: "Invalid state parameter format." }, { status: 400 });
    }

    if (codeChallenge && !/^[a-zA-Z0-9_\-]{43,128}$/.test(codeChallenge)) {
      return NextResponse.json({ error: "Invalid code_challenge parameter format." }, { status: 400 });
    }

    if (codeChallengeMethod && codeChallengeMethod !== "S256" && codeChallengeMethod !== "plain") {
      return NextResponse.json({ error: "Invalid code_challenge_method parameter." }, { status: 400 });
    }

    if (!isAllowedOAuthRedirect(clientId, redirectUri)) {
      return NextResponse.json({ error: "Unrecognized client_id/redirect_uri — this client is not registered." }, { status: 400 });
    }

    const creds = await getCredentials(req);
    const config = parseFirebaseConfig(creds);
    const authedUser = await verifyIdToken(config, idToken);
    const refreshed = await refreshIdToken(config, refreshToken);
    if (refreshed.user.uid !== authedUser.uid) {
      return NextResponse.json({ error: "Token ownership mismatch." }, { status: 403 });
    }

    if (!redis) {
      return NextResponse.json({ error: "Upstash Redis DB is offline." }, { status: 500 });
    }

    const authCode = crypto.randomUUID();
    const cacheKey = `oauth:code:${authCode}`;

    const authPayload = {
      refreshToken: encrypt(refreshToken),
      uid: authedUser.uid,
      clientId,
      redirectUri,
      codeChallenge: codeChallenge || null,
      codeChallengeMethod: codeChallengeMethod || null,
    };

    await redis.set(cacheKey, JSON.stringify(authPayload), { ex: 300 });

    const separator = redirectUri.includes("?") ? "&" : "?";
    const redirectUrl = `${redirectUri}${separator}code=${authCode}&state=${encodeURIComponent(state)}`;

    return NextResponse.json({ redirectUrl });
  } catch (error: unknown) {
    return toErrorResponse(error, "POST /api/oauth/authorize");
  }
}
