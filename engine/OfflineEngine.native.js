import React, { useEffect, useRef, useState } from 'react';
import { WebView } from 'react-native-webview';
import { getEngineHtml } from './engineHtml';
import { setEngineHandler } from './engineBridge';
import { createHost } from './engineHostCore';

// Hidden WebView that hosts the offline C engine (picoc compiled to WebAssembly).
export default function OfflineEngine() {
  const webRef = useRef(null);
  const [gen, setGen] = useState(0);
  const host = useRef(null);
  if (!host.current) {
    host.current = createHost({
      send: (msg) => webRef.current && webRef.current.postMessage(JSON.stringify(msg)),
      remount: () => setGen((g) => g + 1),
    });
  }

  useEffect(() => {
    setEngineHandler((req) => host.current.run(req));
    return () => setEngineHandler(null);
  }, []);

  return (
    <WebView
      key={gen}
      ref={webRef}
      source={{ html: getEngineHtml(), baseUrl: 'https://localhost/' }}
      originWhitelist={['*']}
      javaScriptEnabled
      domStorageEnabled
      onMessage={(e) => {
        let m;
        try { m = JSON.parse(e.nativeEvent.data); } catch (err) { return; }
        host.current.onMessage(m);
      }}
      style={{ position: 'absolute', width: 1, height: 1, opacity: 0.01 }}
      pointerEvents="none"
    />
  );
}
