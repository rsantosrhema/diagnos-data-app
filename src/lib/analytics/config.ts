import "server-only";
import { z } from "zod";

export interface AnalyticsTrackerConfig {
  scriptUrl: string;
  websiteId: string;
  domain: string;
  origin: string;
}

export interface AnalyticsServerConfig {
  endpoint: string;
  websiteId: string;
  hostname: string;
}

export interface AnalyticsConfig {
  tracker: AnalyticsTrackerConfig | null;
  server: AnalyticsServerConfig | null;
  dashboardUrl: string | null;
}

const httpUrlSchema = z
  .string()
  .url()
  .refine(
    (value) => {
      try {
        const protocol = new URL(value).protocol;
        return protocol === "http:" || protocol === "https:";
      } catch {
        return false;
      }
    },
    { message: "URL deve usar http ou https" },
  );
const uuidSchema = z.string().uuid();

function readVar(env: NodeJS.ProcessEnv, key: string): string | undefined {
  const raw = env[key];
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  return trimmed === "" ? undefined : trimmed;
}

function parseTracker(env: NodeJS.ProcessEnv): AnalyticsTrackerConfig | null {
  const scriptUrl = readVar(env, "NEXT_PUBLIC_UMAMI_SCRIPT_URL");
  const websiteId = readVar(env, "NEXT_PUBLIC_UMAMI_WEBSITE_ID");
  const appUrl = readVar(env, "NEXT_PUBLIC_APP_URL");
  if (!scriptUrl || !websiteId || !appUrl) return null;

  const script = httpUrlSchema.safeParse(scriptUrl);
  const site = httpUrlSchema.safeParse(appUrl);
  const id = uuidSchema.safeParse(websiteId);
  if (!script.success || !site.success || !id.success) return null;

  return {
    scriptUrl: script.data,
    websiteId: id.data,
    domain: new URL(site.data).hostname,
    origin: new URL(script.data).origin,
  };
}

function parseServer(env: NodeJS.ProcessEnv): AnalyticsServerConfig | null {
  if (env.ANALYTICS_SERVER_ENABLED !== "true") return null;

  const hostUrl = readVar(env, "UMAMI_HOST_URL");
  const websiteId = readVar(env, "UMAMI_WEBSITE_ID");
  const appUrl = readVar(env, "NEXT_PUBLIC_APP_URL");
  if (!hostUrl || !websiteId || !appUrl) return null;

  const host = httpUrlSchema.safeParse(hostUrl);
  const id = uuidSchema.safeParse(websiteId);
  const site = httpUrlSchema.safeParse(appUrl);
  if (!host.success || !id.success || !site.success) return null;

  return {
    endpoint: `${host.data.replace(/\/+$/, "")}/api/send`,
    websiteId: id.data,
    hostname: new URL(site.data).hostname,
  };
}

function parseDashboardUrl(env: NodeJS.ProcessEnv): string | null {
  const raw = readVar(env, "UMAMI_DASHBOARD_URL");
  if (!raw) return null;
  const parsed = httpUrlSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export function getAnalyticsConfig(
  env: NodeJS.ProcessEnv = process.env,
): AnalyticsConfig {
  try {
    return {
      tracker: parseTracker(env),
      server: parseServer(env),
      dashboardUrl: parseDashboardUrl(env),
    };
  } catch {
    return { tracker: null, server: null, dashboardUrl: null };
  }
}
