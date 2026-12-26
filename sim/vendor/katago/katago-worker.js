// KataGo v1.15.3 WASM (Eigen CPU) + CC0 g170e-b10c128 network, running in a module worker.
// C API: kg_init / kg_query / kg_last_error (from xiaokuihua-engine-go).
const BASE = new URL('./', self.location.href).href;
let kgQuery = null;
let ready = false;
let initError = '';

async function init() {
  try {
    self.postMessage({ type:'status', text:'加载 KataGo 引擎…', pct:15 });
    const jsRes = await fetch(BASE + 'katago.js');
    if (!jsRes.ok) throw new Error('引擎脚本加载失败 (HTTP ' + jsRes.status + ')');
    const src = await jsRes.text();
    const mod = await import(URL.createObjectURL(new Blob(
      [src + '\nexport default KataGoModule;'],
      { type:'text/javascript' }
    )));
    const KataGoModule = mod.default;

    self.postMessage({ type:'status', text:'加载神经网络权重 10.6 MB…', pct:45 });
    const modelRes = await fetch(BASE + 'go-net.json');
    if (!modelRes.ok) throw new Error('网络权重加载失败 (HTTP ' + modelRes.status + ')');
    const modelBuf = await modelRes.arrayBuffer();
    if (modelBuf.byteLength < 1000000) throw new Error('网络权重文件不完整');
    const kg = await KataGoModule({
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
