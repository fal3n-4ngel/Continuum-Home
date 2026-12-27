"use client";

import React, { useEffect, useRef, useState } from "react";
import { DashboardWorkspace } from "@/components/dashboard/DashboardWorkspace";
import { createDemoFetchController, type DemoFetchController } from "@/lib/demo/demo-fetch";
import { useAuthStore } from "@/lib/stores/auth-store";
import { SITE_NAME } from "@/lib/utils";

export default function DemoPage() {
  const controllerRef = useRef<DemoFetchController | null>(null);
  const [demoReady, setDemoReady] = useState(false);

  useEffect(() => {
    const originalFetch = window.fetch.bind(window);
    const controller = createDemoFetchController(originalFetch);
    controllerRef.current = controller;
    window.fetch = controller.fetch;
    setDemoReady(true);

    return () => {
      window.fetch = originalFetch;
      controllerRef.current = null;
      useAuthStore.getState().setUser(null);
      useAuthStore.getState().setIsProUser(false);
    };
  }, []);

  if (!demoReady) {
    return (
      <div className="flex min-h-[100dvh] w-full flex-col items-center justify-center bg-bg-primary px-6 text-text-primary">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-border-subtle border-t-[#5B7A67]" />
          <span className="font-mono text-xs tracking-wider text-text-muted uppercase">
            Preparing {SITE_NAME} Demo…
          </span>
        </div>
      </div>
    );
  }

  return (
    <DashboardWorkspace
      demoMode
      onResetDemo={() => controllerRef.current?.reset()}
    />
  );
}
