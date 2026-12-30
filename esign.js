/* Scaviar e-sign: puts the answers onto the original PDF and adds the signing certificate.
   Used by the signing page (sign.html) and by the app (which also seals the result). Needs pdf-lib; the seal also needs node-forge. */
(function () {
  const ansi = s => String(s == null ? '' : s).replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...').replace(/[^\x20-\x7E\xA0-\xFF\n]/g, '?');
  const plain = s => String(s == null ? '' : s).replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...');
  const fmt = (t, tz) => { if (!t) return ''; const o = {month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short'}; try { return new Date(t).toLocaleString('en-US', Object.assign({timeZone: tz || undefined}, o)).replace(/\u202f/g, ' '); } catch (e) { return new Date(t).toLocaleString('en-US', o).replace(/\u202f/g, ' '); } };
  const device = a => { a = String(a || ''); const os = /iPhone/.test(a) ? 'iPhone' : /iPad/.test(a) ? 'iPad' : /Android/.test(a) ? 'Android' : /Mac OS/.test(a) ? 'Mac' : /Windows/.test(a) ? 'Windows' : /Linux/.test(a) ? 'Linux' : 'Device'; const br = /Edg\//.test(a) ? 'Edge' : /CriOS|Chrome\//.test(a) ? 'Chrome' : /FxiOS|Firefox\//.test(a) ? 'Firefox' : /Safari\//.test(a) ? 'Safari' : 'Browser'; return os + ', ' + br; };
  const ROLE = {ok: ['Approver', 'Approved'], view: ['Reader', 'Confirmed'], cc: ['Gets a copy', '']};
  /* the page as people see it (turned, trimmed) to the page as the file stores it */
  function place(page) { const b = page.getCropBox(), r = ((page.getRotation().angle % 360) + 360) % 360, W = r % 180 ? b.height : b.width, H = r % 180 ? b.width : b.height;
    return {W, H, r, at: (u, v) => r === 90 ? [b.x + v, b.y + u] : r === 180 ? [b.x + b.width - u, b.y + v] : r === 270 ? [b.x + b.width - v, b.y + b.height - u] : [b.x + u, b.y + b.height - v]}; }
  /* letters the built-in PDF font does not have (₱, Chinese, emoji) are drawn from the device's own fonts */
  async function wordPic(doc, t, size, bold, col) { const k = 6, c = document.createElement('canvas'), x = c.getContext('2d'), f = `${bold ? 700 : 400} ${size * k}px Helvetica, Arial, "Noto Sans", sans-serif`; x.font = f; const w = Math.ceil(x.measureText(t).width) + k; c.width = Math.min(8000, w); c.height = Math.ceil(size * k * 1.5); x.font = f; x.fillStyle = col || '#121a33'; x.textBaseline = 'alphabetic'; x.fillText(t, 0, size * k * 1.1); const img = await doc.embedPng(c.toDataURL('image/png')); return {img, w: c.width / k, h: c.height / k, base: size * .4}; }
  const odd = t => /[^\x20-\x7E\xA0-\xFF\n]/.test(t);
  async function build(pdfBytes, env) {
    const {PDFDocument, StandardFonts, rgb, degrees} = PDFLib;
    const doc = await PDFDocument.load(pdfBytes, {ignoreEncryption: true, updateMetadata: false});
    const helv = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const pages = doc.getPages(), imgs = {};
    const ink = rgb(.07, .1, .2), gray = rgb(.37, .39, .44), soft = rgb(.87, .88, .91);
    const png = async v => imgs[v] || (imgs[v] = await doc.embedPng(v));
    async function word(page, t, x, y, size, o = {}) { t = plain(t); const f = o.bold ? bold : helv, rot = o.rot || 0; if (!odd(t)) { page.drawText(t, {x, y, size, font: f, color: o.color || ink, rotate: degrees(rot)}); return; } const p = await wordPic(doc, t, size, o.bold, o.css), a = rot * Math.PI / 180, d = p.base; page.drawImage(p.img, {x: x + Math.sin(a) * d, y: y - Math.cos(a) * d, width: p.w, height: p.h, rotate: degrees(rot)}); }
    const mctx = document.createElement('canvas').getContext('2d');
    const wide = (t, size, b) => { t = plain(t); if (!odd(t)) return (b ? bold : helv).widthOfTextAtSize(t.replace(/\n/g, ' '), size); mctx.font = `${b ? 700 : 400} 100px Helvetica, Arial, "Noto Sans", sans-serif`; return mctx.measureText(t).width * size / 100; };
    const wrap = (text, size, maxW, b) => { const out = []; for (const para of plain(text).split('\n')) { let line = ''; for (let w of para.split(' ')) { while (wide(w, size, b) > maxW && w.length > 1) { let n = w.length; while (n > 1 && wide(w.slice(0, n), size, b) > maxW) n--; if (line) { out.push(line); line = ''; } out.push(w.slice(0, n)); w = w.slice(n); } const t = line ? line + ' ' + w : w; if (line && wide(t, size, b) > maxW) { out.push(line); line = w; } else line = t; } out.push(line); } return out; };
    for (const f of env.fields) {
      const val = env.values[f.id]; if (!val || val.v == null || val.v === '' || val.v === false) continue;
      const page = pages[f.page]; if (!page) continue;
      const P = place(page), u = f.x * P.W, v = f.y * P.H, w = f.w * P.W, hh = f.h * P.H, put = (du, dv) => P.at(u + du, v + dv); // du from the left, dv from the top of the box
      if (f.type === 'sig' || f.type === 'init') {
        const img = await png(val.v), s = Math.min(w / img.width, hh / img.height), dw = img.width * s, dh = img.height * s, [x, y] = put(0, (hh + dh) / 2);
        page.drawImage(img, {x, y, width: dw, height: dh, rotate: degrees(P.r)});
      } else if (f.type === 'check' || f.type === 'radio') {
        const s = Math.min(w, hh), ox = (w - s) / 2, oy = (hh - s) / 2, a = put(ox + s * .2, oy + s * .52), b = put(ox + s * .42, oy + s * .74), c = put(ox + s * .82, oy + s * .26), t = Math.max(.9, s * .12);
        if (f.type === 'radio') { const [x, y] = put(w / 2, hh / 2); page.drawCircle({x, y, size: s * .3, color: ink}); }
        else { page.drawLine({start: {x: a[0], y: a[1]}, end: {x: b[0], y: b[1]}, thickness: t, color: ink, lineCap: 1}); page.drawLine({start: {x: b[0], y: b[1]}, end: {x: c[0], y: c[1]}, thickness: t, color: ink, lineCap: 1}); }
      } else {
        const t = plain(f.type === 'attach' ? 'Attached: ' + (val.v.name || val.v) : val.v); let sz = Math.min(hh * .68, 14), L = [t.replace(/\n/g, ' ')];
        if (hh > 26 || /\n/.test(t)) { sz = Math.min(hh * .68, 11); L = wrap(t, sz, w); while (sz > 5 && L.length * sz * 1.25 > hh) L = wrap(t, sz -= .5, w); } else while (sz > 4 && wide(L[0], sz) > w) sz -= .25;
        const top = L.length > 1 ? sz * .9 : (hh + sz * .72) / 2;
        for (const [i, l] of L.entries()) { const [x, y] = put(0, top + i * sz * 1.25); if (l) await word(page, l, x, y, sz, {rot: P.r}); }
      }
    }
    if (env.part) { for (const p of pages) { const P = place(p), [x, y] = P.at(10, 12); await word(p, env.part, x, y + 0, 8, {rot: P.r, color: gray, css: '#5F6470'}); } return await doc.save(); }
    for (const p of pages) { const P = place(p), [x, y] = P.at(10, P.H - 6); p.drawText(ansi(`Scaviar e-sign  ${env.id}`), {x, y, size: 5.5, font: helv, color: gray, rotate: degrees(P.r)}); }
    /* the certificate */
    const L = 48, R = 547; let pg, y; const next = () => { pg = doc.addPage([595.28, 841.89]); y = 790; }; next();
    const line = () => { pg.drawLine({start: {x: L, y}, end: {x: R, y}, thickness: .6, color: soft}); y -= 16; };
    const text = async (s, o = {}) => { const sz = o.size || 10; for (const l of wrap(s, sz, o.w || R - L, o.bold)) { if (y < 60) next(); await word(pg, l, o.x || L, y, sz, {bold: o.bold, color: o.color, css: o.color === gray ? '#5F6470' : ''}); y -= sz * 1.45; } };
    const b = env.brand || {}; if (b.logo) try { const im = /png/.test(b.logo.slice(0, 20)) ? await doc.embedPng(b.logo) : await doc.embedJpg(b.logo), s = Math.min(120 / im.width, 40 / im.height); pg.drawImage(im, {x: R - im.width * s, y: 800 - im.height * s, width: im.width * s, height: im.height * s}); } catch (e) {}
    await text(b.n ? b.n : 'Scaviar', {bold: true, size: 10, color: gray}); y -= 14; await text('Signing certificate', {bold: true, size: 21}); y -= 6;
    await text(env.name, {bold: true, size: 12}); y -= 2;
    for (const [k, v] of [['Request', env.id], ['Sent by', `${env.sender}, ${fmt(env.created)}`], ['Pages', String(env.pages || pages.length)], ['Original file', 'SHA-256 ' + env.hashOrig]]) { const at = y; await text(k, {size: 9, color: gray}); y = at; await text(v, {size: k === 'Original file' ? 7.6 : 9, x: L + 74, w: R - L - 74}); y -= 2; }
    y -= 6; line();
    for (const s of env.signers) {
      if (y < 180) next(); const top = y, r = ROLE[s.role] || ['Signer', 'Signed'], sf = env.fields.find(f => f.s === s.i && f.type === 'sig' && env.values[f.id]) || env.fields.find(f => f.s === s.i && f.type === 'init' && env.values[f.id]), w = 310;
      await text(s.name, {bold: true, size: 12, w}); await text([r[0], s.email].filter(Boolean).join(', '), {size: 9, color: gray, w});
      if (s.role === 'cc') { y -= 6; line(); continue; }
      const A = [s.viewedAt && ['Opened', fmt(s.viewedAt, s.tz)], s.signedAt && [r[1], fmt(s.signedAt, s.tz)], s.here && ['In person', 'with ' + s.here + ' present'], ['Checked by', [s.coded && 'access code', s.email ? 'link sent to their email or shared by the sender' : 'link shared by the sender'].filter(Boolean).join(', ')], ['Device', device(s.agent) + (s.tz ? ', ' + s.tz : '')]].filter(Boolean);
      y -= 2; for (const [k, v] of A) { const at = y; await text(k, {size: 9, color: gray}); y = at; await text(v, {size: 9, x: L + 74, w: w - 74}); }
      if (sf) { const img = await png(env.values[sf.id].v), sc = Math.min(150 / img.width, 48 / img.height); pg.drawRectangle({x: 372, y: top - 56, width: 175, height: 66, borderColor: soft, borderWidth: .8}); pg.drawImage(img, {x: 372 + (175 - img.width * sc) / 2, y: top - 56 + (66 - img.height * sc) / 2, width: img.width * sc, height: img.height * sc}); }
      y = Math.min(y, top - 66) - 6; line();
    }
    if (y < 120) next(); await text('History', {bold: true, size: 12}); y -= 3;
    for (const e of env.events) { if (y < 70) next(); const at = y; await text(fmt(e.t), {size: 8.5, color: gray}); y = at; await text(e.what + (e.who ? ', ' + e.who : ''), {size: 8.5, x: L + 142, w: R - L - 142}); y -= 1; }
    if (y < 110) next(); y -= 10; await text('Every signer agreed to sign electronically. The server wrote down each time in this certificate when it happened. The SHA-256 line above is the fingerprint of the exact file that was sent. The sender keeps the fingerprint of this signed copy, and can check any copy in Scaviar with "Check a signed file".', {size: 8, color: gray});
    if (doc.setProducer) try { doc.setProducer('Scaviar'); doc.setModificationDate(new Date()); } catch (e) {}
    return await doc.save();
  }
  /* ---- the seal: a standard PDF digital signature. Any change to the file afterwards shows in Acrobat and in Scaviar ---- */
  const bin = u => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return s; };
  async function newKey(name) { const k = await crypto.subtle.generateKey({name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256'}, true, ['sign', 'verify']), p = btoa(bin(new Uint8Array(await crypto.subtle.exportKey('pkcs8', k.privateKey)))), key = forge.pki.privateKeyFromPem(`-----BEGIN PRIVATE KEY-----\n${p.replace(/.{64}/g, '$&\n')}\n-----END PRIVATE KEY-----`), c = forge.pki.createCertificate();
    c.publicKey = forge.pki.setRsaPublicKey(key.n, key.e); c.serialNumber = '01' + forge.util.bytesToHex(forge.random.getBytesSync(15)); const d = new Date(); c.validity.notBefore = new Date(d - 864e5); c.validity.notAfter = new Date(d.getFullYear() + 20, 0, 1); const at = [{shortName: 'CN', value: name, valueTagClass: forge.asn1.Type.UTF8}, {shortName: 'O', value: 'Scaviar', valueTagClass: forge.asn1.Type.UTF8}]; c.setSubject(at); c.setIssuer(at);
    c.setExtensions([{name: 'basicConstraints', cA: false}, {name: 'keyUsage', digitalSignature: true, nonRepudiation: true, critical: true}, {name: 'subjectKeyIdentifier'}]); c.sign(key, forge.md.sha256.create()); return {p, c: btoa(forge.asn1.toDer(forge.pki.certificateToAsn1(c)).getBytes()), n: name}; }
  async function seal(bytes, K, o = {}) {
    const {PDFDocument, PDFName, PDFHexString, PDFString, PDFArray, PDFNumber, PDFDict} = PDFLib, N = PDFName.of, doc = await PDFDocument.load(bytes, {updateMetadata: false}), C = doc.context, GAP = 16384, page = doc.getPages()[doc.getPageCount() - 1], when = new Date(), z = n => String(n).padStart(2, '0'), stamp = `D:${when.getUTCFullYear()}${z(when.getUTCMonth() + 1)}${z(when.getUTCDate())}${z(when.getUTCHours())}${z(when.getUTCMinutes())}${z(when.getUTCSeconds())}Z`;
    const br = PDFArray.withContext(C); ['0', '9999999999', '9999999999', '9999999999'].forEach(n => br.push(PDFNumber.of(+n)));
    const first = !doc.catalog.get(N('Perms')) && !o.plain, sig = C.obj({Type: 'Sig', Filter: 'Adobe.PPKLite', SubFilter: 'adbe.pkcs7.detached', ByteRange: br, Contents: PDFHexString.of('0'.repeat(GAP)), Name: PDFHexString.fromText(K.n || 'Scaviar'), Reason: PDFHexString.fromText(o.reason || 'Sealed after everyone signed'), M: PDFString.of(stamp)});
    if (first) sig.set(N('Reference'), C.obj([{Type: 'SigRef', TransformMethod: 'DocMDP', TransformParams: {Type: 'TransformParams', P: 1, V: '1.2'}}]));
    const sr = C.register(sig), w = C.obj({Type: 'Annot', Subtype: 'Widget', FT: 'Sig', Rect: [0, 0, 0, 0], V: sr, T: PDFString.of('ScaviarSeal' + when.getTime().toString(36)), F: 132, P: page.ref}), wr = C.register(w), an = page.node.Annots(); if (an) an.push(wr); else page.node.set(N('Annots'), C.obj([wr]));
    let af = doc.catalog.lookupMaybe(N('AcroForm'), PDFDict); if (!af) { af = C.obj({Fields: []}); doc.catalog.set(N('AcroForm'), C.register(af)); } let F = af.lookupMaybe(N('Fields'), PDFArray); if (!F) { F = C.obj([]); af.set(N('Fields'), F); } F.push(wr); af.set(N('SigFlags'), PDFNumber.of(3)); af.delete(N('NeedAppearances')); if (first) doc.catalog.set(N('Perms'), C.obj({DocMDP: sr}));
    const PH = '/ByteRange [ 0 9999999999 9999999999 9999999999 ]', out = await doc.save({useObjectStreams: false, updateFieldAppearances: false}), hay = find(out, PH); if (hay < 0) throw new Error('Could not seal this file'); const cs = find(out, '<' + '0'.repeat(64), hay), ce = cs + GAP + 2, nums = `/ByteRange [ 0 ${cs} ${ce} ${out.length - ce} ]`.padEnd(PH.length, ' '); for (let i = 0; i < nums.length; i++) out[hay + i] = nums.charCodeAt(i);
    const body = new Uint8Array(cs + out.length - ce); body.set(out.subarray(0, cs)); body.set(out.subarray(ce), cs);
    const key = forge.pki.privateKeyFromPem(`-----BEGIN PRIVATE KEY-----\n${K.p.replace(/.{64}/g, '$&\n')}\n-----END PRIVATE KEY-----`), cert = forge.pki.certificateFromAsn1(forge.asn1.fromDer(forge.util.decode64(K.c))), p7 = forge.pkcs7.createSignedData(); p7.content = forge.util.createBuffer(bin(body)); p7.addCertificate(cert);
    p7.addSigner({key, certificate: cert, digestAlgorithm: forge.pki.oids.sha256, authenticatedAttributes: [{type: forge.pki.oids.contentType, value: forge.pki.oids.data}, {type: forge.pki.oids.messageDigest, }, {type: forge.pki.oids.signingTime, value: when}]});
    p7.sign({detached: true}); const hex = forge.util.bytesToHex(forge.asn1.toDer(p7.toAsn1()).getBytes()); if (hex.length > GAP) throw new Error('Could not seal this file'); for (let i = 0; i < hex.length; i++) out[cs + 1 + i] = hex.charCodeAt(i); return out; }
  function find(u, s, from = 0) { const b = Array.from(s, c => c.charCodeAt(0)); for (let i = u.indexOf(b[0], from); i >= 0 && i <= u.length - b.length; i = u.indexOf(b[0], i + 1)) { let k = 1; while (k < b.length && u[i + k] === b[k]) k++; if (k === b.length) return i; } return -1; }
  /* every digital signature in a PDF, from any app: who, when, and whether the file changed since */
  async function check(u) { const out = []; let at = 0; const seen = new Set();
    while ((at = find(u, '/ByteRange', at)) >= 0) { const m = /^\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/.exec(bin(u.subarray(at, at + 160))); at += 10; if (!m) continue; const [a, b, c, d] = m.slice(1).map(Number); if (seen.has(b)) continue; seen.add(b); const S = {who: '', org: '', at: 0, ok: false, whole: false, why: ''}; out.push(S);
      if (a || c <= b || c + d > u.length || u[b] !== 60 || u[c - 1] !== 62) { S.why = 'The signature is damaged'; continue; } S.whole = c + d >= u.length - 2;
      try { const hex = bin(u.subarray(b + 1, c - 1)).replace(/\s/g, ''), der = forge.util.hexToBytes(hex), p7 = forge.pkcs7.messageFromAsn1(forge.asn1.fromDer(forge.util.createBuffer(der), {parseAllBytes: false})), si = p7.rawCapture, al = forge.asn1.derToOid(si.digestAlgorithm), name = {[forge.pki.oids.sha256]: 'SHA-256', [forge.pki.oids.sha384]: 'SHA-384', [forge.pki.oids.sha512]: 'SHA-512', [forge.pki.oids.sha1]: 'SHA-1'}[al];
        const body = new Uint8Array(b + d); body.set(u.subarray(0, b)); body.set(u.subarray(c, c + d), b); const dg = bin(new Uint8Array(await crypto.subtle.digest(name, body))); let md = '', set = si.authenticatedAttributes || [], cert = p7.certificates[0]; try { const sn = forge.util.bytesToHex(si.serial).replace(/^0+/, ''); cert = p7.certificates.find(q => q.serialNumber.replace(/^0+/, '') === sn) || cert; } catch (e) {}
        for (const q of set) { const id = forge.asn1.derToOid(q.value[0].value), v = q.value[1].value[0]; if (id === forge.pki.oids.messageDigest) md = v.value; if (id === forge.pki.oids.signingTime) S.at = +(v.type === forge.asn1.Type.UTCTIME ? forge.asn1.utcTimeToDate(v.value) : forge.asn1.generalizedTimeToDate(v.value)); }
        const cn = k => { const q = cert && cert.subject.getField(k); return q ? q.valueTagClass === 12 ? tryUtf(q.value) : q.value : ''; }; S.who = cn('CN'); S.org = cn('O'); S.self = !!cert && cert.issuer.hash === cert.subject.hash; S.cert = cert ? btoa(forge.asn1.toDer(forge.pki.certificateToAsn1(cert)).getBytes()) : '';
        const H = {'SHA-256': 'sha256', 'SHA-384': 'sha384', 'SHA-512': 'sha512', 'SHA-1': 'sha1'}[name], q = forge.md[H].create(); let sg = false; if (set.length) q.update(forge.asn1.toDer(forge.asn1.create(forge.asn1.Class.UNIVERSAL, forge.asn1.Type.SET, true, set)).getBytes()); else q.update(bin(body)); try { sg = cert.publicKey.verify(q.digest().getBytes(), si.signature); } catch (e) {}
        S.ok = sg && (!set.length || md === dg); if (!S.ok) S.why = set.length && md !== dg ? 'The file was changed after signing' : 'The signature does not match'; } catch (e) { S.why = 'This kind of signature cannot be read here'; S.odd = true; } }
    return out; }
  const tryUtf = s => { try { return decodeURIComponent(escape(s)); } catch (e) { return s; } };
  window.ESIGN = {build, seal, newKey, check, ansi, fmt, device};
})();
