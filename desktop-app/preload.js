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
  openInstaller: (filePath) => ipcRenderer.invoke('update:open', { filePath })
});
