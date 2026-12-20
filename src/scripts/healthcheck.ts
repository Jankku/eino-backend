// Container health probe for images without wget or curl: `eino healthcheck`.
export const healthcheck = async (): Promise<boolean> => {
  const port = process.env.PORT ?? '5000';
  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/v2/health`, {
      signal: AbortSignal.timeout(5000),
    });
    return response.ok;
  } catch {
    return false;
  }
};
