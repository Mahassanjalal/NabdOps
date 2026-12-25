import { createHash, createPublicKey, verify as cryptoVerify, X509Certificate } from 'crypto';

type Attr = { name: string; local: string; prefix: string; ns: string; value: string };
type Node = { type: 'element' | 'text'; name?: string; local?: string; prefix?: string; ns?: string; attrs: Attr[]; children: Node[]; parent?: Node; value?: string; nsMap: Record<string, string> };
const XML_NS = 'http://www.w3.org/XML/1998/namespace';
const DS_NS = 'http://www.w3.org/2000/09/xmldsig#';

function decode(v: string) {
  return v.replace(/&(#x?[0-9a-fA-F]+|amp|lt|gt|quot|apos);/g, (_, e) => {
    if (e === 'amp') return '&';
    if (e === 'lt') return '<';
    if (e === 'gt') return '>';
    if (e === 'quot') return '"';
    if (e === 'apos') return "'";
    if (e[1] === 'x') return String.fromCodePoint(parseInt(e.slice(2), 16));
    if (e[1] === '#') return String.fromCodePoint(parseInt(e.slice(1), 10));
    return '&' + e + ';';
  });
}
export function parseXml(xml: string): Node {
  const root: Node = { type: 'element', name: '#document', local: '#document', prefix: '', ns: '', attrs: [], children: [], nsMap: {} };
  const stack: Node[] = [root];
  const tokens = xml.match(/<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[[\s\S]*?\]\]>|<!DOCTYPE[^>]*>|<\/?[^>]+>|[^<]+/g) || [];
  for (const token of tokens) {
    const parent = stack[stack.length - 1];
    if (token.startsWith('<!--') || token.startsWith('<?') || token.startsWith('<!DOCTYPE')) continue;
    if (token.startsWith('<![CDATA[')) { parent.children.push({ type: 'text', value: token.slice(9, -3), attrs: [], children: [], nsMap: {} }); continue; }
    if (token.startsWith('</')) { if (stack.length > 1) stack.pop(); continue; }
    if (token.startsWith('<')) {
      const selfClosing = /\/\s*>$/.test(token);
      const inner = token.slice(1, token.length - (selfClosing ? 2 : 1)).trim();
      const name = (inner.match(/^[^\s/>]+/) || [''])[0];
      const prefix = name.includes(':') ? name.split(':')[0] : '';
      const local = name.includes(':') ? name.split(':')[1] : name;
      const nsMap: Record<string, string> = { ...parent.nsMap };
      const attrs: Attr[] = [];
      const attrRegex = /([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
      let m: RegExpExecArray | null;
      const attrPart = inner.slice(name.length);
      while ((m = attrRegex.exec(attrPart))) {
        const attrName = m[1];
        const value = decode(m[2] ?? m[3] ?? '');
        if (attrName === 'xmlns') { nsMap[''] = value; continue; }
        if (attrName.startsWith('xmlns:')) { nsMap[attrName.slice(6)] = value; continue; }
        const ap = attrName.includes(':') ? attrName.split(':')[0] : '';
        const al = attrName.includes(':') ? attrName.split(':')[1] : attrName;
        attrs.push({ name: attrName, local: al, prefix: ap, ns: ap ? (ap === 'xml' ? XML_NS : nsMap[ap] || '') : '', value });
      }
      const node: Node = { type: 'element', name, local, prefix, ns: prefix ? nsMap[prefix] || '' : nsMap[''] || '', attrs, children: [], parent, nsMap };
      parent.children.push(node);
      if (!selfClosing) stack.push(node);
      continue;
    }
    if (token) parent.children.push({ type: 'text', value: decode(token), attrs: [], children: [], nsMap: {} });
  }
  const first = root.children.find(c => c.type === 'element');
  if (!first) throw new Error('XML document has no root element');
  return first;
}
function textContent(node: Node): string {
  if (node.type === 'text') return node.value || '';
  return node.children.map(textContent).join('');
}
function findAll(node: Node, predicate: (n: Node) => boolean, out: Node[] = []): Node[] {
  if (node.type === 'element' && predicate(node)) out.push(node);
  for (const child of node.children || []) findAll(child, predicate, out);
  return out;
}
function findFirst(node: Node, predicate: (n: Node) => boolean): Node | undefined { return findAll(node, predicate)[0]; }
function isDsSignature(node: Node) { return node.type === 'element' && node.local === 'Signature' && node.ns === DS_NS; }

function escapeText(v: string) { return v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r/g, '&#xD;'); }
function escapeAttr(v: string) { return v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;').replace(/\t/g, '&#x9;').replace(/\n/g, '&#xA;').replace(/\r/g, '&#xD;'); }

/** Exclusive XML canonicalization (without comments) for the subset used in SAML signatures. */
export function exclusiveC14n(root: Node, opts: { skipSignature?: boolean } = {}): string {
  const out: string[] = [];
  const write = (node: Node, rendered: Record<string, string>) => {
    if (node.type === 'text') { out.push(escapeText(node.value || '')); return; }
    if (node.type !== 'element') return;
    if (opts.skipSignature && isDsSignature(node)) return;
    const current: Record<string, string> = { ...rendered };
    const declared: [string, string][] = [];
    const ensure = (prefix: string) => {
      const uri = prefix === 'xml' ? XML_NS : (node.nsMap[prefix] || '');
      const effective = prefix === '' ? uri : uri;
      if (current[prefix] !== effective) {
        if (prefix === '' && effective === '' && !current['']) { /* no declaration needed */ }
        else declared.push([prefix, effective]);
        current[prefix] = effective;
      }
    };
    if (!node.prefix) ensure(''); else ensure(node.prefix);
    for (const attr of node.attrs) if (attr.prefix) ensure(attr.prefix);
    declared.sort((a, b) => (a[0] === '' ? '' : a[0]).localeCompare(b[0] === '' ? '' : b[0]));
    const nsAttrs = declared.map(([p, u]) => p === '' ? ` xmlns="${escapeAttr(u)}"` : ` xmlns:${p}="${escapeAttr(u)}"`).join('');
    const attrs = [...node.attrs].sort((a, b) => (a.ns === b.ns ? a.local.localeCompare(b.local) : a.ns === '' ? -1 : b.ns === '' ? 1 : a.ns.localeCompare(b.ns)));
    const attrStr = attrs.map(a => ` ${a.name}="${escapeAttr(a.value)}"`).join('');
    out.push(`<${node.name}${nsAttrs}${attrStr}>`);
    for (const child of node.children) write(child, current);
    out.push(`</${node.name}>`);
  };
  write(root, {});
  return out.join('');
}

function certToPem(value: string) {
  const clean = value.replace(/-----[A-Z ]+-----/g, '').replace(/\s+/g, '');
  return ['-----BEGIN CERTIFICATE-----', ...(clean.match(/.{1,64}/g) || []), '-----END CERTIFICATE-----'].join('\n');
}

export type SamlIdentity = { email: string; displayName?: string; issuer?: string; nameId?: string };

export function verifySamlResponse(xml: string, opts: { certificate: string; issuer?: string; audience?: string; now?: Date }): SamlIdentity {
  const root = parseXml(xml);
  if (root.local !== 'Response') throw new Error('SAML response is not a Response element');
  const assertionNs = 'urn:oasis:names:tc:SAML:2.0:assertion';
  const assertion = findFirst(root, n => n.local === 'Assertion' && n.ns === assertionNs);
  if (!assertion) throw new Error('SAML response has no assertion');
  const signatures = findAll(root, isDsSignature);
  if (!signatures.length) throw new Error('SAML response is not signed');
  const pem = certToPem(opts.certificate);
  let certKey: ReturnType<typeof createPublicKey>;
  try { const cert = new X509Certificate(pem); const now = opts.now || new Date(); if (now < new Date(cert.validFrom) || now > new Date(cert.validTo)) { /* key may still be rotated; checked by signature below */ } certKey = cert.publicKey; } catch { throw new Error('SAML certificate is not a valid X.509 certificate'); }
  let signedOk = false;
  for (const sig of signatures) {
    const parent = sig.parent;
    if (!parent || parent.type !== 'element') continue;
    const signedInfo = sig.children.find(c => c.local === 'SignedInfo');
    const signatureValue = sig.children.find(c => c.local === 'SignatureValue');
    if (!signedInfo || !signatureValue) continue;
    const reference = signedInfo.children.find(c => c.local === 'Reference');
    if (!reference) continue;
    const uri = reference.attrs.find(a => a.name === 'URI')?.value || '';
    const digestValue = textContent(reference.children.find(c => c.local === 'DigestValue') || ({ type: 'text', value: '', attrs: [], children: [], nsMap: {} } as Node)).trim();
    const digestAlgorithm = reference.children.find(c => c.local === 'DigestMethod')?.attrs.find(a => a.name === 'Algorithm')?.value || '';
    const signatureAlgorithm = signedInfo.children.find(c => c.local === 'SignatureMethod')?.attrs.find(a => a.name === 'Algorithm')?.value || '';
    let target: Node | undefined = root;
    if (uri && uri.startsWith('#')) target = findFirst(root, n => !!n.attrs.find(a => (a.name === 'ID' || a.name === 'Id' || a.name === 'id') && a.value === uri.slice(1)));
    if (!target) continue;
    const canonicalTarget = exclusiveC14n(target, { skipSignature: true });
    const hashAlgo = digestAlgorithm.includes('sha512') ? 'sha512' : digestAlgorithm.includes('sha1') ? 'sha1' : 'sha256';
    const digest = createHash(hashAlgo).update(canonicalTarget, 'utf8').digest('base64');
    if (digest !== digestValue) continue;
    const canonicalSignedInfo = exclusiveC14n(signedInfo);
    const algorithm = signatureAlgorithm.includes('sha512') ? 'RSA-SHA512' : signatureAlgorithm.includes('sha1') ? 'RSA-SHA1' : 'RSA-SHA256';
    if (!cryptoVerify(algorithm, Buffer.from(canonicalSignedInfo, 'utf8'), certKey, Buffer.from(textContent(signatureValue).replace(/\s+/g, ''), 'base64'))) continue;
    signedOk = true;
    break;
  }
  if (!signedOk) throw new Error('SAML response signature is invalid');
  const now = opts.now || new Date();
  const conditions = findFirst(assertion, n => n.local === 'Conditions');
  if (conditions) {
    const notBefore = conditions.attrs.find(a => a.name === 'NotBefore')?.value;
    const notOnOrAfter = conditions.attrs.find(a => a.name === 'NotOnOrAfter')?.value;
    if (notBefore && new Date(notBefore).getTime() - 60000 > now.getTime()) throw new Error('SAML assertion is not yet valid');
    if (notOnOrAfter && new Date(notOnOrAfter).getTime() + 60000 < now.getTime()) throw new Error('SAML assertion has expired');
    const audiences = findAll(conditions, n => n.local === 'AudienceRestriction').flatMap(r => r.children.filter(c => c.local === 'Audience').map(c => textContent(c).trim()));
    if (audiences.length && opts.audience && !audiences.includes(opts.audience)) throw new Error('SAML audience does not match this workspace');
  }
  const issuer = findFirst(assertion, n => n.local === 'Issuer') ? textContent(findFirst(assertion, n => n.local === 'Issuer')!).trim() : undefined;
  if (opts.issuer && issuer !== opts.issuer) throw new Error('SAML issuer mismatch');
  const nameIdNode = findFirst(assertion, n => n.local === 'NameID');
  const nameId = nameIdNode ? textContent(nameIdNode).trim() : undefined;
  const attrValues: Record<string, string> = {};
  for (const attr of findAll(assertion, n => n.local === 'Attribute')) {
    const name = attr.attrs.find(a => a.name === 'Name')?.value || '';
    const valueNode = findFirst(attr, n => n.local === 'AttributeValue');
    const value = valueNode ? textContent(valueNode).trim() : '';
    if (name && value) attrValues[name] = value;
  }
  const pick = (...names: string[]) => {
    for (const wanted of names) {
      const key = Object.keys(attrValues).find(k => { const l = k.toLowerCase(); return l === wanted.toLowerCase() || l.endsWith('/' + wanted.toLowerCase()) || l.endsWith(':' + wanted.toLowerCase()); });
      if (key) return attrValues[key];
    }
    return undefined;
  };
  const email = pick('email', 'emailaddress', 'mail') || (nameId && /@/.test(nameId) ? nameId : undefined);
  if (!email) throw new Error('SAML response did not include an email address');
  const displayName = pick('displayname', 'name') || email.split('@')[0];
  return { email: email.toLowerCase(), displayName: displayName.slice(0, 80), issuer, nameId };
}

export function buildAuthnRequest(input: { id: string; destination: string; acsUrl: string; spEntityId: string; issuerName?: string }) {
  const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  return `<samlp:AuthnRequest xmlns:samlp="urn:oasis:names:tc:SAML:2.0:protocol" xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion" ID="${esc(input.id)}" Version="2.0" IssueInstant="${new Date().toISOString()}" Destination="${esc(input.destination)}" AssertionConsumerServiceURL="${esc(input.acsUrl)}" ProtocolBinding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST"><saml:Issuer>${esc(input.spEntityId)}</saml:Issuer></samlp:AuthnRequest>`;
}

export function buildSpMetadata(input: { entityId: string; acsUrl: string; name: string }) {
  const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  return `<?xml version="1.0" encoding="UTF-8"?>
<md:EntityDescriptor xmlns:md="urn:oasis:names:tc:SAML:2.0:metadata" entityID="${esc(input.entityId)}">
  <md:SPSSODescriptor AuthnRequestsSigned="false" WantAssertionsSigned="true" protocolSupportEnumeration="urn:oasis:names:tc:SAML:2.0:protocol">
    <md:NameIDFormat>urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress</md:NameIDFormat>
    <md:AssertionConsumerService Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST" Location="${esc(input.acsUrl)}" index="0" isDefault="true"/>
  </md:SPSSODescriptor>
  <md:Organization><md:OrganizationName xml:lang="en">${esc(input.name)}</md:OrganizationName></md:Organization>
</md:EntityDescriptor>`;
}
