import type {UpdateInfo} from '../shared/types';
import {isApple, nativeInfo, onNative, request} from './native';

/**
 * Updates on iPhone and iPad. The interface and every engine written in JavaScript are content of the app: a new
 * version of them is downloaded, checked (SHA-256) and applied by the app itself, which reopens updated, with no
 * new installation. Only a change in the native part (another `shell` number) needs the .ipa again: the app
 * hands its address to the store app that signs it, which installs it over this one and keeps the data.
 */
async function install(info: UpdateInfo, progress: (done: number, total: number) => void) {
  if (!info.sha256) throw new Error('Esta versão não informa o SHA-256 do arquivo; por segurança ela não será instalada.');
  if (/\.ipa$/i.test(info.assetName)) { await request('sideload', {url: info.assetUrl, version: info.version}); return; }
  const stop = onNative<{done: number; total: number}>('download', value => progress(value.done, value.total > 0 ? value.total : info.size));
  try {
    const file = await request<{path: string; size: number; sha256: string}>('download', {url: info.assetUrl, name: info.assetName});
    if (info.size && file.size !== info.size) throw new Error('O download da atualização ficou incompleto. Tente de novo.');
    if (file.sha256 !== info.sha256) throw new Error('O arquivo baixado não confere com a assinatura publicada (SHA-256). A atualização foi cancelada.');
    // The host unpacks it, checks its version and shell, and reopens the interface from it.
    await request('apply-content', {path: file.path, version: info.version});
  } finally { stop(); }
}
export function appleUpdates() { return isApple() ? {shell: nativeInfo().shell ?? 0, install} : undefined; }
