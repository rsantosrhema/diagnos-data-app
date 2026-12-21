import { sanitizeEventData, type AnalyticsEventName } from "./events";

const MAX_QUEUE_SIZE = 20;
const POLL_INTERVAL_MS = 250;
const MAX_WAIT_MS = 5000;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type SanitizedData = Record<string, string | number>;

type QueuedOperation =
  | { kind: "track"; name: AnalyticsEventName; data: SanitizedData }
  | { kind: "identify"; leadId: string };

type UmamiTracker = {
  track?: (name: string, data?: SanitizedData) => void;
  identify?: (leadId: string) => void;
};

let queue: QueuedOperation[] = [];
let pollTimer: ReturnType<typeof setInterval> | null = null;
let waitedMs = 0;

function readUmami(): UmamiTracker | null {
  if (typeof window === "undefined") return null;
  const candidate = (window as Window & { umami?: unknown }).umami;
  if (
    (typeof candidate !== "object" || candidate === null) &&
    typeof candidate !== "function"
  ) {
    return null;
  }
  const tracker = candidate as UmamiTracker;
  if (
    typeof tracker.track !== "function" &&
    typeof tracker.identify !== "function"
  ) {
    return null;
  }
  return tracker;
}

function stopPolling(): void {
  if (pollTimer !== null) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
  waitedMs = 0;
}

function runOperations(
  tracker: UmamiTracker,
  operations: QueuedOperation[],
): void {
  for (const operation of operations) {
    try {
      if (operation.kind === "track") {
        if (typeof tracker.track === "function") {
          tracker.track(operation.name, operation.data);
        }
      } else if (typeof tracker.identify === "function") {
        tracker.identify(operation.leadId);
      }
    } catch {
      // Erro do tracker de terceiro não pode interromper a fila.
    }
  }
}

function flushIfReady(): boolean {
  const tracker = readUmami();
  if (!tracker) return false;
  const operations = queue;
  queue = [];
  stopPolling();
  runOperations(tracker, operations);
  return true;
}

function enqueue(operation: QueuedOperation): void {
  const tracker = readUmami();
  if (tracker) {
    runOperations(tracker, [operation]);
    return;
  }

  if (queue.length >= MAX_QUEUE_SIZE) return;
  queue.push(operation);

  if (pollTimer === null) {
    waitedMs = 0;
    pollTimer = setInterval(() => {
      if (flushIfReady()) return;
      waitedMs += POLL_INTERVAL_MS;
      if (waitedMs >= MAX_WAIT_MS) {
        queue = [];
        stopPolling();
      }
    }, POLL_INTERVAL_MS);
  }
}

export function track(name: AnalyticsEventName, data?: object): void {
  if (typeof window === "undefined") return;
  const sanitized = sanitizeEventData(name, data ?? {});
  if (sanitized === undefined) return;
  enqueue({ kind: "track", name, data: sanitized });
}

export function identifyLead(leadId: string): void {
  if (typeof window === "undefined") return;
  if (typeof leadId !== "string" || !UUID_PATTERN.test(leadId)) return;
  enqueue({ kind: "identify", leadId });
}

export function resetAnalyticsClientForTests(): void {
  queue = [];
  stopPolling();
}
