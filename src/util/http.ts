const HTTP_TIMEOUT_MS = 15_000;

const ERROR_BODY_MAX_LENGTH = 500;

class HttpError extends Error {
  status: number;
  statusText: string;
  body: string;

  constructor(status: number, statusText: string, body: string) {
    const reason = [statusText, body].filter(Boolean).join(': ');
    super(`Request failed with status ${status}${reason ? ` ${reason}` : ''}`);
    this.name = 'HttpError';
    this.status = status;
    this.statusText = statusText;
    this.body = body;
  }
}

const readErrorBody = async (response: Response): Promise<string> => {
  try {
    const text = await response.text();
    return text.replaceAll(/\s+/g, ' ').trim().slice(0, ERROR_BODY_MAX_LENGTH);
  } catch {
    return '';
  }
};

export const fetchResponse = async (
  url: string | URL,
  options: RequestInit = {},
): Promise<Response> => {
  const response = await fetch(url, {
    ...options,
    signal: options.signal ?? AbortSignal.timeout(HTTP_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new HttpError(response.status, response.statusText, await readErrorBody(response));
  }
  return response;
};

export const fetchJson = async (url: string | URL): Promise<unknown> => {
  const response = await fetchResponse(url);
  return response.json();
};
