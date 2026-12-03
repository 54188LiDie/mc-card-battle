# -*- coding: utf-8 -*-
ls = open(r'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/mobile-app/www/js/local-server.js', encoding='utf-8').read()
gj = open(r'C:/Users/admin/WorkBuddy/2026-06-25-10-42-17/mobile-app/www/js/game.js', encoding='utf-8').read()
checks = [
  ('LS: TURN_TIME_LIMIT 30000', ls.count('TURN_TIME_LIMIT = 30000') == 1),
  ('LS: getTurnLimit def+uses>=3', ls.count('getTurnLimit(') >= 3),
  ('LS: hand limit 10 remnants', ls.count('10 - player.hand.length') + ls.count('10 - target.hand.length') + ls.count('10 - endingPlayer.hand.length') + ls.count('10 - nextPlayer.hand.length') + ls.count('10 - killer.hand.length') == 0),
  ('LS: hand limit 7 uses>=5', ls.count('7 - ') >= 5),
  ("LS: steve hp45 png", ("image: 'images/steve.png'" in ls) and ('hp: 45, maxHp: 45' in ls)),
  ('LS: ld0925', 'ld0925' in ls and "character: 'entity303'" in ls),
  ('LS: 303 price 666', 'price: 666' in ls),
  ('LS: legendary >=3 (a_camp def+shop, 303)', ls.count("rarity: 'legendary'") >= 3),
  ("LS: alex rare", "'alex': { id: 'alex', name: '艾利克斯', rarity: 'rare'" in ls),
  ("LS: golem rare", "'golem_golden': { id: 'golem_golden', name: '金契傀儡', rarity: 'rare'" in ls),
  ("LS: piglin rare hp40", "'piglin_priest': { id: 'piglin_priest', name: '猪灵祭司', rarity: 'rare'" in ls and 'hp: 40, maxHp: 40, attack: 2' in ls),
  ('LS: blood_abyss hp39', 'hp: 39, maxHp: 39, attack: 5' in ls),
  ('LS: dodge reject active use', ls.count('不能主动使用') >= 4),
  ("LS: AI anyCard exclude dodge", "c.type !== 'dodge'" in ls),
  ('LS: perfectDodgeBonus kept once', ls.count('perfectDodgeBonus = true') == 1),
  ("GJ: steve.png hp45", ("image: 'images/steve.png'" in gj) and ('hp: 45' in gj)),
  ('GJ: getTurnLimitSec def+3 uses', gj.count('getTurnLimitSec') >= 4),
  ('GJ: dodge prompt fields', 'dodgesLeft' in gj and 'dodgeCards' in gj),
  ('GJ: status groups', '同类型效果聚合显示层数' in gj),
  ("GJ: onCardClick dodge block", "card.id === 'dodge' || card.id === 'perfect_dodge'" in gj),
  ("GJ: rarity legendary entries", gj.count("rarity: 'legendary'") >= 2),
  ('GJ: no 20 hardcoded timer', gj.count('Math.max(0, 20 -') == 0),
  ('GJ: redeem character toast', 'msg.data.character' in gj),
]
ok = True
for name, passed in checks:
    print(('PASS ' if passed else 'FAIL ') + name)
    ok = ok and passed
print('ALL_OK' if ok else 'HAS_FAIL')
