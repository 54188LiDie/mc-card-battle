// v32.98 专项测试：每日任务系统 + Minecraft击杀UI + 暴击字幕 + 召唤物0血死亡 + 普攻升级加成 + 小队全员站位
// 用法: node tools/test_v3298.js
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');

let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + JSON.stringify(detail === undefined ? null : detail)); }
}

const lsSrc = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const gjSrc = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const pveSrc = fs.readFileSync(path.join(WWW, 'js', 'pve.js'), 'utf8');
const dqSrc = fs.readFileSync(path.join(WWW, 'js', 'daily.js'), 'utf8');
const htmlSrc = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const cssSrc = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');

/* ==================== 静态：每日任务数据层 ==================== */
report('DQ_S1 存档key mc_daily_v1', dqSrc.includes("var SAVE_KEY = 'mc_daily_v1';"));
report('DQ_S2 PVE/PVP 双轨任务定义', dqSrc.includes("mode: 'pve'") && dqSrc.includes("mode: 'pvp'"));
report('DQ_S3 任务条满100折算勋章', dqSrc.includes('while (s.barProgress >= 100)') && dqSrc.includes('s.medals += 1'));
report('DQ_S4 兑换商店含角色+皮肤', dqSrc.includes("kind: 'character'") && dqSrc.includes("kind: 'skin'"));
report('DQ_S5 跨天只重置进度保留勋章', dqSrc.includes('s.progress = {}') && dqSrc.includes('s.claimed = {}'));
report('DQ_S6 测试钩子导出', dqSrc.includes('_test:') && dqSrc.includes('_grantMedals'));

/* ==================== 静态：每日任务接线 ==================== */
report('DQ_W1 index 引入 daily.js', htmlSrc.includes('js/daily.js'));
report('DQ_W2 主菜单+PVE 入口按钮', (htmlSrc.match(/DailyQuestUI\.open\(\)/g) || []).length >= 2);
report('DQ_W3 每日任务弹窗 HTML', htmlSrc.includes('id="daily-modal"') && htmlSrc.includes('id="daily-body"'));
report('DQ_W4 DailyQuestUI 控制器', gjSrc.includes('window.DailyQuestUI = (function ()'));
report('DQ_W5 reportDailyBattle helper 定义', gjSrc.includes('function reportDailyBattle(mode, isWin, kills)'));
report('DQ_W6 PVE/PVP 结算上报调用', (gjSrc.match(/reportDailyBattle\('(pve|pvp)'/g) || []).length >= 2);
report('DQ_W7 技能上报 _skill', gjSrc.includes("_skill', 1)"));
report('DQ_W8 登录上报 ensureToday', gjSrc.includes("window.DailyQuest.ensureToday()"));
report('DQ_W9 daily_redeem 消息处理', gjSrc.includes("case 'daily_redeem_success'") && gjSrc.includes("case 'daily_redeem_error'"));
report('DQ_W10 服务端 daily_redeem 发放', lsSrc.includes("case 'daily_redeem':") && lsSrc.includes('function handleDailyRedeem'));
report('DQ_W11 PVE.applyDailyReward 落地', pveSrc.includes('function applyDailyReward') && pveSrc.includes('applyDailyReward: applyDailyReward'));
report('DQ_W12 每日任务弹窗 CSS', cssSrc.includes('.daily-modal') && cssSrc.includes('.daily-quest') && cssSrc.includes('.daily-shop'));

/* ==================== 静态：击杀UI + 暴击字幕 ==================== */
report('KF_S1 kill-feed DOM', htmlSrc.includes('id="kill-feed"') && htmlSrc.includes('id="kill-feed-count"') && htmlSrc.includes('id="kill-feed-heads"'));
report('KF_S2 crit-subtitle DOM', htmlSrc.includes('id="crit-subtitle"') && htmlSrc.includes('id="crit-subtitle-val"'));
report('KF_S3 showKillFeed 连杀链+头像映射', gjSrc.includes('function showKillFeed') && gjSrc.includes('function killFeedVictimImage') && (gjSrc.includes('_killFeed.heads.length > 6') || gjSrc.includes('_killFeed.heads.length > 4')));
report('KF_S4 showCritSubtitle 节流+本人判定', gjSrc.includes('function showCritSubtitle') && gjSrc.includes('now - _critLastAt < 550') && gjSrc.includes('attackerId) !== String(g.myId)'));
report('KF_S5 kill_feedback/summon_killed 接线', (gjSrc.match(/showKillFeed\(d\)/g) || []).length >= 2);
report('KF_S6 onGameOver 清理击杀UI', gjSrc.includes('resetKillFeed()') && gjSrc.includes('hideCritSubtitle()'));
report('KF_S7 服务端带受害者头像字段', lsSrc.includes('victimIcon:') && lsSrc.includes('victimImage:'));
report('KF_S8 击杀UI CSS + 手机适配', cssSrc.includes('.kill-feed-count') && cssSrc.includes('.kill-feed-head.latest') && (cssSrc.includes('.kill-feed { top: 15%; }') || cssSrc.includes('.kill-feed { top: auto; bottom: 12%; }')));

/* ==================== 静态：召唤物0血死亡 + 普攻升级加成 + 小队站位 ==================== */
report('SUM_S1 checkSummonDeath + sweepDeadSummons', lsSrc.includes('function checkSummonDeath') && lsSrc.includes('function sweepDeadSummons'));
report('SUM_S2 毒雾遍历副本', lsSrc.includes('[...(state.summons || [])]'));
report('SUM_S3 PVE怪物索敌含召唤物', lsSrc.includes('function pveMobAliveFoes') && lsSrc.includes('function hostileSummonsNear'));
report('SUM_S4 Boss技能对召唤物', lsSrc.includes('function bossHitSummon') && lsSrc.includes('hostileSummonsNear(state, player, player.position, 4)') && lsSrc.includes('roarIds.push(sm.id)'));
report('ATK_S1 createGameState 注入 pveAtkMul', lsSrc.includes('pveAtkMul: charData.pveAtkMul || 1'));
report('ATK_S2 applyDamage 读取 pveAtkMul', lsSrc.includes('attacker.pveAtkMul'));
report('ATK_S3 普攻打召唤物乘倍率', lsSrc.includes('summonLvMul') && lsSrc.includes('finalSummonDmg'));
report('DEP_S1 前端 teamSpawnPos', gjSrc.includes('deployTeamPos') && gjSrc.includes('teamSpawnPos:'));
report('DEP_S2 服务端逐位校验', lsSrc.includes('room.teamSpawnPos') && lsSrc.includes('customUsedSpawn'));
report('DEP_S3 小队成员选择条', htmlSrc.includes('id="deploy-member-bar"') && gjSrc.includes('__getDeployTeamPos'));

/* ==================== 运行时：每日任务数据层（Node 直接 require） ==================== */
global.localStorage = {
  _d: {},
  getItem(k) { return this._d[k] !== undefined ? this._d[k] : null; },
  setItem(k, v) { this._d[k] = String(v); },
  removeItem(k) { delete this._d[k]; }
};
global.window = global; global.self = global;
const DailyQuest = require(path.join(WWW, 'js', 'daily.js'));
DailyQuest.resetSave();

// 登录任务自动达成
var v = DailyQuest.getView('pve');
report('DQ_R1 登录任务自动达成', v.find(q => q.id === 'pve_login').ready === true);

// 上报战斗进度
DailyQuest.report('pve_battle', 1);
DailyQuest.report('pve_win', 1);
DailyQuest.report('pve_kill', 10);
DailyQuest.report('pve_skill', 15);
v = DailyQuest.getView('pve');
report('DQ_R2 上报后PVE任务全达成', v.filter(q => q.ready).length === 5, v.map(q => q.id + ':' + q.ready));

// PVE 领取不产生勋章（奖励交给 PVE 落地）
var c1 = DailyQuest.claim('pve_battle');
report('DQ_R3 PVE任务奖励结构', c1.ok && c1.reward.emeralds === 100 && c1.mode === 'pve', c1);

// PVP 任务条折算勋章
DailyQuest.report('pvp_battle', 1);
DailyQuest.report('pvp_win', 1);
var cp1 = DailyQuest.claim('pvp_battle'); // bar+30
var cp2 = DailyQuest.claim('pvp_win');    // bar+40 => 70
DailyQuest.report('pvp_kill', 5);
var cp3 = DailyQuest.claim('pvp_kill');   // bar+30 => 100 => 1 medal, 0 bar
var sum = DailyQuest.getSummary();
report('DQ_R4 PVP任务条满100折算1勋章', sum.medals === 1 && sum.barProgress === 0, sum);

// 勋章兑换角色
var rd = DailyQuest.redeem('character', 'alex');
report('DQ_R5 勋章兑换角色成功', rd.ok === true);
var rd2 = DailyQuest.redeem('character', 'alex');
report('DQ_R6 重复兑换被拒', rd2.ok === false);

// 跨天重置保留勋章
DailyQuest._test._setProgress('pve_kill', 3);
DailyQuest._test._setDate('2000-01-01');
DailyQuest.ensureToday();
var sum2 = DailyQuest.getSummary();
var v2 = DailyQuest.getView('pve');
report('DQ_R7 跨天保留勋章/清除进度', sum2.medals === 0 && v2.find(q => q.id === 'pve_kill').progress === 0, { medals: sum2.medals, kill: v2.find(q => q.id === 'pve_kill').progress });

console.log('\n==== v32.98 专项: PASS ' + pass + ' | FAIL ' + fail + ' ====');
process.exit(fail ? 1 : 0);
