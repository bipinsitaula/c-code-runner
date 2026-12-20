// JSON string that is safe to embed inside an inline <script>.
const lit = (s) => JSON.stringify(s).replace(/<\//g, '<\\/').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

// Page that hosts the engine. Each run happens in a fresh Web Worker so the host can
// terminate it (infinite loops, "needs input" stops). Messages are JSON strings.
const PAGE = String.raw`(function () {
  var blobUrl = null, worker = null, fallbackLoaded = false;

  function post(msg) {
    var s = JSON.stringify(msg);
    if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) window.ReactNativeWebView.postMessage(s);
    else if (window.parent && window.parent !== window) window.parent.postMessage(s, '*');
  }

  function workerUrl() {
    if (!blobUrl) {
      var boot = 'self.onmessage=function(e){self.__runPicoc(e.data,function(r){self.postMessage(r);});};';
      blobUrl = URL.createObjectURL(new Blob([BUNDLE, '\n', GLUE, '\n', boot], { type: 'text/javascript' }));
    }
    return blobUrl;
  }

  // Used only when workers are unavailable. Cannot be interrupted, the host times it out.
  function runInline(req, done) {
    if (!fallbackLoaded) { (0, eval)(BUNDLE); (0, eval)(GLUE); fallbackLoaded = true; }
    window.__runPicoc({ code: req.code, inputs: req.inputs, gfx: req.gfx }, done);
  }

  function stop() {
    if (worker) { try { worker.terminate(); } catch (e) {} worker = null; }
  }

  function start(req) {
    stop();
    var finished = false;
    var timer = setTimeout(function () { finish({ timeout: true }); }, req.timeoutMs || 10000);
    function finish(r) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      stop();
      r.id = req.id;
      post(r);
    }
    var w = null;
    try { w = new Worker(workerUrl()); } catch (e) { w = null; }
    if (!w) {
      try { runInline(req, finish); } catch (e2) { finish({ error: String(e2) }); }
      return;
    }
    worker = w;
    w.onmessage = function (e) { finish(e.data); };
    w.onerror = function (e) {
      if (e && e.preventDefault) e.preventDefault();
      stop();
      try { runInline(req, finish); } catch (e2) { finish({ error: String((e && e.message) || e2) }); }
    };
    w.postMessage({ code: req.code, inputs: req.inputs, gfx: req.gfx });
  }

  function onMsg(ev) {
    var d = ev.data;
    if (typeof d !== 'string') return;
    var m;
    try { m = JSON.parse(d); } catch (e) { return; }
    if (m.type === 'run') start(m);
    else if (m.type === 'cancel') stop();
  }
  window.addEventListener('message', onMsg);
  document.addEventListener('message', onMsg);
  post({ type: 'ready' });
})();`;

let cached = null;

// Built on first use so the 800 KB engine isn't loaded at app start-up.
export function getEngineHtml() {
  if (!cached) {
    const PICOC = require('./picocSource').default;
    const GLUE = require('./glueSource').default;
    cached =
      '<!doctype html><html><head><meta charset="utf-8"></head><body><script>var BUNDLE=' +
      lit(PICOC) +
      ';var GLUE=' +
      lit(GLUE) +
      ';</script><script>' +
      PAGE +
      '</script></body></html>';
  }
  return cached;
}
