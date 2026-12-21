import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { getAnalyticsConfig } from "./config";

const FULL_ENV: NodeJS.ProcessEnv = {
  NODE_ENV: "test",
  NEXT_PUBLIC_UMAMI_SCRIPT_URL: "https://analytics.rhemadata.com/script.js",
  NEXT_PUBLIC_UMAMI_WEBSITE_ID: "11111111-2222-4333-8444-555555555555",
  NEXT_PUBLIC_APP_URL: "https://diagnosdata.rhemadata.com/diagnostico?origem=landing",
  UMAMI_HOST_URL: "https://analytics.rhemadata.com/",
  UMAMI_WEBSITE_ID: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
  UMAMI_DASHBOARD_URL: "https://analytics.rhemadata.com/dashboard",
  ANALYTICS_SERVER_ENABLED: "true",
};

function envWith(
  overrides: Record<string, string | undefined>,
): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...FULL_ENV, ...overrides };
  for (const key of Object.keys(env)) {
    if (env[key] === undefined) delete env[key];
  }
  return env;
}

describe("getAnalyticsConfig", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("retorna tudo desligado quando as variáveis estão ausentes", () => {
    expect(getAnalyticsConfig({ NODE_ENV: "test" })).toEqual({
      tracker: null,
      server: null,
      dashboardUrl: null,
    });
  });

  it("retorna tracker, server e dashboard com as variáveis completas", () => {
    expect(getAnalyticsConfig(FULL_ENV)).toEqual({
      tracker: {
        scriptUrl: "https://analytics.rhemadata.com/script.js",
        websiteId: "11111111-2222-4333-8444-555555555555",
        domain: "diagnosdata.rhemadata.com",
        origin: "https://analytics.rhemadata.com",
      },
      server: {
        endpoint: "https://analytics.rhemadata.com/api/send",
        websiteId: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
        hostname: "diagnosdata.rhemadata.com",
      },
      dashboardUrl: "https://analytics.rhemadata.com/dashboard",
    });
  });

  it("monta o endpoint sem barra dupla quando UMAMI_HOST_URL não tem barra final", () => {
    const config = getAnalyticsConfig(
      envWith({ UMAMI_HOST_URL: "https://analytics.rhemadata.com" }),
    );
    expect(config.server?.endpoint).toBe("https://analytics.rhemadata.com/api/send");
  });

  it("trata string vazia e só espaços como ausentes", () => {
    expect(
      getAnalyticsConfig(
        envWith({
          NEXT_PUBLIC_UMAMI_SCRIPT_URL: "",
          NEXT_PUBLIC_UMAMI_WEBSITE_ID: "   ",
          NEXT_PUBLIC_APP_URL: "",
          UMAMI_HOST_URL: " ",
          UMAMI_WEBSITE_ID: "",
          UMAMI_DASHBOARD_URL: "   ",
        }),
      ),
    ).toEqual({ tracker: null, server: null, dashboardUrl: null });
  });

  it("liga o server só com ANALYTICS_SERVER_ENABLED igual a true", () => {
    for (const flag of ["TRUE", "1", "yes", " false", "true "]) {
      const config = getAnalyticsConfig(
        envWith({ ANALYTICS_SERVER_ENABLED: flag }),
      );
      expect(config.server).toBeNull();
      expect(config.tracker).not.toBeNull();
    }

    const enabled = getAnalyticsConfig(
      envWith({ ANALYTICS_SERVER_ENABLED: "true" }),
    );
    expect(enabled.server).not.toBeNull();
  });

  it("desliga só o tracker quando a URL do script é malformada e não lança", () => {
    let config: ReturnType<typeof getAnalyticsConfig> | undefined;
    expect(() => {
      config = getAnalyticsConfig(
        envWith({ NEXT_PUBLIC_UMAMI_SCRIPT_URL: "não-é-url" }),
      );
    }).not.toThrow();

    expect(config?.tracker).toBeNull();
    expect(config?.server).not.toBeNull();
    expect(config?.dashboardUrl).toBe("https://analytics.rhemadata.com/dashboard");
  });

  it("desliga só o server quando UMAMI_HOST_URL é malformada e não lança", () => {
    let config: ReturnType<typeof getAnalyticsConfig> | undefined;
    expect(() => {
      config = getAnalyticsConfig(
        envWith({ UMAMI_HOST_URL: "analytics.rhemadata.com" }),
      );
    }).not.toThrow();

    expect(config?.tracker).not.toBeNull();
    expect(config?.server).toBeNull();
    expect(config?.dashboardUrl).not.toBeNull();
  });

  it("desliga tracker e server quando NEXT_PUBLIC_APP_URL está ausente ou inválida", () => {
    const semAppUrl = envWith({ NEXT_PUBLIC_APP_URL: undefined });
    expect(getAnalyticsConfig(semAppUrl)).toMatchObject({
      tracker: null,
      server: null,
    });

    const appUrlInvalida = envWith({ NEXT_PUBLIC_APP_URL: "://quebrada" });
    expect(getAnalyticsConfig(appUrlInvalida)).toMatchObject({
      tracker: null,
      server: null,
    });
  });

  it("desliga o tracker quando NEXT_PUBLIC_UMAMI_WEBSITE_ID não é UUID", () => {
    const config = getAnalyticsConfig(
      envWith({ NEXT_PUBLIC_UMAMI_WEBSITE_ID: "nao-e-uuid" }),
    );
    expect(config.tracker).toBeNull();
    expect(config.server).not.toBeNull();
  });

  it("desliga o server quando UMAMI_WEBSITE_ID não é UUID", () => {
    const config = getAnalyticsConfig(
      envWith({ UMAMI_WEBSITE_ID: "nao-e-uuid" }),
    );
    expect(config.server).toBeNull();
    expect(config.tracker).not.toBeNull();
  });

  it("trata UMAMI_DASHBOARD_URL como opcional e descarta URL inválida", () => {
    expect(
      getAnalyticsConfig(envWith({ UMAMI_DASHBOARD_URL: undefined })).dashboardUrl,
    ).toBeNull();
    expect(
      getAnalyticsConfig(envWith({ UMAMI_DASHBOARD_URL: "nao-e-url" })).dashboardUrl,
    ).toBeNull();
    expect(
      getAnalyticsConfig(
        envWith({ UMAMI_DASHBOARD_URL: "https://analytics.rhemadata.com/umami" }),
      ).dashboardUrl,
    ).toBe("https://analytics.rhemadata.com/umami");
  });

  it("lê process.env por padrão", () => {
    for (const [key, value] of Object.entries(FULL_ENV)) {
      if (value !== undefined) vi.stubEnv(key, value);
    }

    const config = getAnalyticsConfig();

    expect(config.tracker?.domain).toBe("diagnosdata.rhemadata.com");
    expect(config.server?.endpoint).toBe("https://analytics.rhemadata.com/api/send");
    expect(config.dashboardUrl).toBe("https://analytics.rhemadata.com/dashboard");
  });

  it("desliga o tracker quando NEXT_PUBLIC_UMAMI_SCRIPT_URL não usa http(s)", () => {
    const config = getAnalyticsConfig(
      envWith({
        NEXT_PUBLIC_UMAMI_SCRIPT_URL: "ftp://analytics.rhemadata.com/script.js",
      }),
    );
    expect(config.tracker).toBeNull();
    expect(config.server).not.toBeNull();
  });

  it("desliga o server quando UMAMI_HOST_URL não usa http(s)", () => {
    const config = getAnalyticsConfig(
      envWith({ UMAMI_HOST_URL: "ftp://analytics.rhemadata.com/" }),
    );
    expect(config.server).toBeNull();
    expect(config.tracker).not.toBeNull();
  });

  it("descarta UMAMI_DASHBOARD_URL quando não usa http(s)", () => {
    expect(
      getAnalyticsConfig(
        envWith({
          UMAMI_DASHBOARD_URL: "ftp://analytics.rhemadata.com/dashboard",
        }),
      ).dashboardUrl,
    ).toBeNull();
  });

  it("aceita URLs http e https válidas em tracker, server e dashboard", () => {
    const config = getAnalyticsConfig(
      envWith({
        NEXT_PUBLIC_UMAMI_SCRIPT_URL: "http://analytics.rhemadata.com/script.js",
        NEXT_PUBLIC_APP_URL: "http://diagnosdata.rhemadata.com",
        UMAMI_HOST_URL: "http://analytics.rhemadata.com",
        UMAMI_DASHBOARD_URL: "http://analytics.rhemadata.com/dashboard",
      }),
    );
    expect(config).toEqual({
      tracker: {
        scriptUrl: "http://analytics.rhemadata.com/script.js",
        websiteId: "11111111-2222-4333-8444-555555555555",
        domain: "diagnosdata.rhemadata.com",
        origin: "http://analytics.rhemadata.com",
      },
      server: {
        endpoint: "http://analytics.rhemadata.com/api/send",
        websiteId: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee",
        hostname: "diagnosdata.rhemadata.com",
      },
      dashboardUrl: "http://analytics.rhemadata.com/dashboard",
    });
  });

  it("nunca lança mesmo com env inválido em todas as variáveis", () => {
    const invalidEnv: NodeJS.ProcessEnv = {
      NODE_ENV: "test",
      NEXT_PUBLIC_UMAMI_SCRIPT_URL: "http://",
      NEXT_PUBLIC_UMAMI_WEBSITE_ID: "x",
      NEXT_PUBLIC_APP_URL: "%%%",
      UMAMI_HOST_URL: "ftp://",
      UMAMI_WEBSITE_ID: "y",
      UMAMI_DASHBOARD_URL: "z",
      ANALYTICS_SERVER_ENABLED: "true",
    };
    expect(() => getAnalyticsConfig(invalidEnv)).not.toThrow();
    expect(getAnalyticsConfig(invalidEnv)).toEqual({
      tracker: null,
      server: null,
      dashboardUrl: null,
    });
  });
});
