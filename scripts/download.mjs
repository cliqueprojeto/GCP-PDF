/// fetch that tries again when the server is briefly unavailable (5xx, 429, dropped connection). Each attempt has its own limit.
export async function download(url, {timeout = 60000, attempts = 5, wait = 3000, ...options} = {}) {
  for (let n = 1; ; n++) {
    try {
      const response = await fetch(url, {...options, signal: AbortSignal.timeout(timeout)});
      if (response.ok || n === attempts || (response.status < 500 && response.status !== 429)) return response;
    } catch (error) { if (n === attempts) throw error; }
    await new Promise(done => setTimeout(done, wait * 2 ** (n - 1)));
  }
}
