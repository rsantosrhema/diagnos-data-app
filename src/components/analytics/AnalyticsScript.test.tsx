import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const { getAnalyticsConfigMock } = vi.hoisted(() => ({
  getAnalyticsConfigMock: vi.fn(),
}));

vi.mock("@/lib/analytics/config", () => ({
  getAnalyticsConfig: () => getAnalyticsConfigMock(),
}));

vi.mock("next/script", () => ({
  default: (props: Record<string, unknown>) =>
    React.createElement(
      "script",
      props as React.ScriptHTMLAttributes<HTMLScriptElement>,
    ),
}));

import { BEFORE_SEND_SOURCE } from "@/lib/analytics/before-send";
import { AnalyticsScript } from "./AnalyticsScript";

const TRACKER = {
  scriptUrl: "https://analytics.rhemadata.com/script.js",
  websiteId: "11111111-2222-4333-8444-555555555555",
  domain: "diagnosdata.rhemadata.com",
  origin: "https://analytics.rhemadata.com",
};

function renderScript(): string {
  return renderToStaticMarkup(React.createElement(AnalyticsScript));
}

function scriptTags(html: string): string[] {
  return html.match(/<script\b[^>]*>/g) ?? [];
}

describe("AnalyticsScript", () => {
  it("retorna null quando não há tracker na config", () => {
    getAnalyticsConfigMock.mockReturnValue({
      tracker: null,
      server: null,
      dashboardUrl: null,
    });

    expect(renderScript()).toBe("");
  });

  it("renderiza o script de guarda beforeInteractive com a fonte do before-send", () => {
    getAnalyticsConfigMock.mockReturnValue({
      tracker: TRACKER,
      server: null,
      dashboardUrl: null,
    });

    const html = renderScript();
    const guard = scriptTags(html).find((tag) =>
      tag.includes('id="diagnos-analytics-guard"'),
    );

    expect(guard).toBeDefined();
    expect(guard).toContain('id="diagnos-analytics-guard"');
    expect(guard).toContain('strategy="beforeInteractive"');
    expect(html).toContain(BEFORE_SEND_SOURCE);
    expect(html).toContain("window.diagnosAnalyticsBeforeSend");
  });

  it("renderiza o tracker afterInteractive com src, website id, domínio e atributos da spec", () => {
    getAnalyticsConfigMock.mockReturnValue({
      tracker: TRACKER,
      server: null,
      dashboardUrl: null,
    });

    const html = renderScript();
    const tracker = scriptTags(html).find((tag) =>
      tag.includes('data-website-id="11111111-2222-4333-8444-555555555555"'),
    );

    expect(tracker).toBeDefined();
    expect(tracker).toContain('src="https://analytics.rhemadata.com/script.js"');
    expect(tracker).toContain(
      'data-website-id="11111111-2222-4333-8444-555555555555"',
    );
    expect(tracker).toContain('data-domains="diagnosdata.rhemadata.com"');
    expect(tracker).toContain('data-exclude-search="true"');
    expect(tracker).toContain('data-do-not-track="true"');
    expect(tracker).toContain('data-before-send="diagnosAnalyticsBeforeSend"');
    expect(tracker).toContain('strategy="afterInteractive"');
    expect(tracker).not.toContain("defer");
  });

  it("mantém a guarda antes do tracker e renderiza exatamente dois scripts", () => {
    getAnalyticsConfigMock.mockReturnValue({
      tracker: TRACKER,
      server: null,
      dashboardUrl: null,
    });

    const html = renderScript();
    const tags = scriptTags(html);

    expect(tags).toHaveLength(2);
    expect(html.indexOf('id="diagnos-analytics-guard"')).toBeLessThan(
      html.indexOf("data-website-id="),
    );
  });

  it("não emite data-auto-track, data-performance nem data-errors", () => {
    getAnalyticsConfigMock.mockReturnValue({
      tracker: TRACKER,
      server: null,
      dashboardUrl: null,
    });

    const html = renderScript();

    expect(html).not.toContain("data-auto-track");
    expect(html).not.toContain("data-performance");
    expect(html).not.toContain("data-errors");
  });
});
