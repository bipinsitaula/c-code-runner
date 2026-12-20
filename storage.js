import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'c-runner:files:v1';

export async function loadFiles() {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export async function persistFiles(files) {
  await AsyncStorage.setItem(KEY, JSON.stringify(files));
}

export async function loadSetting(key, fallback) {
  try {
    const v = await AsyncStorage.getItem('c-runner:' + key);
    return v === null ? fallback : v;
  } catch {
    return fallback;
  }
}

export async function saveSetting(key, value) {
  try { await AsyncStorage.setItem('c-runner:' + key, String(value)); } catch {}
}
