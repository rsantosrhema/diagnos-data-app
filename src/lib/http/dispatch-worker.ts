import "server-only";

const WORKER_FETCH_TIMEOUT_MS = 4_000;

export function getWorkerBaseUrl(req: Request): string {
  const envBase = process.env.NEXT_PUBLIC_APP_URL;
  if (envBase) return envBase.replace(/\/+$/, "");
  const proto = req.headers.get("x-forwarded-proto") ?? new URL(req.url).protocol.replace(":", "");
  const host = req.headers.get("host") ?? new URL(req.url).host;
  return `${proto}://${host}`;
}

export async function dispatchWorker(req: Request): Promise<void> {
  const key = process.env.INTERNAL_API_KEY;
  if (!key) return;
  const url = `${getWorkerBaseUrl(req)}/api/analysis-worker`;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "x-internal-api-key": key },
      signal: AbortSignal.timeout(WORKER_FETCH_TIMEOUT_MS),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      console.error(
        `[dispatch-worker] worker respondeu ${res.status}${detail ? `: ${detail}` : ""}`,
      );
    }
  } catch (err) {
    // O worker segue processando após o timeout; só a espera pela resposta é abortada.
    if (err instanceof Error && err.name === "TimeoutError") return;
    console.error("[dispatch-worker] falha ao acionar worker:", err);
  }
}
