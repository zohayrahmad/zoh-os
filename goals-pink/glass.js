/* Bends what passes behind the floating bar, the way a thick glass edge does. Only Chromium can bend a backdrop,
   so this adds to the blur in style.css there and does nothing in other browsers. */
(() => {
  const can = !!navigator.userAgentData?.brands?.some(b => b.brand === 'Chromium') && CSS.supports('backdrop-filter', 'url(#a)');
  const NS = 'http://www.w3.org/2000/svg', make = (tag, at) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); return e; };
  let host, n = 0;
  /* for each pixel near the rim, which way and how far to look inwards */
  function rim(w, h, r, bezel) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ctx = c.getContext('2d'), img = ctx.createImageData(w, h), d = img.data;
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
      const px = x + 0.5 - w / 2, py = y + 0.5 - h / 2, qx = Math.abs(px) - (w / 2 - r), qy = Math.abs(py) - (h / 2 - r), ox = Math.max(qx, 0), oy = Math.max(qy, 0), out = Math.hypot(ox, oy);
      const deep = r - out - Math.min(Math.max(qx, qy), 0), t = Math.max(0, 1 - deep / bezel), m = t * t * t;
      const nx = out > 0 ? ox / out * Math.sign(px) : qx > qy ? Math.sign(px) : 0, ny = out > 0 ? oy / out * Math.sign(py) : qx > qy ? 0 : Math.sign(py);
      d[i] = 128 - nx * m * 127; d[i + 1] = 128 - ny * m * 127; d[i + 2] = 128; d[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0); return c.toDataURL();
  }
  function bend(el) {
    if (!can || !el) return () => {};
    if (!host) { host = make('svg', { width: 0, height: 0, 'aria-hidden': 'true', style: 'position:absolute' }); document.body.append(host); }
    const id = `bend-${++n}`, f = make('filter', { id, x: '0', y: '0', width: '100%', height: '100%', 'color-interpolation-filters': 'sRGB' }), map = make('feImage', { x: 0, y: 0, result: 'map', preserveAspectRatio: 'none' });
    f.append(map, make('feDisplacementMap', { in: 'SourceGraphic', in2: 'map', scale: 46, xChannelSelector: 'R', yChannelSelector: 'G' })); host.append(f);
    let was = '';
    const fit = () => {
      const w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight), key = `${w}x${h}`;
      if (key === was || w < 8 || h < 8) return; was = key;
      map.setAttribute('width', w); map.setAttribute('height', h); map.setAttribute('href', rim(w, h, Math.min(h / 2, parseFloat(getComputedStyle(el).borderTopLeftRadius) || h / 2), Math.min(20, h * 0.42)));
      el.style.backdropFilter = `blur(4px) url(#${id}) saturate(1.8)`;
    };
    fit(); const ro = new ResizeObserver(fit); ro.observe(el);
    return () => { ro.disconnect(); f.remove(); };
  }
  globalThis.Glass = { bend };
})();
