const CF_API = 'https://api.cloudflare.com/client/v4';

export interface Zone {
  id: string;
  name: string;
  status: string;
}

export interface PurgeResult {
  success: boolean;
  errors: { code: number; message: string }[];
  messages: string[];
}

async function request<T>(
  path: string,
  token: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(`${CF_API}${path}`, {
    ...options,
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });

  const body = await res.json() as { success: boolean; result: T; errors: { code: number; message: string }[] };

  if (!body.success) {
    const msg = body.errors?.map(e => `[${e.code}] ${e.message}`).join(', ') ?? 'Unknown Cloudflare API error';
    throw new Error(msg);
  }

  return body.result;
}

export async function listZones(token: string): Promise<Zone[]> {
  return request<Zone[]>('/zones?per_page=50', token);
}

export async function findZoneByDomain(token: string, domain: string): Promise<Zone | null> {
  const zones = await listZones(token);
  const hostname = new URL(domain.startsWith('http') ? domain : `https://${domain}`).hostname;

  // Match the most specific zone (longest suffix match)
  const match = zones
    .filter(z => hostname === z.name || hostname.endsWith(`.${z.name}`))
    .sort((a, b) => b.name.length - a.name.length)[0];

  return match ?? null;
}

export async function purgeFiles(token: string, zoneId: string, urls: string[]): Promise<PurgeResult> {
  // Cloudflare allows max 30 URLs per request
  const chunks: string[][] = [];
  for (let i = 0; i < urls.length; i += 30) {
    chunks.push(urls.slice(i, i + 30));
  }

  let finalResult: PurgeResult = { success: true, errors: [], messages: [] };

  for (const chunk of chunks) {
    const res = await fetch(`${CF_API}/zones/${zoneId}/purge_cache`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ files: chunk }),
    });

    const body = await res.json() as PurgeResult & { errors: { code: number; message: string }[] };

    if (!body.success) {
      const msg = body.errors?.map(e => `[${e.code}] ${e.message}`).join(', ') ?? 'Unknown error';
      throw new Error(msg);
    }
  }

  return finalResult;
}

export async function purgeEverything(token: string, zoneId: string): Promise<PurgeResult> {
  const res = await fetch(`${CF_API}/zones/${zoneId}/purge_cache`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ purge_everything: true }),
  });

  const body = await res.json() as PurgeResult & { errors: { code: number; message: string }[] };

  if (!body.success) {
    const msg = body.errors?.map(e => `[${e.code}] ${e.message}`).join(', ') ?? 'Unknown error';
    throw new Error(msg);
  }

  return body;
}
