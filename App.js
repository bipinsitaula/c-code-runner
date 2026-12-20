import React, { useState, useRef, useEffect } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView,
  ActivityIndicator, StyleSheet, KeyboardAvoidingView, Platform, Modal, useWindowDimensions,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { runC, setEngineMode } from './runner';
import OfflineEngine from './engine/OfflineEngine';
import { setMountRequest } from './engine/engineBridge';
import Editor, { MONO } from './Editor';
import { loadFiles, persistFiles, loadSetting, saveSetting } from './storage';
import Graphics from './Graphics';

const SAMPLE = `#include <stdio.h>

int main() {
    int n;
    printf("Enter a number: ");
    scanf("%d", &n);
    printf("Square = %d\\n", n * n);
    return 0;
}
`;

function nextName(files) {
  const names = new Set(files.map((f) => f.name.toLowerCase()));
  if (!names.has('main.c')) return 'main.c';
  let i = 2;
  while (names.has(`program${i}.c`)) i++;
  return `program${i}.c`;
}

// Keys that are awkward on a phone keyboard: [label, text to insert, caret steps back].
const KEYS = [
  ['Tab', '    ', 0], ['{ }', '{}', 1], ['( )', '()', 1], ['[ ]', '[]', 1], [';', ';', 0], ['#', '#', 0],
  ['" "', '""', 1], ["' '", "''", 1], ['<', '<', 0], ['>', '>', 0], ['&', '&', 0], ['*', '*', 0],
  ['=', '=', 0], ['%', '%', 0], ['\\n', '\\n', 0], ['/', '/', 0],
];

function Main() {
  const insets = useSafeAreaInsets();
  const editorRef = useRef(null);
  const [editorFocused, setEditorFocused] = useState(false);
  const blurTimer = useRef(null);
  const onEditorFocus = (f) => {
    clearTimeout(blurTimer.current);
    if (f) setEditorFocused(true);
    else blurTimer.current = setTimeout(() => setEditorFocused(false), 250);
  };
  const [code, setCode] = useState(SAMPLE);
  const [inputs, setInputs] = useState([]);
  const [line, setLine] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [running, setRunning] = useState(false);
  const [cursor, setCursor] = useState({ ln: 1, col: 1 });
  const [confirmClear, setConfirmClear] = useState(false);
  const [files, setFiles] = useState([]);
  const [current, setCurrent] = useState(null); // { id, name, code } last saved/loaded file
  const [saveOpen, setSaveOpen] = useState(false);
  const [openOpen, setOpenOpen] = useState(false);
  const [saveName, setSaveName] = useState('');
  const [pendingDelete, setPendingDelete] = useState(null);
  const [flash, setFlash] = useState('');
  const [panelTab, setPanelTab] = useState('terminal');
  const [mode, setMode] = useState('auto'); // auto | offline | online
  const [engineMounted, setEngineMounted] = useState(false);
  const { height: winH, width: winW } = useWindowDimensions();
  const narrow = winW < 560;
  const pageRef = useRef(null);
  const runId = useRef(0);
  const inputRef = useRef(null);
  const codeRef = useRef(code);
  codeRef.current = code;

  const exec = async (ins) => {
    const id = ++runId.current;
    setRunning(true); setError('');
    try {
      const r = await runC(codeRef.current, ins);
      if (id === runId.current) { setResult(r); if (r.fellBack) showFlash('No connection: ran with the built-in engine'); }
    } catch (e) {
      if (id === runId.current) setError(e.message || 'Could not reach the compiler server.');
    } finally {
      if (id === runId.current) setRunning(false);
    }
  };

  const run = () => { setInputs([]); setLine(''); setResult(null); exec([]); };
  const clear = () => { runId.current++; setRunning(false); setInputs([]); setResult(null); setError(''); };

  useEffect(() => { loadFiles().then(setFiles); }, []);

  // Engine mode (online GCC / built-in offline engine), remembered between launches.
  useEffect(() => {
    setMountRequest(() => setEngineMounted(true));
    loadSetting('engineMode', 'auto').then((m) => { setMode(m); setEngineMode(m); if (m === 'offline') setEngineMounted(true); });
  }, []);

  const cycleMode = () => {
    const next = mode === 'auto' ? 'offline' : mode === 'offline' ? 'online' : 'auto';
    setMode(next); setEngineMode(next); saveSetting('engineMode', next);
    if (next === 'offline') setEngineMounted(true); // warm it up now
    showFlash(next === 'auto' ? 'Auto: online, built-in engine when offline' : next === 'offline' ? 'Offline: using the built-in engine' : 'Online only');
  };

  const showFlash = (m) => { setFlash(m); setTimeout(() => setFlash(''), 2200); };

  const openSave = () => {
    setSaveName(current?.name || nextName(files));
    setSaveOpen(true);
  };

  const doSave = async () => {
    let name = saveName.trim() || 'untitled';
    if (!/\.[A-Za-z]+$/.test(name)) name += '.c';
    const existing = files.find((f) => f.name.toLowerCase() === name.toLowerCase());
    const id = existing ? existing.id : String(Date.now());
    const entry = { id, name, code, updatedAt: Date.now() };
    const next = [entry, ...files.filter((f) => f.id !== id)];
    setFiles(next);
    setCurrent({ id, name, code });
    setSaveOpen(false);
    try { await persistFiles(next); showFlash(`Saved ${name}`); }
    catch { showFlash('Could not save'); }
  };

  const loadFile = (f) => {
    setCode(f.code);
    setCurrent({ id: f.id, name: f.name, code: f.code });
    setCursor({ ln: 1, col: 1 });
    runId.current++; setRunning(false); setInputs([]); setResult(null); setError('');
    setOpenOpen(false); setPendingDelete(null);
    showFlash(`Opened ${f.name}`);
  };

  const removeFile = async (f) => {
    if (pendingDelete !== f.id) { setPendingDelete(f.id); return; }
    const next = files.filter((x) => x.id !== f.id);
    setFiles(next); setPendingDelete(null);
    if (current?.id === f.id) setCurrent(null);
    try { await persistFiles(next); } catch {}
  };

  const clearCode = () => {
    setCode('');
    setCursor({ ln: 1, col: 1 });
    setConfirmClear(false);
  };

  const submit = () => {
    if (!result?.waiting || running) return;
    const next = [...inputs, line];
    setInputs(next); setLine('');
    exec(next);
  };

  // Show the canvas when a graphics program finishes; otherwise the terminal.
  useEffect(() => {
    if (result) setPanelTab(result.gfx?.length && !result.waiting ? 'graphics' : 'terminal');
  }, [result]);

  // After a run, bring the terminal into view.
  useEffect(() => {
    if (result || error) setTimeout(() => pageRef.current?.scrollToEnd({ animated: true }), 60);
  }, [result, error]);

  useEffect(() => {
    if (result?.waiting && !running) setTimeout(() => inputRef.current?.focus(), 50);
  }, [result, running]);

  const out = result?.stdout || '';
  const cut = out.lastIndexOf('\n') + 1;
  const done = out.slice(0, cut);
  const lastLine = out.slice(cut);
  const waiting = !!result?.waiting;
  const fileName = current?.name || 'main.c';
  const dirty = current ? code !== current.code : true;
  const failed = !!error || (result && !result.ok);
  const statusText = running ? 'Running…' : error ? 'Error' : result ? (waiting ? 'Waiting for input' : result.status) : 'Ready';

  return (
    <View style={[s.root, { paddingTop: insets.top }]}>
      <StatusBar style="light" />

      {/* Tab bar */}
      <View style={s.tabBar}>
        <View style={s.tab}>
          <Text style={s.tabIcon}>C</Text>
          <Text style={s.tabName} numberOfLines={1}>{fileName}</Text>
          <Text style={s.tabClose}>{dirty ? '●' : ' '}</Text>
        </View>
        <View style={{ flex: 1 }} />
        <TouchableOpacity style={s.runBtn} onPress={() => { setPendingDelete(null); setOpenOpen(true); }} accessibilityLabel="Open saved code">
          <Text style={s.trashIcon}>📂</Text>
          <Text style={s.runLabel}>{narrow ? (files.length ? String(files.length) : '') : `Saved${files.length ? ` (${files.length})` : ''}`}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={s.runBtn} onPress={openSave} accessibilityLabel="Save code">
          <Text style={s.trashIcon}>💾</Text>
          {!narrow && <Text style={s.runLabel}>Save</Text>}
        </TouchableOpacity>
        <TouchableOpacity
          style={[s.runBtn, !code && { opacity: 0.4 }]}
          onPress={() => setConfirmClear(true)}
          disabled={!code}
          accessibilityLabel="Clear code"
        >
          <Text style={s.trashIcon}>🗑</Text>
          {!narrow && <Text style={s.runLabel}>Clear code</Text>}
        </TouchableOpacity>
        <TouchableOpacity style={s.runBtn} onPress={run} accessibilityLabel="Run code">
          {running && inputs.length === 0 ? <ActivityIndicator size="small" color="#89d185" /> : <Text style={s.runIcon}>▶</Text>}
          <Text style={s.runLabel}>Run</Text>
        </TouchableOpacity>
      </View>

      {/* Breadcrumb */}
      <View style={s.crumb}><Text style={s.crumbText}>c-runner  ›  {fileName}</Text></View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView ref={pageRef} style={{ flex: 1 }} keyboardShouldPersistTaps="handled">
        <Editor
          ref={editorRef}
          onFocusChange={onEditorFocus}
          value={code}
          onChange={setCode}
          onRun={run}
          onSave={openSave}
          onCursor={(ln, col) => setCursor({ ln, col })}
          minHeight={Math.round(winH * 0.4)}
        />

        {/* Panel */}
        <View style={s.panel}>
          <View style={s.panelHead}>
            <TouchableOpacity style={[s.panelTab, panelTab !== 'terminal' && s.panelTabOff]} onPress={() => setPanelTab('terminal')}>
              <Text style={[s.panelTabText, panelTab !== 'terminal' && s.panelTextOff]}>TERMINAL</Text>
            </TouchableOpacity>
            {!!result?.gfx?.length && (
              <TouchableOpacity style={[s.panelTab, { marginLeft: 18 }, panelTab !== 'graphics' && s.panelTabOff]} onPress={() => setPanelTab('graphics')}>
                <Text style={[s.panelTabText, panelTab !== 'graphics' && s.panelTextOff]}>GRAPHICS</Text>
              </TouchableOpacity>
            )}
            <View style={{ flex: 1 }} />
            {!!result?.time && <Text style={s.meta}>{result.engine === 'offline' ? 'offline engine · ' : ''}{result.time}s{result.memory ? ` · ${result.memory} KB` : ''}</Text>}
            <TouchableOpacity onPress={clear}><Text style={s.clear}>Clear</Text></TouchableOpacity>
          </View>
          {panelTab === 'graphics' && !!result?.gfx?.length && <Graphics cmds={result.gfx} />}
          <View style={[{ padding: 10 }, panelTab === 'graphics' && result?.gfx?.length ? { display: 'none' } : null]}>
            {!!(result || running || error) && (
              <Text style={s.cmd}>$ gcc main.c -o main && ./main</Text>
            )}
            {!result && !error && !running && <><Text style={s.muted}>Press ▶ Run (or Ctrl+Enter) to compile and execute.</Text><Text style={[s.muted, { marginTop: 8, fontSize: 12 }]}>Online runs send your code to a public compiler server (ce.judge0.com). Tap ⚡ in the status bar and choose Offline to keep it on this device.</Text></>}
            {!!error && <Text style={s.err}>{error}</Text>}
            {result && (
              <>
                {!!result.compileOutput && <Text style={s.err}>{result.compileOutput}</Text>}
                {!!done && <Text style={s.out}>{done.replace(/\n$/, '')}</Text>}
                {waiting ? (
                  <View style={s.promptRow}>
                    {!!lastLine && <Text style={s.out}>{lastLine}</Text>}
                    <TextInput
                      ref={inputRef}
                      style={s.stdin}
                      value={line}
                      onChangeText={setLine}
                      onSubmitEditing={submit}
                      blurOnSubmit={false}
                      editable={!running}
                      autoCapitalize="none"
                      autoCorrect={false}
                      spellCheck={false}
                      returnKeyType="send"
                      cursorColor="#aeafad"
                    />
                    {running && <ActivityIndicator size="small" color="#858585" />}
                  </View>
                ) : (
                  !!lastLine && <Text style={s.out}>{lastLine}</Text>
                )}
                {!!result.stderr && <Text style={s.err}>{result.stderr}</Text>}
                {!!result.message && <Text style={s.err}>{result.message}</Text>}
                {!waiting && !running && (
                  <Text style={s.done}>{'\n'}[Process finished: {result.status}{result.engine === 'offline' ? ' · offline engine' : ''}]</Text>
                )}
              </>
            )}
          </View>
        </View>
        </ScrollView>

        {editorFocused && (Platform.OS !== 'web' || narrow) && (
          <View style={s.keyBar}>
            <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false}>
              {KEYS.map(([label, text, back]) => (
                <TouchableOpacity key={label} style={s.key} onPress={() => editorRef.current && editorRef.current.insert(text, back)} accessibilityLabel={`Insert ${label}`}>
                  <Text style={s.keyText}>{label}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}
      </KeyboardAvoidingView>

      {/* Save dialog */}
      <Modal transparent visible={saveOpen} animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => setSaveOpen(false)}>
        <View style={s.backdrop}>
          <View style={s.dialog}>
            <Text style={s.dialogTitle}>Save code</Text>
            <Text style={s.dialogMsg}>File name</Text>
            <TextInput
              style={s.nameInput}
              value={saveName}
              onChangeText={setSaveName}
              onSubmitEditing={doSave}
              autoFocus
              selectTextOnFocus
              autoCapitalize="none"
              autoCorrect={false}
              spellCheck={false}
              cursorColor="#aeafad"
            />
            {files.some((f) => f.name.toLowerCase() === (saveName.trim() || 'untitled').toLowerCase() || f.name.toLowerCase() === (saveName.trim() + '.c').toLowerCase()) && (
              <Text style={s.warn}>A file with this name exists and will be replaced.</Text>
            )}
            <View style={s.dialogBtns}>
              <TouchableOpacity style={[s.dBtn, s.dCancel]} onPress={() => setSaveOpen(false)}>
                <Text style={s.dCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[s.dBtn, s.dPrimary]} onPress={doSave}>
                <Text style={s.dDangerText}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Saved files dialog */}
      <Modal transparent visible={openOpen} animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => setOpenOpen(false)}>
        <View style={s.backdrop}>
          <View style={[s.dialog, { maxHeight: '75%' }]}>
            <Text style={s.dialogTitle}>Saved code</Text>
            {files.length === 0 ? (
              <Text style={s.dialogMsg}>Nothing saved yet. Press Save to keep your code in the app.</Text>
            ) : (
              <ScrollView style={{ marginTop: 6 }}>
                {files.map((f) => (
                  <View key={f.id} style={[s.fileRow, current?.id === f.id && s.fileActive]}>
                    <TouchableOpacity style={{ flex: 1 }} onPress={() => loadFile(f)}>
                      <Text style={s.fileName}>{f.name}</Text>
                      <Text style={s.fileMeta}>{f.code.split('\n').length} lines · {new Date(f.updatedAt).toLocaleString()}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => removeFile(f)} style={s.delBtn}>
                      <Text style={pendingDelete === f.id ? s.delConfirm : s.delIcon}>{pendingDelete === f.id ? 'Delete?' : '🗑'}</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </ScrollView>
            )}
            <View style={s.dialogBtns}>
              <TouchableOpacity style={[s.dBtn, s.dCancel]} onPress={() => { setOpenOpen(false); setPendingDelete(null); }}>
                <Text style={s.dCancelText}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Confirm clear dialog */}
      <Modal transparent visible={confirmClear} animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => setConfirmClear(false)}>
        <View style={s.backdrop}>
          <View style={s.dialog}>
            <Text style={s.dialogTitle}>Clear code?</Text>
            <Text style={s.dialogMsg}>This will delete everything in {fileName}. This can't be undone.</Text>
            <View style={s.dialogBtns}>
              <TouchableOpacity style={[s.dBtn, s.dCancel]} onPress={() => setConfirmClear(false)}>
                <Text style={s.dCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[s.dBtn, s.dDanger]} onPress={clearCode}>
                <Text style={s.dDangerText}>Clear</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Status bar */}
      <View style={[s.status, { height: 24 + insets.bottom, paddingBottom: insets.bottom }, running && { backgroundColor: '#cc6633' }]}>
        <Text style={s.statusText}>{flash ? `✔ ${flash}` : `${failed ? '✖' : running ? '⟳' : '✔'} ${statusText}`}</Text>
        <View style={{ flex: 1 }} />
        <Text style={s.statusText}>Ln {cursor.ln}, Col {cursor.col}</Text>
        <TouchableOpacity onPress={cycleMode} accessibilityLabel="Switch engine mode">
          <Text style={s.statusText}>  {mode === 'auto' ? '⚡ Auto' : mode === 'offline' ? '⚡ Offline' : '☁ Online'}</Text>
        </TouchableOpacity>
        {!narrow && <Text style={s.statusText}>  Spaces: 4</Text>}
        {!narrow && <Text style={s.statusText}>  UTF-8</Text>}
        {!narrow && <Text style={s.statusText}>  LF</Text>}
        <Text style={s.statusText}>  C</Text>
      </View>
      {engineMounted && <OfflineEngine />}
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <Main />
    </SafeAreaProvider>
  );
}

const web = Platform.OS === 'web';
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#1e1e1e' },
  keyBar: { backgroundColor: '#252526', borderTopWidth: 1, borderTopColor: '#3c3c3c', paddingVertical: 5, paddingHorizontal: 6 },
  key: { backgroundColor: '#3a3d41', borderRadius: 4, minWidth: 40, height: 34, paddingHorizontal: 10, marginRight: 6, alignItems: 'center', justifyContent: 'center' },
  keyText: { color: '#ffffff', fontSize: 15, fontFamily: MONO },
  tabBar: { flexDirection: 'row', alignItems: 'stretch', backgroundColor: '#252526', height: 35 },
  tab: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1e1e1e', paddingHorizontal: 12, borderTopWidth: 1, borderTopColor: '#007acc', borderRightWidth: 1, borderRightColor: '#252526' },
  tabIcon: { color: '#519aba', fontWeight: '700', fontSize: 13, marginRight: 6, fontFamily: MONO },
  tabName: { color: '#ffffff', fontSize: 13, maxWidth: 110 },
  tabClose: { color: '#c5c5c5', fontSize: 10, marginLeft: 10 },
  runBtn: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 11 },
  trashIcon: { fontSize: 12, marginRight: 6 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  dialog: { width: '100%', maxWidth: 380, backgroundColor: '#252526', borderRadius: 6, borderWidth: 1, borderColor: '#454545', padding: 18 },
  dialogTitle: { color: '#ffffff', fontSize: 15, fontWeight: '600', marginBottom: 8 },
  dialogMsg: { color: '#cccccc', fontSize: 13, lineHeight: 19 },
  dialogBtns: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 18 },
  dBtn: { paddingHorizontal: 16, paddingVertical: 7, borderRadius: 3, marginLeft: 8 },
  dCancel: { backgroundColor: '#3a3d41' },
  dCancelText: { color: '#ffffff', fontSize: 13 },
  dPrimary: { backgroundColor: '#0e639c' },
  nameInput: { marginTop: 8, backgroundColor: '#3c3c3c', color: '#cccccc', borderRadius: 3, borderWidth: 1, borderColor: '#007acc', paddingHorizontal: 8, paddingVertical: 6, fontSize: 13, fontFamily: MONO, ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) },
  warn: { color: '#cca700', fontSize: 12, marginTop: 8 },
  fileRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9, paddingHorizontal: 8, borderRadius: 3 },
  fileActive: { backgroundColor: '#04395e' },
  fileName: { color: '#ffffff', fontSize: 14 },
  fileMeta: { color: '#858585', fontSize: 11, marginTop: 2 },
  delBtn: { paddingHorizontal: 8, paddingVertical: 4 },
  delIcon: { fontSize: 13 },
  delConfirm: { color: '#f48771', fontSize: 12, fontWeight: '600' },
  dDanger: { backgroundColor: '#c72e2e' },
  dDangerText: { color: '#ffffff', fontSize: 13, fontWeight: '600' },
  runIcon: { color: '#89d185', fontSize: 14, marginRight: 6 },
  runLabel: { color: '#cccccc', fontSize: 13 },
  crumb: { backgroundColor: '#1e1e1e', paddingHorizontal: 12, paddingVertical: 4 },
  crumbText: { color: '#a0a0a0', fontSize: 12 },
  panel: { minHeight: 240, backgroundColor: '#1e1e1e', borderTopWidth: 1, borderTopColor: '#80808059' },
  panelHead: { flexDirection: 'row', alignItems: 'center', height: 35, paddingHorizontal: 12 },
  panelTab: { borderBottomWidth: 1, borderBottomColor: '#e7e7e7', height: 34, justifyContent: 'center' },
  panelTabOff: { borderBottomColor: 'transparent' },
  panelTextOff: { color: '#858585' },
  panelTabText: { color: '#e7e7e7', fontSize: 11, letterSpacing: 0.3 },
  meta: { color: '#858585', fontSize: 11, marginRight: 14 },
  clear: { color: '#cccccc', fontSize: 12 },
  cmd: { color: '#858585', fontFamily: MONO, fontSize: 13, marginBottom: 6 },
  out: { color: '#cccccc', fontFamily: MONO, fontSize: 13, lineHeight: 19 },
  err: { color: '#f48771', fontFamily: MONO, fontSize: 13, lineHeight: 19, marginTop: 4 },
  muted: { color: '#858585', fontSize: 13 },
  done: { color: '#858585', fontFamily: MONO, fontSize: 12 },
  promptRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  stdin: { flex: 1, minWidth: 120, color: '#cccccc', fontFamily: MONO, fontSize: 13, lineHeight: 19, padding: 0, ...(web ? { outlineStyle: 'none', caretColor: '#aeafad' } : {}) },
  status: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#007acc', height: 24, paddingHorizontal: 10 },
  statusText: { color: '#ffffff', fontSize: 12 },
});
