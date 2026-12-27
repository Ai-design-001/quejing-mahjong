/*!
 * 雀境 · 四川麻将引擎（血战到底 / 血流成河 / 夹江幺鸡）
 * ---------------------------------------------------------------------------
 * 经典脚本：浏览器 window.MJSichuan；Node module.exports。依赖 engine.js（仅用其
 * KIND_NAMES / countsOf 等静态工具；核心算法全部本文件自实现）。
 *
 * 牌：108 张 = 万 / 条 / 筒 1-9 × 4；kind 仍用 0..33（0-8 万、9-17 条、18-26 筒；
 *     27-33 字牌不出现）。夹江 variant 中 kind 9（一条）是「幺鸡」= 万能听用牌。
 *
 * 三种玩法（VARIANTS）：
 *   xuezhan 血战到底：和牌者退出；3 家和牌或牌墙摸完 → settle。
 *   xueliu  血流成河：和牌不退出、可多次和牌；牌墙摸完 → settle。
 *   jiajiang 夹江幺鸡：同血战（3 家/墙空→settle），一条为万能牌；不设起胡门槛、7 番封顶（按录屏规则）。
 *
 * 本演示的规则约定（与 task-3 一致；细节取舍见各函数注释 / README-reports）：
 *   · 定缺：每人选万/条/筒一门为缺。手中有缺门牌时必须先打缺门牌；缺门牌不能碰/杠；
 *     和牌时手里不能有缺门牌。夹江：幺鸡不视为条、不计入缺门要求。
 *   · 无吃；碰/明杠（从弃牌）。v3.0 JJ 幺鸡：可以「飞碰 / 飞杠」——真牌不够时用幺鸡补足；
 *     真碰 / 真杠优先于飞碰 / 飞杠。v5.0 起另含暗杠/补杠/抢杠胡/一炮多响/大小相公。
 *   · 明杠成立：放杠者立刻付杠者 2 分（刮风）；明杠后从牌墙补 1 张（replacement）。
 *   · 牌墙摸完（摸牌时 wallCount===0）→ settle（没有 drawGame）。
 *   · 一炮多响：v5.0 起默认支持；关闭后按打牌者下家起顺时针第一家（和牌者唯一）。
 *   · 和牌必须不含缺门牌；夹江默认不设起胡门槛（规则模块可开启 4 番门槛）。
 *   · 番型（本引擎的番值表，均为相加；见 winFan/computeFan）：
 *       4 面子 + 雀头：普通型 → 平胡 1；全刻子/杠 → 碰碰胡 2（替代平胡）；
 *                       melds.length===4（金钩钓，4 副露单吊）再 +2。
 *                       （四川无吃，4 副露必为刻子/杠，所以金钩钓手必为碰碰胡：2+2=4）
 *       七对 2；七对里含四张同牌（按实际牌张数 =4）→ 龙七对 4（替代七对）。
 *       清一色 +4；根 +1/组（手里或副露中实际凑齐 4 张同牌，含杠）；自摸 +1；
 *       杠上花 +1（杠后补牌自摸）；夹江幺鸡只作听用/万能替代，不另设鸡番（不再每张 +1 番）。
 *       v4.0/v4.1（按录屏「游戏帮助→幺鸡麻将」规则；默认不换三张、不设起胡门槛，v6.0 起换三张/门清/海底可选用）：番型互斥（平胡1/碰碰胡2/清一色4/七对4/
 *       金钩钓4/龙七对8/清碰8/清金钩钓16/清七对16/清龙七对32）× 胡牌操作（点炮1/自摸2/杠开2/
 *       杠炮2/海底捞月2/天胡16/地胡16）× 另加番（无鸡2/根2每根/三幺鸡8/四幺鸡32）；
 *       幺鸡可「飞碰/飞杠」；天胡=庄家起手第一张自摸，地胡=闲家起手第一张自摸；
 *       不设起胡门槛、封顶 7 番（128 倍）；fan 字段仍为 log2(倍数)。
 *       fan = min(rawFan, 封顶)；rawFan < minFan 不能和；points = 2^fan。
 *       封顶：血战/血流 6 番，夹江 7 番；起胡：血战/血流 1 番，夹江默认不设起胡门槛。
 *       v6.0：规则模块开关经 setRuleOptions 接入（见下方 RULE_DEFAULTS），每局开始时由 UI 同步。
 *   · 和牌结算：点炮 = 放炮者付 points；自摸 = 仍在局/未和牌的玩家各付 points
 *     （血战/夹江只算未和牌者；血流其余三家都付）。deltas 与 scores 自洽。
 *   · 终局 settle（3 家和牌 或 牌墙摸完）：
 *       - 被查对象：血战/夹江 = 未和牌（won=false）；血流 = 从未和过牌（winCount===0）。
 *       - 查花猪：被查对象中手里仍有缺门牌的（夹江排除幺鸡）→ 每个花猪赔每个非花猪 8 分
 *         （非花猪 = 没有被判花猪的所有玩家，含已和牌者）。
 *       - 查大叫：被查对象中「非花猪」的玩家，听牌（有活的和牌张且番数 ≥ minFan、无缺门）
 *         者收钱；未听牌者赔听牌者「其最大可和番数」对应的分（血战/血流按 3 番封顶=8；
 *         夹江按 4 番封顶=16）。已和牌 / 花猪不参与查大叫。
 *       - 血流里已经和过牌的玩家不参与查花猪/查大叫（不会成为被查对象）。
 *       - settle 的 deltas 只含 settle 这次收付；scores 是最终累计分。
 *   · 夹江幺鸡：kind 9 为万能牌，可当任意 0..26 的牌用于和牌/听牌/番型。
 *       - 不能打出幺鸡；只有手里全是幺鸡时才允许打出（避免死锁）。
 *       - 不参与缺门（视为万能）；真碰/真杠优先，真牌不够可用幺鸡补足（飞碰/飞杠）。
 *       - 清一色：非幺鸡的牌全在同一花色（幺鸡可当该花色）；碰碰胡等按万能代入判定。
 *       - 根按【实际牌张】数：4 张实际同牌（含 4 张幺鸡）算根；幺鸡不另加鸡番（v2.9.1 起取消每张 +1 番）。
 *       - 幺鸡向听用近似：shanten ≈ 不含幺鸡的自然牌向听 − 幺鸡张数（夹江向听近似，
 *         实测与精确万能向听差 0~1；和牌 / 听牌 / 番数全部用精确判定，见 analyzeState）。
 *         analyzeState 的 waits 只列「真正能胡（番数≥minFan）」的活张；结构听牌但番
 *         不够时 waits=[]、tenpai=false、shanten 记 1。
 *       - 七对/龙七对：万能牌可补对子；龙七对按实际手牌中有 4 张同牌判定。
 *
 * 手动座位（manualSeats，同 engine.js 的协议）：
 *   · 轮到手动座位做 定缺 / 打牌 / 响应弃牌 决策时，next() 返回 type='decision'
 *     事件（state 不变）；act(action) 提交后，下一次 next() 应用并产出正常事件。
 *   · 响应优先级（人类优先，对演示够用；与推倒胡手动约定一致）：
 *       1) 人类能点炮 → 先问能点炮的人类（每人一次 decision，选项含 win/碰杠/pass）；
 *          人类选胡则胡；人类选碰/杠则副露；都过后才轮到 AI 按「和 > 杠 > 碰」。
 *       2) 没有人类能点炮时：AI 能点炮 → 直接 AI 和（不询问）。
 *       3) 无人和牌 → 人类若能碰/杠（合法即可）→ 先问人类；都过后 AI 按「杠 > 碰、
 *          同类型按打牌者下家起顺时针第一家」处理。
 *       4) 人类选「过」= 本张弃牌不再有任何动作（一次 decision 决定所有选项）。
 *   · recommendAction 是该玩家自己视角的 AI 建议：能胡必和；否则能杠就杠、能碰就碰、
 *     否则过（与四川 AI 的「和 > 杠 > 碰 > 过」一致）。AI 与人类优先规则不同时
 *     不追求与全自动逐局等价（人类优先覆盖，见 report）。
 *   · 自摸和牌：AI 与手动座位都自动和（decision 协议没有「是否自摸」这一项）。
 *
 * state（纯数据，可 JSON 序列化；无函数/循环引用）：
 *   { variant, round, roundWind, handNo, dealer, turn, phase, wallCount,
 *     players: [{ wind, name, hand:[kind], melds:[{type:'peng'|'gang', tiles, from}],
 *                 discards:[kind], score, dingque:0|1|2|null, won:boolean, winCount }],
 *     lastDiscard: {player, tile}|null, winners:[seat...], lastWin: null|winEvent }
 *   phase: 'dingque' | 'draw' | 'discard' | 'resolve' | 'ended'
 *   turn 语义：
 *     dingque = 当前定缺的玩家（0..3 依次）；deal.turn = 0
 *     draw    = 摸牌者；discard = 刚摸完牌/要打牌的玩家
 *     resolve = 打牌者下家起第一个未和牌的玩家（血流 = 下家；多为待响应提示用）
 *     win     = 赢家；之后下一事件（draw 或 settle）的 turn 才是下一位行动者
 *     ended（settle 后）= 按轮转本应行动的下一位未和牌者（仅供参考）
 *
 * 事件（字段名固定；详见各 emit 函数）：
 *   deal    { type, variant, round, roundWind, handNo, dealer, turn, wallCount, hands, scores }
 *   dingque { type, player, suit }
 *   draw    { type, player, tile, replacement, wallCount }
 *   discard { type, player, tile, wallCount }
 *   claim   { type, player, claim:'peng'|'gang', tile, from, tiles, gangBonus? }
 *           gangBonus 仅明杠有：{ from, to, points:2 }（放杠者已即时扣 2 分给杠者）
 *   win     { type, player, from:null|seat, tile, selfDraw, hand, patterns, fan, rawFan,
 *             points, deltas, scores, winnerLeft, winCount, hands, melds }
 *           （hands/melds 是本引擎额外附带的暗手/副露快照，方便亮牌）
 *   settle  { type, winners, deltas, scores, items:[{kind:'huazhu'|'dajiao', from, to,
 *             points, reason}], tenpai:[bool×4] }
 *   decision{ type:'decision', kind:'dingque'|'discard'|'claim', player, ...,
 *             options:{...}, recommendAction:{...} }
 */
(function (root, factory) {
  'use strict';
  var api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.MJSichuan = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  // engine.js 只用来取 KIND_NAMES / countsOf 等纯工具；四川的规则算法本文件自实现。
  var E = (typeof window !== 'undefined' && window.MJEngine)
    ? window.MJEngine
    : (typeof require === 'function' ? require('./engine.js') : root.MJEngine);
  if (!E) throw new Error('MJSichuan 需要先加载 engine.js（window.MJEngine）');

  var NUM_KINDS = 34;
  var PLAY_KINDS = 27; // 0..26：万/条/筒
  var WILD_KIND = 9;   // 一条（夹江幺鸡）
  var SEAT_NAMES = ['东家', '南家', '西家', '北家'];
  var SUIT_NAMES = ['万', '条', '筒'];

  /**
   * 玩法描述表。UI 可用来显示规则 / 封顶 / 起胡等。
   *   maxFan / minFan : 封顶番数 / 起胡番数
   *   dajiaoCapFan    : 查大叫时「最大可和番数」的封顶（血战/血流 3 → 8 分，夹江 4 → 16 分）
   *   exitOnWin       : 和牌后是否退出（血战/夹江 true；血流 false）
   *   maxWinners      : 最多和牌人数（血战/夹江 3；血流 4；血流可多次和牌，winners 为不重复座位）
   *   wildKind        : 万能牌 kind（夹江 9；其余 null）
   *   huazhuPoints    : 查花猪每个花猪赔每个非花猪的分数
   */
  var VARIANTS = {
    xuezhan: {
      id: 'xuezhan', name: '血战到底',
      desc: '和牌者退出，继续打到 3 家和牌或牌墙摸完；6 番封顶，1 番起胡；查花猪 8 分、查大叫 3 番封顶。',
      maxFan: 6, minFan: 1, dajiaoCapFan: 3, exitOnWin: true, maxWinners: 3,
      wildKind: null, huazhuPoints: 8
    },
    xueliu: {
      id: 'xueliu', name: '血流成河',
      desc: '和牌后不退出、可以多次和牌，打到牌墙摸完结算；6 番封顶，1 番起胡；查花猪 8 分、查大叫 3 番封顶。',
      maxFan: 6, minFan: 1, dajiaoCapFan: 3, exitOnWin: false, maxWinners: 4,
      wildKind: null, huazhuPoints: 8
    },
    jiajiang: {
      id: 'jiajiang', name: '夹江 · 幺鸡麻将',
      desc: '夹江幺鸡：108 张血战；幺鸡=赖子（不能打出、不计缺门，可飞碰/飞杠）；番型互斥（平胡1/碰碰胡2/清一色4/七对4/金钩钓4/龙七对8/清碰8/清金钩钓16/清七对16/清龙七对32）× 胡牌操作（自摸2/杠开2/杠炮2/海底2/天胡16/地胡16/点炮1）× 另加番（无鸡2/根2每根/三幺鸡8/四幺鸡32）；不设起胡门槛、7 番(128 倍)封顶；查花猪 8 分、查大叫 4 番封顶（16 分）；含暗杠/补杠/抢杠胡/一炮多响/飞杠换回/3-4 鸡喜钱/自由桌分数上限/大小相公。',
      maxFan: 7, minFan: 0, dajiaoCapFan: 4, exitOnWin: true, maxWinners: 3,
      wildKind: WILD_KIND, huazhuPoints: 8
    }
  };
  Object.freeze(VARIANTS.xuezhan);
  Object.freeze(VARIANTS.xueliu);
  Object.freeze(VARIANTS.jiajiang);
  Object.freeze(VARIANTS);

  /* =========================================================================
   * 规则开关（v6.0）：把规则书里的「规则模块」接到真实判定。
   * 默认全部沿用现有规则；setRuleOptions 由 UI 在每局开始时调用（下一局生效）。
   *   qiangGang / anGang / multiWin / swapWild / chickenGift / freeCap /
   *   xianggong / settleCheck / cap / noMinFan / flyClaim / haidi
   * 新增可选：menqing（门清）、huanSanZhang（换三张）
   * ========================================================================= */
  var RULE_DEFAULTS = {
    qiangGang: true, anGang: true, multiWin: true, swapWild: true,
    chickenGift: true, freeCap: true, xianggong: true, settleCheck: true,
    cap: true, noMinFan: true, flyClaim: true, haidi: true,
    menqing: false, huanSanZhang: false
  };
  var activeRules = {};
  function setRuleOptions(o) {
    activeRules = {};
    for (var rk in RULE_DEFAULTS) activeRules[rk] = RULE_DEFAULTS[rk];
    if (o) for (var k2 in o) if (k2 in RULE_DEFAULTS) activeRules[k2] = !!o[k2];
    return getRuleOptions();
  }
  function getRuleOptions() {
    var out = {};
    for (var rk in RULE_DEFAULTS) out[rk] = !!activeRules[rk];
    return out;
  }
  function ruleOn(k) { return activeRules[k] !== undefined ? !!activeRules[k] : !!RULE_DEFAULTS[k]; }
  setRuleOptions({});
  function maxFanFor(v) { return ruleOn('cap') ? v.maxFan : 12; }
  function minFanFor(v) {
    if (v.id === 'jiajiang' && !ruleOn('noMinFan')) return 4;
    return v.minFan;
  }

  /* =========================================================================
   * 0. 基础工具（与 engine.js 独立的小工具；保证本文件可单独 require）
   * ========================================================================= */

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function seedToUint(seed) {
    if (typeof seed === 'number' && isFinite(seed)) return Math.floor(seed) >>> 0;
    var s = String(seed);
    var h = 2166136261 >>> 0;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function shuffleInPlace(arr, rng) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = (rng() * (i + 1)) | 0;
      if (j > i) j = i;
      var tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function insertSorted(hand, tile) {
    var lo = 0;
    var hi = hand.length;
    while (lo < hi) {
      var mid = (lo + hi) >> 1;
      if (hand[mid] <= tile) lo = mid + 1;
      else hi = mid;
    }
    hand.splice(lo, 0, tile);
  }

  function removeOneFromHand(hand, tile) {
    var lo = 0;
    var hi = hand.length;
    while (lo < hi) {
      var mid = (lo + hi) >> 1;
      if (hand[mid] < tile) lo = mid + 1;
      else hi = mid;
    }
    if (hand[lo] !== tile) return false;
    hand.splice(lo, 1);
    return true;
  }

  function countsOf(tiles) {
    return E.countsOf(tiles);
  }

  function sum27(c) {
    var s = 0;
    for (var k = 0; k < PLAY_KINDS; k++) s += c[k] || 0;
    return s;
  }

  /** 这张牌在「缺门」意义上是否属于该玩家的缺门（夹江的幺鸡永远不算缺门）。 */
  function isMissingTileKind(kind, dingque, variantId) {
    if (dingque === null || dingque === undefined) return false;
    if (kind >= PLAY_KINDS) return false;
    if (variantId === 'jiajiang' && kind === WILD_KIND) return false;
    return ((kind / 9) | 0) === dingque;
  }

  /** 手里缺门牌的张数（夹江排除幺鸡）。 */
  function countMissingTiles(hand, dingque, variantId) {
    if (dingque === null || dingque === undefined) return 0;
    var n = 0;
    for (var i = 0; i < hand.length; i++) {
      if (isMissingTileKind(hand[i], dingque, variantId)) n++;
    }
    return n;
  }

  /** 三门花色各有几张（定缺用；夹江把幺鸡排除在条之外）。 */
  function suitCounts(hand, variantId) {
    var c = [0, 0, 0];
    for (var i = 0; i < hand.length; i++) {
      var t = hand[i];
      if (t >= PLAY_KINDS) continue;
      if (variantId === 'jiajiang' && t === WILD_KIND) continue;
      c[(t / 9) | 0]++;
    }
    return c;
  }

  /** 观察者视角的剩余张数：4 - 自己手牌 - 所有弃牌 - 所有副露（不含对手暗手）。 */
  function remainingForState(state, p) {
    var rem = new Array(NUM_KINDS);
    var k;
    for (k = 0; k < NUM_KINDS; k++) rem[k] = 4;
    var i, j, m, q, pl;
    var own = state.players[p].hand;
    for (i = 0; i < own.length; i++) rem[own[i]]--;
    for (q = 0; q < 4; q++) {
      pl = state.players[q];
      for (i = 0; i < pl.discards.length; i++) rem[pl.discards[i]]--;
      for (m = 0; m < pl.melds.length; m++) {
        var ts = pl.melds[m].tiles;
        for (j = 0; j < ts.length; j++) rem[ts[j]]--;
      }
    }
    for (k = 0; k < NUM_KINDS; k++) if (rem[k] < 0) rem[k] = 0;
    return rem;
  }

  /* =========================================================================
   * 1. 不含幺鸡的向听 / 和牌判定（27 种牌；无字牌、无十三幺）
   *    与 engine.js 相同的花色 DP 思路：枚举雀头 + 万/条/筒三组分别分解（面子/搭子），
   *    再做一次小背包合并。suitBest27 按花色计数缓存。
   * ========================================================================= */

  var SUIT27_CACHE_LIMIT = 150000;
  var suitCache27 = new Map();

  function suitKey27(c, off) {
    var key = 0;
    for (var i = 8; i >= 0; i--) key = key * 16 + c[off + i];
    return key;
  }

  function mergeBest27(best, sub, dm, dt) {
    for (var m = 0; m + dm <= 4; m++) {
      var t0 = sub[m];
      if (t0 < 0) continue;
      var t = t0 + dt;
      if (t > 4) t = 4;
      var nm = m + dm;
      if (t > best[nm]) best[nm] = t;
    }
  }

  /** 单花色 9 个计数完全分解；返回 bestT[m]=恰好 m 个面子时最多搭子数。 */
  function suitBest27(c, off) {
    if (suitCache27.size > SUIT27_CACHE_LIMIT) suitCache27.clear();
    var key = suitKey27(c, off);
    var hit = suitCache27.get(key);
    if (hit !== undefined) return hit;
    var i = 0;
    while (i < 9 && c[off + i] === 0) i++;
    if (i === 9) {
      var empty = [0, -1, -1, -1, -1];
      suitCache27.set(0, empty);
      return empty;
    }
    var best = [-1, -1, -1, -1, -1];
    var x = c[off + i];
    var sub;

    c[off + i] = x - 1;
    sub = suitBest27(c, off);
    mergeBest27(best, sub, 0, 0);
    c[off + i] = x;

    if (x >= 3) {
      c[off + i] = x - 3;
      sub = suitBest27(c, off);
      mergeBest27(best, sub, 1, 0);
      c[off + i] = x;
    }
    if (i <= 6 && c[off + i + 1] > 0 && c[off + i + 2] > 0) {
      c[off + i]--; c[off + i + 1]--; c[off + i + 2]--;
      sub = suitBest27(c, off);
      mergeBest27(best, sub, 1, 0);
      c[off + i]++; c[off + i + 1]++; c[off + i + 2]++;
    }
    if (x >= 2) {
      c[off + i] = x - 2;
      sub = suitBest27(c, off);
      mergeBest27(best, sub, 0, 1);
      c[off + i] = x;
    }
    if (i <= 7 && c[off + i + 1] > 0) {
      c[off + i]--; c[off + i + 1]--;
      sub = suitBest27(c, off);
      mergeBest27(best, sub, 0, 1);
      c[off + i]++; c[off + i + 1]++;
    }
    if (i <= 6 && c[off + i + 2] > 0) {
      c[off + i]--; c[off + i + 2]--;
      sub = suitBest27(c, off);
      mergeBest27(best, sub, 0, 1);
      c[off + i]++; c[off + i + 2]++;
    }
    suitCache27.set(key, best);
    return best;
  }

  /** 三组花色（万/条/筒）背包合并，返回 max(2*暗面子 + 搭子)（搭子按 cap - 面子 截断）。 */
  function combineScore27(c, cap) {
    var dp = [0, -1, -1, -1, -1];
    for (var g = 0; g < 3; g++) {
      var gb = suitBest27(c, g * 9);
      var ndp = [-1, -1, -1, -1, -1];
      for (var used = 0; used <= cap; used++) {
        var cur = dp[used];
        if (cur < 0) continue;
        for (var m = 0; used + m <= cap; m++) {
          var t0 = gb[m];
          if (t0 < 0) continue;
          var t = cur + t0;
          if (t > 4) t = 4;
          var idx = used + m;
          if (t > ndp[idx]) ndp[idx] = t;
        }
      }
      dp = ndp;
    }
    var best = 0;
    for (var u = 0; u <= cap; u++) {
      var tt = dp[u];
      if (tt < 0) continue;
      var room = cap - u;
      if (tt > room) tt = room;
      var v = 2 * u + tt;
      if (v > best) best = v;
    }
    return best;
  }

  /** 普通型向听（27 种牌，c 会被临时改写后还原）。不含七对。 */
  function standardShanten27(c, meldCount) {
    var cap = 4 - meldCount;
    if (cap < 0) return 8;
    var best = combineScore27(c, cap);
    for (var k = 0; k < PLAY_KINDS; k++) {
      if (c[k] < 2) continue;
      c[k] -= 2;
      var v = combineScore27(c, cap) + 1;
      c[k] += 2;
      if (v > best) best = v;
    }
    return 8 - 2 * meldCount - best;
  }

  /** 七对向听（4 张同牌算 2 对）：13 张时 = 6 - Σ floor(count/2)。 */
  function sevenPairsShanten27(c) {
    var pairs = 0;
    for (var k = 0; k < PLAY_KINDS; k++) pairs += (c[k] || 0) >> 1;
    return 6 - pairs;
  }

  /** 原始向听（13 张 = 标准向听；14 张 = 最佳打出后的最小向听；和牌 = -1）。 */
  function rawShanten27(c, meldCount) {
    var s = standardShanten27(c, meldCount);
    if (meldCount === 0) {
      var s7 = sevenPairsShanten27(c);
      if (s7 < s) s = s7;
    }
    return s;
  }

  function isSevenPairsWin27(c) {
    var total = 0;
    var pairs = 0;
    for (var k = 0; k < PLAY_KINDS; k++) {
      total += c[k];
      if (c[k] & 1) return false;
      pairs += c[k] >> 1;
    }
    return total === 14 && pairs >= 7;
  }

  function isStandardWin27(c, meldCount) {
    var total = 0;
    for (var k = 0; k < PLAY_KINDS; k++) total += c[k];
    if (total !== 14 - 3 * meldCount) return false;
    return standardShanten27(c, meldCount) === -1;
  }

  /** 无幺鸡玩法的和牌（普通型 / 七对；c 含 0..26，无 9 特殊含义）。 */
  function isWin27(c, meldCount) {
    var total = 0;
    for (var k = 0; k < PLAY_KINDS; k++) total += c[k];
    if (total !== 14 - 3 * meldCount) return false;
    if (isStandardWin27(c, meldCount)) return true;
    if (meldCount === 0 && isSevenPairsWin27(c)) return true;
    return false;
  }

  /** 碰碰胡形态（无幺鸡）：没有吃副露，暗手能拆成全刻子 + 对子。c 会被临时改写后还原。 */
  function isAllTripletsShape27(c, melds) {
    var mc = melds.length;
    for (var m = 0; m < melds.length; m++) if (melds[m].type === 'chi') return false;
    for (var p = 0; p < PLAY_KINDS; p++) {
      if (c[p] < 2) continue;
      c[p] -= 2;
      var ok = true;
      for (var k = 0; k < PLAY_KINDS; k++) {
        if (c[k] % 3 !== 0) { ok = false; break; }
      }
      c[p] += 2;
      if (ok) return true;
    }
    return false;
  }

  /* =========================================================================
   * 2. 夹江幺鸡：万能牌（wild）判定
   *    nat 计数里 kind 9 必须为 0；w = 幺鸡张数（手牌里的）。
   * ========================================================================= */

  /** 用 0..w 张幺鸡 + 自然牌组成 slots 个面子（刻子/顺子）。c 会被临时改写后还原。 */
  function canMeldsWithWilds(c, w, slots) {
    if (slots === 0) {
      if (w !== 0) return false;
      for (var q = 0; q < PLAY_KINDS; q++) if (c[q] !== 0) return false;
      return true;
    }
    var k = 0;
    while (k < PLAY_KINDS && c[k] === 0) k++;
    if (k >= PLAY_KINDS) return w === slots * 3;
    var maxN = Math.min(3, c[k]);
    for (var nt = maxN; nt >= 1; nt--) {
      var wu = 3 - nt;
      if (w < wu) continue;
      c[k] -= nt;
      if (canMeldsWithWilds(c, w - wu, slots - 1)) { c[k] += nt; return true; }
      c[k] += nt;
    }
    if (k % 9 <= 6) {
      c[k]--;
      for (var n1 = 0; n1 <= 1; n1++) {
        if (n1 && c[k + 1] <= 0) continue;
        for (var n2 = 0; n2 <= 1; n2++) {
          if (n2 && c[k + 2] <= 0) continue;
          var wu2 = (1 - n1) + (1 - n2);
          if (w < wu2) continue;
          if (n1) c[k + 1]--;
          if (n2) c[k + 2]--;
          var ok = canMeldsWithWilds(c, w - wu2, slots - 1);
          if (n1) c[k + 1]++;
          if (n2) c[k + 2]++;
          if (ok) { c[k]++; return true; }
        }
      }
      c[k]++;
    }
    return false;
  }

  /** 普通型万能和牌：4 面子 + 雀头（slots = 4 - melds.length）。 */
  function canStandardWithWilds(c, w, slots) {
    var k, ok;
    for (k = 0; k < PLAY_KINDS; k++) {
      if (c[k] >= 2) {
        c[k] -= 2;
        ok = canMeldsWithWilds(c, w, slots);
        c[k] += 2;
        if (ok) return true;
      }
    }
    if (w >= 1) {
      for (k = 0; k < PLAY_KINDS; k++) {
        if (c[k] >= 1) {
          c[k]--;
          ok = canMeldsWithWilds(c, w - 1, slots);
          c[k]++;
          if (ok) return true;
        }
      }
    }
    if (w >= 2) return canMeldsWithWilds(c, w - 2, slots);
    return false;
  }

  /** 全刻子（碰碰胡）万能判定：slots 个刻子 + 对子。 */
  function canTripletsWithWilds(c, w, slots) {
    if (slots === 0) {
      if (w !== 0) return false;
      for (var q = 0; q < PLAY_KINDS; q++) if (c[q] !== 0) return false;
      return true;
    }
    var k = 0;
    while (k < PLAY_KINDS && c[k] === 0) k++;
    if (k >= PLAY_KINDS) return w === slots * 3;
    var maxN = Math.min(3, c[k]);
    for (var nt = maxN; nt >= 1; nt--) {
      var wu = 3 - nt;
      if (w < wu) continue;
      c[k] -= nt;
      if (canTripletsWithWilds(c, w - wu, slots - 1)) { c[k] += nt; return true; }
      c[k] += nt;
    }
    return false;
  }

  function canAllTripletsWithWilds(c, w, slots) {
    var k, ok;
    for (k = 0; k < PLAY_KINDS; k++) {
      if (c[k] >= 2) {
        c[k] -= 2;
        ok = canTripletsWithWilds(c, w, slots);
        c[k] += 2;
        if (ok) return true;
      }
    }
    if (w >= 1) {
      for (k = 0; k < PLAY_KINDS; k++) {
        if (c[k] >= 1) {
          c[k]--;
          ok = canTripletsWithWilds(c, w - 1, slots);
          c[k]++;
          if (ok) return true;
        }
      }
    }
    if (w >= 2) return canTripletsWithWilds(c, w - 2, slots);
    return false;
  }

  /**
   * 七对 + 万能：自然牌里的单张各需 1 张幺鸡补对；剩余幺鸡必须成双。
   * 总张数应为 14（调用方保证）。
   */
  function canSevenPairsWithWilds(nat, w) {
    var singles = 0;
    for (var k = 0; k < PLAY_KINDS; k++) if (nat[k] & 1) singles++;
    return w >= singles && ((w - singles) % 2 === 0);
  }

  /* =========================================================================
   * 3. 番型 / 计分
   * ========================================================================= */

  /** 根：实际牌张里凑齐 4 张同牌的组数（含杠、含 4 张幺鸡）。 */
  function countRootsPhysical(counts, melds) {
    var total = new Array(PLAY_KINDS);
    var k, i, m;
    for (k = 0; k < PLAY_KINDS; k++) total[k] = counts[k] || 0;
    for (m = 0; m < melds.length; m++) {
      var ts = melds[m].tiles;
      for (i = 0; i < ts.length; i++) if (ts[i] < PLAY_KINDS) total[ts[i]]++;
    }
    var roots = 0;
    for (k = 0; k < PLAY_KINDS; k++) if (total[k] === 4) roots++;
    return roots;
  }

  /** 实际幺鸡张数（手牌 + 副露），夹江用。 */
  function countWildTiles(counts, melds) {
    var n = counts[WILD_KIND] || 0;
    for (var m = 0; m < melds.length; m++) {
      var ts = melds[m].tiles;
      for (var i = 0; i < ts.length; i++) if (ts[i] === WILD_KIND) n++;
    }
    return n;
  }

  /** 清一色：非幺鸡的牌全在同一花色（幺鸡可当该花色）；全是幺鸡也算。 */
  function isAllOneSuit(counts, melds, variantId) {
    var suit = -1;
    var multi = false;
    var k, i, m;
    function consider(t) {
      if (t >= PLAY_KINDS) return;
      if (variantId === 'jiajiang' && t === WILD_KIND) return;
      var s = (t / 9) | 0;
      if (suit < 0) suit = s;
      else if (suit !== s) multi = true;
    }
    for (k = 0; k < PLAY_KINDS; k++) if (counts[k] > 0) consider(k);
    for (m = 0; m < melds.length; m++) {
      var ts = melds[m].tiles;
      for (i = 0; i < ts.length; i++) consider(ts[i]);
    }
    return !multi;
  }

  /**
   * 计算一手【完整和牌暗手】的番型。
   * counts：暗手计数（34 长，物理牌张；自摸含摸入牌 / 点炮时含和牌张；夹江含幺鸡）。
   * melds：副露；opts：{ selfDraw, gangFlower, dingque, ignoreMinFan }。
   * 返回 { patterns:[{name,fan}], rawFan, fan, points }；不是和牌 / 含缺门 / 番不足 → null。
   * ignoreMinFan=true 时即使 rawFan<minFan 也返回（供 fanPotential / 听牌分析用）。
   */
  function computeFan(counts, melds, variantId, opts) {
    opts = opts || {};
    var v = VARIANTS[variantId];
    if (!v) return null;
    var mc = melds.length;
    if (mc > 4) return null;
    var total = sum27(counts);
    if (total !== 14 - 3 * mc) return null;
    var k, m, i;
    // v6.0 门清：有副露即不能和
    if (ruleOn('menqing') && mc > 0) return null;

    // 缺门检查：手牌 + 副露都不能含缺门牌（夹江幺鸡豁免）
    var dingque = opts.dingque === undefined ? null : opts.dingque;
    if (dingque !== null) {
      for (k = 0; k < PLAY_KINDS; k++) {
        if (counts[k] > 0 && isMissingTileKind(k, dingque, variantId)) return null;
      }
      for (m = 0; m < melds.length; m++) {
        var mts = melds[m].tiles;
        for (i = 0; i < mts.length; i++) {
          if (isMissingTileKind(mts[i], dingque, variantId)) return null;
        }
      }
    }

    var w = 0;
    var nat = counts;
    if (variantId === 'jiajiang') {
      w = counts[WILD_KIND] || 0;
      nat = counts.slice();
      nat[WILD_KIND] = 0;
    }

    var standardOk = false;
    var allTripOk = false;
    var sevenOk = false;
    if (variantId === 'jiajiang') {
      standardOk = canStandardWithWilds(nat, w, 4 - mc);
      allTripOk = standardOk && canAllTripletsWithWilds(nat, w, 4 - mc);
      sevenOk = mc === 0 && canSevenPairsWithWilds(nat, w);
    } else {
      standardOk = isStandardWin27(counts, mc);
      allTripOk = standardOk && isAllTripletsShape27(counts.slice(), melds);
      sevenOk = mc === 0 && isSevenPairsWin27(counts);
    }
    if (!standardOk && !sevenOk) return null;

    // ===== v4.0：JJ 幺鸡麻将（视频规则表）——番型互斥；胡牌操作 / 另加番按倍数相乘 =====
    // fan 字段 = log2(倍数)（1 番 = ×2）；每项也带 mult 倍数字段；总分 = 番型 × 操作 × 另加番 × 底分
    if (variantId === 'jiajiang') {
      var shapeName = '';
      var shapeFan = -1; // log2(mult)
      if (standardOk) {
        if (mc === 4) { shapeName = '金钩钓'; shapeFan = 2; }       // ×4
        else if (allTripOk) { shapeName = '碰碰胡'; shapeFan = 1; }  // ×2
        else { shapeName = '平胡'; shapeFan = 0; }                   // ×1
      }
      if (sevenOk) {
        var hasQuad = false;
        for (k = 0; k < PLAY_KINDS; k++) if (counts[k] === 4) { hasQuad = true; break; }
        var f7 = hasQuad ? 3 : 2; // 龙七对 ×8；七对 ×4
        if (f7 > shapeFan) { shapeFan = f7; shapeName = hasQuad ? '龙七对' : '七对'; }
      }
      if (shapeFan < 0) return null;
      if (isAllOneSuit(counts, melds, variantId)) {
        // 清一色 ×4：与基础番型组合成互斥的「清X」番型
        var qMap = { '平胡': '清一色', '碰碰胡': '清碰', '金钩钓': '清金钩钓', '七对': '清七对', '龙七对': '清龙七对' };
        shapeName = qMap[shapeName] || shapeName;
        shapeFan += 2;
      }
      var pj = [{ name: shapeName, fan: shapeFan, mult: Math.pow(2, shapeFan) }];
      // 根：每有一根（4 张实际同牌；4 张实际幺鸡也算）→ 胡牌倍数 +1 番（×2）
      var rootsJ = countRootsPhysical(counts, melds);
      for (i = 0; i < rootsJ; i++) pj.push({ name: '根', fan: 1, mult: 2 });
      // 另加番：无鸡 ×2；三幺鸡 ×8；四幺鸡 ×32
      var wcJ = countWildTiles(counts, melds);
      if (wcJ === 0) pj.push({ name: '无鸡', fan: 1, mult: 2 });
      if (wcJ >= 4) pj.push({ name: '四幺鸡', fan: 5, mult: 32 });
      else if (wcJ === 3) pj.push({ name: '三幺鸡', fan: 3, mult: 8 });
      // 胡牌操作（互斥，取一种）：天胡/地胡 16；杠开 / 杠炮 / 海底捞月 / 自摸 2；点炮 1
      var opName = '', opFan = 0;
      if (opts.selfDraw) {
        if (opts.tianHu) { opName = '天胡'; opFan = 4; }
        else if (opts.diHu) { opName = '地胡'; opFan = 4; }
        else if (opts.gangFlower) { opName = '杠开'; opFan = 1; }
        else if (opts.seaFloor && ruleOn('haidi')) { opName = '海底捞月'; opFan = 1; }
        else { opName = '自摸'; opFan = 1; }
      } else {
        if (opts.qiangGang) { opName = '抢杠胡'; opFan = 1; }
        else if (opts.gangPao) { opName = '杠炮'; opFan = 1; }
        else { opName = '点炮'; opFan = 0; }
      }
      pj.push({ name: opName, fan: opFan, mult: Math.pow(2, opFan), op: true });
      var rawFanJ = 0;
      for (i = 0; i < pj.length; i++) rawFanJ += pj[i].fan;
      if (rawFanJ < minFanFor(v) && !opts.ignoreMinFan) return null;
      var maxFanJ = maxFanFor(v);
      var fanJ = rawFanJ > maxFanJ ? maxFanJ : rawFanJ;
      var multJ = Math.pow(2, fanJ);
      return {
        patterns: pj, rawFan: rawFanJ, fan: fanJ,
        rawMult: Math.pow(2, rawFanJ), mult: multJ, points: multJ,
        shape: shapeName, operation: opName
      };
    }

    // ===== 血战到底 / 血流成河：保持原「相加番」规则 =====
    var shapePatterns = null;
    var shapeFan = -1;
    if (standardOk) {
      var sp = [];
      if (allTripOk) sp.push({ name: '碰碰胡', fan: 2 });
      else sp.push({ name: '平胡', fan: 1 });
      if (mc === 4) sp.push({ name: '金钩钓', fan: 2 });
      var sf = 0;
      for (i = 0; i < sp.length; i++) sf += sp[i].fan;
      shapePatterns = sp;
      shapeFan = sf;
    }
    if (sevenOk) {
      var hasQuad2 = false;
      for (k = 0; k < PLAY_KINDS; k++) if (counts[k] === 4) { hasQuad2 = true; break; }
      var sp7 = [{ name: hasQuad2 ? '龙七对' : '七对', fan: hasQuad2 ? 4 : 2 }];
      if (sp7[0].fan > shapeFan) {
        shapePatterns = sp7;
        shapeFan = sp7[0].fan;
      }
    }
    var patterns = shapePatterns;
    if (isAllOneSuit(counts, melds, variantId)) patterns.push({ name: '清一色', fan: 4 });
    var roots = countRootsPhysical(counts, melds);
    if (roots > 0) patterns.push({ name: '根', fan: roots });
    if (opts.selfDraw) patterns.push({ name: '自摸', fan: 1 });
    if (opts.selfDraw && opts.gangFlower) patterns.push({ name: '杠上花', fan: 1 });

    var rawFan = 0;
    for (i = 0; i < patterns.length; i++) rawFan += patterns[i].fan;
    if (rawFan < minFanFor(v) && !opts.ignoreMinFan) return null;
    var maxFanX = maxFanFor(v);
    var fan = rawFan > maxFanX ? maxFanX : rawFan;
    var points = 1 << fan; // 2^fan（fan ≤ 7）
    return { patterns: patterns, rawFan: rawFan, fan: fan, points: points, rawMult: Math.pow(2, rawFan), mult: points };
  }

  /**
   * 纯函数：给一手完整的和牌暗手算番（不依赖 Game；测试 / UI 预览用）。
   * scoreWin(variant, handTiles, melds?, options?) → { patterns, rawFan, fan, points } | null
   *   handTiles：完整暗手（14 - 3*meldCount 张；点炮时含和牌张；夹江含幺鸡）
   *   melds：[{ type:'peng'|'gang', tiles:[...], from? }]
   *   options：{ selfDraw?:boolean, gangFlower?:boolean, dingque?:0|1|2|null }
   */
  function scoreWin(variant, handTiles, melds, options) {
    var v = VARIANTS[variant];
    if (!v) return null;
    if (!handTiles || handTiles.length === undefined) return null;
    melds = melds || [];
    var c = countsOf(handTiles);
    if (sum27(c) !== handTiles.length) return null;
    var o = options || {};
    return computeFan(c, melds, variant, {
      selfDraw: !!o.selfDraw,
      gangFlower: !!o.gangFlower && !!o.selfDraw,
      dingque: o.dingque === undefined ? null : o.dingque,
      ignoreMinFan: !!o.ignoreMinFan,
      gangPao: !!o.gangPao && !o.selfDraw,
      qiangGang: !!o.qiangGang && !o.selfDraw,
      seaFloor: !!o.seaFloor,
      tianHu: !!o.tianHu && !!o.selfDraw,
      diHu: !!o.diHu && !!o.selfDraw
    });
  }

  /* =========================================================================
   * 4. 向听 / 进张 / 听牌分析
   * ========================================================================= */

  /**
   * 13 - 3*melds.length 张手牌（听牌态）的分析。
   * handCounts：物理计数（含幺鸡）；remaining：长度 34 的「剩余可见张数」。
   * 返回 { shanten, ukeire, ukeireCount, waits, tenpai, fanPotential, canWinNow:false }。
   *
   * · xuezhan / xueliu：shanten 精确（标准型 + 七对）；shanten===0 ⇔ waits 非空。
   * · jiajiang：shanten 为近似（自然牌向听 − 幺鸡数，clamp 0..8）；waits 只列真正能胡
   *   （番数 ≥ minFan、不含缺门）的活张。若结构听牌但没有任何可和牌张（番不够），
   *   shanten 记 1、ukeire=[]、tenpai=false、fanPotential 仍给出最大可和番（≤minFan）。
   * · fanPotential = 所有活和牌张（不论是否够起胡番）里的最大番数；没有则 0。
   */
  function analyze13(handCounts, melds, variantId, dingque, remaining) {
    var v = VARIANTS[variantId];
    var mc = melds.length;
    var counts = handCounts;
    var w = 0;
    var nat = counts;
    if (variantId === 'jiajiang') {
      w = counts[WILD_KIND] || 0;
      nat = counts.slice();
      nat[WILD_KIND] = 0;
    }
    var k;
    // 结构向听（夹江用近似：自然牌向听 − 幺鸡数）
    var sStruct;
    if (variantId === 'jiajiang' && w > 0) {
      sStruct = rawShanten27(nat, mc) - w;
      if (sStruct < 0) sStruct = 0;
    } else {
      sStruct = rawShanten27(counts, mc);
    }

    // 听牌张（真正能胡的活张） + fanPotential（全部活和牌张的最大番）
    var waits = [];
    var ukeireCount = 0;
    var fanPotential = 0;
    for (k = 0; k < PLAY_KINDS; k++) {
      if (remaining[k] <= 0) continue;
      if (isMissingTileKind(k, dingque, variantId)) continue;
      var c14 = counts.slice();
      c14[k]++;
      var info = computeFan(c14, melds, variantId, {
        selfDraw: false, gangFlower: false,
        dingque: dingque, ignoreMinFan: true
      });
      if (!info) continue;
      if (info.fan > fanPotential) fanPotential = info.fan;
      if (info.rawFan >= minFanFor(v)) {
        waits.push(k);
        ukeireCount += remaining[k];
      }
    }
    var tenpai = waits.length > 0;
    var shanten;
    var ukeire;
    if (tenpai) {
      shanten = 0;
      ukeire = waits.slice();
    } else if (sStruct <= 0) {
      // 结构听牌但所有和牌张都不可和（缺门 / 番不够）：按「还差 1 向听」处理
      shanten = 1;
      ukeire = [];
      ukeireCount = 0;
    } else {
      shanten = sStruct;
      ukeire = [];
      var cnt = 0;
      for (k = 0; k < PLAY_KINDS; k++) {
        if (remaining[k] <= 0) continue;
        if (isMissingTileKind(k, dingque, variantId)) continue;
        var after;
        if (variantId === 'jiajiang' && (w + (k === WILD_KIND ? 1 : 0)) > 0) {
          var nat14 = nat.slice();
          if (k !== WILD_KIND) nat14[k]++;
          after = rawShanten27(nat14, mc) - (w + (k === WILD_KIND ? 1 : 0));
        } else {
          var c14b = counts.slice();
          c14b[k]++;
          after = rawShanten27(c14b, mc);
        }
        if (after < sStruct) {
          ukeire.push(k);
          cnt += remaining[k];
        }
      }
      ukeireCount = cnt;
    }
    return {
      shanten: shanten,
      ukeire: ukeire,
      ukeireCount: ukeireCount,
      waits: waits,
      tenpai: tenpai,
      fanPotential: fanPotential,
      canWinNow: false
    };
  }

  /** 同分弃牌的确定性「牌感」tie-break（分越低越该打）：留对子/刻子、留厚花色。 */
  function discardTieValue27(c14, k) {
    var keep = 0;
    var same = c14[k];
    if (same >= 2) keep += 6;
    if (same >= 3) keep += 4;
    var rank = k % 9;
    var n1 = (rank > 0 ? c14[k - 1] : 0) + (rank < 8 ? c14[k + 1] : 0);
    var n2 = (rank > 1 ? c14[k - 2] : 0) + (rank < 7 ? c14[k + 2] : 0);
    keep += n1 * 2 + n2;
    var suitCount = 0;
    var base = k - rank;
    for (var i = 0; i < 9; i++) suitCount += c14[base + i];
    keep += suitCount * 0.5;
    return keep;
  }

  /* =========================================================================
   * AI 难度 / 防守评估（只使用公开可见信息：对手手牌张数、副露、牌河、定缺、牌墙）
   *   novice  新手：纯进攻（riskWeight 0），不考虑放铳
   *   standard 标准：基础防守（出现副露 / 接近听牌时才考虑风险）
   *   expert  高手：更重视安全牌，可为了避险牺牲少量进张
   * 注意：不读取对手暗手内容，只看公开可见的张数 / 副露 / 弃牌 / 定缺。
   * ========================================================================= */
  var AI_LEVELS = {
    novice: { key: 'novice', label: '新手', riskWeight: 0, hint: '纯进攻，不防守' },
    standard: { key: 'standard', label: '标准', riskWeight: 2.2, hint: '基础防守，看副露与牌河' },
    expert: { key: 'expert', label: '高手', riskWeight: 4.5, hint: '更重视安全牌与对手听牌' }
  };
  var aiDifficulty = 'standard';
  function setAIDifficulty(level) {
    if (AI_LEVELS[level]) aiDifficulty = level;
    return aiDifficulty;
  }
  function getAIDifficulty() { return aiDifficulty; }
  function suitOfKind(k) { return k < 9 ? 0 : (k < 18 ? 1 : (k < 27 ? 2 : -1)); }

  /** 对手威胁度 0..1：副露多、手牌少、牌墙快完 → 更可能已听牌。 */
  function opponentThreat(state, o) {
    var pl = state.players[o];
    if (!pl || !pl.hand || pl.hand.length === 0) return 0;
    var v = VARIANTS[state.variant];
    if (v && v.exitOnWin && pl.won) return 0;
    var mc = pl.melds ? pl.melds.length : 0;
    var hn = pl.hand.length;
    var t = 0;
    if (mc >= 1) t += 0.22;
    if (mc >= 2) t += 0.30;
    if (mc >= 3) t += 0.18;
    if (hn <= 7) t += 0.16;
    if (hn <= 4) t += 0.16;
    if (state.wallCount <= 14) t += 0.12;
    if (state.wallCount <= 6) t += 0.12;
    return Math.min(1, t);
  }

  /** 某张牌对某位对手的「危险系数」：只基于公开可见信息。 */
  function tileDanger(state, o, k) {
    var pl = state.players[o];
    if (!pl || !pl.hand || pl.hand.length === 0) return 0;
    var v = VARIANTS[state.variant];
    if (v && v.exitOnWin && pl.won) return 0;
    var suit = suitOfKind(k);
    if (suit < 0) return 0;
    var isWild = state.variant === 'jiajiang' && k === WILD_KIND;
    if (pl.dingque === suit && !isWild) return 0; // 对手缺这门，绝对安全
    var discarded = pl.discards || [];
    if (discarded.indexOf(k) >= 0) return 0.06; // 对手自己打过 → 基本安全
    var rank = k % 9;
    var d = (rank >= 2 && rank <= 6) ? 1.0 : (rank === 1 || rank === 7 ? 0.78 : 0.55);
    // 同一花色对手已经打了很多 → 相对安全
    var sameSuit = 0;
    for (var i = 0; i < discarded.length; i++) if (suitOfKind(discarded[i]) === suit) sameSuit++;
    d *= Math.max(0.55, 1 - sameSuit * 0.06);
    // 对手副露集中在同一花色 → 可能清一色，该花色更危险
    var mc = pl.melds || [];
    if (mc.length >= 1) {
      var bySuit = [0, 0, 0, 0], total = 0;
      mc.forEach(function (m) {
        (m.tiles || []).forEach(function (t) {
          if (state.variant === 'jiajiang' && t === WILD_KIND) return;
          var su = suitOfKind(t); if (su >= 0) { bySuit[su]++; total++; }
        });
      });
      if (total > 0 && bySuit[suit] >= total * 0.7) d *= 1.25;
    }
    return Math.min(1.4, d);
  }

  /** 一张牌的综合放铳风险（对所有未和牌 / 仍在局对手求和）。返回 { risk, detail }。 */
  function discardRisk(state, p, k) {
    var total = 0, detail = [];
    for (var o = 0; o < 4; o++) {
      if (o === p) continue;
      var th = opponentThreat(state, o);
      if (th <= 0) continue;
      var dg = tileDanger(state, o, k);
      if (dg <= 0) continue;
      var r = th * dg;
      total += r;
      if (r >= 0.08) detail.push({ player: o, risk: Math.round(r * 1000) / 1000 });
    }
    detail.sort(function (a, b) { return b.risk - a.risk; });
    return { risk: Math.round(Math.min(2.5, total) * 1000) / 1000, detail: detail };
  }

  /** 取玩家手牌/副露等基础数据；不修改 state。 */
  function playerInfo(state, p) {
    var pl = state.players[p];
    var counts = countsOf(pl.hand);
    var variantId = state.variant;
    var dingque = pl.dingque === undefined ? null : pl.dingque;
    var mc = pl.melds.length;
    var missing = countMissingTiles(pl.hand, dingque, variantId);
    var total = sum27(counts);
    var remaining = remainingForState(state, p);
    return {
      pl: pl, counts: counts, mc: mc, dingque: dingque, missing: missing,
      total: total, remaining: remaining, variantId: variantId
    };
  }

  /**
   * 某玩家当前的合法弃牌牌种（升序）。
   *  · 有缺门牌 → 只能打缺门牌；
   *  · 夹江不能打幺鸡（只有手里全是幺鸡时才允许打出）。
   */
  function legalDiscards(state, p) {
    var info = playerInfo(state, p);
    var k;
    var legal = [];
    if (info.missing > 0) {
      for (k = 0; k < PLAY_KINDS; k++) {
        if (info.counts[k] > 0 && isMissingTileKind(k, info.dingque, state.variant)) legal.push(k);
      }
      return legal;
    }
    for (k = 0; k < PLAY_KINDS; k++) {
      if (info.counts[k] <= 0) continue;
      if (state.variant === 'jiajiang' && k === WILD_KIND) continue;
      legal.push(k);
    }
    if (legal.length === 0) {
      for (k = 0; k < PLAY_KINDS; k++) if (info.counts[k] > 0) legal.push(k);
    }
    return legal;
  }

  /**
   * 枚举所有合法弃牌并评估（14 - 3*melds.length 张手牌）。
   * 返回 { candidates:[...], best, info }。
   * 候选排序：剩余缺门张数少 → 向听低 → 进张多 → 番数潜力高 → 牌感 tie → 牌码小。
   */
  function evaluateDiscards(state, p) {
    var info = playerInfo(state, p);
    var v = VARIANTS[state.variant];
    var legal = legalDiscards(state, p);
    var cands = [];
    for (var li = 0; li < legal.length; li++) {
      var d = legal[li];
      var c13 = info.counts.slice();
      c13[d]--;
      var missingAfter = info.missing - (isMissingTileKind(d, info.dingque, state.variant) ? 1 : 0);
      var cand;
      if (missingAfter > 0) {
        cand = {
          shanten: null, ukeire: [], ukeireCount: 0, waits: [], tenpai: false,
          fanPotential: 0, canWinNow: false
        };
      } else {
        cand = analyze13(c13, info.pl.melds, state.variant, info.dingque, info.remaining);
      }
      cand.tile = d;
      cand.missingAfter = missingAfter;
      cand.tieValue = discardTieValue27(info.counts, d);
      var riskInfo = discardRisk(state, p, d);
      cand.risk = riskInfo.risk;
      cand.riskDetail = riskInfo.detail;
      cands.push(cand);
    }
    var level = AI_LEVELS[aiDifficulty] || AI_LEVELS.standard;
    function rank(a, b) {
      if (a.missingAfter !== b.missingAfter) return a.missingAfter - b.missingAfter;
      var sa = a.shanten === null ? 99 : a.shanten;
      var sb = b.shanten === null ? 99 : b.shanten;
      if (sa !== sb) return sa - sb;
      // AI 难度：把放铳风险折成进张损失（新手 0 / 标准 2.2× / 高手 4.5×）
      var ua = a.ukeireCount - (a.risk || 0) * level.riskWeight;
      var ub = b.ukeireCount - (b.risk || 0) * level.riskWeight;
      if (Math.abs(ua - ub) > 1e-9) return ub - ua;
      if (a.ukeireCount !== b.ukeireCount) return b.ukeireCount - a.ukeireCount;
      if (a.fanPotential !== b.fanPotential) return b.fanPotential - a.fanPotential;
      if (a.tieValue !== b.tieValue) return a.tieValue - b.tieValue;
      return a.tile - b.tile;
    }
    cands.sort(rank);
    var best = cands[0];
    if (best) {
      best.adjustedUkeire = Math.round((best.ukeireCount - (best.risk || 0) * level.riskWeight) * 100) / 100;
    }
    return { candidates: cands, best: best, info: info, aiLevel: aiDifficulty };
  }

  function emptyAnalysis(missing, dingque) {
    return {
      shanten: null, ukeire: [], ukeireCount: 0, waits: [], tenpai: false,
      fanPotential: 0, canWinNow: false, missing: missing, dingque: dingque
    };
  }

  function publicCandidate(c) {
    return {
      tile: c.tile, shanten: c.shanten, ukeire: c.ukeire, ukeireCount: c.ukeireCount,
      waits: c.waits, tenpai: c.tenpai, fanPotential: c.fanPotential,
      missingAfter: c.missingAfter
    };
  }

  /**
   * MJSichuan.analyzeState(state, playerIdx) → 纯函数（不修改 state）。
   * 返回 { shanten, ukeire:[kind], ukeireCount, waits:[kind], missing, dingque,
   *        fanPotential, canWinNow, tenpai }
   *   · 13 - 3*mc 张（听牌态）：shanten / ukeire / waits / tenpai ...
   *   · 14 - 3*mc 张（刚摸牌）：按「最佳打出一张后的分析」返回，并额外带 discard、candidates；
   *     若整手已经能和（按自摸计，且无缺门、番数≥minFan）→ shanten=-1、canWinNow=true。
   *   · missing>0 的 13 张手牌：shanten=null（UI 可显示「定缺 n 张」）；14 张时给出
   *     最佳打缺门牌后的分析（shanten 可能仍为 null）。
   *   · 夹江：shanten 是含幺鸡近似（见 analyze13 注释）；tenpai ⇔ waits.length>0 ⇔ shanten===0
   *     （结构听牌但番不够时记 1）。
   */
  function analyzeState(state, playerIdx) {
    var p = Number(playerIdx);
    if (!state || !state.players || !state.players[p]) throw new Error('analyzeState: 非法的 state / playerIdx');
    var info = playerInfo(state, p);
    var variantId = state.variant;
    var pl = info.pl;
    var pendingDingque = pl.dingque === null || pl.dingque === undefined;

    if (pendingDingque) {
      // 定缺还没选：不施加缺门限制，给一个结构分析
      if (info.total === 13 - 3 * info.mc) {
        var a0 = analyze13(info.counts, pl.melds, variantId, null, info.remaining);
        a0.missing = 0;
        a0.dingque = null;
        return a0;
      }
      var mu = emptyAnalysis(0, null);
      return mu;
    }

    if (info.total === 14 - 3 * info.mc) {
      // 已和？按自摸计（+自摸 / 杠上花以实际摸牌为准；此处只用于展示 canWinNow）
      var winInfo = computeFan(info.counts, pl.melds, variantId, {
        selfDraw: true, gangFlower: false, dingque: info.dingque
      });
      if (winInfo) {
        return {
          shanten: -1, ukeire: [], ukeireCount: 0, waits: [], tenpai: false,
          fanPotential: winInfo.fan, canWinNow: true, missing: info.missing,
          dingque: info.dingque
        };
      }
      var ev = evaluateDiscards(state, p);
      var best = ev.best;
      return {
        shanten: best.shanten, ukeire: best.ukeire, ukeireCount: best.ukeireCount,
        waits: best.waits, tenpai: best.tenpai, fanPotential: best.fanPotential,
        canWinNow: false, missing: info.missing, dingque: info.dingque,
        discard: best.tile,
        candidates: ev.candidates.map(publicCandidate)
      };
    }

    if (info.total === 13 - 3 * info.mc) {
      if (info.missing > 0) {
        return emptyAnalysis(info.missing, info.dingque);
      }
      var a = analyze13(info.counts, pl.melds, variantId, info.dingque, info.remaining);
      a.missing = info.missing;
      a.dingque = info.dingque;
      return a;
    }

    // 非标准张数（理论上不会出现）：给安全空结果
    return emptyAnalysis(info.missing, info.dingque);
  }

  /**
   * MJSichuan.recommendState(state, playerIdx) → 纯函数（不修改 state）。
   * 返回 { discard, shanten, ukeireCount, missing, tenpai, fanPotential, waits, ukeire, reason? }
   *   · 与实际 AI 打牌 / decision.options.recommend 完全一致（同一函数）。
   *   · 有缺门牌时按规则先打缺门牌（reason='定缺：先打缺门牌'）。
   *   · 13 张 / 非出牌阶段：discard=null，返回当前分析。
   *   · 已经能和牌的 14 张：仍返回「最佳打出一张后」的推荐（血流成河自摸和牌后
   *     还要继续打一张；血流/血战 的实际对局中能和时 AI 会先和牌，不会走到推荐弃牌）。
   */
  function recommendState(state, playerIdx) {
    var p = Number(playerIdx);
    if (!state || !state.players || !state.players[p]) throw new Error('recommendState: 非法的 state / playerIdx');
    var info = playerInfo(state, p);
    var v = VARIANTS[state.variant];
    var variantId = state.variant;
    if (info.dingque === null || info.dingque === undefined) {
      return {
        discard: null, shanten: null, ukeireCount: 0, missing: 0,
        tenpai: false, fanPotential: 0, waits: [], ukeire: [], reason: '定缺阶段'
      };
    }
    if (info.total === 14 - 3 * info.mc) {
      var ev = evaluateDiscards(state, p);
      var best = ev.best;
      var out = {
        discard: best.tile,
        shanten: best.shanten,
        ukeireCount: best.ukeireCount,
        missing: info.missing,
        tenpai: best.tenpai,
        fanPotential: best.fanPotential,
        waits: best.waits,
        ukeire: best.ukeire,
        risk: best.risk || 0,
        riskDetail: best.riskDetail || [],
        aiLevel: aiDifficulty
      };
      if (info.missing > 0) out.reason = '定缺：先打缺门牌';
      return out;
    }
    var a = analyzeForStateForRecommend(state, p);
    return {
      discard: null,
      shanten: a.shanten,
      ukeireCount: a.ukeireCount,
      missing: a.missing,
      tenpai: a.tenpai,
      fanPotential: a.fanPotential,
      waits: a.waits,
      ukeire: a.ukeire,
      reason: '当前无需出牌'
    };
  }

  /** 13 张手牌的分析（供 recommendState 复用；不依赖 14 张分支）。 */
  function analyzeForStateForRecommend(state, p) {
    var info = playerInfo(state, p);
    if (info.total === 13 - 3 * info.mc) {
      if (info.missing > 0) return emptyAnalysis(info.missing, info.dingque);
      var a = analyze13(info.counts, info.pl.melds, state.variant, info.dingque, info.remaining);
      a.missing = info.missing;
      a.dingque = info.dingque;
      return a;
    }
    return emptyAnalysis(info.missing, info.dingque);
  }

  /* =========================================================================
   * 5. Game：四川麻将事件状态机
   * ========================================================================= */

  var CLAIM_RANK_S = { gang: 0, peng: 1 };

  /**
   * new MJSichuan.Game({ seed?, scores?, variant?, manualSeats? })
   *   variant: 'xuezhan' | 'xueliu' | 'jiajiang'（默认 xuezhan）
   *   manualSeats: [0] / [0,2] 等（默认 [] 四家 AI 自动）
   */
  function Game(options) {
    if (!(this instanceof Game)) return new Game(options);
    if (options === null || options === undefined || typeof options !== 'object') {
      options = options === undefined ? {} : { seed: options };
    }
    this.seed = options.seed !== undefined ? options.seed : ((Math.random() * 0xffffffff) >>> 0);
    this._rng = mulberry32(seedToUint(this.seed));
    var vid = options.variant === undefined || options.variant === null ? 'xuezhan' : String(options.variant);
    if (!VARIANTS[vid]) throw new Error('未知的四川玩法 variant: ' + vid);
    this.variant = vid;

    this._scores = [0, 0, 0, 0];
    if (options.scores && options.scores.length) {
      for (var i = 0; i < 4; i++) {
        var v = Number(options.scores[i]);
        if (isFinite(v)) this._scores[i] = v;
      }
    }

    this._round = 0;
    this.round = 0;
    this.roundWind = 0;
    this.handNo = 0;
    this.dealer = 0;
    this.state = null;

    this._ended = true;
    this._wall = [];
    this._replacement = false;          // 下一次摸牌是否杠后补牌
    this._lastDrawnTile = null;
    this._lastDrawWasReplacement = false;
    this._forcedDiscard = null;         // 四川未使用（保留字段便于与推倒胡对照）
    this._pending = null;
    this._resolveCtx = null;
    this._skipAutoWin = false;          // （保留字段，兼容旧注释；四川用 _winCheck 控制）
    this._winCheck = false;             // 只有「摸牌后」才允许自动自摸和牌；碰后即使牌型已和也不自动和
    this._nextAfterWin = null;          // 和牌事件之后下一事件要切换到的 {turn, phase}
    this._settlePending = false;        // 血战 3 家已和：下一次 next() 直接 settle
    this._dingqueNext = 0;              // 定缺进行到第几家（0..4）

    this._manual = [false, false, false, false];
    this.manualSeats = [];
    if (options.manualSeats && options.manualSeats.length !== undefined) {
      for (var mi = 0; mi < options.manualSeats.length; mi++) {
        var raw = options.manualSeats[mi];
        if (raw === null || raw === undefined || raw === '' || typeof raw === 'boolean') continue;
        var ms = Number(raw);
        if (ms === 0 || ms === 1 || ms === 2 || ms === 3) this._manual[ms] = true;
      }
    }
    for (var mj = 0; mj < 4; mj++) if (this._manual[mj]) this.manualSeats.push(mj);
  }

  /**
   * 开始新一局：round 从 1 递增；dealer=(round-1)%4；roundWind=floor((round-1)/4)%4；
   * handNo=((round-1)%4)+1；洗 108 张（种子 RNG），每人 13 张（wallCount=56）。
   * 阶段进入 'dingque'：定缺从 0 号位开始依次进行（deal.turn=0）。累计分 s 跨局保留。
   * 返回 deal 事件。
   */
  Game.prototype.startRound = function () {
    this._round += 1;
    var round = this._round;
    var roundWind = Math.floor((round - 1) / 4) % 4;
    var handNo = ((round - 1) % 4) + 1;
    var dealer = (round - 1) % 4;
    this.round = round;
    this.roundWind = roundWind;
    this.handNo = handNo;
    this.dealer = dealer;

    // 108 张：万/条/筒 1-9 各 4 张（无字牌）
    var wall = new Array(108);
    var k, c, n, p;
    for (k = 0; k < PLAY_KINDS; k++) {
      for (c = 0; c < 4; c++) wall[k * 4 + c] = k;
    }
    shuffleInPlace(wall, this._rng);
    this._wall = wall;

    var players = [];
    for (p = 0; p < 4; p++) {
      players.push({
        wind: p,
        name: SEAT_NAMES[p],
        hand: [],
        melds: [],
        discards: [],
        score: this._scores[p],
      dingque: null,
      won: false,
      winCount: 0,
      xianggong: null
      });
    }
    // 轮流发牌，每家 13 张 → 牌墙剩 56 张
    for (n = 0; n < 13; n++) {
      for (p = 0; p < 4; p++) players[p].hand.push(this._wall.pop());
    }
    for (p = 0; p < 4; p++) players[p].hand.sort(function (a, b) { return a - b; });

    // v6.0 换三张（自动）：每家从手牌最多的花色里挑 3 张「最该打」的牌，顺时针换给下家
    var huanInfo = null;
    if (ruleOn('huanSanZhang')) {
      var give = [[], [], [], []];
      var huanSuits = [0, 0, 0, 0];
      for (p = 0; p < 4; p++) {
        var hcnt = countsOf(players[p].hand);
        if (this.variant === 'jiajiang') hcnt[WILD_KIND] = 0; // 幺鸡不参与换牌
        var bestSuit = 0, bestCnt = -1;
        for (var hs = 0; hs < 3; hs++) {
          var scnt = 0;
          for (var hr = 0; hr < 9; hr++) scnt += hcnt[hs * 9 + hr] || 0;
          if (scnt > bestCnt) { bestCnt = scnt; bestSuit = hs; }
        }
        huanSuits[p] = bestSuit;
        var pool = [];
        for (var hr2 = 0; hr2 < 9; hr2++) {
          var hk = bestSuit * 9 + hr2;
          if (this.variant === 'jiajiang' && hk === WILD_KIND) continue;
          var hc2 = hcnt[hk] || 0;
          for (var hz = 0; hz < hc2; hz++) pool.push(hk);
        }
        pool.sort(function (a, b) {
          var ta = discardTieValue27(hcnt, a), tb = discardTieValue27(hcnt, b);
          if (ta !== tb) return ta - tb;
          return a - b;
        });
        for (var ht = 0; ht < 3; ht++) give[p].push(pool[ht]);
      }
      for (p = 0; p < 4; p++) {
        var hFrom = (p + 3) % 4; // 上家给的 3 张
        for (var hu = 0; hu < 3; hu++) {
          removeOneFromHand(players[hFrom].hand, give[hFrom][hu]);
          insertSorted(players[p].hand, give[hFrom][hu]);
        }
      }
      for (p = 0; p < 4; p++) players[p].hand.sort(function (a, b) { return a - b; });
      huanInfo = { suits: huanSuits, direction: 'clockwise', given: give.map(function (arr) { return arr.slice(); }) };
    }

    this.state = {
      variant: this.variant,
      round: round,
      roundWind: roundWind,
      handNo: handNo,
      dealer: dealer,
      turn: 0,                 // 定缺从 0 号位开始
      phase: 'dingque',
      wallCount: this._wall.length,
      players: players,
      lastDiscard: null,
      winners: [],
      lastWin: null,
      huanSanZhang: huanInfo
    };

    this._ended = false;
    this._replacement = false;
    this._lastDrawnTile = null;
    this._lastDrawWasReplacement = false;
    this._forcedDiscard = null;
    this._pending = null;
    this._resolveCtx = null;
    this._skipAutoWin = false;
    this._winCheck = false;
    this._nextAfterWin = null;
    this._settlePending = false;
    this._dingqueNext = 0;
    this._discardCount = 0;            // v3.0：本局已打出的弃牌数（天胡/地胡判定）
    this._lastDiscardAfterGang = false; // v3.0：刚刚的弃牌是杠后补牌打出的 → 杠上炮 +1
    this._drawCounts = [0, 0, 0, 0];   // v4.0：各家摸牌次数（天胡/地胡：起手第一张摸牌自摸）
    this._claimCount = 0;              // v4.0：本局副露次数（有人碰/杠后不再算天胡/地胡）
    this._pendingWinSeats = [];        // v5.0：一炮多响的待发和牌座位（按座次）
    this._pendingWinFrom = null;
    this._pendingWinTile = null;
    this._pendingWinQiangGang = false;
    this._robbedBuGang = false;

    return {
      type: 'deal',
      variant: this.variant,
      round: round,
      roundWind: roundWind,
      handNo: handNo,
      dealer: dealer,
      turn: 0,
      wallCount: this._wall.length,
      hands: players.map(function (pl) { return pl.hand.slice(); }),
      scores: this._scores.slice()
    };
  };

  /**
   * 返回下一个事件。settle（或结束时）之后返回 null；startRound 之前也返回 null。
   * decision 事件不算「局结束」；需要 act() 后再次 next()。
   */
  Game.prototype.next = function () {
    var s = this.state;
    if (!s || this._ended) return null;

    // 待处理的决策：未提交 → 原样再给同一个 decision；已提交 → 应用后继续。
    if (this._pending) {
      if (!this._pending.chosen) return this._pending.event;
      var applied = this._applyChosen();
      if (applied) return applied;
      s = this.state;
      if (!s || this._ended) return null;
    }

    // v5.0：一炮多响 / 一炮多抢杠 —— 依次发出其余和牌者
    if (this._pendingWinSeats && this._pendingWinSeats.length) {
      var nextWin = this._pendingWinSeats.shift();
      var evNextWin = this._emitWinS(nextWin, this._pendingWinFrom, this._pendingWinTile, false, { qiangGang: this._pendingWinQiangGang });
      evNextWin.moreWinners = this._pendingWinSeats.length;
      return evNextWin;
    }

    // 和牌后的轮转切换（在 win 事件里 state.turn 是赢家；下一事件才切到下一位）
    if (this._nextAfterWin) {
      s.turn = this._nextAfterWin.turn;
      s.phase = this._nextAfterWin.phase;
      this._nextAfterWin = null;
    }
    if (this._settlePending) return this._settleEvent();

    if (s.phase === 'dingque') {
      if (this._dingqueNext >= 4) { s.phase = 'draw'; s.turn = s.dealer; }
      else return this._dingqueEvent();
    }
    if (s.phase === 'resolve') {
      var ev = this._resolveEvent();
      if (ev) return ev;
    }
    if (s.phase === 'draw') {
      if (s.wallCount === 0) return this._settleEvent();
      return this._drawEvent();
    }
    if (s.phase === 'discard') return this._discardEvent();
    return null;
  };

  /**
   * 观察者视角的剩余张数（Int8Array(34)）：4 - 自己手牌 - 所有弃牌 - 所有副露。
   * 不扣对手暗手；省略 playerIdx 取 state.turn。局开始前返回全 4。
   */
  Game.prototype.getRemaining = function (playerIdx) {
    var out = new Int8Array(NUM_KINDS);
    var s = this.state;
    if (!s) {
      out.fill(4);
      return out;
    }
    var idx = playerIdx === undefined || playerIdx === null ? s.turn : Number(playerIdx);
    if (!isFinite(idx) || Math.floor(idx) !== idx || idx < 0 || idx > 3) {
      throw new RangeError('playerIdx 必须是 0..3 的整数');
    }
    var rem = remainingForState(s, idx | 0);
    for (var k = 0; k < NUM_KINDS; k++) out[k] = rem[k];
    return out;
  };

  /** 打牌者下家起第一个「仍在局」的座位（血战/夹江跳过已和牌者）；找不到返回 -1。 */
  Game.prototype._nextActive = function (from) {
    var s = this.state;
    var exit = VARIANTS[this.variant].exitOnWin;
    for (var off = 1; off < 4; off++) {
      var q = (from + off) % 4;
      if (!exit || !s.players[q].won) return q;
    }
    return -1;
  };

  /* ----------------------------- 定缺 ----------------------------- */

  Game.prototype._suitCountsFor = function (p) {
    return suitCounts(this.state.players[p].hand, this.variant);
  };

  /** AI 定缺：选手里张数最少的一门；并列时用种子 RNG 随机。 */
  Game.prototype._chooseDingqueSuit = function (p) {
    var c = this._suitCountsFor(p);
    var min = Math.min(c[0], c[1], c[2]);
    var tied = [];
    for (var i = 0; i < 3; i++) if (c[i] === min) tied.push(i);
    if (tied.length === 1) return tied[0];
    var idx = Math.floor(this._rng() * tied.length);
    if (idx >= tied.length) idx = tied.length - 1;
    return tied[idx];
  };

  Game.prototype._applyDingque = function (p, suit) {
    var s = this.state;
    s.players[p].dingque = suit;
    this._dingqueNext = p + 1;
    if (p + 1 >= 4) {
      s.phase = 'draw';
      s.turn = s.dealer;
    } else {
      s.turn = p + 1;
    }
    return { type: 'dingque', player: p, suit: suit };
  };

  Game.prototype._dingqueEvent = function () {
    var s = this.state;
    var p = this._dingqueNext;
    if (this._manual[p]) return this._presentDingqueDecision(p);
    var suit = this._chooseDingqueSuit(p);
    return this._applyDingque(p, suit);
  };

  /**
   * 手动座位的定缺 decision（state 不变）。
   * options: { counts:[万张数, 条张数, 筒张数], recommend:suit }（夹江的幺鸡不计入条）
   * recommendAction: {type:'dingque', suit}；recommend 用与 AI 相同的规则（并列随机）。
   */
  Game.prototype._presentDingqueDecision = function (p) {
    var counts = this._suitCountsFor(p);
    var recommend = this._chooseDingqueSuit(p); // 并列时与 AI 一样消耗一次 RNG
    var options = { counts: counts, recommend: recommend };
    var recommendAction = { type: 'dingque', suit: recommend };
    return this._setPending({
      kind: 'dingque',
      player: p,
      options: options,
      recommendAction: recommendAction,
      event: {
        type: 'decision', kind: 'dingque', player: p,
        options: options, recommendAction: recommendAction
      }
    });
  };

  /* ----------------------------- 摸牌 / 打牌 ----------------------------- */

  Game.prototype._drawEvent = function () {
    var s = this.state;
    var p = s.turn;
    if (this._wall.length === 0) return this._settleEvent(); // 正常路径会在 next() / _continueResolve 里先触发 settle
    var tile = this._wall.pop();
    var pl = s.players[p];
  this._drawCounts[p] = (this._drawCounts[p] || 0) + 1;
  insertSorted(pl.hand, tile);
  // v5.0：飞杠后，再摸到飞杠的牌 → 把赖子换回手牌（自动换回）
  var swapWild = false;
  if (ruleOn('swapWild') && this.variant === 'jiajiang' && tile !== WILD_KIND) {
    for (var sm = 0; sm < pl.melds.length; sm++) {
      var smd = pl.melds[sm];
      if (smd.type !== 'gang' || smd.tiles.indexOf(WILD_KIND) < 0 || smd.tiles[0] !== tile) continue;
      removeOneFromHand(pl.hand, tile);
      smd.tiles[smd.tiles.indexOf(WILD_KIND)] = tile;
      insertSorted(pl.hand, WILD_KIND);
      swapWild = true;
      break;
    }
  }
    s.wallCount = this._wall.length;
    s.phase = 'discard';
    s.lastDiscard = null;
    var replacement = this._replacement;
    this._replacement = false;
    this._lastDrawnTile = tile;
    this._lastDrawWasReplacement = replacement;
    this._lastDiscardAfterGang = false;
    this._forcedDiscard = null;
    this._resolveCtx = null;
    this._winCheck = true; // 摸牌之后才允许自动自摸和牌
  return { type: 'draw', player: p, tile: tile, replacement: replacement, wallCount: s.wallCount, swapWild: swapWild, swapTile: swapWild ? tile : null };
};

  /** 手动座位打牌 decision（state 不变）。 */
  Game.prototype._presentDiscardDecisionS = function (p) {
    var s = this.state;
    var pl = s.players[p];
    var legal = legalDiscards(s, p);
    var recommend = recommendState(s, p);
    var analyze = analyzeState(s, p);
    var options = {
      legalTiles: legal,
      recommend: recommend,
      analyze: analyze,
      missing: countMissingTiles(pl.hand, pl.dingque, this.variant),
      dingque: pl.dingque
    };
    var recommendAction = { type: 'discard', tile: recommend.discard };
    return this._setPending({
      kind: 'discard',
      player: p,
      options: options,
      recommendAction: recommendAction,
      event: {
        type: 'decision', kind: 'discard', player: p,
        options: options, recommendAction: recommendAction
      }
    });
  };

/* ----------------------------- v5.0：暗杠 / 补杠 / 抢杠胡（自动执行） ----------------------------- */
/** 当前行动者能暗杠（手牌 4 张同牌，不含赖子）或补杠（碰副露 + 手牌同牌）时自动执行。 */
Game.prototype._autoGangS = function (p) {
  if (!ruleOn('anGang') || ruleOn('menqing')) return null;
  var s = this.state, pl = s.players[p], c = countsOf(pl.hand);
  var k, mi;
  for (k = 0; k < PLAY_KINDS; k++) {
    if (k !== WILD_KIND && (c[k] || 0) >= 4) return this._doAnGangS(p, k);
  }
  for (mi = 0; mi < pl.melds.length; mi++) {
    var md = pl.melds[mi];
    if (md.type !== 'peng') continue;
    var t = md.tiles[0];
    if (t !== WILD_KIND && (c[t] || 0) >= 1) return this._doBuGangS(p, mi, t);
  }
  return null;
};

Game.prototype._doAnGangS = function (p, t) {
  var s = this.state, pl = s.players[p], i;
  for (i = 0; i < 4; i++) removeOneFromHand(pl.hand, t);
  pl.melds.push({ type: 'gang', tiles: [t, t, t, t], from: null, an: true });
  this._claimCount = (this._claimCount || 0) + 1;
  // 暗杠：所有未胡玩家每人出 2 倍底分（底分 1 → 2 分）
  var pay = 2;
  var payers = [];
  for (i = 0; i < 4; i++) {
    if (i === p) continue;
    if (VARIANTS[this.variant].exitOnWin && s.players[i].won) continue;
    payers.push(i);
    this._scores[i] -= pay; this._scores[p] += pay;
    s.players[i].score = this._scores[i];
  }
  s.players[p].score = this._scores[p];
  this._lastDrawnTile = null;
  this._lastDrawWasReplacement = false;
  this._lastDiscardAfterGang = false;
  this._winCheck = false;
  this._pending = null;
  this._resolveCtx = null;
  this._replacement = true;
  s.phase = 'draw';
  s.turn = p;
  s.lastDiscard = null;
  return {
    type: 'gang', player: p, gangKind: 'an', tile: t, tiles: [t, t, t, t],
    meldIndex: pl.melds.length - 1, gangPay: payers.map(function (x) { return { from: x, points: pay }; }),
    deltas: (function () { var d = [0, 0, 0, 0]; for (var j = 0; j < 4; j++) { if (j === p) continue; if (VARIANTS[this.variant].exitOnWin && s.players[j].won) continue; d[j] -= pay; d[p] += pay; } return d; }).call(this),
    scores: this._scores.slice(), wallCount: s.wallCount
  };
};

Game.prototype._doBuGangS = function (p, mi, t) {
  var s = this.state, pl = s.players[p], i, off, q;
  // 先看抢杠胡：其他仍在局的玩家能否胡这张补杠牌（×2）
  var robbers = [];
  if (ruleOn('qiangGang')) {
    for (off = 1; off < 4; off++) {
      q = (p + off) % 4;
      if (VARIANTS[this.variant].exitOnWin && s.players[q].won) continue;
      if (this._canRonS(q, t, { qiangGang: true })) robbers.push(q);
    }
  }
  if (robbers.length) {
    // 补杠被抢：杠不成立；这张牌按弃牌处理（→ 一炮多响，操作=抢杠胡×2）
    removeOneFromHand(pl.hand, t);
    pl.discards.push(t);
    s.lastDiscard = { player: p, tile: t };
    s.phase = 'resolve';
    var nxt0 = this._nextActive(p);
    s.turn = nxt0 >= 0 ? nxt0 : (p + 1) % 4;
    this._discardCount = (this._discardCount || 0) + 1;
    this._claimCount = (this._claimCount || 0) + 1;
    this._lastDrawnTile = null;
    this._lastDrawWasReplacement = false;
    this._lastDiscardAfterGang = false;
    this._winCheck = false;
    this._pending = null;
    this._resolveCtx = null;
    this._replacement = false;
    this._robbedBuGang = true;
    return { type: 'discard', player: p, tile: t, wallCount: s.wallCount, robbedGang: true };
  }
  // 正常补杠：手牌 1 张加进碰副露 → 杠；所有未胡玩家每人出 1 倍底分（1 分）
  removeOneFromHand(pl.hand, t);
  var md = pl.melds[mi];
  md.type = 'gang';
  md.tiles.push(t);
  this._claimCount = (this._claimCount || 0) + 1;
  var pay = 1;
  var payers = [], deltas = [0, 0, 0, 0];
  for (i = 0; i < 4; i++) {
    if (i === p) continue;
    if (VARIANTS[this.variant].exitOnWin && s.players[i].won) continue;
    payers.push(i);
    deltas[i] -= pay; deltas[p] += pay;
    this._scores[i] -= pay; this._scores[p] += pay;
    s.players[i].score = this._scores[i];
  }
  s.players[p].score = this._scores[p];
  this._lastDrawnTile = null;
  this._lastDrawWasReplacement = false;
  this._lastDiscardAfterGang = false;
  this._winCheck = false;
  this._pending = null;
  this._resolveCtx = null;
  this._replacement = true;
  s.phase = 'draw';
  s.turn = p;
  s.lastDiscard = null;
  return {
    type: 'gang', player: p, gangKind: 'bu', tile: t, tiles: md.tiles.slice(),
    meldIndex: mi, gangPay: payers.map(function (x) { return { from: x, points: pay }; }),
    deltas: deltas, scores: this._scores.slice(), wallCount: s.wallCount
  };
};

/** 当前行动者：自摸能和必和（AI 与手动都自动）；能暗杠/补杠则自动杠；否则选一张合法牌打出（AI / 手动 decision）。 */
Game.prototype._discardEvent = function () {
    var s = this.state;
    var p = s.turn;
    var pl = s.players[p];
    // v5.0：大/小相公检测（正常流程不会触发；多牌=大相公，少牌=小相公，结算时罚）
    var expHand = 14 - 3 * pl.melds.length;
    if (pl.hand.length > expHand) pl.xianggong = 'big';
    else if (pl.hand.length < expHand) pl.xianggong = 'small';

    // 自摸和牌：能胡必胡（decision 协议没有「是否自摸」）。
    // 只有「刚摸牌」（_winCheck=true）才允许自动自摸；碰后即使牌型已完整、番数也够了，
    // 也不能凭「碰」直接和牌（必须打一张；想和就在响应时选胡）。
    if (this._winCheck) {
      var winInfo = computeFan(countsOf(pl.hand), pl.melds, this.variant, {
        selfDraw: true, gangFlower: this._lastDrawWasReplacement, dingque: pl.dingque,
        tianHu: (p === s.dealer && this._drawCounts[p] === 1 && this._claimCount === 0),
        diHu: (p !== s.dealer && this._drawCounts[p] === 1 && this._claimCount === 0 && pl.melds.length === 0),
        seaFloor: (s.wallCount === 0)
      });
  if (winInfo) return this._emitWinS(p, null, this._lastDrawnTile, true);
  }

  // v5.0：暗杠 / 补杠（自动执行；补杠被抢则上面 rob 流程会返回 robbedGang discard）
  var gangEv = this._autoGangS(p);
  if (gangEv) return gangEv;

    if (this._manual[p]) {
      this._forcedDiscard = null;
      return this._presentDiscardDecisionS(p);
    }

    var rec = recommendState(s, p);
    var tile = rec.discard;
    if (tile === null || tile === undefined) {
      var legal = legalDiscards(s, p);
      tile = legal[0];
      if (tile === undefined) throw new Error('引擎内部错误：无法选择弃牌');
    }
    if (!removeOneFromHand(pl.hand, tile)) throw new Error('引擎内部错误：要打出的牌不在手牌里');
    pl.discards.push(tile);
    s.lastDiscard = { player: p, tile: tile };
    s.phase = 'resolve';
    var nxt = this._nextActive(p);
    s.turn = nxt >= 0 ? nxt : (p + 1) % 4;
    this._lastDrawnTile = null;
    this._lastDiscardAfterGang = this._lastDrawWasReplacement;
    this._discardCount = (this._discardCount || 0) + 1;
    this._lastDrawWasReplacement = false;
    this._skipAutoWin = false;
    this._winCheck = false;
    this._resolveCtx = null;
    this._pending = null;
    return { type: 'discard', player: p, tile: tile, wallCount: s.wallCount };
  };

  /* ----------------------------- 响应弃牌（和 > 杠 > 碰 > 过） ----------------------------- */

  /** 某玩家能否点炮和这张牌（牌型 + 缺门 + 番数门槛）。 */
Game.prototype._canRonS = function (q, tile, extra) {
    var s = this.state;
    var pl = s.players[q];
    var c = countsOf(pl.hand);
    c[tile]++;
    if (sum27(c) !== 14 - 3 * pl.melds.length) return false;
    var qg = !!(this._robbedBuGang || (extra && extra.qiangGang));
    return computeFan(c, pl.melds, this.variant, {
      selfDraw: false, gangFlower: false, dingque: pl.dingque,
      gangPao: !!this._lastDiscardAfterGang && !qg,
      qiangGang: qg
    }) !== null;
  };

  /**
   * 手动座位对这张弃牌的合法选项（只判合法，不看「要不要」）：
   * { canWin, canPeng, canGang, canPass:true }。牌墙空时只允许和牌。
   * 缺门牌不能碰/杠（夹江幺鸡豁免）。v3.0：JJ 幺鸡可「飞碰/飞杠」——真牌不够时用幺鸡补足
   * （碰需手牌 2 张、杠需手牌 3 张，弃牌算 1 张；有 2 张真牌时仍优先用真牌）。
   */
  Game.prototype._canClaimS = function (q, tile, claim) {
    if (ruleOn('menqing')) return false;
    var s = this.state;
    var pl = s.players[q];
    var c = countsOf(pl.hand);
    var need = claim === 'gang' ? 3 : 2;
    if (s.wallCount <= 0 || isMissingTileKind(tile, pl.dingque, this.variant)) return false;
    if (c[tile] >= need) return true; // 真碰 / 真杠
    if (ruleOn('flyClaim') && this.variant === 'jiajiang' && tile !== WILD_KIND) {
      return (c[tile] || 0) + (c[WILD_KIND] || 0) >= need; // 飞碰 / 飞杠：幺鸡补足
    }
    return false;
  };

  Game.prototype._claimOptionsS = function (q, tile) {
    var s = this.state;
    var pl = s.players[q];
    var opts = { canWin: this._canRonS(q, tile), canPeng: false, canGang: false, canPass: true };
    if (s.wallCount > 0 && !isMissingTileKind(tile, pl.dingque, this.variant)) {
      opts.canPeng = this._canClaimS(q, tile, 'peng');
      opts.canGang = this._canClaimS(q, tile, 'gang');
    }
    return opts;
  };

  /**
   * 夹江幺鸡：用幺鸡补足的飞碰 / 飞杠是否值得？
   * 以前是「有鸡就能碰/杠」；现在先用 analyzeState 对比副露前后的向听 / 进张：
   *   · 向听下降 → 值得用；
   *   · 同向听：飞碰要求进张至少 +2（已听牌时 +1），飞杠至少 +3（已听牌时 +1）才动用幺鸡；
   *   · 否则保留幺鸡的万能变化，不飞碰 / 飞杠（真碰 / 真杠不受影响）。
   * 说明：不读对手暗手；进张只在当前可见信息下估算（弃牌阶段的防守由 evaluateDiscards 的风险权重处理）。
   */
  Game.prototype._wildClaimWorthIt = function (q, tile, kind) {
    var s = this.state, pl = s.players[q];
    if (this.variant !== 'jiajiang' || tile === WILD_KIND) return false;
    var before;
    try { before = analyzeState(s, q); } catch (e) { return false; }
    if (!before) return false;
    var cs, qs, disc;
    try {
      cs = JSON.parse(JSON.stringify(s));
      qs = cs.players[q];
      disc = s.lastDiscard ? s.lastDiscard.player : null;
      if (disc != null) {
        var dp = cs.players[disc];
        if (dp.discards && dp.discards.length) {
          if (dp.discards[dp.discards.length - 1] === tile) dp.discards.pop();
          else { var di = dp.discards.lastIndexOf(tile); if (di >= 0) dp.discards.splice(di, 1); }
        }
      }
      var need = kind === 'gang' ? 3 : 2;
      var cc = countsOf(qs.hand);
      var realTake = Math.min(need, cc[tile] || 0);
      var wildTake = need - realTake;
      if (wildTake <= 0) return false;
      for (var i = 0; i < realTake; i++) removeOneFromHand(qs.hand, tile);
      for (var j = 0; j < wildTake; j++) removeOneFromHand(qs.hand, WILD_KIND);
      var mt = [tile];
      for (i = 0; i < realTake; i++) mt.push(tile);
      for (j = 0; j < wildTake; j++) mt.push(WILD_KIND);
      qs.melds.push({ type: kind, tiles: mt, from: disc == null ? null : disc, fly: true });
      cs.turn = q;
      var after;
      if (kind === 'peng') {
        var r = recommendState(cs, q);
        if (!r || r.discard == null) return false;
        var ri = qs.hand.lastIndexOf(r.discard);
        if (ri >= 0) qs.hand.splice(ri, 1);
        after = analyzeState(cs, q);
      } else {
        after = analyzeState(cs, q);
      }
      if (!after || after.shanten == null) return false;
      if (before.shanten == null) return true;
      if (after.shanten < before.shanten) return true;
      if (after.shanten > before.shanten) return false;
      var gain = (after.ukeireCount || 0) - (before.ukeireCount || 0);
      if (after.shanten === 0) return gain > 0; // 已听牌：听张变多才值得动鸡
      return kind === 'gang' ? gain >= 3 : gain >= 2;
    } catch (e) {
      return false;
    }
  };

  /** 四川 AI 建议：和 > 真杠 > 真碰；飞杠 / 飞碰须先过「值不值得动用幺鸡」评估；否则过。 */
  Game.prototype._recommendClaimS = function (q, tile, opts) {
    if (opts.canWin) return { type: 'claim', claim: 'win' };
    var pl = this.state.players[q], c = countsOf(pl.hand);
    if (opts.canGang) {
      if ((c[tile] || 0) >= 3) return { type: 'claim', claim: 'gang' };
      if (this.variant === 'jiajiang' && this._wildClaimWorthIt(q, tile, 'gang')) return { type: 'claim', claim: 'gang' };
    }
    if (opts.canPeng) {
      if ((c[tile] || 0) >= 2) return { type: 'claim', claim: 'peng' };
      if (this.variant === 'jiajiang' && this._wildClaimWorthIt(q, tile, 'peng')) return { type: 'claim', claim: 'peng' };
    }
    return { type: 'claim', claim: 'pass' };
  };

  /** 手动座位响应弃牌的 claim decision（state 不变）。 */
  Game.prototype._presentClaimDecisionS = function (q, discarder, tile) {
    var opts = this._claimOptionsS(q, tile);
    // 推荐与「真优先」一致：若别家真碰/真杠压过本家的飞碰/飞杠，推荐过（避免手动默认与全自动不一致）
    var recommendAction;
    if (opts.canWin) recommendAction = { type: 'claim', claim: 'win' };
    else {
      var skip = [false, false, false, false];
      for (var i = 0; i < 4; i++) if (this._manual[i] && i !== q) skip[i] = true;
      var best = this._findClaimS(discarder, tile, skip);
      recommendAction = (best && best.player === q)
        ? { type: 'claim', claim: best.claim }
        : { type: 'claim', claim: 'pass' };
    }
    return this._setPending({
      kind: 'claim',
      player: q,
      from: discarder,
      tile: tile,
      options: opts,
      recommendAction: recommendAction,
      event: {
        type: 'decision', kind: 'claim', player: q, from: discarder, tile: tile,
        options: opts, recommendAction: recommendAction
      }
    });
  };

  Game.prototype._finishResolveCtx = function () {
    this._resolveCtx = null;
  };

  Game.prototype._resolveEvent = function () {
    var s = this.state;
    var ld = s.lastDiscard;
    if (!ld) {
      s.phase = 'draw';
      return null;
    }
    if (!this._resolveCtx) {
      var v = VARIANTS[this.variant];
      var winCandidates = [];
      for (var off = 1; off < 4; off++) {
        var q = (ld.player + off) % 4;
        if (v.exitOnWin && s.players[q].won) continue;
        if (this._canRonS(q, ld.tile)) winCandidates.push(q);
      }
      this._resolveCtx = {
        discarder: ld.player,
        tile: ld.tile,
        winCandidates: winCandidates,
        asked: [false, false, false, false],
        winDecided: [false, false, false, false],
        winAccepted: [false, false, false, false],
        autoAccept: !!this._robbedBuGang
      };
    }
    return this._continueResolve();
  };

  /**
   * 弃牌响应推进：人类优先（见文件头约定）；人类过后 / 无人类时：
   *   和（顺时针第一家和）> 明杠（顺时针第一家有 3 张者）> 碰（顺时针第一家有 2 张者）> 过。
   * 返回 win / claim / decision 事件或 null（phase='draw'，turn=下家起第一个未和牌者）。
   */
  Game.prototype._continueResolve = function () {
    var s = this.state;
    var ctx = this._resolveCtx;
    if (!ctx) {
      s.phase = 'draw';
      return null;
    }
    var v = VARIANTS[this.variant];
    var discarder = ctx.discarder;
    var tile = ctx.tile;
    var i, q, off;

    // 抢杠胡（补杠被抢）：全部自动接受（无「过」）
    if (ctx.autoAccept && ctx.winCandidates && ctx.winCandidates.length) {
      for (i = 0; i < ctx.winCandidates.length; i++) {
        q = ctx.winCandidates[i];
        ctx.winDecided[q] = true;
        ctx.winAccepted[q] = true;
      }
    }

    // 1) 一炮多响（v5.0）：先逐个询问能点炮的人类（每人一次，含过）；AI 能胡必胡直接接受
    for (i = 0; i < ctx.winCandidates.length; i++) {
      q = ctx.winCandidates[i];
      if (ctx.winDecided[q]) continue;
      if (this._manual[q]) {
        if (ctx.asked[q]) continue;
        ctx.asked[q] = true;
        return this._presentClaimDecisionS(q, discarder, tile);
      }
      ctx.winDecided[q] = true;
      ctx.winAccepted[q] = true;
    }
    // 2) 所有能点炮者都已表态 → 收下所有选胡的（一炮多响）；全过才进入碰/杠
    var accepted = [];
    for (i = 0; i < ctx.winCandidates.length; i++) {
      q = ctx.winCandidates[i];
      if (ctx.winAccepted[q]) accepted.push(q);
    }
    if (!ruleOn('multiWin')) accepted = accepted.slice(0, 1);
    if (accepted.length) {
      this._finishResolveCtx();
      if (accepted.length > 1) {
        this._pendingWinSeats = accepted.slice(1);
        this._pendingWinFrom = discarder;
        this._pendingWinTile = tile;
        this._pendingWinQiangGang = !!this._robbedBuGang;
      }
      return this._emitWinS(accepted[0], discarder, tile, false);
    }
    // 3) 人类副露（合法即可；已问过/过胡的跳过）—— 一次 decision 同时给出碰/杠选项
    if (s.wallCount > 0) {
      var claimSkip = [false, false, false, false];
      for (i = 0; i < 4; i++) if (this._manual[i] && ctx.asked[i]) claimSkip[i] = true;
      // 手动座位响应：
      //   · 若存在「值得做」的副露：优先问其中的人类玩家；若最佳是 AI，则让 AI 直接做；
      //   · 若没有任何值得做的副露：仍把合法选项给「合法优先级最高的人类」——AI 不建议飞碰/飞杠时，
      //     人类仍能自己决定用不用幺鸡（这也是弱手手动测试所覆盖的）。
      var smartBest = this._findClaimS(discarder, tile, claimSkip);
      var legalBest = this._findClaimS(discarder, tile, claimSkip, true);
      var askQ = null;
      if (smartBest && smartBest.player != null) {
        if (this._manual[smartBest.player]) askQ = smartBest.player;
      } else if (legalBest && this._manual[legalBest.player]) {
        askQ = legalBest.player;
      }
      if (askQ != null && !ctx.asked[askQ] && !(v.exitOnWin && s.players[askQ].won)) {
        ctx.asked[askQ] = true;
        return this._presentClaimDecisionS(askQ, discarder, tile);
      }
      // 4) AI 副露：和 > 杠 > 碰（同类按打牌者下家起顺时针第一家）；跳过手动座位
      var found = this._findClaimS(discarder, tile, this._manual);
      if (found) {
        this._finishResolveCtx();
        return this._applyClaimS(found, discarder, tile);
      }
    }
    // 5) 无人响应
    this._finishResolveCtx();
    s.phase = 'draw';
    var nxt = this._nextActive(discarder);
    s.turn = nxt >= 0 ? nxt : (discarder + 1) % 4;
    return null;
  };

  /**
   * AI 的副露选择（v3.0 JJ 幺鸡；v5.6 飞牌评估）：
   *   真杠 > 真碰 > 飞杠 > 飞碰（「真的优先，然后顺序优先」）；同类按打牌者下家起顺时针第一家。
   *   飞杠 / 飞碰必须通过 _wildClaimWorthIt 局势评估（向听变好 / 进张明显变多）才会使用幺鸡。
   *   缺门牌不能碰/杠；已和牌（血战/夹江）不再副露；skip 里的座位跳过（手动座位）。
   */
  Game.prototype._findClaimS = function (discarder, tile, skip, ignoreWorth) {
    var s = this.state;
    var v = VARIANTS[this.variant];
    var self = this;
    if (ruleOn('menqing')) return null;
    function scan(kind, wantFly) {
      var need = kind === 'gang' ? 3 : 2;
      for (var off = 1; off < 4; off++) {
        var q = (discarder + off) % 4;
        if (skip && skip[q]) continue;
        if (v.exitOnWin && s.players[q].won) continue;
        var pl = s.players[q];
        if (isMissingTileKind(tile, pl.dingque, self.variant)) continue;
        var c = countsOf(pl.hand);
        var real = Math.min(c[tile] || 0, need);
        var can = real === need || (ruleOn('flyClaim') && self.variant === 'jiajiang' && tile !== WILD_KIND && real + (c[WILD_KIND] || 0) >= need);
        if (!can) continue;
        var fly = real < need;
        if (fly !== wantFly) continue;
        if (fly && !ruleOn('flyClaim')) continue;
        // v5.6：飞碰 / 飞杠先评估局势；不值得动用幺鸡就跳过（保留幺鸡的万能变化）
        if (fly && !ignoreWorth && !self._wildClaimWorthIt(q, tile, kind)) continue;
        return { player: q, claim: kind, fly: fly };
      }
      return null;
    }
    return scan('gang', false) || scan('peng', false) || scan('gang', true) || scan('peng', true);
  };

  /**
   * 应用一次碰 / 明杠：放炮者牌河去掉最后一张；副露者手牌去掉 2/3 张；追加副露。
   * 明杠：刮风（放杠者立刻付杠者 2 分），下一事件是杠后补牌；碰：下一事件是副露者出牌。
   */
  Game.prototype._applyClaimS = function (found, discarder, tile) {
    var s = this.state;
    var q = found.player;
    var claim = found.claim;
    var fromP = s.players[discarder];
    var qP = s.players[q];
    var i;
    this._claimCount = (this._claimCount || 0) + 1;

    if (fromP.discards.length && fromP.discards[fromP.discards.length - 1] === tile) {
      fromP.discards.pop();
    } else {
      var di = fromP.discards.lastIndexOf(tile);
      if (di >= 0) fromP.discards.splice(di, 1);
    }
    var need = claim === 'gang' ? 3 : 2;
    // v3.0：真牌够就用真牌；不够时（仅夹江幺鸡）用幺鸡补足 → 飞碰 / 飞杠
    var before = countsOf(qP.hand);
    var realTake = Math.min(need, before[tile] || 0);
    var wildTake = need - realTake;
    if (wildTake > 0 && !ruleOn('flyClaim')) throw new Error('当前规则不允许飞碰 / 飞杠');
    if (wildTake > 0 && tile === WILD_KIND) wildTake = 0; // 碰/杠幺鸡本身只用真幺鸡
    for (i = 0; i < realTake; i++) {
      if (!removeOneFromHand(qP.hand, tile)) {
        throw new Error('引擎内部错误：副露用牌不在手牌里');
      }
    }
    for (i = 0; i < wildTake; i++) {
      if (!removeOneFromHand(qP.hand, WILD_KIND)) {
        throw new Error('引擎内部错误：飞碰/飞杠的幺鸡不在手牌里');
      }
    }
    var tiles = [tile]; // 弃牌算 1 张
    for (i = 0; i < realTake; i++) tiles.push(tile);
    for (i = 0; i < wildTake; i++) tiles.push(WILD_KIND);
    var fly = wildTake > 0;
    var meld = { type: claim, tiles: tiles.slice(), from: discarder };
    if (fly) meld.fly = true;
    qP.melds.push(meld);

    this._pending = null;
    this._resolveCtx = null;
    this._lastDiscardAfterGang = false;
    this._lastDrawnTile = null;
    this._lastDrawWasReplacement = false;
    s.turn = q;

    if (claim === 'gang') {
      // 刮风：放杠者立刻付杠者 2 分
      var bonus = 2;
      this._scores[discarder] -= bonus;
      this._scores[q] += bonus;
      s.players[discarder].score = this._scores[discarder];
      s.players[q].score = this._scores[q];
      s.phase = 'draw';
      this._replacement = true;
      this._skipAutoWin = false;
      this._winCheck = false;
      var evG = {
        type: 'claim', player: q, claim: 'gang', tile: tile, from: discarder,
        tiles: tiles.slice(), gangBonus: { from: discarder, to: q, points: bonus }
      };
      if (fly) evG.fly = true;
      return evG;
    }
    s.phase = 'discard';
    this._replacement = false;
    this._skipAutoWin = false;
    this._winCheck = false;
    var evP = { type: 'claim', player: q, claim: 'peng', tile: tile, from: discarder, tiles: tiles.slice() };
    if (fly) evP.fly = true;
    return evP;
  };

  /* ----------------------------- 和牌 ----------------------------- */

  /**
   * 和牌结算并继续/结束：
   *   · 点炮（selfDraw=false）：放炮者付 points；和牌张留在放炮者牌河、胜者手牌不变
   *     （与推倒胡一致；selfDraw 时 hand 已含摸入牌）。
   *   · 自摸：血战/夹江只让未和牌的玩家各付 points；血流其余三家都付。
   *   · 血战/夹江（exitOnWin）：胜者 won=true、退出；3 家已和 → 下一事件 settle；否则下一位摸牌。
   *   · 血流（xueliu）：胜者不退出、winCount++；自摸 → 下一事件由胜者再打一张（不再自动和）；
   *     点炮 → 下一位（放炮者下家）摸牌。
   */
Game.prototype._emitWinS = function (playerIdx, from, tile, selfDraw, special) {
    var s = this.state;
    var v = VARIANTS[this.variant];
    var pl = s.players[playerIdx];
    var i;
    var winCounts = countsOf(pl.hand);
    if (!selfDraw) winCounts[tile] += 1;
    var gangFlower = !!(selfDraw && this._lastDrawWasReplacement);
    var tianHu = !!(selfDraw && playerIdx === s.dealer && this._drawCounts[playerIdx] === 1 && this._claimCount === 0);
    var diHu = !!(selfDraw && playerIdx !== s.dealer && this._drawCounts[playerIdx] === 1 && this._claimCount === 0 && pl.melds.length === 0);
    var gangPao = !!(!selfDraw && this._lastDiscardAfterGang);
    var qiangGang = !!(!selfDraw && (this._robbedBuGang || (special && special.qiangGang)));
    var seaFloor = !!(selfDraw && s.wallCount === 0);
    var info = computeFan(winCounts, pl.melds, this.variant, {
      selfDraw: selfDraw, gangFlower: gangFlower, dingque: pl.dingque,
      gangPao: gangPao, qiangGang: qiangGang, seaFloor: seaFloor, tianHu: tianHu, diHu: diHu
    });
    if (!info) throw new Error('引擎内部错误：和牌但算番失败');
    var fan = info.fan;
    var rawFan = info.rawFan;
    var points = info.points;
    // v5.0：自由桌单次胡牌得分不超过当前分数；3/4 鸡喜钱（每家 16/32 喜分，提前胡牌的也要给）
    var paidPoints = points;
    var scoreCap = null;
    var xiqian = 0;
    var wcWin = 0;
    if (this.variant === 'jiajiang') {
      var scoreBefore = this._scores[playerIdx];
      if (ruleOn('freeCap') && scoreBefore > 0 && points > scoreBefore) {
        paidPoints = scoreBefore;
        scoreCap = { before: scoreBefore, from: points, to: paidPoints };
      }
      if (ruleOn('chickenGift')) {
        wcWin = countWildTiles(winCounts, pl.melds);
        if (wcWin >= 4) xiqian = 32;
        else if (wcWin === 3) xiqian = 16;
      }
    }
    var deltas = [0, 0, 0, 0];
    var payers = [];

    if (selfDraw) {
      for (i = 0; i < 4; i++) {
        if (i === playerIdx) continue;
        if (v.exitOnWin && s.players[i].won) continue; // 血战/夹江：已和牌退出者不付
        payers.push(i);
      }
      for (i = 0; i < payers.length; i++) {
        deltas[payers[i]] -= paidPoints;
        deltas[playerIdx] += paidPoints;
      }
    } else {
      deltas[from] -= paidPoints;
      deltas[playerIdx] += paidPoints;
    }
    // 3/4 鸡喜钱：其余 3 家每家出 16/32 喜分（即使已经提前和牌也要给）
    if (xiqian > 0) {
      for (i = 0; i < 4; i++) {
        if (i === playerIdx) continue;
        deltas[i] -= xiqian;
        deltas[playerIdx] += xiqian;
      }
    }
    for (i = 0; i < 4; i++) {
      this._scores[i] += deltas[i];
      s.players[i].score = this._scores[i];
    }

    pl.winCount += 1;
    if (v.exitOnWin) pl.won = true;
    if (s.winners.indexOf(playerIdx) < 0) s.winners.push(playerIdx);

    var hands = s.players.map(function (x) { return x.hand.slice(); });
    var melds = s.players.map(function (x) {
      return x.melds.map(function (m) {
        var mm = { type: m.type, tiles: m.tiles.slice(), from: m.from };
        if (m.fly) mm.fly = true;
        if (m.an) mm.an = true;
        return mm;
      });
    });
    var ev = {
      type: 'win',
      player: playerIdx,
      from: selfDraw ? null : from,
      tile: tile,
      selfDraw: selfDraw,
      hand: pl.hand.slice(),
      patterns: info.patterns.map(function (x) {
        var pp = { name: x.name, fan: x.fan };
        if (x.mult != null) pp.mult = x.mult;
        if (x.op) pp.op = true;
        return pp;
      }),
      fan: fan,
      rawFan: rawFan,
      points: points,
      paidPoints: paidPoints,
      scoreCap: scoreCap,
      xiqian: xiqian ? { chickens: wcWin, perPlayer: xiqian } : null,
      mult: info.mult || points,
      rawMult: info.rawMult || Math.pow(2, rawFan),
      shape: info.shape || null,
      operation: info.operation || null,
      deltas: deltas,
      scores: this._scores.slice(),
      winnerLeft: !!v.exitOnWin,
      winCount: pl.winCount,
      hands: hands,
      melds: melds,
      moreWinners: this._pendingWinSeats ? this._pendingWinSeats.length : 0,
      flags: { selfDraw: selfDraw, gangFlower: gangFlower, tianHu: tianHu, diHu: diHu, gangPao: gangPao, qiangGang: qiangGang, seaFloor: seaFloor }
    };
    s.lastWin = ev;

    this._pending = null;
    this._resolveCtx = null;
    this._forcedDiscard = null;
    this._replacement = false;
    this._lastDrawnTile = null;
    this._lastDrawWasReplacement = false;
    this._skipAutoWin = false;
    this._winCheck = false;
    s.turn = playerIdx; // win 事件当下 state.turn = 赢家

    if (v.exitOnWin) {
      s.phase = 'resolve'; // 过渡态：下一事件是 draw（或 settle）
      var wonCount = 0;
      for (i = 0; i < 4; i++) if (s.players[i].won) wonCount++;
      var nextSeat = this._nextActive(selfDraw ? playerIdx : from);
      if (nextSeat < 0) nextSeat = playerIdx;
      this._nextAfterWin = { turn: nextSeat, phase: 'draw' };
      if (wonCount >= 3) this._settlePending = true;
    } else {
      if (selfDraw) {
        // 血流：自摸后赢家继续（先把 14 张打掉一张；这张不自动再和）
        s.phase = 'discard';
        this._nextAfterWin = null;
      } else {
        s.phase = 'resolve';
        var ns = this._nextActive(from);
        this._nextAfterWin = { turn: ns < 0 ? (from + 1) % 4 : ns, phase: 'draw' };
      }
    }
    if (!this._pendingWinSeats || !this._pendingWinSeats.length) this._robbedBuGang = false;
    return ev;
  };

  /* ----------------------------- 终局 settle ----------------------------- */

  /**
   * 终局结算（3 家已和 或 牌墙摸完）。规则见文件头：
   *   查花猪（被查对象中仍有缺门牌者）赔每个非花猪 8 分；
   *   查大叫（被查对象中非花猪）：未听牌者赔听牌者「最大可和番数」对应分
   *   （血战/血流 3 番封顶=8，夹江 4 番封顶=16）。
   * `tenpai[i]` = 该座位是否属于「查大叫的听牌方」（已和牌 / 花猪 / 未听牌 → false）。
   * settle 的 deltas 只含本次结算；scores 为最终累计分。之后 next() 返回 null。
   */
  Game.prototype._settleEvent = function () {
    var s = this.state;
    var v = VARIANTS[this.variant];
    var i, j;
    var alreadyWon = function (idx) {
      return v.exitOnWin ? s.players[idx].won : s.players[idx].winCount > 0;
    };
    var checkSet = [];
    for (i = 0; i < 4; i++) if (!alreadyWon(i)) checkSet.push(i);

    var missing = [0, 0, 0, 0];
    var isHuazhu = [false, false, false, false];
    var tenpaiFlag = [false, false, false, false];
    var maxFanArr = [0, 0, 0, 0];

    // 1) 查花猪：被查对象里手里仍有缺门牌的（夹江排除幺鸡）
    if (ruleOn('settleCheck')) {
      for (i = 0; i < checkSet.length; i++) {
        var q = checkSet[i];
        var plq = s.players[q];
        missing[q] = countMissingTiles(plq.hand, plq.dingque, this.variant);
        if (missing[q] > 0) isHuazhu[q] = true;
      }
    }

    // 2) 听牌判定（非花猪的被查对象）：13-3mc 手牌，有活的和牌张且番数 ≥ minFan、无缺门
    for (i = 0; i < checkSet.length; i++) {
      q = checkSet[i];
      if (isHuazhu[q]) continue;
      var pl = s.players[q];
      var hc = countsOf(pl.hand);
      if (sum27(hc) !== 13 - 3 * pl.melds.length) continue;
      var rem = remainingForState(s, q);
      var a = analyze13(hc, pl.melds, this.variant, pl.dingque, rem);
      if (a.tenpai) {
        tenpaiFlag[q] = true;
        maxFanArr[q] = a.fanPotential; // 听牌时 = 所有可和活张里的最大番数
      }
    }

    var items = [];
    var deltas = [0, 0, 0, 0];
    function addItem(kind, from, to, points, reason) {
      if (points <= 0 || from === to) return;
      deltas[from] -= points;
      deltas[to] += points;
      var item = { kind: kind, from: from, to: to, points: points };
      if (reason) item.reason = reason;
      items.push(item);
    }

    if (ruleOn('settleCheck')) {
      // 查花猪：每个花猪赔每个「非花猪」玩家（含已和牌者；其他花猪不付）
      for (i = 0; i < checkSet.length; i++) {
        q = checkSet[i];
        if (!isHuazhu[q]) continue;
        for (j = 0; j < 4; j++) {
          if (j === q) continue;
          if (isHuazhu[j]) continue;
          addItem('huazhu', q, j, v.huazhuPoints, '花猪（仍有缺门牌）');
        }
      }

      // 查大叫：非花猪的被查对象中，未听牌者赔听牌者（按听牌者最大可和番数，封顶）
      var tenpaiList = [];
      var notenList = [];
      for (i = 0; i < checkSet.length; i++) {
        q = checkSet[i];
        if (isHuazhu[q]) continue;
        if (tenpaiFlag[q]) tenpaiList.push(q);
        else notenList.push(q);
      }
      for (i = 0; i < notenList.length; i++) {
        for (j = 0; j < tenpaiList.length; j++) {
          var from = notenList[i];
          var to = tenpaiList[j];
          var capFan = maxFanArr[to] > v.dajiaoCapFan ? v.dajiaoCapFan : maxFanArr[to];
          addItem('dajiao', from, to, 1 << capFan, '未听牌赔听牌（' + capFan + ' 番）');
        }
      }
    }

    // v5.0 大/小相公：大相公赔满（每家封顶倍数）；小相公赔叫（每个听牌者 16 分）
    if (ruleOn('xianggong')) {
      for (i = 0; i < 4; i++) {
        var xg = s.players[i].xianggong;
        if (xg === 'big') {
          for (j = 0; j < 4; j++) if (j !== i) addItem('xianggong_big', i, j, 1 << maxFanFor(v), '大相公赔满（封顶倍数）');
        } else if (xg === 'small') {
          for (j = 0; j < 4; j++) if (j !== i && tenpaiFlag[j]) addItem('xianggong_small', i, j, 16, '小相公赔叫（4 番）');
        }
      }
    }

    for (i = 0; i < 4; i++) {
      this._scores[i] += deltas[i];
      s.players[i].score = this._scores[i];
    }
    s.phase = 'ended';
    s.lastDiscard = null;
    this._ended = true;
    this._pending = null;
    this._resolveCtx = null;
    this._nextAfterWin = null;
    this._settlePending = false;
    this._skipAutoWin = false;
    this._winCheck = false;

    return {
      type: 'settle',
      winners: s.winners.slice(),
      deltas: deltas,
      scores: this._scores.slice(),
      items: items,
      tenpai: tenpaiFlag.slice()
    };
  };

  /* ----------------------------- 手动决策：act / autoAct ----------------------------- */

  Game.prototype._setPending = function (pending) {
    pending.chosen = null;
    this._pending = pending;
    return pending.event;
  };

  /**
   * 提交当前 pending 决策（非法参数抛 Error 且不破坏 pending，可重试）。
   * 合法 action 只记下选择，state 仍不变；下一次 next() 才应用并产出正常事件。
   *   dingque: {type:'dingque', suit:0|1|2}
   *   discard: {type:'discard', tile}
   *   claim  : {type:'claim', claim:'win'|'gang'|'peng'|'pass'}
   */
  Game.prototype.act = function (action) {
    var pend = this._pending;
    if (!pend) throw new Error('当前没有待处理的决策');
    if (pend.chosen) throw new Error('已提交决策，请先调用 next() 应用');
    if (!action || typeof action !== 'object') throw new Error('act(action) 需要一个对象参数');

    if (pend.kind === 'dingque') {
      if (action.type !== 'dingque') throw new Error("当前是定缺决策，需要 {type:'dingque', suit}");
      var suit = Number(action.suit);
      if (suit !== 0 && suit !== 1 && suit !== 2) throw new Error('定缺 suit 必须是 0/1/2（万/条/筒）');
      pend.chosen = { type: 'dingque', suit: suit };
      return this;
    }
    if (pend.kind === 'discard') {
      if (action.type !== 'discard') throw new Error("当前是打牌决策，需要 {type:'discard', tile}");
      var tile = Number(action.tile);
      if (!isFinite(tile) || Math.floor(tile) !== tile) throw new Error('弃牌 tile 非法: ' + action.tile);
      if (pend.options.legalTiles.indexOf(tile) < 0) throw new Error('当前不能打出这张牌: ' + tile);
      pend.chosen = { type: 'discard', tile: tile };
      return this;
    }
    if (pend.kind === 'claim') {
      if (action.type !== 'claim') throw new Error("当前是响应决策，需要 {type:'claim', claim:...}");
      var claim = action.claim;
      if (['win', 'gang', 'peng', 'pass'].indexOf(claim) < 0) throw new Error('未知的 claim 选项: ' + claim);
      if (claim === 'win' && !pend.options.canWin) throw new Error('当前不能和牌');
      if (claim === 'peng' && !pend.options.canPeng) throw new Error('当前不能碰');
      if (claim === 'gang' && !pend.options.canGang) throw new Error('当前不能杠');
      pend.chosen = { type: 'claim', claim: claim };
      return this;
    }
    throw new Error('未知的决策类型');
  };

  /**
   * 若当前有 pending decision，则按 recommendAction 调 act（替手动座位自动选择）。
   * 返回实际提交的 action；当前没有待处理决策时返回 null。
   */
  Game.prototype.autoAct = function () {
    if (!this._pending) return null;
    if (this._pending.chosen) throw new Error('已提交决策，请先调用 next() 应用');
    var action = this._pending.recommendAction;
    this.act(action);
    return action;
  };

  /** 把已提交的选择应用到 state；返回应产出的事件；null 表示由后续流程接管。 */
  Game.prototype._applyChosen = function () {
    var pend = this._pending;
    var chosen = pend.chosen;
    var s = this.state;
    var p = pend.player;
    this._pending = null;

    if (pend.kind === 'dingque') {
      return this._applyDingque(p, chosen.suit);
    }
    if (pend.kind === 'discard') {
      var pl = s.players[p];
      if (!removeOneFromHand(pl.hand, chosen.tile)) {
        throw new Error('引擎内部错误：决策的弃牌不在手牌里');
      }
      pl.discards.push(chosen.tile);
      s.lastDiscard = { player: p, tile: chosen.tile };
      s.phase = 'resolve';
      var nxt = this._nextActive(p);
      s.turn = nxt >= 0 ? nxt : (p + 1) % 4;
      this._lastDrawnTile = null;
      this._lastDiscardAfterGang = this._lastDrawWasReplacement;
      this._discardCount = (this._discardCount || 0) + 1;
      this._lastDrawWasReplacement = false;
      this._skipAutoWin = false;
      this._winCheck = false;
      this._resolveCtx = null;
      return { type: 'discard', player: p, tile: chosen.tile, wallCount: s.wallCount };
    }

    // claim
    var from = pend.from;
    var tile = pend.tile;
    if (chosen.claim === 'pass') {
      if (this._resolveCtx) this._resolveCtx.winDecided[p] = true;
      return this._continueResolve();
    }
    if (chosen.claim === 'win') {
      if (this._resolveCtx) {
        this._resolveCtx.winDecided[p] = true;
        this._resolveCtx.winAccepted[p] = true;
      }
      return this._continueResolve();
    }
    // 能胡却选了碰/杠：视作放弃和牌（一炮多响里让其他能胡者先结算）
    if (this._resolveCtx && this._resolveCtx.winCandidates && this._resolveCtx.winCandidates.indexOf(p) >= 0) {
      this._resolveCtx.winDecided[p] = true;
      this._resolveCtx.winAccepted[p] = false;
      return this._continueResolve();
    }
    this._finishResolveCtx();
    var ev = this._applyClaimS({ player: p, claim: chosen.claim }, from, tile);
    return ev;
  };

  /* =========================================================================
   * 6. 导出
   * ========================================================================= */

  return {
    VARIANTS: VARIANTS,
    WILD_KIND: WILD_KIND,
    KIND_NAMES: E.KIND_NAMES,
    SUIT_NAMES: SUIT_NAMES,
    scoreWin: scoreWin,
    winFan: scoreWin,
    analyzeState: analyzeState,
    recommendState: recommendState,
    evaluateDiscards: evaluateDiscards,
    setAIDifficulty: setAIDifficulty,
    getAIDifficulty: getAIDifficulty,
    AI_LEVELS: AI_LEVELS,
    setRuleOptions: setRuleOptions,
    getRuleOptions: getRuleOptions,
    RULE_DEFAULTS: RULE_DEFAULTS,
    Game: Game
  };
});
