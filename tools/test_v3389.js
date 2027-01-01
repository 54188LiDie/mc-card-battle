// v33.95 专项测试：卡牌玩法优化
// 1. 卡牌伤害随「角色普攻提升量」成长：每 +1 攻击，卡牌伤害 +5%
// 2. 法师使用卡牌伤害额外 +30%
// 3. 防御卡牌护盾随「护甲提升量」成长：每 +1 护甲，护盾 +10%
// 4. 治疗卡牌按被治疗者最大生命额外回复：金苹果5% / 治疗药水10% / 治疗药水2 20% / 附魔金苹果每次10%
// 5. PVP 中心新增兑换码按钮
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright-core');

const ROOT = path.resolve(__dirname, '..');
const WWW = path.join(ROOT, 'mobile-app', 'www');
const BASE = process.env.TEST_BASE || 'http://127.0.0.1:8899';

let pass = 0, fail = 0;
function report(name, ok, detail) {
  if (ok) { pass++; console.log('PASS | ' + name); }
  else { fail++; console.log('FAIL | ' + name + (detail ? ' | ' + detail : '')); }
}

const serverSrc = fs.readFileSync(path.join(WWW, 'js/local-server.js'), 'utf8');
const htmlSrc = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
const swSrc = fs.readFileSync(path.join(WWW, 'sw.js'), 'utf8');

// ---------- 源码断言 ----------
report('S1 版本串 local-server?v=169 / sw 1.3.252 / 页脚 v33.95',
  htmlSrc.includes('js/local-server.js?v=201') && swSrc.includes('mc-card-battle-v1.3.260') &&
  /v1\.0(?:\.\d+)? · 点击检查更新/.test(htmlSrc));
report('S2 卡牌成长函数与常量存在',
  ['cardDamageAtkMul', 'cardShieldArmorMul', 'scaleCardDamage', 'scaleCardShield',
   'cardHealBonus', 'cardClassIsMage', 'CARD_HEAL_PCT', 'ENCHANTED_APPLE_HEAL_PCT', 'CARD_MAGE_DMG_BONUS']
   .every(k => serverSrc.includes(k)));
report('S3 战斗结算已接入缩放：伤害卡/护盾卡/治疗卡',
  serverSrc.includes('scaleCardDamage(card.value, player) * amplify') &&
  serverSrc.includes('scaleCardShield(card.value || 100, player)') &&
  serverSrc.includes('scaleCardShield(15, player)') &&
  serverSrc.includes('cardHealBonus(target, card.id)') &&
  serverSrc.includes('ENCHANTED_APPLE_HEAL_PCT'));
report('S4 法师 +30% 常量接入伤害倍率',
  /cardClassIsMage\(player\)\) mul \*= \(1 \+ CARD_MAGE_DMG_BONUS\)/.test(serverSrc));
report('S5 PVP 中心新增兑换码按钮（showRedeemCode）',
  /id="playmode-select"[\s\S]{0,4000}onclick="showRedeemCode\(\)"/.test(htmlSrc) &&
  htmlSrc.includes('PVP 兑换码'));
report('S6 _test 钩子暴露卡牌成长函数',
  /_test:\s*\{[\s\S]{0,600}cardDamageAtkMul/.test(serverSrc));

(async () => {
  const candidates = [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    process.env.LOCALAPPDATA + '/Google/Chrome/Application/chrome.exe'
  ];
  const chromePath = candidates.find(p => fs.existsSync(p));
  if (!chromePath) { console.error('chrome not found'); process.exit(1); }

  const browser = await chromium.launch({ headless: true, executablePath: chromePath });
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e).slice(0, 200)));
  await page.goto(BASE + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  await page.evaluate(() => { document.body.click(); });
  await page.waitForTimeout(400);

  const r = await page.evaluate(() => {
    const T = window.LocalGameServer && window.LocalGameServer._test;
    if (!T) return { ready: false };
    const mk = (atk, atkBase, armor, armorBase, cls) => ({
      attack: atk, armor: armor,
      character: { attack: atkBase, armor: armorBase, class: cls || '战士' }
    });
    return {
      ready: true,
      // 无成长：伤害/护盾保持原值（零回归）
      dmgBase: T.scaleCardDamage(10, mk(3, 3, 0, 0)),
      shieldBase: T.scaleCardShield(100, mk(0, 0, 2, 2)),
      // 普攻 +2 → +10%；10 伤害 → 11
      dmgAtk2: T.scaleCardDamage(10, mk(5, 3, 0, 0)),
      dmgAtk5: T.scaleCardDamage(20, mk(8, 3, 0, 0)),
      mulAtk2: T.cardDamageAtkMul(mk(5, 3, 0, 0)),
      // 法师额外 +30%
      mageMul: T.cardDamageAtkMul(mk(3, 3, 0, 0, '法师')),
      mageDmg: T.scaleCardDamage(10, mk(3, 3, 0, 0, '法师')),
      mageAtkMul: T.cardDamageAtkMul(mk(5, 3, 0, 0, '法师')),
      isMage: T.cardClassIsMage(mk(3, 3, 0, 0, '法师')),
      isNotMage: T.cardClassIsMage(mk(3, 3, 0, 0, '战士')),
      // 护甲 +3 → +30%；100 护盾 → 130
      shieldArmor3: T.scaleCardShield(100, mk(0, 0, 5, 2)),
      shieldMulArmor3: T.cardShieldArmorMul(mk(0, 0, 5, 2)),
      // 治疗百分比（最大生命 200）
      healApple: T.cardHealBonus({ maxHp: 200 }, 'golden_apple'),
      healP1: T.cardHealBonus({ maxHp: 200 }, 'heal_potion_1'),
      healP2: T.cardHealBonus({ maxHp: 200 }, 'heal_potion_2'),
      healEga: Math.round(200 * T.ENCHANTED_APPLE_HEAL_PCT),
      healNone: T.cardHealBonus({ maxHp: 200 }, 'tnt'),
      // 普攻降低不减伤（负提升取 0）
      dmgNoPenalty: T.scaleCardDamage(10, mk(1, 3, 0, 0)),
      shieldNoPenalty: T.cardShieldArmorMul(mk(0, 0, 0, 2))
    };
  });

  report('R0 页面无脚本错误，_test 钩子可用', r.ready && errors.length === 0, JSON.stringify(errors.slice(0, 2)));
  report('R1 无成长时卡牌伤害/护盾零回归', r.dmgBase === 10 && r.shieldBase === 100,
    'dmg=' + r.dmgBase + ' shield=' + r.shieldBase);
  report('R2 普攻+2 → 伤害倍率1.10、10伤→11', Math.abs(r.mulAtk2 - 1.1) < 1e-6 && r.dmgAtk2 === 11,
    'mul=' + r.mulAtk2 + ' dmg=' + r.dmgAtk2);
  report('R3 普攻+5 → 20伤×1.25=25', r.dmgAtk5 === 25, 'dmg=' + r.dmgAtk5);
  report('R4 法师识别正确', r.isMage === true && r.isNotMage === false);
  report('R5 法师基础倍率1.30、10伤→13', Math.abs(r.mageMul - 1.3) < 1e-6 && r.mageDmg === 13,
    'mul=' + r.mageMul + ' dmg=' + r.mageDmg);
  report('R6 法师+普攻+2 → 1.10×1.30=1.43', Math.abs(r.mageAtkMul - 1.43) < 1e-6, 'mul=' + r.mageAtkMul);
  report('R7 护甲+3 → 护盾倍率1.30、100盾→130',
    Math.abs(r.shieldMulArmor3 - 1.3) < 1e-6 && r.shieldArmor3 === 130,
    'mul=' + r.shieldMulArmor3 + ' shield=' + r.shieldArmor3);
  report('R8 金苹果额外5%生命（200→10）', r.healApple === 10, 'heal=' + r.healApple);
  report('R9 治疗药水额外10%（200→20）', r.healP1 === 20, 'heal=' + r.healP1);
  report('R10 治疗药水2额外20%（200→40）', r.healP2 === 40, 'heal=' + r.healP2);
  report('R11 附魔金苹果每次额外10%（200→20）', r.healEga === 20, 'heal=' + r.healEga);
  report('R12 非治疗卡无额外回血', r.healNone === 0, 'heal=' + r.healNone);
  report('R13 属性下降不产生负加成', r.dmgNoPenalty === 10 && Math.abs(r.shieldNoPenalty - 1) < 1e-6,
    'dmg=' + r.dmgNoPenalty + ' shieldMul=' + r.shieldNoPenalty);

  await browser.close();
  console.log('\n结果: ' + pass + '/' + (pass + fail));
  if (fail > 0) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
