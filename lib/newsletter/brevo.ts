/**
 * The newsletter's provider, Brevo, behind a small interface. The service
 * depends on the interface; the tests pass a fake, production this client.
 *
 * Errors never carry the API key or an address: only the call and its status.
 */

export type OutgoingEmail = {
  to: string;
  subject: string;
  html: string;
  text: string;
  headers?: Record<string, string>;
  tags?: string[];
};

export interface NewsletterProvider {
  isSubscribed(email: string): Promise<boolean>;
  subscribe(email: string): Promise<void>;
  unsubscribe(email: string): Promise<void>;
  send(mail: OutgoingEmail): Promise<void>;
}

export class ProviderError extends Error {
  readonly status: number;

  constructor(call: string, status: number) {
    super(`newsletter provider: ${call} failed with status ${status}`);
    this.name = "ProviderError";
    this.status = status;
  }
}

export type BrevoConfig = {
  apiKey: string;
  listId: number;
  sender: { name: string; email: string };
  replyTo?: { name: string; email: string };
  fetch?: typeof fetch;
  baseUrl?: string;
  timeoutMs?: number;
};

export class BrevoClient implements NewsletterProvider {
  private readonly config: BrevoConfig;
  private readonly fetcher: typeof fetch;
  private readonly baseUrl: string;

  constructor(config: BrevoConfig) {
    this.config = config;
    this.fetcher = config.fetch ?? fetch;
    this.baseUrl = config.baseUrl ?? "https://api.brevo.com/v3";
  }

  private request(method: string, path: string, body?: unknown) {
    return this.fetcher(`${this.baseUrl}${path}`, {
      method,
      headers: {
        "api-key": this.config.apiKey,
        accept: "application/json",
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(this.config.timeoutMs ?? 10_000),
      cache: "no-store",
    });
  }

  async isSubscribed(email: string): Promise<boolean> {
    const response = await this.request("GET", `/contacts/${encodeURIComponent(email)}`);
    if (response.status === 404) return false;
    if (!response.ok) throw new ProviderError("read contact", response.status);
    const contact = (await response.json()) as { listIds?: unknown; emailBlacklisted?: unknown };
    const lists = Array.isArray(contact.listIds) ? contact.listIds : [];
    return lists.includes(this.config.listId) && contact.emailBlacklisted !== true;
  }

  async subscribe(email: string): Promise<void> {
    // The reader has just confirmed, so an earlier unsubscription is lifted.
    const response = await this.request("POST", "/contacts", {
      email,
      listIds: [this.config.listId],
      updateEnabled: true,
      emailBlacklisted: false,
    });
    if (!response.ok) throw new ProviderError("add contact", response.status);
  }

  async unsubscribe(email: string): Promise<void> {
    const response = await this.request(
      "POST",
      `/contacts/lists/${this.config.listId}/contacts/remove`,
      { emails: [email] },
    );
    // 400 and 404: the address is not, or no longer, on the list.
    if (!response.ok && response.status !== 400 && response.status !== 404) {
      throw new ProviderError("remove contact", response.status);
    }
  }

  async send(mail: OutgoingEmail): Promise<void> {
    const response = await this.request("POST", "/smtp/email", {
      sender: this.config.sender,
      to: [{ email: mail.to }],
      ...(this.config.replyTo ? { replyTo: this.config.replyTo } : {}),
      subject: mail.subject,
      htmlContent: mail.html,
      textContent: mail.text,
      ...(mail.headers ? { headers: mail.headers } : {}),
      ...(mail.tags ? { tags: mail.tags } : {}),
    });
    if (!response.ok) throw new ProviderError("send email", response.status);
  }
}
