import type { ReactElement } from "react";
import Script from "next/script";
import { getAnalyticsConfig } from "@/lib/analytics/config";
import { BEFORE_SEND_SOURCE } from "@/lib/analytics/before-send";

export function AnalyticsScript(): ReactElement | null {
  const tracker = getAnalyticsConfig().tracker;
  if (!tracker) return null;

  return (
    <>
      <Script
        id="diagnos-analytics-guard"
        strategy="beforeInteractive"
        dangerouslySetInnerHTML={{ __html: BEFORE_SEND_SOURCE }}
      />
      <Script
        src={tracker.scriptUrl}
        strategy="afterInteractive"
        defer
        data-website-id={tracker.websiteId}
        data-domains={tracker.domain}
        data-exclude-search="true"
        data-do-not-track="true"
        data-before-send="diagnosAnalyticsBeforeSend"
      />
    </>
  );
}
