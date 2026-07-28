export class FetchError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = 'FetchError';
  }
}

export class Fetcher {
  private readonly baseUrl: string;

  constructor(baseUrl = '') {
    this.baseUrl = baseUrl;
  }

  async get<Type>(url: string, signal?: AbortSignal): Promise<Type> {
    const response = await fetch(this.url(url), { method: 'GET', signal });
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    return Fetcher.processResponse<Type>(response);
  }

  async post<Type>(url: string, body: unknown): Promise<Type> {
    const response = await fetch(this.url(url), {
      method: 'POST',
      headers: Fetcher.headers(),
      body: JSON.stringify(body)
    });
    return Fetcher.processResponse<Type>(response);
  }

  async delete<Type>(url: string): Promise<Type> {
    const response = await fetch(this.url(url), {
      method: 'DELETE',
      headers: Fetcher.headers(false)
    });
    return Fetcher.processResponse<Type>(response);
  }

  async put<Type>(url: string, body: unknown): Promise<Type> {
    const response = await fetch(this.url(url), {
      method: 'PUT',
      headers: Fetcher.headers(),
      body: JSON.stringify(body)
    });
    return Fetcher.processResponse<Type>(response);
  }

  async patch<Type>(url: string, body?: unknown): Promise<Type> {
    const options: RequestInit = {
      method: 'PATCH',
      headers: Fetcher.headers()
    };
    if (body !== undefined) options.body = JSON.stringify(body);

    const response = await fetch(this.url(url), options);
    return Fetcher.processResponse<Type>(response);
  }

  private url(url: string): string {
    if (url.startsWith('http://') || url.startsWith('https://')) return url;
    return `${this.baseUrl}${url}`;
  }

  private static headers(includeContentType = true): Record<string, string> {
    return includeContentType ? { 'Content-Type': 'application/json' } : {};
  }

  private static async processResponse<Type>(response: Response): Promise<Type> {
    const body = await response.json().catch((): undefined => undefined);
    if (response.ok) return body as Type;

    const message =
      body && typeof body === 'object' && 'message' in body && typeof body.message === 'string'
        ? body.message
        : `Request failed with ${response.status}`;
    throw new FetchError(message, response.status);
  }
}
