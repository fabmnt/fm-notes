export interface LinkPreview {
  url: string;
  title: string | null;
  description: string | null;
  siteName: string | null;
  imageUrl: string | null;
  faviconUrl: string | null;
}

/** Rechaza destinos locales o de red privada (mitigación básica de SSRF). */
function assertPublicUrl(url: URL) {
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Solo se admiten URLs http(s)");
  }
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const privateHost =
    host === "localhost" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    /^(127|10|0)\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    /^169\.254\./.test(host) ||
    host === "::1" ||
    /^f[cd]/i.test(host);
  if (privateHost) throw new Error("Destino no permitido");
}

/** Lee metadatos Open Graph / Twitter / <title> de una página pública. */
export async function fetchLinkPreview(rawUrl: string, timeoutMs = 8000): Promise<LinkPreview> {
  const url = new URL(rawUrl);
  assertPublicUrl(url);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let html: string;
  let finalUrl: string;
  try {
    const res = await fetch(url.href, {
      redirect: "follow",
      signal: controller.signal,
      headers: { "user-agent": "fm-notes-link-preview/0.1", accept: "text/html" },
    });
    html = (await res.text()).slice(0, 512_000);
    finalUrl = res.url || url.href;
  } finally {
    clearTimeout(timer);
  }

  const meta = (key: string): string | null => {
    const re = new RegExp(
      `<meta[^>]+(?:property|name)=["']${key}["'][^>]*content=["']([^"']*)["']|<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${key}["']`,
      "i",
    );
    const m = html.match(re);
    const v = m?.[1] ?? m?.[2];
    return v ? decode(v.trim()) : null;
  };
  const abs = (v: string | null) => (v ? new URL(v, finalUrl).href : null);
  const titleTag = html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1];
  const icon = html.match(/<link[^>]+rel=["'][^"']*icon[^"']*["'][^>]*href=["']([^"']+)["']/i)?.[1];

  return {
    url: finalUrl,
    title: meta("og:title") ?? meta("twitter:title") ?? (titleTag ? decode(titleTag.trim()) : null),
    description: meta("og:description") ?? meta("twitter:description") ?? meta("description"),
    siteName: meta("og:site_name") ?? new URL(finalUrl).hostname,
    imageUrl: abs(meta("og:image") ?? meta("twitter:image")),
    faviconUrl: abs(icon ?? "/favicon.ico"),
  };
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  "#39": "'",
  apos: "'",
};
const decode = (s: string) =>
  s.replace(/&(amp|lt|gt|quot|#39|apos);/g, (m, e: string) => ENTITIES[e] ?? m);
