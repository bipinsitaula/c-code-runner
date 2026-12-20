// Request/response bookkeeping shared by the native (WebView) and web (iframe) hosts.
export function createHost({ send, remount }) {
  const s = { ready: false, pending: new Map(), queue: [], nextId: 1 };
  return {
    run(req) {
      return new Promise((resolve) => {
        const id = s.nextId++;
        // The page has its own timeout; this one only fires if the page itself is stuck.
        const guard = setTimeout(() => {
          s.pending.delete(id);
          s.ready = false;
          remount();
          resolve({ timeout: true });
        }, (req.timeoutMs || 10000) + 6000);
        s.pending.set(id, (r) => { clearTimeout(guard); resolve(r); });
        const msg = { ...req, type: 'run', id };
        if (s.ready) send(msg); else s.queue.push(msg);
      });
    },
    onMessage(m) {
      if (m && m.type === 'ready') {
        s.ready = true;
        s.queue.splice(0).forEach(send);
        return;
      }
      const cb = m && s.pending.get(m.id);
      if (cb) { s.pending.delete(m.id); cb(m); }
    },
    notReady() { s.ready = false; },
  };
}
