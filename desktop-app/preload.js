// v33.51 PC 自动更新：渲染进程 ↔ 主进程安全桥
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('DesktopUpdate', {
  // 当前 PC 客户端版本
  getVersion: () => ipcRenderer.invoke('update:get-version'),
  // 下载更新包，progress 回调 0-100
  download: (url, fileName) => new Promise((resolve, reject) => {
    const id = 'u' + Date.now() + Math.random().toString(36).slice(2);
    const onProgress = (_e, p) => {
      if (p.id === id && typeof window.__pcDownloadProgress === 'function') window.__pcDownloadProgress(p.percent);
    };
    ipcRenderer.on('update:progress', onProgress);
    ipcRenderer.invoke('update:download', { id, url, fileName })
      .then(r => { ipcRenderer.removeListener('update:progress', onProgress); resolve(r); })
      .catch(e => { ipcRenderer.removeListener('update:progress', onProgress); reject(e); });
  }),
  // 打开下载的安装包（用户手动安装）
  openInstaller: (filePath) => ipcRenderer.invoke('update:open', { filePath }),

  // ---- v34.33 增量热更新（资源对比，只下载新增/变更文件） ----
  // 原生层修订号（Java/主进程/preload 改动时 +1；补丁要求的修订号更高时回退整包更新）
  hotNativeRev: () => ipcRenderer.invoke('hot:native-rev'),
  // 已生效的补丁版本号（没有补丁返回 ''）
  hotAppliedVersion: () => ipcRenderer.invoke('hot:applied-version'),
  // 主进程拉取清单文本（不受跨域限制），依次尝试候选地址
  hotFetchText: (urls) => ipcRenderer.invoke('hot:fetch-text', urls),
  // 资源对比：返回 { need:[{rel,hash,size}], skip, total }
  hotCompare: (files) => ipcRenderer.invoke('hot:compare', files),
  // 下载并校验补丁文件；进度回调 window.__hotProgress(done, total, percent)
  hotDownload: (need, bases, meta) => new Promise((resolve, reject) => {
    const id = 'h' + Date.now() + Math.random().toString(36).slice(2);
    const onProgress = (_e, p) => {
      if (p.id === id && typeof window.__hotProgress === 'function') window.__hotProgress(p.done, p.total, p.percent);
    };
    ipcRenderer.on('hot:progress', onProgress);
    ipcRenderer.invoke('hot:download', { id, need, bases, meta })
      .then(r => { ipcRenderer.removeListener('hot:progress', onProgress); resolve(r); })
      .catch(e => { ipcRenderer.removeListener('hot:progress', onProgress); reject(e); });
  }),
  // 清缓存并重新加载页面，让补丁资源生效
  hotReload: () => ipcRenderer.invoke('hot:reload')
});
