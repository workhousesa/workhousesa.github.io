// Reads the barcode on the back of a driver license or ID card. Everything happens on this device: no picture is sent or kept.
(function () {
  let lib;
  const zx = () => lib = lib || new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'zxing.min.js'; s.onload = () => ok(window.ZXing); s.onerror = () => { lib = null; no(new Error('The scanner could not be loaded. Please type the ID.')); }; document.head.append(s); });
  const nice = t => t.toLowerCase().replace(/(^|[\s'-])\p{L}/gu, c => c.toUpperCase());
  // the text in the barcode follows one standard (AAMVA) in all states: three letters, then the value, one per line
  function parse(text) {
    text = String(text || '').replace(/\r/g, '\n');
    if (!/ANSI |AAMVA/.test(text)) return null;
    const get = c => { const m = text.match(new RegExp('(?:^|\\n|DL|ID)' + c + '([^\\n]*)')); return m ? m[1].trim().replace(/^(NONE|UNAVL)$/, '') : ''; };
    const day = v => { const m = v.match(/^(\d{2})(\d{2})(\d{4})$/), y = v.match(/^((?:19|20)\d{2})(\d{2})(\d{2})$/); return y && Number(y[2]) <= 12 ? y[1] + '-' + y[2] + '-' + y[3] : m ? m[3] + '-' + m[1] + '-' + m[2] : ''; };
    let first = get('DAC') || get('DCT').split(/[ ,]/)[0], last = get('DCS') || get('DAB'); const whole = get('DAA').split(','), mid = get('DAD');
    if (!first && whole[1]) { last = whole[0]; first = whole[1]; }
    const number = get('DAQ'); if (!number || !first) return null;
    return { name: nice([first, mid, last].filter(Boolean).join(' ')).slice(0, 60), number, type: /IDDAQ|\nIDD|\d{4}ID(?=D)/.test(text) && !/DLDAQ|\d{4}DLD/.test(text) ? 'State ID' : 'Driver license', born: day(get('DBB')), ends: day(get('DBA')) };
  }
  // one picture (video, photo): the text in it, or ''
  async function look(src, w, h, hard) {
    if ('BarcodeDetector' in window) try { if ((await BarcodeDetector.getSupportedFormats()).includes('pdf417')) { const r = await new BarcodeDetector({ formats: ['pdf417'] }).detect(src); if (r[0]) return r[0].rawValue; } } catch (e) {}
    const Z = await zx(), c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
    for (const [size, turn] of hard ? [[1600, 0], [2400, 0], [1100, 0], [1600, 1]] : [[1600, 0]]) {
      const k = Math.min(1, size / Math.max(w, h)), a = Math.round(w * k), b = Math.round(h * k);
      c.width = turn ? b : a; c.height = turn ? a : b; if (turn) { g.translate(b, 0); g.rotate(Math.PI / 2); } g.drawImage(src, 0, 0, a, b);
      const d = g.getImageData(0, 0, c.width, c.height).data, l = new Uint8ClampedArray(c.width * c.height); for (let i = 0; i < l.length; i++) l[i] = (d[i * 4] * 2 + d[i * 4 + 1] * 5 + d[i * 4 + 2]) >> 3;
      try { return new Z.PDF417Reader().decode(new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.RGBLuminanceSource(l, c.width, c.height)))).getText(); } catch (e) {}
      await new Promise(r => setTimeout(r));
    }
    return '';
  }
  let stream;
  const stop = () => { if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; };
  async function camera(video, found) {
    stop(); if (!navigator.mediaDevices) throw new Error('This device has no camera here. Take a photo, or type the ID.');
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } } }); }
    catch (e) { throw new Error(e.name === 'NotAllowedError' ? 'The camera is not allowed for this page. Allow it in the browser, or take a photo.' : 'The camera could not be opened. Take a photo, or type the ID.'); }
    const mine = stream; video.srcObject = mine; await video.play().catch(() => {});
    (async () => { while (stream === mine) { if (video.videoWidth) { const d = parse(await look(video, video.videoWidth, video.videoHeight).catch(() => '')); if (d && stream === mine) { stop(); found(d); return; } } await new Promise(r => setTimeout(r, 150)); } })();
  }
  async function photo(file) {
    let i; try { i = await createImageBitmap(file); } catch (e) { throw new Error('That is not a picture.'); }
    const t = await look(i, i.width, i.height, true), d = parse(t); if (d) return d;
    throw new Error(t ? 'This barcode is not from an ID card.' : 'No barcode could be read. Hold the back of the card flat, close and in good light, or type the ID.');
  }
  window.IdScan = { parse, camera, photo, stop };
})();
