/**
 * Electron preload 脚本 - 安全桥接
 * 在渲染进程和主进程之间提供安全通信
 */
const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('electronApp', {
  isElectron: true,
  platform: process.platform
});
