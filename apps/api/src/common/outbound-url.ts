import { BadRequestException } from '@nestjs/common';
import { lookup } from 'dns/promises';
import { isIP } from 'net';

function ipv4Private(ip: string) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 192 && b === 0 && (parts[2] === 0 || parts[2] === 2)) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a === 198 && b === 51 && parts[2] === 100) return true;
  if (a === 203 && b === 0 && parts[2] === 113) return true;
  if (a >= 224) return true;
  return false;
}

export function isPrivateIp(address: string) {
  const clean = address.replace(/^\[|\]$/g, '').split('%')[0].toLowerCase();
  const family = isIP(clean);
  if (family === 4) return ipv4Private(clean);
  if (family === 6) {
    if (clean === '::' || clean === '::1') return true;
    if (clean.startsWith('fc') || clean.startsWith('fd')) return true;
    if (/^fe[89ab]/.test(clean)) return true;
    const mapped = clean.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return ipv4Private(mapped[1]);
    const hexMapped = clean.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (hexMapped) {
      const hi = parseInt(hexMapped[1], 16), lo = parseInt(hexMapped[2], 16);
      return ipv4Private(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`);
    }
    return false;
  }
  return true;
}

function isLocalHostname(hostname: string) {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  return host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal');
}

/** Synchronous validation for URLs stored in configuration. Blocks private IP literals and non-HTTPS URLs. */
export function assertPublicHttpsUrl(raw: string, label = 'URL'): URL {
  let url: URL;
  try { url = new URL(String(raw || '').trim()); } catch { throw new BadRequestException(`Enter a valid ${label}`); }
  if (url.protocol !== 'https:') throw new BadRequestException(`${label} must use HTTPS`);
  if (url.username || url.password) throw new BadRequestException(`${label} must not include credentials`);
  if (isLocalHostname(url.hostname)) throw new BadRequestException(`${label} must not point to a local host`);
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (isIP(host) && isPrivateIp(host)) throw new BadRequestException(`${label} must not point to a private or reserved address`);
  return url;
}

/** Async validation used before server-side fetches: HTTPS only, no private DNS targets, no redirects. */
export async function assertSafeExternalUrl(raw: string, label = 'URL'): Promise<URL> {
  const url = assertPublicHttpsUrl(raw, label);
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (isIP(host)) return url;
  let addresses: { address: string }[];
  try {
    addresses = await lookup(host, { all: true, verbatim: true });
  } catch {
    throw new BadRequestException(`Could not resolve ${label} host`);
  }
  if (!addresses.length) throw new BadRequestException(`Could not resolve ${label} host`);
  if (addresses.some(entry => isPrivateIp(entry.address))) throw new BadRequestException(`${label} resolves to a private or reserved address`);
  return url;
}
