// Lets non-React code (runner.js) call the engine that a mounted <OfflineEngine /> provides.
let handler = null;
let mountRequest = null;
const waiters = [];

export function setMountRequest(fn) { mountRequest = fn; }

export function setEngineHandler(h) {
  handler = h;
  if (h) waiters.splice(0).forEach((w) => w(h));
}

// req: { code, inputs, gfx, timeoutMs }  ->  Promise of the engine result object
export function runOffline(req) {
  return new Promise((resolve, reject) => {
    const go = (h) => h(req).then(resolve, reject);
    if (handler) { go(handler); return; }
    waiters.push(go);
    if (mountRequest) mountRequest();
    setTimeout(() => {
      const i = waiters.indexOf(go);
      if (i >= 0) { waiters.splice(i, 1); reject(new Error('Offline engine did not start')); }
    }, 25000);
  });
}
