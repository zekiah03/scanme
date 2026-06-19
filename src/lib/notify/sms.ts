import "server-only";

/**
 * SMS is optional in the MVP. We define the provider behind an interface so a
 * concrete provider (Twilio, Semaphore, Movider, etc.) can be added later
 * without touching the notification flow.
 */
export interface SmsProvider {
  send(to: string, body: string): Promise<void>;
}

/** No-op provider used until a real one is configured. */
class NoopSmsProvider implements SmsProvider {
  async send(to: string, body: string): Promise<void> {
    console.warn("[sms] no provider configured — would send:", { to, body });
  }
}

export function getSmsProvider(): SmsProvider {
  // Swap in a real provider here when ready, gated on its env vars.
  return new NoopSmsProvider();
}
