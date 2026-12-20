// Runs inside the engine page (WebView / iframe) next to the picoc bundle. Also tested in Node.
// Serves typed input one line per read() call and echoes it into the output, like a terminal.
// When the program wants input we don't have, it stops and reports needInput.
(function (root) {
  var NEED = { need: true };
  var STOP = { stop: true };

  function toByteString(s) { return unescape(encodeURIComponent(s)); }
  function fromByteString(b) {
    try { return decodeURIComponent(escape(b)); } catch (e) { return b; }
  }

  root.__runPicoc = function (req, cb) {
    var lines = req.inputs.map(function (l) { return toByteString(l) + '\n'; });
    var li = 0, cur = null, ci = 0, spins = 0, gfxCount = 0;
    var out = '', needInput = false, stopped = '', pc = null, done = false, dead = false;
    var t0 = Date.now();

    function flush() { try { if (pc && pc._fflush) pc._fflush(0); } catch (e) {} }

    // FS.read/FS.write swallow exceptions (they become EIO), so we can't abort by throwing.
    // Instead we report the result immediately and ignore everything after; the host page
    // terminates the worker, which also kills any loop the program has fallen into.
    function end(why) {
      flush();
      if (why === 'need') needInput = true; else stopped = why;
      finish({});
      dead = true;
    }

    function stdin() {
      if (dead) return null;
      if (cur !== null && ci >= cur.length) { cur = null; return null; } // end of this read()
      if (cur === null) {
        flush();
        if (li >= lines.length) {
          if (req.gfx && out.indexOf('\u0003G init') >= 0) {
            // graphics window is open: getch()/getchar() used to "hold the window" must not block
            if (++spins > 5000) { end('Stopped: too many input requests'); return null; }
            cur = '\n'; ci = 0;
          } else {
            end('need'); return null;
          }
        } else {
          out += lines[li]; // echo what the user typed
          cur = lines[li++]; ci = 0;
        }
      }
      return cur.charCodeAt(ci++);
    }

    function stdout(c) {
      if (dead || c === null || c === undefined) return;
      if (c < 0) c += 256;
      if (c === 3 && ++gfxCount > 15000) { end('Stopped: too many drawing commands'); return; }
      out += String.fromCharCode(c);
    }

    function finish(extra) {
      if (done) return;
      done = true;
      var r = { stdout: fromByteString(out), needInput: needInput, stopped: stopped, ms: Date.now() - t0 };
      for (var k in extra) r[k] = extra[k];
      cb(r);
    }

    try {
      root.picocjs.runX(req.code, { stdin: stdin, stdout: stdout, stderr: function () {} }, function (m, run) {
        pc = m;
        try {
          run();
          flush();
          finish({});
        } catch (e) {
          flush();
          if (e && typeof e.status === 'number') finish({ exit: e.status });
          else finish({ error: String((e && e.message) || e) });
        }
      });
    } catch (e) {
      finish({ error: String((e && e.message) || e) });
    }
  };
})(typeof self !== 'undefined' ? self : this);
