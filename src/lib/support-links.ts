/** Chuẩn hóa link hỗ trợ do admin nhập. Trả về "" nếu để trống, null nếu không hợp lệ. */

const FACEBOOK_HOSTS = ["facebook.com", "fb.com", "fb.me", "m.me"];
const ZALO_HOSTS = ["zalo.me", "chat.zalo.me"];

const onHost = (host: string, allowed: string[]) => allowed.some((h) => host === h || host.endsWith(`.${h}`));

function parse(input: string, allowed: string[]): string | null {
  const text = /^[a-z][a-z0-9+.-]*:/i.test(input) ? input : `https://${input}`;
  try {
    const url = new URL(text);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (!onHost(url.hostname.toLowerCase(), allowed)) return null;
    url.protocol = "https:";
    return url.href;
  } catch {
    return null;
  }
}

export function normalizeFacebook(raw: string): string | null {
  const v = raw.trim();
  if (!v) return "";
  if (/^[A-Za-z0-9.]{5,50}$/.test(v) && !v.includes("/")) return `https://facebook.com/${v}`;
  return parse(v, FACEBOOK_HOSTS);
}

export function normalizeZalo(raw: string): string | null {
  const v = raw.trim();
  if (!v) return "";
  const phone = v.replace(/[\s.-]/g, "");
  if (/^\+?\d{9,12}$/.test(phone)) return `https://zalo.me/${phone.replace(/^\+84/, "0").replace(/^\+/, "")}`;
  return parse(v, ZALO_HOSTS);
}

export type SupportLinks = { facebook: string; zalo: string };
