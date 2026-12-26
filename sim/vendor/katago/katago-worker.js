// KataGo v1.15.3 WASM (Eigen CPU) + CC0 g170e-b10c128 network, running in a module worker.
// C API: kg_init / kg_query / kg_last_error (from xiaokuihua-engine-go).
const BASE = new URL('./', self.location.href).href;
// 大体积资源优先走 jsDelivr(Gcore) CDN 加速，首包超时或下载过慢时自动回退同源
const CDN_BASE = 'https://gcore.jsdelivr.net/gh/dcpwilliam/dcpwilliam.github.io@main/sim/vendor/katago/';
const WEIGHT_SIZE = 11138361;
let kgQuery = null;
let ready = false;
let initError = '';

async function fetchFast(file, reportProgress, label, basePct) {
  const urls = [CDN_BASE + file, BASE + file];
  let lastErr;
  for (let i = 0; i < urls.length; i++) {
    const ctrl = new AbortController();
    const firstByteTimer = setTimeout(() => ctrl.abort(), 6000);
    try {
      const res = await fetch(urls[i], { signal: ctrl.signal });
      clearTimeout(firstByteTimer);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const total = Number(res.headers.get('content-length')) || WEIGHT_SIZE;
      if (!reportProgress || !res.body) return await res.arrayBuffer();
      const reader = res.body.getReader();
      const chunks = [];
      let loaded = 0, lastLoaded = 0;
      const slowTimer = i === 0 ? setInterval(function () {
        if (loaded - lastLoaded < 200000) ctrl.abort(); // 低于约 50 KB/s 时切换直连源
        lastLoaded = loaded;
      }, 4000) : null;
      try {
        while (true) {
          const step = await reader.read();
          if (step.done) break;
          chunks.push(step.value);
          loaded += step.value.byteLength;
          const pct = Math.round(basePct + Math.min(1, loaded / total) * (90 - basePct));
          self.postMessage({
            type: 'status',
            text: label + ' ' + (loaded / 1048576).toFixed(1) + ' / ' + (total / 1048576).toFixed(1) + ' MB' +
              (i === 0 ? ' · CDN' : ' · 直连'),
            pct: pct
          });
        }
      } finally {
        if (slowTimer) clearInterval(slowTimer);
      }
      const buf = new Uint8Array(loaded);
      let off = 0;
      for (let j = 0; j < chunks.length; j++) { buf.set(chunks[j], off); off += chunks[j].byteLength; }
      return buf.buffer;
    } catch (e) {
      clearTimeout(firstByteTimer);
      lastErr = e;
      if (i === 0) self.postMessage({ type: 'status', text: 'CDN 较慢，正在切换直连源…', pct: basePct });
    }
  }
  throw lastErr;
}

async function init() {
  try {
    self.postMessage({ type:'status', text:'加载 KataGo 引擎…', pct:10 });
    const jsRes = await fetch(BASE + 'katago.js');
    if (!jsRes.ok) throw new Error('引擎脚本加载失败 (HTTP ' + jsRes.status + ')');
    const src = await jsRes.text();
    const mod = await import(URL.createObjectURL(new Blob(
      [src + '\nexport default KataGoModule;'],
      { type:'text/javascript' }
    )));
    const KataGoModule = mod.default;

    self.postMessage({ type:'status', text:'加载计算内核…', pct:25 });
    const wasmBuf = await fetchFast('katago.wasm', false);

    self.postMessage({ type:'status', text:'加载神经网络权重 10.6 MB…', pct:45 });
    const modelBuf = await fetchFast('go-net.json', true, '加载神经网络权重', 45);
    if (modelBuf.byteLength < 1000000) throw new Error('网络权重文件不完整');
    const kg = await KataGoModule({
      wasmBinary: wasmBuf,
      locateFile: p => BASE + p,
      preRun: m => m.FS.createDataFile('/', 'go-net.bin.gz', new Uint8Array(modelBuf), true, false, true)
    });

    const ok = kg.cwrap('kg_init', 'number', ['string'])('go-net.bin.gz');
    if (!ok) {
      const err = kg.cwrap('kg_last_error', 'string', [])();
      throw new Error(err || 'kg_init failed');
    }
    kgQuery = kg.cwrap('kg_query', 'string', ['string']);
    ready = true;
    self.postMessage({ type:'ready' });
  } catch (e) {
    initError = e && e.message ? e.message : String(e);
    self.postMessage({ type:'error', error: initError });
  }
}

self.onmessage = e => {
  const m = e.data;
  if (m.type === 'init') return init();
  if (m.type === 'query') {
    if (!ready) {
      self.postMessage({ type:'result', id:m.id, data:{ error:'KataGo 未就绪: ' + initError } });
      return;
    }
    try {
      const res = JSON.parse(kgQuery(JSON.stringify(m.query)));
      self.postMessage({ type:'result', id:m.id, data:res });
    } catch (err) {
      self.postMessage({ type:'result', id:m.id, data:{ error: err && err.message ? err.message : String(err) } });
    }
  }
};
