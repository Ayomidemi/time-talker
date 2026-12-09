export const WAKE_LOCK_TIMEOUT_MS = 60 * 60 * 1000;

export type WakeLockSentinelLike = {
  released?: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: "release", listener: () => void) => void;
  removeEventListener?: (type: "release", listener: () => void) => void;
};

export type WakeLockNavigatorLike = {
  wakeLock?: {
    request: (type: "screen") => Promise<WakeLockSentinelLike>;
  };
};

export type WakeLockDocumentLike = {
  visibilityState: string;
  addEventListener: (type: string, listener: EventListenerOrEventListenerObject, options?: AddEventListenerOptions | boolean) => void;
  removeEventListener: (type: string, listener: EventListenerOrEventListenerObject, options?: EventListenerOptions | boolean) => void;
};

export type WakeLockWindowLike = {
  addEventListener: (type: string, listener: EventListenerOrEventListenerObject, options?: AddEventListenerOptions | boolean) => void;
  removeEventListener: (type: string, listener: EventListenerOrEventListenerObject, options?: EventListenerOptions | boolean) => void;
};

const ACTIVITY_EVENTS = ["pointerdown", "keydown", "touchstart", "wheel"] as const;

export function isWakeLockSupported(nav: WakeLockNavigatorLike | undefined = typeof navigator === "undefined" ? undefined : navigator) {
  return Boolean(nav?.wakeLock && typeof nav.wakeLock.request === "function");
}

export type WakeLockControllerOptions = {
  timeoutMs?: number;
  onStateChange?: (active: boolean) => void;
  nav?: WakeLockNavigatorLike;
  doc?: WakeLockDocumentLike;
  win?: WakeLockWindowLike;
};

export class WakeLockController {
  private readonly timeoutMs: number;
  private readonly onStateChange?: (active: boolean) => void;
  private readonly nav?: WakeLockNavigatorLike;
  private readonly doc?: WakeLockDocumentLike;
  private readonly win?: WakeLockWindowLike;

  private enabled = false;
  private timedOut = false;
  private sentinel: WakeLockSentinelLike | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private acquiring = false;
  private generation = 0;

  constructor(options: WakeLockControllerOptions = {}) {
    this.timeoutMs = options.timeoutMs ?? WAKE_LOCK_TIMEOUT_MS;
    this.onStateChange = options.onStateChange;
    this.nav = options.nav ?? (typeof navigator === "undefined" ? undefined : navigator);
    this.doc = options.doc ?? (typeof document === "undefined" ? undefined : document);
    this.win = options.win ?? (typeof window === "undefined" ? undefined : window);
  }

  private readonly handleRelease = () => {
    this.sentinel = null;
    this.onStateChange?.(false);
  };

  private readonly handleVisibilityChange = () => {
    if (!this.enabled || this.timedOut) return;
    if (this.doc?.visibilityState === "visible") {
      void this.acquire();
    }
  };

  private readonly handleActivity = () => {
    if (!this.enabled) return;
    const wasTimedOut = this.timedOut;
    this.timedOut = false;
    this.resetTimer();
    if ((wasTimedOut || !this.sentinel) && this.doc?.visibilityState === "visible") {
      void this.acquire();
    }
  };

  enable() {
    if (this.enabled) return;
    this.enabled = true;
    this.timedOut = false;
    this.doc?.addEventListener("visibilitychange", this.handleVisibilityChange);
    for (const event of ACTIVITY_EVENTS) {
      this.win?.addEventListener(event, this.handleActivity, { passive: true });
    }
    this.resetTimer();
    if (!this.doc || this.doc.visibilityState === "visible") {
      void this.acquire();
    }
  }

  disable() {
    if (!this.enabled && !this.sentinel && !this.timer) return;
    this.enabled = false;
    this.timedOut = false;
    this.generation += 1;
    this.clearTimer();
    this.doc?.removeEventListener("visibilitychange", this.handleVisibilityChange);
    for (const event of ACTIVITY_EVENTS) {
      this.win?.removeEventListener(event, this.handleActivity);
    }
    void this.release();
  }

  dispose() {
    this.disable();
  }

  private resetTimer() {
    this.clearTimer();
    this.timer = setTimeout(() => {
      this.timer = null;
      this.timedOut = true;
      this.generation += 1;
      void this.release();
    }, this.timeoutMs);
  }

  private clearTimer() {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private async acquire() {
    if (!this.enabled || this.timedOut || this.acquiring || this.sentinel) return;
    if (!isWakeLockSupported(this.nav)) return;
    const gen = this.generation;
    this.acquiring = true;
    try {
      const sentinel = await this.nav!.wakeLock!.request("screen");
      if (!this.enabled || this.timedOut || gen !== this.generation) {
        await sentinel.release().catch(() => {});
        return;
      }
      this.sentinel = sentinel;
      sentinel.addEventListener?.("release", this.handleRelease);
      this.onStateChange?.(true);
    } catch {
      // Browsers reject wake lock requests when hidden, on low battery, or in insecure contexts.
      this.onStateChange?.(false);
    } finally {
      this.acquiring = false;
    }
  }

  private async release() {
    const current = this.sentinel;
    this.sentinel = null;
    if (current) {
      current.removeEventListener?.("release", this.handleRelease);
      await current.release().catch(() => {});
    }
    this.onStateChange?.(false);
  }
}
