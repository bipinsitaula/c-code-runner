import React, { useEffect, useRef, useState } from 'react';
import { getEngineHtml } from './engineHtml';
import { setEngineHandler } from './engineBridge';
import { createHost } from './engineHostCore';

// Web version of the host: a hidden iframe.
export default function OfflineEngine() {
  const frame = useRef(null);
  const [gen, setGen] = useState(0);
  const host = useRef(null);
  if (!host.current) {
    host.current = createHost({
      send: (msg) => frame.current && frame.current.contentWindow && frame.current.contentWindow.postMessage(JSON.stringify(msg), '*'),
      remount: () => setGen((g) => g + 1),
    });
  }

  useEffect(() => {
    setEngineHandler((req) => host.current.run(req));
    const onMsg = (e) => {
      if (!frame.current || e.source !== frame.current.contentWindow) return;
      let m;
      try { m = JSON.parse(e.data); } catch (err) { return; }
      host.current.onMessage(m);
    };
    window.addEventListener('message', onMsg);
    return () => { window.removeEventListener('message', onMsg); setEngineHandler(null); };
  }, []);

  return React.createElement('iframe', {
    key: gen,
    ref: frame,
    srcDoc: getEngineHtml(),
    title: 'offline-engine',
    style: { position: 'absolute', width: 1, height: 1, border: 0, opacity: 0, pointerEvents: 'none' },
  });
}
