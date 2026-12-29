/**
 * v34.33 增量热更新（PC 端核心，纯 Node，不依赖 Electron，便于测试）
 *  - compare(list)：把远端资源清单逐项与本地文件比对 sha1，只挑出「新增 + 内容变化」的文件
 *  - download(...)：逐个下载缺失文件 → 校验 sha1 → 写入覆盖目录；任何一步失败都不落盘生效
 *  - resolve(rel)：取文件时优先返回覆盖目录里的新文件，其次返回安装包内置文件
 * 覆盖目录：userData/hotupdate/www；生效记录：userData/hotupdate/applied.json
 */
'use strict';

const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const http = require('http');
const https = require('https');

// 原生层修订号：Java / Electron 主进程 / preload 任一改动时 +1（与 mobile-app/hotupdate 配置保持一致）
const NATIVE_REV = 2;
const APPLIED_FILE = 'applied.json';
const HASH_RE = /^[0-9a-f]{40}$/i;

function sha1File(p) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash('sha1');
    const s = fs.createReadStream(p);
    s.on('data', d => h.update(d));
    s.on('end', () => resolve(h.digest('hex')));
    s.on('error', reject);
  });
}

/** 清洗相对路径：禁止绝对路径 / 上跳 / 空字节 */
function safeRel(rel) {
  const r = String(rel || '').replace(/\\/g, '/').replace(/^\/+/, '');
  if (!r || r.indexOf('\0') >= 0 || r.split('/').indexOf('..') >= 0 || /^[a-zA-Z]:/.test(r)) {
    throw new Error('非法路径: ' + rel);
  }
  return r;
}

/** 远端清单 files 统一转成 [{rel, hash, size}]；支持 {rel:[hash,size]} 与 [[rel,hash,size],...] */
function normalizeList(files) {
  const out = [];
  const push = (rel, hash, size) => {
    if (!HASH_RE.test(String(hash || ''))) return;
    out.push({ rel: safeRel(rel), hash: String(hash).toLowerCase(), size: Math.max(0, parseInt(size, 10) || 0) });
  };
  if (Array.isArray(files)) files.forEach(f => push(f[0], f[1], f[2]));
  else if (files && typeof files === 'object') Object.keys(files).forEach(k => push(k, files[k][0], files[k][1]));
  return out;
}

function get(url, redirects, cb) {
  redirects = redirects || 0;
  if (redirects > 5) return cb(new Error('重定向过多'));
  const mod = url.indexOf('https:') === 0 ? https : http;
  const req = mod.get(url, { headers: { 'User-Agent': 'Poxiaozhan-HotUpdate' } }, res => {
    if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
      res.resume();
      return get(res.headers.location, redirects + 1, cb);
    }
    if (res.statusCode !== 200) { res.resume(); return cb(new Error('HTTP ' + res.statusCode)); }
    cb(null, res);
  });
  req.setTimeout(20000, () => req.destroy(new Error('连接超时')));
  req.on('error', cb);
}

/** 拉取文本（依次尝试候选地址） */
function fetchText(urls, redirects) {
  const list = Array.isArray(urls) ? urls : [urls];
  return new Promise((resolve, reject) => {
    const next = i => {
      if (i >= list.length) return reject(new Error('全部地址不可用'));
      get(list[i], redirects, (err, res) => {
        if (err) return next(i + 1);
        const chunks = [];
        let size = 0;
        res.on('data', d => { size += d.length; if (size > 8 * 1024 * 1024) { res.destroy(); return next(i + 1); } chunks.push(d); });
        res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
        res.on('error', () => next(i + 1));
      });
    };
    next(0);
  });
}

/** 下载单个文件到内存并校验（单个文件上限 64MB） */
function fetchVerified(url, hash, size) {
  return new Promise((resolve, reject) => {
    get(url, 0, (err, res) => {
      if (err) return reject(err);
      const chunks = [];
      let got = 0;
      const h = crypto.createHash('sha1');
      res.on('data', d => {
        got += d.length;
        if (got > 64 * 1024 * 1024) { res.destroy(); return reject(new Error('文件过大')); }
        h.update(d); chunks.push(d);
      });
      res.on('end', () => {
        if (size && got !== size) return reject(new Error('长度不符 ' + got + '/' + size));
        const real = h.digest('hex');
        if (real !== hash) return reject(new Error('校验失败 ' + real.slice(0, 8)));
        resolve(Buffer.concat(chunks));
      });
      res.on('error', reject);
    });
  });
}

function createHotUpdate(opts) {
  opts = opts || {};
  const wwwRoot = path.resolve(opts.wwwRoot);
  const hotRoot = path.resolve(opts.hotRoot);
  const hotWww = path.join(hotRoot, 'www');
  const log = opts.log || function () {};

  function appliedPath() { return path.join(hotRoot, APPLIED_FILE); }

  function applied() {
    try { return JSON.parse(fs.readFileSync(appliedPath(), 'utf8')); } catch (e) { return null; }
  }

  /** 删除清单里的文件：覆盖目录有则删；没有则由 resolve 返回 {deleted:true} 让静态服务回 404 */
  function isDeleted(rel) {
    const a = applied();
    return !!(a && Array.isArray(a.deleted) && a.deleted.indexOf(rel) >= 0);
  }

  /** 解析实际文件：覆盖目录优先 */
  function resolve(rel) {
    rel = safeRel(rel);
    if (isDeleted(rel)) return { deleted: true };
    const hot = path.join(hotWww, rel);
    if (fs.existsSync(hot) && fs.statSync(hot).isFile()) return { path: hot, hot: true };
    const base = path.join(wwwRoot, rel);
    if (fs.existsSync(base) && fs.statSync(base).isFile()) return { path: base, hot: false };
    return null;
  }

  /** 资源对比：返回需要下载的文件与统计 */
  async function compare(files) {
    const list = normalizeList(files);
    const need = [];
    let skip = 0;
    for (const f of list) {
      const local = resolve(f.rel);
      const p = local && local.path;
      let same = false;
      if (p) {
        try { same = (await sha1File(p)) === f.hash; } catch (e) { same = false; }
      }
      if (same) skip++;
      else need.push(f);
    }
    let total = 0;
    need.forEach(f => { total += f.size; });
    return { need, skip, total };
  }

  /**
   * 逐个下载并校验，写入覆盖目录；全部成功后才写 applied.json（之前已生效的补丁不受影响）
   * @param {Array} need   [{rel,hash,size}]
   * @param {Array} bases  资源基地址候选（镜像在前，直连兜底）
   * @param {Object} meta  {version, deleted}
   * @param {Function} onProgress (doneCount, totalCount, percent)
   */
  async function download(need, bases, meta, onProgress) {
    const list = normalizeList(need.map(f => [f.rel, f.hash, f.size]));
    bases = (Array.isArray(bases) && bases.length ? bases : ['']).map(b => String(b).replace(/\/?$/, '/'));
    fs.mkdirSync(hotWww, { recursive: true });
    const failed = [];
    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      const target = path.join(hotWww, f.rel);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      let buf = null, lastErr = null;
      for (let b = 0; b < bases.length && !buf; b++) {
        const url = bases[b] + f.rel.split('/').map(encodeURIComponent).join('/');
        try { buf = await fetchVerified(url, f.hash, f.size); }
        catch (e) { lastErr = e; log('hot', f.rel, '源' + (b + 1), e.message); }
      }
      if (!buf) { failed.push(f.rel + ': ' + (lastErr && lastErr.message)); break; }
      const tmp = target + '.part';
      fs.writeFileSync(tmp, buf);
      fs.renameSync(tmp, target);
      if (onProgress) onProgress(i + 1, list.length, Math.floor((i + 1) * 100 / list.length));
    }
    if (failed.length) throw new Error(failed[0]);
    const record = { version: meta.version, native: meta.native, at: Date.now(), deleted: meta.deleted || [] };
    const tmp = appliedPath() + '.part';
    fs.writeFileSync(tmp, JSON.stringify(record));
    fs.renameSync(tmp, appliedPath());
    return record;
  }

  /** 卸载全部补丁，回到安装包内置资源 */
  function reset() {
    try { fs.rmSync(hotRoot, { recursive: true, force: true }); } catch (e) {}
  }

  return { NATIVE_REV, applied, isDeleted, resolve, compare, download, reset, fetchText, hotWww, wwwRoot };
}

module.exports = { createHotUpdate, NATIVE_REV, normalizeList, safeRel, sha1File, fetchText };
