/**
 * v33.23 专项测试：Sans 特效与机制精修
 *  1) 骨刺距离 4（前方4格召唤 + movesLeft 4）、CD 2
 *  2) 骨刺在地图上可见（bone-spike-unit 锚点 + 召唤/移动动画）
 *  3) 龙骨炮不附加标记（仅骨刺附加）
 *  4) 大招审判龙骨炮旋转圆状特效（屏幕坐标，不绑定地图格）
 *  5) 龙骨炮激光先变大后变小（关键帧 + 时长匹配）
 *  6) 龙骨炮每段伤害间隔 0.2 秒、字幕多次显示（segments + 200ms）
 *  7) 审判形态 Sans 周身淡蓝色包裹（judgement-aura + sans-judge-wrap）
 *  8) 版本断言
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS  ' + name); }
  else { fail++; console.log('FAIL  ' + name + '  ' + (detail !== undefined ? JSON.stringify(detail) : '')); }
}

const gameSrc = fs.readFileSync(path.join(WWW, 'js', 'game.js'), 'utf8');
const srvSrc = fs.readFileSync(path.join(WWW, 'js', 'local-server.js'), 'utf8');
const boardCss = fs.readFileSync(path.join(WWW, 'css', 'board.css'), 'utf8');
const idxSrc = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop-app', 'package.json'), 'utf8'));

/* ================= 版本 ================= */
report('VER index local-server.js?v=195', idxSrc.includes('js/local-server.js?v=195'));
report('VER index js/game.js?v=224', idxSrc.includes('js/game.js?v=224'));
report('VER index board.css?v=118', idxSrc.includes('css/board.css?v=118'));
report('VER SW v1.3.249', swSrc.includes('mc-card-battle-v1.3.249'));
report('VER PC 1.0.0', /^(1\.0\.0|1\.0(\.0)?)$/.test(pkg.version));

/* ================= 骨刺距离 4 / CD 2 ================= */
report('SPIKE1 技能描述前方4格 + CD2',
  /id: 'bone_spike', name: '骨刺', cd: 2, description: '向前方4格召唤骨刺/.test(srvSrc));
report('SPIKE2 召唤循环 bk<=4',
  /for \(var bk = 1; bk <= 4; bk\+\+\)/.test(srvSrc));
report('SPIKE3 召唤物 movesLeft:4',
  /type: 'bone_spike'[\s\S]{0,220}?movesLeft: 4,/.test(srvSrc));
report('SPIKE4 前端提示前方4格', gameSrc.includes("skillId === 'bone_spike') hintText = '🦴【骨刺】点击棋盘选择骨刺射出的方向（前方4格）'"));

/* ================= 骨刺地图可见 + 动画 ================= */
report('SPIKE5 前端绘制 bone-spike-unit 锚点',
  gameSrc.includes("s.type === 'bone_spike'") && gameSrc.includes("'piece summon bone-spike-unit'") &&
  gameSrc.includes('bone-spike-aura') && gameSrc.includes('bone-spike-body'));
report('SPIKE6 服务端下发骨刺位置 spikes',
  /event: 'sans_bone_spike', ownerId: player\.id, dirX: bsDirX, dirY: bsDirY, spikes: bsSpikes/.test(srvSrc));
report('SPIKE7 骨刺召唤瞬间地图光效 sans-spike-spawn',
  gameSrc.includes('sans-spike-spawn') && boardCss.includes('.sans-spike-spawn'));
report('SPIKE8 骨刺移动动画事件保留',
  srvSrc.includes("event: 'sans_bone_spike_move'") && gameSrc.includes("ev === 'sans_bone_spike_move'") &&
  boardCss.includes('@keyframes spikeSlide'));
report('SPIKE9 骨刺地图锚点 CSS（光圈+朝向）',
  boardCss.includes('.bone-spike-aura') && boardCss.includes('.bone-spike-body') &&
  boardCss.includes('@keyframes bsAuraPulse'));

/* ================= 龙骨炮不附加标记 ================= */
report('MARK1 龙骨炮默认不打标记（opts.mark === true 才加）',
  /if \(opts\.mark === true\) addBoneMark\(state, p, 1\);/.test(srvSrc) &&
  !/if \(opts\.mark !== false\) addBoneMark/.test(srvSrc));
report('MARK2 骨刺推进仍附加标记',
  /type === 'bone_spike'[\s\S]{0,900}?addBoneMark\(state, p, 1\)/.test(srvSrc));
report('MARK3 龙骨炮调用不传 mark:true',
  !/sansFireBlaster\([^)]*mark:\s*true/.test(srvSrc));

/* ================= 审判旋转圆状特效 ================= */
report('ORBIT1 前端旋转圆容器 sans-judge-orbit / sans-orbit-disc',
  gameSrc.includes("'sans-blaster-ring sans-judge-orbit'") && gameSrc.includes("className = 'sans-orbit-disc'") &&
  boardCss.includes('.sans-orbit-disc') && boardCss.includes('@keyframes sansOrbitSpin'));
report('ORBIT2 围绕目标棋子屏幕坐标（非地图格）',
  gameSrc.includes('l2PieceCenter(d.targetId)') && gameSrc.includes('var px = Math.cos(a) * R'));
report('ORBIT3 服务端下发 targetId',
  /event: 'sans_blaster_summon'[\s\S]{0,240}?targetId: jdTarget\.id/.test(srvSrc));
report('ORBIT4 旋转光环 + 中心能量核',
  gameSrc.includes("className = 'sans-orbit-halo'") && gameSrc.includes('sans-judge-core') &&
  boardCss.includes('@keyframes sansHaloSpin'));

/* ================= 激光先变大后变小 ================= */
report('BEAM1 关键帧先大后小（峰值 34px → 收束 2px）',
  /@keyframes gbBeamFire \{[\s\S]{0,320}?height: 34px;[\s\S]{0,220}?height: 2px;/.test(boardCss));
report('BEAM2 内芯同款收束',
  boardCss.includes('@keyframes gbBeamCoreFire') && /height: 13px;[\s\S]{0,160}?height: 1px;/.test(boardCss));
report('BEAM3 动画时长 1.05s 与移除时长 1150ms 匹配',
  boardCss.includes('animation: gbBeamFire 1.05s ease-out forwards') &&
  gameSrc.includes('}, 1150); // v33.23 激光先变大后变小'));

/* ================= 分段伤害字幕 ================= */
report('SEG1 服务端收集 segments 并下发',
  /var segments = \[\];/.test(srvSrc) &&
  /segments\.push\(\{ id: p\.id, dmgs: segDmgs \}\)/.test(srvSrc) &&
  /event: 'sans_blaster'[\s\S]{0,260}?segments: segments/.test(srvSrc));
report('SEG2 服务端伤害跳字 noFloat 关闭（避免去重吞字幕）',
  /noFloat: true/.test(srvSrc) && /noWpnSkillAmp: opts\.noWpnSkillAmp, room: room, noFloat: true/.test(srvSrc));
report('SEG3 前端按 0.2 秒逐段弹字幕',
  /170 \+ k \* 200/.test(gameSrc) && gameSrc.includes('showFloatText(seg.id') &&
  gameSrc.includes('d.segments || []'));

/* ================= 审判形态淡蓝包裹 ================= */
report('AURA1 棋子 class judgement-aura 随 judgementTurns 挂载',
  gameSrc.includes("const judgementAuraCls = (p.judgementTurns || 0) > 0 ? 'judgement-aura' : ''") &&
  /\$\{judgementAuraCls\}/.test(gameSrc));
report('AURA2 CSS 周身淡蓝光环（::before + ::after 旋转）',
  boardCss.includes('.piece.judgement-aura::before') && boardCss.includes('.piece.judgement-aura::after') &&
  boardCss.includes('@keyframes judgeAuraSpin') && boardCss.includes('@keyframes judgeAuraBreath'));
report('AURA3 进入瞬间爆发 sans-judge-wrap',
  gameSrc.includes("className = 'sans-judge-wrap'") && boardCss.includes('.sans-judge-wrap') &&
  boardCss.includes('@keyframes judgeWrapBurst'));
report('AURA4 审判事件改用蓝色粒子/爆发',
  /window\.FX\.ring\(pc\.x, pc\.y, 'blue'/.test(gameSrc) && /window\.FX\.burst\(pc\.x, pc\.y, 'ice', 18\)/.test(gameSrc));

console.log('\nTOTAL ' + (pass + fail) + ' | PASS ' + pass + ' | FAIL ' + fail);
process.exit(fail ? 1 : 0);
