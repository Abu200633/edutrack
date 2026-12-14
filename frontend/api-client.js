export async function api(path, { method = 'GET', body, signal, quiet = false } = {}) {
  const request = new URL(path, 'https://edutrack.invalid/')
  const endpoint = new URL('../backend/api.php', import.meta.url)
  endpoint.searchParams.set('route', request.pathname.slice(1))
  for (const [key, value] of request.searchParams) {
    endpoint.searchParams.append(key === 'key' && method === 'GET' ? 'key[]' : key, value)
  }
  const response = await fetch(endpoint, {
    method,
    signal,
    credentials: 'same-origin',
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const data = await response.json()
  if (!response.ok) {
    if (response.status === 401 && !quiet) window.dispatchEvent(new Event('edutrack-session-expired'))
    const error = new Error(data.error || 'The server could not complete the request.')
    error.status = response.status
    throw error
  }
  return data
}

export async function loadState(keys, signal) {
  const query = new URLSearchParams()
  for (const key of new Set(keys.filter(Boolean))) query.append('key', key)
  const { records } = await api('state?' + query, { signal })
  return {
    read(key, fallback) {
      return records[key]?.value ?? fallback
    },
    async write(key, value) {
      const { version } = await api('state?key=' + encodeURIComponent(key), {
        method: 'PUT', body: { value, version: records[key]?.version ?? 0 },
      })
      records[key] = { version, value }
    },
  }
}
