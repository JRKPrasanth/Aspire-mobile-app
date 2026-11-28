import {AppState} from 'react-native';

class SessionGuardService {
  private readonly IDLE_TIMEOUT_MS = 10 * 60 * 1000;
  private readonly CHECK_INTERVAL_MS = 30 * 1000;
  private lastActivityAt = Date.now();
  private timer: ReturnType<typeof setInterval> | null = null;
  private onIdleTimeout: (() => Promise<void> | void) | null = null;
  private onSessionExpired: (() => Promise<void> | void) | null = null;
  private logoutInProgress = false;
  private idleTimeoutMs: number | null = this.IDLE_TIMEOUT_MS;
  private externalActivityCount = 0;

  start(options: {
    onIdleTimeout: () => Promise<void> | void;
    onSessionExpired: () => Promise<void> | void;
    idleTimeoutMs?: number | null;
  }): void {
    this.onIdleTimeout = options.onIdleTimeout;
    this.onSessionExpired = options.onSessionExpired;
    this.idleTimeoutMs =
      options.idleTimeoutMs === null
        ? null
        : options.idleTimeoutMs || this.IDLE_TIMEOUT_MS;
    this.markActivity('session_guard_start');
    this.stopTimer();

    this.timer = setInterval(() => {
      void this.checkIdleTimeout();
    }, this.CHECK_INTERVAL_MS);
  }

  stop(): void {
    this.stopTimer();
    this.logoutInProgress = false;
    this.externalActivityCount = 0;
  }

  markActivity(_source: string = 'unknown'): void {
    this.lastActivityAt = Date.now();
  }

  getIdleDurationMs(): number {
    return Math.max(0, Date.now() - this.lastActivityAt);
  }

  beginExternalActivity(source: string): () => void {
    this.externalActivityCount += 1;
    this.markActivity(`${source}_started`);

    let released = false;
    return () => {
      if (released) {
        return;
      }

      released = true;
      this.externalActivityCount = Math.max(0, this.externalActivityCount - 1);
      this.markActivity(`${source}_finished`);
    };
  }

  hasExternalActivity(): boolean {
    return this.externalActivityCount > 0;
  }

  async runExternalActivity<T>(
    source: string,
    launch: () => Promise<T>,
  ): Promise<T> {
    const endExternalActivity = this.beginExternalActivity(source);
    let leftApp = AppState.currentState !== 'active';
    let released = false;
    let subscription: ReturnType<typeof AppState.addEventListener> | null =
      null;

    const release = () => {
      if (released) return;
      released = true;
      subscription?.remove();
      endExternalActivity();
    };

    subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') {
        leftApp = true;
        return;
      }

      if (leftApp) {
        // Let the app-level active listener observe the exemption before releasing it.
        setTimeout(release, 300);
      }
    });

    try {
      const result = await launch();
      // Some handlers open in-place and never background the app.
      setTimeout(() => {
        if (!leftApp && AppState.currentState === 'active') release();
      }, 2500);
      return result;
    } catch (error) {
      release();
      throw error;
    }
  }

  async handleAppBecameActive(): Promise<void> {
    if (this.logoutInProgress) {
      return;
    }

    if (this.hasExternalActivity()) {
      this.markActivity('external_activity_returned');
      return;
    }

    if (
      this.idleTimeoutMs !== null &&
      this.getIdleDurationMs() >= this.idleTimeoutMs
    ) {
      if (!this.onIdleTimeout) {
        return;
      }

      this.logoutInProgress = true;
      try {
        await this.onIdleTimeout();
      } finally {
        this.logoutInProgress = false;
      }
      return;
    }

    this.markActivity('app_active');
  }

  async handleSessionExpired(): Promise<void> {
    if (this.logoutInProgress || !this.onSessionExpired) {
      return;
    }

    this.logoutInProgress = true;
    try {
      await this.onSessionExpired();
    } finally {
      this.logoutInProgress = false;
    }
  }

  private async checkIdleTimeout(): Promise<void> {
    if (
      this.logoutInProgress ||
      this.hasExternalActivity() ||
      !this.onIdleTimeout
    ) {
      return;
    }

    if (
      this.idleTimeoutMs === null ||
      this.getIdleDurationMs() < this.idleTimeoutMs
    ) {
      return;
    }

    this.logoutInProgress = true;
    try {
      await this.onIdleTimeout();
    } finally {
      this.logoutInProgress = false;
    }
  }

  private stopTimer(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}

export default new SessionGuardService();
