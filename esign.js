/* Scaviar e-sign: stamps the signatures onto the original PDF and adds a signing certificate page.
   Used by the signing page (sign.html) and by the app (when the sender finishes a document). Needs pdf-lib. */
(function () {
  const ansi = s => String(s == null ? '' : s).replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/₱/g, 'PHP ').replace(/[^\x20-\x7E\xA0-\xFF\n]/g, '?');
  const fmt = (t, tz) => { if (!t) return ''; try { return new Date(t).toLocaleString('en-US', {timeZone: tz || undefined, month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short'}); } catch (e) { return new Date(t).toISOString(); } };
  const device = a => { a = String(a || ''); const os = /iPhone/.test(a) ? 'iPhone' : /iPad/.test(a) ? 'iPad' : /Android/.test(a) ? 'Android' : /Mac OS/.test(a) ? 'Mac' : /Windows/.test(a) ? 'Windows' : /Linux/.test(a) ? 'Linux' : 'Device'; const br = /Edg\//.test(a) ? 'Edge' : /CriOS|Chrome\//.test(a) ? 'Chrome' : /FxiOS|Firefox\//.test(a) ? 'Firefox' : /Safari\//.test(a) ? 'Safari' : 'Browser'; return os + ', ' + br; };
  function wrap(font, text, size, maxW) { const out = []; for (const para of ansi(text).split('\n')) { let line = ''; for (const w of para.split(' ')) { const t = line ? line + ' ' + w : w; if (line && font.widthOfTextAtSize(t, size) > maxW) { out.push(line); line = w; } else line = t; } out.push(line); } return out; }
  async function build(pdfBytes, env) {
    const {PDFDocument, StandardFonts, rgb} = PDFLib;
    const doc = await PDFDocument.load(pdfBytes, {ignoreEncryption: true});
    const helv = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const pages = doc.getPages(), imgs = {};
    const ink = rgb(.07, .1, .2), gray = rgb(.45, .47, .5), gold = rgb(.61, .48, .24);
    for (const f of env.fields) {
      const val = env.values[f.id]; if (!val || val.v == null || val.v === '' || val.v === false) continue;
      const page = pages[f.page]; if (!page) continue;
      const {width: W, height: H} = page.getSize(), x = f.x * W, w = f.w * W, h = f.h * H, y = H - (f.y + f.h) * H;
      if (f.type === 'sig' || f.type === 'init') {
        const img = imgs[val.v] || (imgs[val.v] = await doc.embedPng(val.v));
        const s = Math.min(w / img.width, h / img.height), dw = img.width * s, dh = img.height * s;
        page.drawImage(img, {x, y: y + (h - dh) / 2, width: dw, height: dh});
      } else if (f.type === 'check') {
        const sz = Math.min(w, h) * .8; page.drawText('X', {x: x + (w - bold.widthOfTextAtSize('X', sz)) / 2, y: y + (h - sz * .72) / 2, size: sz, font: bold, color: ink});
      } else {
        const t = ansi(val.v); let sz = Math.min(h * .68, 15); while (sz > 5 && helv.widthOfTextAtSize(t, sz) > w) sz -= .5;
        page.drawText(t, {x, y: y + (h - sz * .72) / 2, size: sz, font: helv, color: ink});
      }
    }
    pages.forEach(p => { const {width: W} = p.getSize(); p.drawText(ansi(`Scaviar e-sign  ${env.id}`), {x: 10, y: 6, size: 5.5, font: helv, color: gray}); void W; });
    // certificate page
    let pg = doc.addPage([595.28, 841.89]); let y = 790;
    const L = 48, R = 547, line = () => { pg.drawLine({start: {x: L, y}, end: {x: R, y}, thickness: .6, color: rgb(.85, .85, .83)}); y -= 14; };
    const text = (s, o = {}) => { const f = o.bold ? bold : helv, sz = o.size || 10; for (const l of wrap(f, s, sz, (o.w || R - L))) { if (y < 70) { pg = doc.addPage([595.28, 841.89]); y = 790; } pg.drawText(l, {x: o.x || L, y, size: sz, font: f, color: o.color || ink}); y -= sz * 1.45; } };
    text('SCAVIAR', {bold: true, size: 9, color: gold}); y -= 4;
    text('Signing certificate', {bold: true, size: 20}); y -= 6;
    text(`Document: ${env.name}`, {size: 11}); text(`Envelope ID: ${env.id}`, {size: 9, color: gray}); text(`Sent by ${env.sender} on ${fmt(env.created)}`, {size: 9, color: gray});
    text(`Original document SHA-256: ${env.hashOrig}`, {size: 7.5, color: gray}); y -= 8; line();
    text('Signers', {bold: true, size: 12}); y -= 2;
    for (const s of env.signers) {
      if (y < 170) { pg = doc.addPage([595.28, 841.89]); y = 790; }
      const top = y; text(s.name, {bold: true, size: 11}); if (s.email) text(s.email, {size: 9, color: gray});
      text(`Opened: ${fmt(s.viewedAt, s.tz)}`, {size: 9}); text(`Signed: ${fmt(s.signedAt, s.tz)}`, {size: 9}); text(`Device: ${device(s.agent)}${s.tz ? '  |  Time zone: ' + s.tz : ''}`, {size: 8.5, color: gray});
      const sf = env.fields.find(f => f.s === s.i && f.type === 'sig' && env.values[f.id]) || env.fields.find(f => f.s === s.i && f.type === 'init' && env.values[f.id]);
      if (sf) { const img = imgs[env.values[sf.id].v] || (imgs[env.values[sf.id].v] = await doc.embedPng(env.values[sf.id].v)); const sc = Math.min(150 / img.width, 46 / img.height); pg.drawRectangle({x: 380, y: top - 52, width: 167, height: 58, borderColor: rgb(.85, .82, .74), borderWidth: .8}); pg.drawImage(img, {x: 388, y: top - 47, width: img.width * sc, height: img.height * sc}); }
      y = Math.min(y, top - 66); line();
    }
    text('History', {bold: true, size: 12}); y -= 2;
    for (const e of env.events) text(`${fmt(e.t)}   ${e.what}${e.who ? ' - ' + e.who : ''}`, {size: 8.5});
    y -= 10; text('Each signer agreed to sign electronically. Times are recorded by the server when each person signs. The SHA-256 fingerprint above identifies the exact file that was sent; the fingerprint of this signed copy is kept by the sender.', {size: 8, color: gray});
    return await doc.save();
  }
  window.ESIGN = {build, ansi, fmt, device};
})();
