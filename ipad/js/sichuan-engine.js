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
   * 玩法描述表（v7.0 新规：按用户提供的基础规则重做）。
   *   scoreMode : 'exp'  = 番数指数制：番型番数 + 另加番，牌型番钱 = 底注 × 2^番；
   *               'mult' = 倍数制：基本倍数 × 加番倍数 + 自摸，牌型番钱 = 底注 × 倍数。
   *   maxFan    : 默认封顶（exp 为番数、mult 为倍数）；capOptions 为可选封顶。
   *   minFan    : 起胡番数/倍数（新规均为 0）。
   *   huazhuPay : 查花猪固定赔付；0 表示按「牌型番钱公式取当前封顶」。
   *   rootScope : 根的计算范围：'physical'（含杠、四张幺鸡，沿用旧夹江口径）/
   *               'concealed'（仅手牌四归一，已杠不算）。
   */
  var VARIANTS = {
    xuezhan: {
      id: 'xuezhan', name: '血战到底',
      desc: '血战到底：平胡3 / 对对胡5 / 七对·金钩钓10 / 龙七对8 / 十八罗汉64；清一色×4、根×2、抢杠×2、杠上花×2、杠上炮×2、海底×2、自摸+1；默认20倍封顶（可选20/64/128/256）；查花猪32倍底注、查叫按最大番封顶。',
      scoreMode: 'mult', maxFan: 20, minFan: 0, capOptions: [20, 64, 128, 256],
      exitOnWin: true, maxWinners: 3, wildKind: null, huazhuPay: 32, rootScope: 'concealed'
    },
    xueliu: {
      id: 'xueliu', name: '血流成河',
      desc: '血流成河：平胡0 / 对对胡1 / 清一色·七对2 / 金钩钓·清对3 / 龙七对·清七对·清金钩钓4 / 清龙七对5；自摸、根、杠上花、杠上炮、抢杠胡、海底捞、海底炮各+1；6番封顶；查花猪32倍底注、查叫按最大番封顶。',
      scoreMode: 'exp', maxFan: 6, minFan: 0, capOptions: [6],
      exitOnWin: false, maxWinners: 4, wildKind: null, huazhuPay: 32, rootScope: 'concealed'
    },
    jiajiang: {
      id: 'jiajiang', name: '夹江 · 幺鸡麻将',
      desc: '夹江幺鸡：108张血战底子；1条=幺鸡癞子；换三张（同花色）→定缺；软/硬碰杠；平胡0 / 大对子1 / 七对·清一色2 / 清七对3 / 龙七对·清大对4 / 清龙七对5；自摸、抢杠胡、根、杠上炮、无鸡、海底捞、海底炮、金钩钓各+1，杠上花+2，天胡/地胡+3；默认6番封顶（可选5/6/7）；四癞子钱32倍即时结算。',
      scoreMode: 'exp', maxFan: 6, minFan: 0, capOptions: [5, 6, 7],
      exitOnWin: true, maxWinners: 3, wildKind: WILD_KIND, huazhuPay: 0, rootScope: 'physical'
    }
  };
  Object.freeze(VARIANTS.xuezhan);
  Object.freeze(VARIANTS.xueliu);
  Object.freeze(VARIANTS.jiajiang);
  Object.freeze(VARIANTS);

  /* =========================================================================
   * 规则开关（v7.0）：新规默认值；由 UI 在每局开始时通过 setRuleOptions 同步。
   *   保留的开关：qiangGang / anGang / multiWin / swapWild（提牌换回）/
   *   settleCheck / flyClaim / haidi / huanSanZhang / goldHook / fourWild
   *   cap + capValue：封顶开关与数值（0=用玩法默认；夹江5/6/7、血战20/64/128/256）
   *   menqing / noMinFan / xianggong 等为旧可选兼容项，新规默认关闭。
   * ========================================================================= */
  var RULE_DEFAULTS = {
    qiangGang: true, anGang: true, multiWin: true, swapWild: true,
    fourWild: true, goldHook: true, xianggong: false, settleCheck: true,
    cap: true, capValue: 0, flyClaim: true, haidi: true, huanSanZhang: true,
    menqing: false, noMinFan: true, surplusGangRefund: true,
    // v7.2 好友约局选项（默认保持 r18 行为）
    twoPlayers: false, gangMoney: true, selfDrawAddBase: false,
    tiandiHu: false, diangangHuaPao: false, tiRob: true,
    // v7.3：底分（1–10，整数；所有收付按底分缩放；默认 1 保持旧行为）
    baseScore: 1,
    // 旧版计分开关（保留键位以兼容旧配置；v7 起不再生效）
    chickenGift: false, freeCap: false
  };
  var activeRules = {};
  function setRuleOptions(o) {
    activeRules = {};
    for (var rk in RULE_DEFAULTS) activeRules[rk] = RULE_DEFAULTS[rk];
    if (o) for (var k2 in o) {
      if (!(k2 in RULE_DEFAULTS)) continue;
      if (k2 === 'capValue') activeRules[k2] = Number(o[k2]) || 0;
      else if (k2 === 'baseScore') {
        var bsc = Math.round(Number(o[k2]));
        if (!isFinite(bsc) || bsc < 1) bsc = 1;
        if (bsc > 10) bsc = 10;
        activeRules[k2] = bsc;
      } else activeRules[k2] = !!o[k2];
    }
    return getRuleOptions();
  }
  function getRuleOptions() {
    var out = {};
    for (var rk in RULE_DEFAULTS) {
      if (rk === 'capValue') out[rk] = Number(activeRules[rk]) || 0;
      else if (rk === 'baseScore') out[rk] = Math.min(10, Math.max(1, Math.round(Number(activeRules[rk])) || 1));
      else out[rk] = !!activeRules[rk];
    }
    return out;
  }
  function ruleOn(k) {
    if (k === 'capValue') return Number(activeRules[k]) || 0;
    if (k === 'baseScore') return Math.min(10, Math.max(1, Math.round(Number(activeRules[k])) || 1));
    return activeRules[k] !== undefined ? !!activeRules[k] : !!RULE_DEFAULTS[k];
  }
  setRuleOptions({});
  function maxFanFor(v) {
    if (!ruleOn('cap')) return v.scoreMode === 'mult' ? 256 : 12;
    var cv = Number(activeRules.capValue) || 0;
    if (cv > 0) return cv;
    return v.maxFan;
  }
  function minFanFor(v) { return v.minFan || 0; }
  function baseScoreNow() {
    return Math.min(10, Math.max(1, Math.round(Number(activeRules.baseScore)) || 1));
  }
  // 统一把「玩法的番数/倍数」换算成分数（底注 = 底分，默认 1）
  function scoreMoneyFor(v, fan) {
    var units = v.scoreMode === 'mult' ? Math.max(1, fan) : Math.pow(2, fan);
    return units * baseScoreNow();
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
  /** 根（血流/血战口径）：仅手牌里 4 张相同牌；已经杠出去的杠不再计根。 */
  function countRootsConcealed(counts) {
    var n = 0;
    for (var k = 0; k < PLAY_KINDS; k++) if (counts[k] === 4) n++;
    return n;
  }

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

    var standardOk = false, allTripOk = false, sevenOk = false;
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

    var allSuit = isAllOneSuit(counts, melds, variantId);
    var hasQuad = false;
    for (k = 0; k < PLAY_KINDS; k++) if (counts[k] === 4) { hasQuad = true; break; }
    var roots = v.rootScope === 'concealed' ? countRootsConcealed(counts) : countRootsPhysical(counts, melds);
    var wc = variantId === 'jiajiang' ? countWildTiles(counts, melds) : 0;
    var selfDraw = !!opts.selfDraw;
    // v7.2：点杠花当点炮时，牌虽为杠后补牌自摸，但按点炮结算，仍需计杠上花。
    var gangFlower = !!(opts.gangFlower && (selfDraw || opts.gangFlowerPao));
    var gangPao = !!(opts.gangPao && !selfDraw);
    var qiangGang = !!(opts.qiangGang && !selfDraw);
    var seaFloor = !!(opts.seaFloor && selfDraw);
    var seaPao = !!(opts.seaPao && !selfDraw);
    var tianHu = !!(opts.tianHu && selfDraw);
    var diHu = !!(opts.diHu && !selfDraw);

    // 操作名称（写进 ev.operation，供 UI / 测试显示）
    var opName;
    if (variantId === 'xuezhan') {
      if (qiangGang) opName = '抢杠';
      else if (gangPao) opName = '杠上炮';
      else if (gangFlower) opName = '杠上花';
      else if (seaFloor) opName = '海底捞月';
      else if (seaPao) opName = '海底炮';
      else if (selfDraw) opName = '自摸';
      else opName = '点炮';
    } else {
      if (tianHu) opName = '天胡';
      else if (diHu) opName = '地胡';
      else if (qiangGang) opName = '抢杠胡';
      else if (gangPao) opName = '杠上炮';
      else if (gangFlower) opName = '杠上花';
      else if (seaFloor) opName = '海底捞';
      else if (seaPao) opName = '海底炮';
      else if (selfDraw) opName = '自摸';
      else opName = '点炮';
    }

    // ===== 血战到底：倍数制 =====
    // 基本倍数 ×（清一色4 / 根2 / 抢杠2 / 杠上花2 / 杠上炮2 / 海底2）× 自摸+1，封顶为倍数。
    if (variantId === 'xuezhan') {
      // v7.2 好友约局：天地胡按 6 番（32 倍）特殊牌型，不叠加其他牌型/加番，仍受封顶。
      if (ruleOn('tiandiHu') && (tianHu || diHu)) {
        var tdName = tianHu ? '天胡' : '地胡';
        var tdRaw = 32;
        var tdMax = maxFanFor(v);
        var tdFan = tdRaw > tdMax ? tdMax : tdRaw;
        return {
          patterns: [{ name: tdName, mult: 32 }], rawFan: tdRaw, fan: tdFan,
          points: scoreMoneyFor(v, tdFan), mult: tdFan, rawMult: tdRaw,
          shape: tdName, operation: tdName, baseMult: 32, extraMult: 1,
          baseFan: 32, extraFan: 0, selfDrawBonus: 0, rawMult2: tdRaw, scoreMode: 'mult'
        };
      }
      var xc = [];
      if (standardOk) {
        if (mc === 4) {
          var allGang = true;
          for (m = 0; m < melds.length; m++) if (melds[m].type !== 'gang') { allGang = false; break; }
          xc.push(allGang ? { name: '十八罗汉', val: 64 } : { name: '金钩钓', val: 10 });
        } else if (allTripOk) {
          xc.push({ name: '对对胡', val: 5 });
        } else {
          xc.push({ name: '平胡', val: 3 });
        }
      }
      if (sevenOk) {
        // 按规则表：七对 10 番、龙七对 8 番；带四张同牌时按龙七对（二者互斥）
        xc.push(hasQuad ? { name: '龙七对', val: 8 } : { name: '七对', val: 10 });
      }
      var xb = xc[0];
      for (i = 1; i < xc.length; i++) if (xc[i].val > xb.val) xb = xc[i];
      var xPatterns = [{ name: xb.name, mult: xb.val }];
      var xProd = 1;
      if (allSuit) { xPatterns.push({ name: '清一色', mult: 4 }); xProd *= 4; }
      for (i = 0; i < roots; i++) { xPatterns.push({ name: '根', mult: 2 }); xProd *= 2; }
      if (qiangGang) { xPatterns.push({ name: '抢杠', mult: 2 }); xProd *= 2; }
      if (gangFlower) { xPatterns.push({ name: '杠上花', mult: 2 }); xProd *= 2; }
      if (gangPao) { xPatterns.push({ name: '杠上炮', mult: 2 }); xProd *= 2; }
      if (seaFloor && ruleOn('haidi')) { xPatterns.push({ name: '海底捞月', mult: 2 }); xProd *= 2; }
      if (seaPao && ruleOn('haidi')) { xPatterns.push({ name: '海底炮', mult: 2 }); xProd *= 2; }
      if (selfDraw) xPatterns.push({ name: '自摸', fan: 1 });
      var selfBaseBonus = (selfDraw && ruleOn('selfDrawAddBase')) ? 1 : 0;
      if (selfBaseBonus) xPatterns.push({ name: '自摸加底', fan: 1 });
      var xRaw = xb.val * xProd + (selfDraw ? 1 : 0) + selfBaseBonus;
      if (xRaw < minFanFor(v) && !opts.ignoreMinFan) return null;
      var xMax = maxFanFor(v);
      var xFan = xRaw > xMax ? xMax : xRaw;
      var xPts = scoreMoneyFor(v, xFan);
      return {
        patterns: xPatterns, rawFan: xRaw, fan: xFan, points: xPts,
        mult: xFan, rawMult: xRaw, shape: xb.name, operation: opName,
        baseMult: xb.val, extraMult: xProd, baseFan: xb.val, extraFan: xProd - 1, selfDrawBonus: (selfDraw ? 1 : 0) + selfBaseBonus,
        rawMult2: xRaw, scoreMode: 'mult'
      };
    }

    // ===== 夹江 / 血流：番数指数制（基本番型 + 另加番）=====
    var bc = [];
    if (standardOk) {
      if (variantId === 'xueliu') {
        if (mc === 4) bc.push(allSuit ? { name: '清金钩钓', val: 4 } : { name: '金钩钓', val: 3 });
        else if (allTripOk) bc.push(allSuit ? { name: '清对', val: 3 } : { name: '对对胡', val: 1 });
        else bc.push(allSuit ? { name: '清一色', val: 2 } : { name: '平胡', val: 0 });
      } else {
        if (allTripOk) bc.push(allSuit ? { name: '清大对', val: 4 } : { name: '大对子', val: 1 });
        else bc.push(allSuit ? { name: '清一色', val: 2 } : { name: '平胡', val: 0 });
      }
    }
    if (sevenOk) {
      if (variantId === 'xueliu') {
        bc.push(allSuit ? (hasQuad ? { name: '清龙七对', val: 5 } : { name: '清七对', val: 4 })
                        : (hasQuad ? { name: '龙七对', val: 4 } : { name: '七对', val: 2 }));
      } else {
        bc.push(allSuit ? (hasQuad ? { name: '清龙七对', val: 5 } : { name: '清七对', val: 3 })
                        : (hasQuad ? { name: '龙七对', val: 4 } : { name: '七对', val: 2 }));
      }
    }
    var bbest = bc[0];
    for (i = 1; i < bc.length; i++) if (bc[i].val > bbest.val) bbest = bc[i];
    var bp = [{ name: bbest.name, fan: bbest.val }];
    var extra = 0;
    function addF(name, n) { bp.push({ name: name, fan: n }); extra += n; }
    if (variantId === 'jiajiang') {
      // 夹江：金钩钓是另加番（+1），不是基本牌型；四癞子钱不在算番里，由 Game 即时结算。
      if (ruleOn('goldHook') && mc === 4) addF('金钩钓', 1);
      if (wc === 0) addF('无鸡', 1);
      for (i = 0; i < roots; i++) addF('根', 1);
      if (selfDraw) addF('自摸', 1);
      if (gangFlower) addF('杠上花', 2);
      if (gangPao) addF('杠上炮', 1);
      if (qiangGang) addF('抢杠胡', 1);
      if (seaFloor && ruleOn('haidi')) addF('海底捞', 1);
      if (seaPao && ruleOn('haidi')) addF('海底炮', 1);
      if (tianHu) addF('天胡', 3);
      if (diHu) addF('地胡', 3);
    } else {
      for (i = 0; i < roots; i++) addF('根', 1);
      if (selfDraw) addF('自摸', 1);
      if (gangFlower) addF('杠上花', 1);
      if (gangPao) addF('杠上炮', 1);
      if (qiangGang) addF('抢杠胡', 1);
      if (seaFloor && ruleOn('haidi')) addF('海底捞', 1);
      if (seaPao && ruleOn('haidi')) addF('海底炮', 1);
    }
    var rawFan = bbest.val + extra;
    if (rawFan < minFanFor(v) && !opts.ignoreMinFan) return null;
    var capX = maxFanFor(v);
    var fan = rawFan > capX ? capX : rawFan;
    var pts = scoreMoneyFor(v, fan);
    return {
      patterns: bp, rawFan: rawFan, fan: fan, points: pts,
      rawMult: Math.pow(2, rawFan), shape: bbest.name, operation: opName,
      baseFan: bbest.val, extraFan: extra, scoreMode: 'exp'
    };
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
      seaPao: !!o.seaPao && !o.selfDraw,
      tianHu: !!o.tianHu && !!o.selfDraw,
      diHu: !!o.diHu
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
  var AI_KEYS = ['novice', 'standard', 'expert'];
  // v7.3：AI 难度按座位独立设置；默认四家全部标准（兼容 r19 行为）。
  var aiSeatLevels = ['standard', 'standard', 'standard', 'standard'];
  function setAILevels(levels) {
    var next = ['standard', 'standard', 'standard', 'standard'];
    if (Array.isArray(levels)) {
      for (var i = 0; i < 4; i++) if (AI_LEVELS[levels[i]]) next[i] = levels[i];
    } else if (levels && typeof levels === 'object') {
      for (var j = 0; j < 4; j++) if (AI_LEVELS[levels[j]]) next[j] = levels[j];
    }
    aiSeatLevels = next;
    return aiSeatLevels.slice();
  }
  function getAILevels() { return aiSeatLevels.slice(); }
  function getAILevelFor(p) {
    var n = Number(p);
    return (n >= 0 && n < 4 && AI_LEVELS[aiSeatLevels[n]]) ? aiSeatLevels[n] : 'standard';
  }
  // 旧接口：全局设置 = 把四家都设成同一档；读取时四家相同返回该档，混合时返回 'mixed'。
  function setAIDifficulty(level) {
    if (AI_LEVELS[level]) aiSeatLevels = [level, level, level, level];
    return getAIDifficulty();
  }
  function getAIDifficulty() {
    for (var i = 1; i < 4; i++) if (aiSeatLevels[i] !== aiSeatLevels[0]) return 'mixed';
    return aiSeatLevels[0];
  }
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
      if (state.players[o] && state.players[o].inactive) continue;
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
    var pl = state.players[p];
    var k;
    var legal = [];
    // 血流：首次胡牌后不能换牌；摸到的牌若不胡/不杠，只能打这张。
    if (pl && pl.xueliuMustDiscard != null && info.counts[pl.xueliuMustDiscard] > 0 && !isMissingTileKind(pl.xueliuMustDiscard, info.dingque, state.variant)) {
      return [pl.xueliuMustDiscard];
    }
    if (info.missing > 0) {
      for (k = 0; k < PLAY_KINDS; k++) {
        if (info.counts[k] > 0 && isMissingTileKind(k, info.dingque, state.variant)) legal.push(k);
      }
    } else {
      for (k = 0; k < PLAY_KINDS; k++) {
        if (info.counts[k] <= 0) continue;
        if (state.variant === 'jiajiang' && k === WILD_KIND) continue;
        legal.push(k);
      }
      if (legal.length === 0) {
        // 极端兜底（正常不会出现）：手上只剩癞子且不能胡时，允许打出以免死锁。
        for (k = 0; k < PLAY_KINDS; k++) if (info.counts[k] > 0) legal.push(k);
      }
    }
    // 碰牌后不能马上打出刚碰的那张牌（若只剩这一种合法牌则放行，避免死锁）。
    if (pl && pl.forbidDiscard != null && legal.length > 1) {
      var filtered = legal.filter(function (x) { return x !== pl.forbidDiscard; });
      if (filtered.length) legal = filtered;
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
    var myLevel = getAILevelFor(p);
    var level = AI_LEVELS[myLevel] || AI_LEVELS.standard;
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
    return { candidates: cands, best: best, info: info, aiLevel: myLevel };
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
        aiLevel: getAILevelFor(p)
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
    this._lastReplacementSource = null;
    this._lastReplacementFrom = null;
    this._forcedDiscard = null;         // 四川未使用（保留字段便于与推倒胡对照）
    this._pending = null;
    this._resolveCtx = null;
    this._skipAutoWin = false;          // （保留字段，兼容旧注释；四川用 _winCheck 控制）
    this._winCheck = false;             // 只有「摸牌后」才允许自动自摸和牌；碰后即使牌型已和也不自动和
    this._nextAfterWin = null;          // 和牌事件之后下一事件要切换到的 {turn, phase}
    this._settlePending = false;        // 血战 3 家已和：下一次 next() 直接 settle
    this._dingqueNext = 0;              // 定缺进行到第几家（0..4）
    this._huanPlan = null;              // v7.2：手动换三张计划
    this._tiRob = null;                 // v7.2：提牌抢胡窗口
    this._pendingWinTiRob = false;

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
    // v7.2：血战 2 人对局只有 0/1 两个 active 座位；其余座位标记 inactive（won=true 便于复用跳过逻辑）。
    var twoP = !!(this.variant === 'xuezhan' && ruleOn('twoPlayers'));
    var dealer = (round - 1) % (twoP ? 2 : 4);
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
        inactive: false,
        xianggong: null,
      surrendered: false,
      xueliuMustDiscard: null,
      forbidDiscard: null
      });
    }
    if (twoP) {
      for (p = 2; p < 4; p++) {
        players[p].inactive = true;
        players[p].won = true;
        players[p].dingque = 0;
      }
    }
    // 轮流发牌，每家 13 张 → 牌墙剩 56 张
    for (n = 0; n < 13; n++) {
      for (p = 0; p < 4; p++) {
        if (twoP && p >= 2) continue;
        players[p].hand.push(this._wall.pop());
      }
    }
    for (p = 0; p < 4; p++) players[p].hand.sort(function (a, b) { return a - b; });

    // v7.2 换三张：夹江/血战必须同花色 3 张；血流任意 3 张；方向随机（顺/逆/对家）。
    // 手动座位（manualSeats）不再自动换牌：先出 huan 决策，全部选择后再统一交换。
    var huanInfo = null;
    var huanPlan = null;
    if (ruleOn('huanSanZhang')) {
      var huanDirs = ['clockwise', 'counterclockwise', 'opposite'];
      var huanOffsets = [3, 1, 2]; // 座位顺序 0→1→2→3 是逆时针：顺=上家(-1)，逆=下家(+1)，对家(+2)
      var di = Math.floor(this._rng() * 3);
      if (di < 0) di = 0;
      if (di > 2) di = 2;
      var direction = huanDirs[di];
      var offset = huanOffsets[di];
      var activeSeats = twoP ? [0, 1] : [0, 1, 2, 3];
      var sameSuit = this.variant !== 'xueliu';
      var excludeWild = this.variant === 'jiajiang';
      var give = [[], [], [], []];
      var huanSuits = [null, null, null, null];
      for (var asi = 0; asi < activeSeats.length; asi++) {
        p = activeSeats[asi];
        var hcnt = countsOf(players[p].hand);
        if (this.variant === 'jiajiang') hcnt[WILD_KIND] = 0; // 幺鸡不参与换牌
        var pool = [];
        if (!sameSuit) {
          for (var hk = 0; hk < PLAY_KINDS; hk++) {
            var hc = hcnt[hk] || 0;
            for (var hz = 0; hz < hc; hz++) pool.push(hk);
          }
        } else {
          var bestSuit = 0, bestCnt = -1;
          for (var hs = 0; hs < 3; hs++) {
            var scnt = 0;
            for (var hr = 0; hr < 9; hr++) scnt += hcnt[hs * 9 + hr] || 0;
            if (scnt > bestCnt) { bestCnt = scnt; bestSuit = hs; }
          }
          huanSuits[p] = bestSuit;
          for (var hr2 = 0; hr2 < 9; hr2++) {
            var hk2 = bestSuit * 9 + hr2;
            if (this.variant === 'jiajiang' && hk2 === WILD_KIND) continue;
            var hc2 = hcnt[hk2] || 0;
            for (var hz2 = 0; hz2 < hc2; hz2++) pool.push(hk2);
          }
        }
        pool.sort(function (a, b) {
          var ta = discardTieValue27(hcnt, a), tb = discardTieValue27(hcnt, b);
          if (ta !== tb) return ta - tb;
          return a - b;
        });
        for (var ht = 0; ht < 3; ht++) give[p].push(pool[ht]);
      }
      var manualHuan = [];
      for (var mq = 0; mq < this.manualSeats.length; mq++) {
        if (activeSeats.indexOf(this.manualSeats[mq]) >= 0) manualHuan.push(this.manualSeats[mq]);
      }
      if (manualHuan.length) {
        huanInfo = {
          suits: huanSuits, direction: direction, offset: offset, given: [[], [], [], []],
          auto: false, pending: true, twoPlayers: twoP, sameSuit: sameSuit, excludeWild: excludeWild
        };
        huanPlan = {
          seats: activeSeats, autoGive: give, suits: huanSuits, direction: direction, offset: offset,
          queue: manualHuan.slice(), chosen: {}, twoPlayers: twoP, sameSuit: sameSuit, excludeWild: excludeWild
        };
      } else {
        for (var ai = 0; ai < activeSeats.length; ai++) {
          p = activeSeats[ai];
          var hTo = twoP ? (1 - p) : ((p + offset) % 4);
          for (var hu = 0; hu < 3; hu++) {
            removeOneFromHand(players[p].hand, give[p][hu]);
            insertSorted(players[hTo].hand, give[p][hu]);
          }
        }
        for (p = 0; p < 4; p++) players[p].hand.sort(function (a, b) { return a - b; });
        huanInfo = {
          suits: huanSuits, direction: direction, offset: offset,
          given: give.map(function (arr) { return arr.slice(); }),
          auto: true, twoPlayers: twoP, sameSuit: sameSuit, excludeWild: excludeWild
        };
      }
    }

    this.state = {
      variant: this.variant,
      round: round,
      roundWind: roundWind,
      handNo: handNo,
      dealer: dealer,
      turn: 0,                 // 定缺从 0 号位开始
      phase: huanPlan ? 'huan' : 'dingque',
      wallCount: this._wall.length,
      players: players,
      lastDiscard: null,
      winners: [],
      lastWin: null,
      huanSanZhang: huanInfo,
      twoPlayers: twoP
    };
    this._huanPlan = huanPlan;

    this._ended = false;
    this._replacement = false;
    this._lastDrawnTile = null;
    this._lastDrawWasReplacement = false;
    this._lastReplacementSource = null;
    this._lastReplacementFrom = null;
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
    this._pendingWinTiRob = false;
    this._tiRob = null;
    this._robbedBuGang = false;
    this._settleByWall = false;
    this._gangPays = [];
    this._fourWildPaid = [false, false, false, false];
    this._passLock = [null, null, null, null];
    this._xueliuJustWon = null;
    this._mustDiscardDrawn = [false, false, false, false];
    this._lastDrawBeforeWild = 0;
    this._tiBusy = false;
    this._forbiddenDiscardKind = null;
    this._justPeng = false;
    var dealFourWild = this._checkFourWild();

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
      scores: this._scores.slice(),
      huanSanZhang: huanInfo,
      twoPlayers: twoP,
      fourWild: dealFourWild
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

    // v7.2：提牌抢胡窗口（在触发提牌的 draw / peng 事件之后、下一步行动之前）。
    if (this._tiRob) {
      var evRob = this._continueTiRob();
      if (evRob) return evRob;
    }

    // v7.2：手动换三张（所有手动座位提交完才统一交换）。
    if (s.phase === 'huan') {
      var evHuan = this._huanNextEvent();
      if (evHuan) return evHuan;
      s = this.state;
      if (!s || this._ended) return null;
    }

    // v5.0：一炮多响 / 一炮多抢杠 —— 依次发出其余和牌者
    if (this._pendingWinSeats && this._pendingWinSeats.length) {
      var nextWin = this._pendingWinSeats.shift();
      var evNextWin = this._emitWinS(nextWin, this._pendingWinFrom, this._pendingWinTile, false, { qiangGang: this._pendingWinQiangGang, tiRob: this._pendingWinTiRob });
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
      while (this._dingqueNext < 4 && s.players[this._dingqueNext] && s.players[this._dingqueNext].inactive) this._dingqueNext++;
      if (this._dingqueNext >= 4) { s.phase = 'draw'; s.turn = s.dealer; }
      else return this._dingqueEvent();
    }
    if (s.phase === 'resolve') {
      var ev = this._resolveEvent();
      if (ev) return ev;
    }
    if (s.phase === 'draw') {
      if (s.wallCount === 0) {
        this._settleByWall = true; // 牌墙摸完 → 流局结算（触发退杠）
        return this._settleEvent();
      }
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
      if (s.players[q].surrendered) continue;
      if (exit && s.players[q].won) continue;
      return q;
    }
    return -1;
  };

  /** 仍在打牌/可参与结算的座位数（血战/夹江：未胡且未认输；血流：未认输，胡过仍可继续）。 */
  Game.prototype._activeCount = function () {
    var s = this.state, exit = VARIANTS[this.variant].exitOnWin, n = 0;
    for (var i = 0; i < 4; i++) {
      if (s.players[i].surrendered) continue;
      if (exit && s.players[i].won) continue;
      n++;
    }
    return n;
  };

  /** 记录一次杠钱收付（流局退杠用）；只记录，不重复扣分。 */
  Game.prototype._recordGangPay = function (from, to, points, kind) {
    if (!this._gangPays) this._gangPays = [];
    this._gangPays.push({ from: from, to: to, points: points, kind: kind || 'gang' });
  };

  /**
   * 四癞子钱：夹江同一玩家手牌+副露里累计拥有 4 张幺鸡时立即结算（32×底注，其他三家各付）。
   * 每局只结算一次；返回 {player, points, deltas, scores, reason} 或 null。
   */
  Game.prototype._checkFourWild = function () {
    if (this.variant !== 'jiajiang' || !ruleOn('fourWild')) return null;
    var s = this.state;
    if (!s || !s.players) return null;
    for (var p = 0; p < 4; p++) {
      if (this._fourWildPaid[p]) continue;
      var pl = s.players[p];
      if (countWildTiles(countsOf(pl.hand), pl.melds) < 4) continue;
      this._fourWildPaid[p] = true;
      var pay = 32 * baseScoreNow(), deltas = [0, 0, 0, 0];
      for (var i = 0; i < 4; i++) {
        if (i === p) continue;
        this._scores[i] -= pay;
        this._scores[p] += pay;
        s.players[i].score = this._scores[i];
        deltas[i] -= pay;
        deltas[p] += pay;
      }
      s.players[p].score = this._scores[p];
      return { player: p, points: pay, deltas: deltas, scores: this._scores.slice(), reason: '四癞子钱（32 倍底注）' };
    }
    return null;
  };

  /**
   * 自动提牌：夹江玩家有软副露（含癞子的碰/杠）且手牌中有该组的非癞子牌时，
   * 把癞子从副露提回手牌、用真牌补进副露；可连续提，直到无牌可提。
   * 返回 { count, steps:[{mi,kind}] }，供「提牌可被抢胡」窗口按步骤回滚。
   */
  Game.prototype._autoTiS = function (p) {
    if (this.variant !== 'jiajiang' || !ruleOn('swapWild')) return null;
    var s = this.state, pl = s.players[p];
    if (!pl || pl.surrendered) return null;
    var moved = 0, steps = [];
    for (var pass = 0; pass < 8; pass++) {
      var c = countsOf(pl.hand);
      var done = false;
      for (var mi = 0; mi < pl.melds.length; mi++) {
        var md = pl.melds[mi];
        if (md.type !== 'peng' && md.type !== 'gang') continue;
        var wilds = 0, kind = null;
        for (var ti = 0; ti < md.tiles.length; ti++) {
          if (md.tiles[ti] === WILD_KIND) wilds++;
          else if (kind == null) kind = md.tiles[ti];
        }
        if (!wilds || kind == null) continue;
        if ((c[kind] || 0) <= 0) continue;
        if (!removeOneFromHand(pl.hand, kind)) continue;
        var wi = md.tiles.indexOf(WILD_KIND);
        if (wi < 0) continue;
        md.tiles[wi] = kind;
        insertSorted(pl.hand, WILD_KIND);
        if (md.tiles.indexOf(WILD_KIND) < 0) delete md.fly;
        moved++;
        steps.push({ mi: mi, kind: kind });
        done = true;
        break;
      }
      if (!done) break;
    }
    return moved ? { count: moved, steps: steps } : null;
  };

  /**
   * v7.2：提牌抢胡窗口。提牌完成后，按提牌步骤顺序找到第一张有人能胡的真牌；
   * 有则建立窗口（AI 自动接受，手动座位给出 胡/过 决策）。不满足条件直接返回。
   */
  Game.prototype._startTiRobWindowS = function (p, tiInfo) {
    if (this.variant !== 'jiajiang' || !ruleOn('tiRob')) return;
    if (!tiInfo || !tiInfo.steps || !tiInfo.steps.length) return;
    var s = this.state, v = VARIANTS[this.variant];
    // 提牌者摸牌后若本身已可自摸和牌，自摸优先，不进入抢胡窗口（杠后补牌提牌同样适用）。
    if (this._winCheck) {
      var selfFlags = this._winFlagsS(p, null, this._lastDrawnTile, true);
      if (computeFan(countsOf(s.players[p].hand), s.players[p].melds, this.variant, selfFlags)) return;
    }
    for (var k = 0; k < tiInfo.steps.length; k++) {
      var kind = tiInfo.steps[k].kind;
      var cands = [];
      for (var off = 1; off < 4; off++) {
        var q = (p + off) % 4;
        if (q === p) continue;
        if (s.players[q].surrendered) continue;
        if (v.exitOnWin && (s.players[q].won || s.players[q].inactive)) continue;
        if (this._canRonS(q, kind, { from: p, qiangGang: true, tiRob: true })) cands.push(q);
      }
      if (cands.length) {
        this._tiRob = {
          player: p, steps: tiInfo.steps, robIndex: k, tile: kind,
          candidates: cands, asked: [false, false, false, false],
          winDecided: [false, false, false, false], winAccepted: [false, false, false, false]
        };
        return;
      }
    }
  };

  /** 抢胡成立：回滚被抢步骤及之后的提牌；被抢的真牌不回到提牌者手牌。 */
  Game.prototype._undoTiForRobS = function (p, steps, robIndex) {
    var s = this.state, pl = s.players[p];
    for (var i = steps.length - 1; i >= robIndex; i--) {
      var step = steps[i];
      var md = pl.melds[step.mi];
      if (!md) continue;
      var idx = md.tiles.indexOf(step.kind);
      if (idx < 0) continue;
      md.tiles[idx] = WILD_KIND;
      md.fly = true;
      removeOneFromHand(pl.hand, WILD_KIND);
      if (i > robIndex) insertSorted(pl.hand, step.kind);
    }
    pl.hand.sort(function (a, b) { return a - b; });
  };

  /** 手动座位的提牌抢胡决策（kind 仍为 claim，tiRob=true；只允许 胡/过）。 */
  Game.prototype._presentTiRobDecisionS = function (q, from, tile) {
    var fanInfo = this._ronInfoS(q, tile, { from: from, qiangGang: true, tiRob: true });
    var options = {
      canWin: true, canPeng: false, canGang: false, canPass: true, tiRob: true,
      fan: fanInfo ? fanInfo.fan : null
    };
    var recommendAction = { type: 'claim', claim: 'win' };
    return this._setPending({
      kind: 'tirob', player: q, from: from, tile: tile,
      options: options, recommendAction: recommendAction,
      event: {
        type: 'decision', kind: 'claim', tiRob: true, player: q, from: from, tile: tile,
        options: options, recommendAction: recommendAction
      }
    });
  };

  /** 推进抢胡窗口：AI 自动接受；手动座位逐个询问；全部过则保留提牌。 */
  Game.prototype._continueTiRob = function () {
    var ctx = this._tiRob;
    if (!ctx) return null;
    var s = this.state, i, q;
    for (i = 0; i < ctx.candidates.length; i++) {
      q = ctx.candidates[i];
      if (ctx.winDecided[q]) continue;
      if (this._manual[q]) {
        if (ctx.asked[q]) continue;
        ctx.asked[q] = true;
        return this._presentTiRobDecisionS(q, ctx.player, ctx.tile);
      }
      ctx.winDecided[q] = true;
      ctx.winAccepted[q] = true;
    }
    var accepted = [];
    for (i = 0; i < ctx.candidates.length; i++) {
      q = ctx.candidates[i];
      if (ctx.winAccepted[q]) accepted.push(q);
    }
    if (!ruleOn('multiWin')) accepted = accepted.slice(0, 1);
    this._tiRob = null;
    if (!accepted.length) return null;
    this._undoTiForRobS(ctx.player, ctx.steps, ctx.robIndex);
    // 被抢的提牌真牌按“离手”记入提牌者牌河，保证牌张守恒（手牌/副露/牌河/牌墙=108）。
    s.players[ctx.player].discards.push(ctx.tile);
    if (accepted.length > 1) {
      this._pendingWinSeats = accepted.slice(1);
      this._pendingWinFrom = ctx.player;
      this._pendingWinTile = ctx.tile;
      this._pendingWinQiangGang = true;
      this._pendingWinTiRob = true;
    }
    return this._emitWinS(accepted[0], ctx.player, ctx.tile, false, { qiangGang: true, tiRob: true });
  };

  /** 认输：该玩家退出所有摸打/副露/收付，直到本局结束。 */
  Game.prototype.surrender = function (playerIdx) {
    var s = this.state;
    var p = Number(playerIdx);
    if (!s || this._ended || !s.players || !s.players[p]) throw new Error('认输：非法座位');
    var pl = s.players[p];
    if (pl.surrendered || pl.won) return false;
    pl.surrendered = true;
    this._passLock[p] = null;
    this._mustDiscardDrawn[p] = false;
    if (this._pending && this._pending.player === p) {
      this._pending = null;
    }
    var v = VARIANTS[this.variant];
    var out = 0;
    for (var i = 0; i < 4; i++) if (s.players[i].won || s.players[i].surrendered) out++;
    if (this._activeCount() <= 1) {
      this._settlePending = true;
      this._settleByWall = false;
    }
    var nxt = this._nextActive(p);
    if (!this._pending && (s.phase === 'discard' || s.phase === 'draw') && s.turn === p && nxt >= 0) {
      s.turn = nxt;
      s.phase = 'draw';
    }
    return true;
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

  /* ----------------------------- v7.2：手动换三张 ----------------------------- */
  Game.prototype._huanNextEvent = function () {
    var plan = this._huanPlan;
    var s = this.state;
    if (!plan) { s.phase = 'dingque'; return null; }
    if (plan.queue.length) {
      var p = plan.queue[0];
      var rec = (plan.autoGive[p] || []).slice();
      var options = {
        need: 3, sameSuit: plan.sameSuit, excludeWild: plan.excludeWild,
        suits: plan.sameSuit ? [0, 1, 2] : null,
        direction: plan.direction, offset: plan.offset, twoPlayers: plan.twoPlayers,
        recommend: rec.slice()
      };
      var recommendAction = { type: 'huan', tiles: rec.slice() };
      return this._setPending({
        kind: 'huan', player: p, options: options, recommendAction: recommendAction,
        event: { type: 'decision', kind: 'huan', player: p, options: options, recommendAction: recommendAction }
      });
    }
    return this._applyHuanPlanS();
  };

  Game.prototype._applyHuanPlanS = function () {
    var plan = this._huanPlan;
    var s = this.state;
    if (!plan) return null;
    var gives = [[], [], [], []];
    var i, p;
    for (i = 0; i < plan.seats.length; i++) {
      p = plan.seats[i];
      gives[p] = plan.chosen[p] ? plan.chosen[p].slice() : (plan.autoGive[p] || []).slice();
    }
    for (i = 0; i < plan.seats.length; i++) {
      p = plan.seats[i];
      for (var t = 0; t < 3; t++) {
        if (!removeOneFromHand(s.players[p].hand, gives[p][t])) throw new Error('换三张：手牌数量不足（内部错误）');
      }
    }
    for (i = 0; i < plan.seats.length; i++) {
      p = plan.seats[i];
      var to = plan.twoPlayers ? (1 - p) : ((p + plan.offset) % 4);
      for (var u = 0; u < 3; u++) insertSorted(s.players[to].hand, gives[p][u]);
    }
    for (p = 0; p < 4; p++) s.players[p].hand.sort(function (a, b) { return a - b; });
    s.huanSanZhang = {
      suits: plan.suits, direction: plan.direction, offset: plan.offset,
      given: gives, auto: false, twoPlayers: plan.twoPlayers,
      sameSuit: plan.sameSuit, excludeWild: plan.excludeWild
    };
    s.phase = 'dingque';
    this._dingqueNext = 0;
    this._huanPlan = null;
    var four = this._checkFourWild();
    return {
      type: 'huan', direction: plan.direction, offset: plan.offset, suits: plan.suits,
      given: gives, hands: s.players.map(function (pl) { return pl.hand.slice(); }),
      auto: false, twoPlayers: plan.twoPlayers, fourWild: four
    };
  };

  Game.prototype._validateHuanTilesS = function (p, tiles) {
    var plan = this._huanPlan;
    if (!plan) throw new Error('当前没有换三张计划');
    if (!Array.isArray(tiles) || tiles.length !== 3) throw new Error('换三张必须正好选 3 张牌');
    var c = countsOf(this.state.players[p].hand);
    var want = {};
    for (var i = 0; i < 3; i++) {
      var k = Number(tiles[i]);
      if (!isFinite(k) || Math.floor(k) !== k || k < 0 || k >= PLAY_KINDS) throw new Error('换三张牌非法: ' + tiles[i]);
      want[k] = (want[k] || 0) + 1;
      if ((c[k] || 0) < want[k]) throw new Error('换三张：手牌里没有足够的 ' + (E.KIND_NAMES[k] || k));
      if (plan.excludeWild && k === WILD_KIND) throw new Error('换三张：幺鸡不能参与换牌');
    }
    if (plan.sameSuit) {
      var suit0 = Math.floor(Number(tiles[0]) / 9);
      for (var j = 1; j < 3; j++) {
        if (Math.floor(Number(tiles[j]) / 9) !== suit0) throw new Error('换三张：必须选同一花色的 3 张牌');
      }
    }
    return true;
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
    if (this._wall.length === 0) {
      this._settleByWall = true;
      return this._settleEvent();
    }
    var pl = s.players[p];
    // 玩家下一次操作（摸牌）→ 先弃后胡的「过牌锁」解除
    this._passLock[p] = null;
    pl.forbidDiscard = null;
    this._justPeng = false;
    var beforeWild = 0;
    if (this.variant === 'jiajiang') beforeWild = countsOf(pl.hand)[WILD_KIND] || 0;
    var tile = this._wall.pop();
    this._drawCounts[p] = (this._drawCounts[p] || 0) + 1;
    insertSorted(pl.hand, tile);
    // v7：血流首次胡牌后不能换牌；摸到的牌只能原样打出（若胡/杠则由后续流程处理）
    pl.xueliuMustDiscard = (this.variant === 'xueliu' && pl.winCount > 0) ? tile : null;

    // 提牌：摸牌后若有软副露可提，自动连续提（把癞子提回手牌）。
    var tiDraw = this._autoTiS(p);
    var swapWild = !!(tiDraw && tiDraw.count);
    s.wallCount = this._wall.length;
    s.phase = 'discard';
    s.lastDiscard = null;
    var replacement = this._replacement;
    this._replacement = false;
    this._lastReplacementFrom = replacement ? this._lastReplacementSource : null;
    this._lastReplacementSource = null;
    this._lastDrawnTile = tile;
    this._lastDrawBeforeWild = beforeWild;
    this._lastDrawWasReplacement = replacement;
    this._lastDiscardAfterGang = false;
    this._forcedDiscard = null;
    this._resolveCtx = null;
    this._winCheck = true; // 摸牌之后才允许自动自摸和牌
    var four = this._checkFourWild();
    if (tiDraw) this._startTiRobWindowS(p, tiDraw);
    return { type: 'draw', player: p, tile: tile, replacement: replacement, wallCount: s.wallCount, swapWild: swapWild, swapTile: swapWild ? tile : null, fourWild: four, ti: tiDraw || undefined };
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
  if (s.wallCount <= 0) return null; // 牌墙为 0 / 摸到最后一张后不能再开杠
  // 血战：碰后若可补杠/暗杠，须等下次自己摸牌才能杠。
  if (this.variant === 'xuezhan' && this._justPeng) return null;
  var k, mi;
  for (k = 0; k < PLAY_KINDS; k++) {
    if (k === WILD_KIND || (c[k] || 0) < 4) continue;
    // 血流首次胡牌后：开杠后仍须听牌且听张不变
    if (this.variant === 'xueliu' && pl.winCount > 0 && !this._xueliuGangAllowedS(p, 'an', k, -1)) continue;
    return this._doAnGangS(p, k);
  }
  for (mi = 0; mi < pl.melds.length; mi++) {
    var md = pl.melds[mi];
    if (md.type !== 'peng') continue;
    var t = md.tiles[0];
    if (t === WILD_KIND || (c[t] || 0) < 1) continue;
    if (this.variant === 'xueliu' && pl.winCount > 0 && !this._xueliuGangAllowedS(p, 'bu', t, mi)) continue;
    return this._doBuGangS(p, mi, t);
  }
  return null;
};

/**
 * 血流首次胡牌后的开杠条件：开杠后仍听牌、且听张集合与开杠前完全一致（未换听）。
 * 仅用于自摸后的暗杠/补杠（自动杠）；牌河副露杠暂不开放。
 */
Game.prototype._xueliuGangAllowedS = function (p, kind, t, mi) {
  var s = this.state, pl = s.players[p];
  function tilesOf(counts) {
    var out = [];
    for (var k = 0; k < PLAY_KINDS; k++) for (var i = 0; i < (counts[k] || 0); i++) out.push(k);
    return out;
  }
  function meldsCopy() {
    return pl.melds.map(function (m) {
      var mm = { type: m.type, tiles: m.tiles.slice(), from: m.from };
      if (m.an) mm.an = true;
      if (m.fly) mm.fly = true;
      return mm;
    });
  }
  function waitsFor(counts, melds) {
    var cs = JSON.parse(JSON.stringify(s));
    cs.players[p].hand = tilesOf(counts);
    cs.players[p].melds = melds;
    var rem = remainingForState(cs, p);
    var a = analyze13(counts, melds, 'xueliu', pl.dingque, rem);
    return a && a.tenpai ? a.waits.slice().sort(function (a, b) { return a - b; }) : null;
  }
  var now = countsOf(pl.hand);
  // 开杠前（摸牌前）的听张：去掉本次摸到的牌
  var beforeCounts = now.slice();
  var drawn = this._lastDrawnTile;
  if (drawn != null && beforeCounts[drawn] > 0) beforeCounts[drawn]--;
  var beforeWaits = waitsFor(beforeCounts, meldsCopy());
  if (!beforeWaits) return false;
  var afterCounts = now.slice();
  var afterMelds = meldsCopy();
  if (kind === 'an') {
    if (afterCounts[t] < 4) return false;
    afterCounts[t] -= 4;
    afterMelds.push({ type: 'gang', tiles: [t, t, t, t], from: null, an: true });
  } else {
    if (afterCounts[t] < 1) return false;
    afterCounts[t] -= 1;
    var md = afterMelds[mi];
    if (!md || md.type !== 'peng') return false;
    md.type = 'gang';
    md.tiles.push(t);
  }
  var afterWaits = waitsFor(afterCounts, afterMelds);
  if (!afterWaits) return false;
  if (afterWaits.length !== beforeWaits.length) return false;
  for (var i = 0; i < beforeWaits.length; i++) if (beforeWaits[i] !== afterWaits[i]) return false;
  return true;
};

Game.prototype._doAnGangS = function (p, t) {
  var s = this.state, pl = s.players[p], i;
  var v = VARIANTS[this.variant];
  for (i = 0; i < 4; i++) removeOneFromHand(pl.hand, t);
  pl.melds.push({ type: 'gang', tiles: [t, t, t, t], from: null, an: true });
  this._claimCount = (this._claimCount || 0) + 1;
  pl.xueliuMustDiscard = null;
  pl.forbidDiscard = null;
  if (this._passLock) this._passLock[p] = null;
  // 暗杠 2 倍底注：血流向其他三家收；血战/夹江向其他未胡牌且未认输的玩家收。
  var gm = this.variant !== 'xuezhan' || ruleOn('gangMoney');
  var pay = 2 * baseScoreNow();
  var payers = [];
  if (gm) {
    for (i = 0; i < 4; i++) {
      if (i === p) continue;
      if (this.variant !== 'xueliu' && (s.players[i].won || s.players[i].surrendered)) continue;
      payers.push(i);
      this._scores[i] -= pay; this._scores[p] += pay;
      s.players[i].score = this._scores[i];
      this._recordGangPay(i, p, pay, 'an');
    }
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
  var four = this._checkFourWild();
  var deltas = [0, 0, 0, 0];
  for (i = 0; i < payers.length; i++) { deltas[payers[i]] -= pay; deltas[p] += pay; }
  return {
    type: 'gang', player: p, gangKind: 'an', tile: t, tiles: [t, t, t, t],
    meldIndex: pl.melds.length - 1, gangPay: payers.map(function (x) { return { from: x, points: pay }; }),
    deltas: deltas, scores: this._scores.slice(), wallCount: s.wallCount, fourWild: four
  };
};

Game.prototype._doBuGangS = function (p, mi, t) {
  var s = this.state, pl = s.players[p], i, off, q;
  var v = VARIANTS[this.variant];
  var md0 = pl.melds[mi];
  // 先看抢杠胡：其他仍在局的玩家能否胡这张补杠牌；只抢补杠，可被多人抢。
  var robbers = [];
  if (ruleOn('qiangGang')) {
    for (off = 1; off < 4; off++) {
      q = (p + off) % 4;
      if (s.players[q].surrendered) continue;
      if (v.exitOnWin && s.players[q].won) continue;
      if (this._canRonS(q, t, { qiangGang: true, from: p })) robbers.push(q);
    }
  }
  if (robbers.length) {
    // 补杠被抢：杠不成立；这张牌按弃牌处理（→ 一炮多响，抢杠胡加番；杠钱不算）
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
    pl.forbidDiscard = null;
    return { type: 'discard', player: p, tile: t, wallCount: s.wallCount, robbedGang: true };
  }
  // 正常补杠：手牌 1 张加进碰副露 → 杠。
  removeOneFromHand(pl.hand, t);
  var md = pl.melds[mi];
  md.type = 'gang';
  md.tiles.push(t);
  this._claimCount = (this._claimCount || 0) + 1;
  // v7.2：补杠后的提牌延后到补牌摸入后执行（摸牌事件里统一做，可被抢胡）。
  var tiBu = null;
  pl.xueliuMustDiscard = null;
  pl.forbidDiscard = null;
  if (this._passLock) this._passLock[p] = null;
  var pay = 1 * baseScoreNow();
  var payers = [];
  if (this.variant === 'xueliu') {
    // 血流：补杠 1 倍底注，只向「放碰玩家」（碰这张牌的来源）收。
    if (md.from != null && md.from !== p) payers.push(md.from);
  } else if (this.variant === 'jiajiang') {
    // 夹江：补杠向其他三家收（即使已胡/认输也按规则收）。
    for (i = 0; i < 4; i++) if (i !== p) payers.push(i);
  } else {
    // 血战：向其他未胡牌且未认输的玩家收。
    for (i = 0; i < 4; i++) if (i !== p && !s.players[i].won && !s.players[i].surrendered) payers.push(i);
  }
  if (this.variant === 'xuezhan' && !ruleOn('gangMoney')) payers = [];
  var deltas = [0, 0, 0, 0];
  for (i = 0; i < payers.length; i++) {
    var fromQ = payers[i];
    deltas[fromQ] -= pay; deltas[p] += pay;
    this._scores[fromQ] -= pay; this._scores[p] += pay;
    s.players[fromQ].score = this._scores[fromQ];
    this._recordGangPay(fromQ, p, pay, 'bu');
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
  var four = this._checkFourWild();
  return {
    type: 'gang', player: p, gangKind: 'bu', tile: t, tiles: pl.melds[mi].tiles.slice(),
    meldIndex: mi, gangPay: payers.map(function (x) { return { from: x, points: pay }; }),
    deltas: deltas, scores: this._scores.slice(), wallCount: s.wallCount, fourWild: four, ti: tiBu || undefined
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
      var selfFlags = this._winFlagsS(p, null, this._lastDrawnTile, true);
      var winInfo = computeFan(countsOf(pl.hand), pl.melds, this.variant, selfFlags);
      if (winInfo) return this._emitWinS(p, null, this._lastDrawnTile, true);
    }

  // v5.0：暗杠 / 补杠（自动执行；补杠被抢则上面 rob 流程会返回 robbedGang discard）
  var gangEv = this._autoGangS(p);
  if (gangEv) return gangEv;

    // 血流：首次胡牌后不能换牌/换听；摸到的牌若不胡/不开杠，系统自动打出。
    if (this.variant === 'xueliu' && pl.winCount > 0 && pl.xueliuMustDiscard != null) {
      var autoTile = pl.xueliuMustDiscard;
      if (removeOneFromHand(pl.hand, autoTile)) {
        pl.discards.push(autoTile);
        s.lastDiscard = { player: p, tile: autoTile };
        s.phase = 'resolve';
        var autoNxt = this._nextActive(p);
        s.turn = autoNxt >= 0 ? autoNxt : (p + 1) % 4;
        this._lastDrawnTile = null;
        this._lastDiscardAfterGang = this._lastDrawWasReplacement;
        this._discardCount = (this._discardCount || 0) + 1;
        this._lastDrawWasReplacement = false;
        this._skipAutoWin = false;
        this._winCheck = false;
        this._resolveCtx = null;
        this._pending = null;
        pl.xueliuMustDiscard = null;
        pl.forbidDiscard = null;
        if (this._passLock) this._passLock[p] = null;
        this._justPeng = false;
        return { type: 'discard', player: p, tile: autoTile, wallCount: s.wallCount, auto: true };
      }
    }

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
    pl.xueliuMustDiscard = null;
    pl.forbidDiscard = null;
    if (this._passLock) this._passLock[p] = null;
    this._justPeng = false;
    return { type: 'discard', player: p, tile: tile, wallCount: s.wallCount };
  };

  /* ----------------------------- 响应弃牌（和 > 杠 > 碰 > 过） ----------------------------- */

  /** 某玩家能否点炮和这张牌（牌型 + 缺门 + 番数门槛）。 */
  /** 统一计算「若现在和这张牌」的规则 flags（_emitWinS / 点炮检查 / 自摸检查共用）。 */
  Game.prototype._winFlagsS = function (playerIdx, from, tile, selfDraw, special) {
    var s = this.state;
    var pl = s.players[playerIdx];
    var gangFlower = !!(selfDraw && this._lastDrawWasReplacement);
    var tianHu = !!(selfDraw && playerIdx === s.dealer && this._drawCounts[playerIdx] === 1 && this._claimCount === 0);
    var diHu = !!(!selfDraw && playerIdx !== s.dealer && from === s.dealer && this._discardCount === 1 && this._claimCount === 0 && pl.melds.length === 0 && !(special && special.tiRob));
    var qiangGang = !!(!selfDraw && (this._robbedBuGang || (special && special.qiangGang)));
    var gangPao = !!(!selfDraw && this._lastDiscardAfterGang && !qiangGang);
    var seaFloor = !!(selfDraw && s.wallCount === 0);
    var seaPao = !!(!selfDraw && s.wallCount === 0 && !qiangGang);
    return {
      selfDraw: !!selfDraw, gangFlower: gangFlower, dingque: pl.dingque,
      gangPao: gangPao, qiangGang: qiangGang, seaFloor: seaFloor, seaPao: seaPao,
      tianHu: tianHu, diHu: diHu
    };
  };

  Game.prototype._ronInfoS = function (q, tile, extra) {
    var s = this.state;
    var pl = s.players[q];
    var c = countsOf(pl.hand);
    c[tile]++;
    if (sum27(c) !== 14 - 3 * pl.melds.length) return null;
    var from = (extra && extra.from != null) ? extra.from : (s.lastDiscard ? s.lastDiscard.player : null);
    var flags = this._winFlagsS(q, from, tile, false, extra || {});
    return computeFan(c, pl.melds, this.variant, flags);
  };

  /** 某玩家能否点炮和这张牌（牌型 + 缺门 + 先弃后胡过牌锁）。 */
  Game.prototype._canRonS = function (q, tile, extra) {
    var s = this.state;
    var pl = s.players[q];
    if (!pl || pl.surrendered) return false;
    if (VARIANTS[this.variant].exitOnWin && pl.won) return false;
    var info = this._ronInfoS(q, tile, extra);
    if (!info) return false;
    // 先弃后胡：过掉的牌，在自己下一次操作前，只能胡更高番（同番/更低番不可胡）。
    if (this.variant !== 'xueliu') {
      var lock = this._passLock ? this._passLock[q] : null;
      if (lock && info.fan <= lock.fan) return false;
    }
    return true;
  };

  /**
   * 手动座位对这张弃牌的合法选项（只判合法，不看「要不要」）：
   * { canWin, canPeng, canGang, canPass:true }。牌墙空时只允许和牌。
   * 缺门牌不能碰/杠（夹江幺鸡豁免）。v3.0：JJ 幺鸡可「飞碰/飞杠」——真牌不够时用幺鸡补足
   * （碰需手牌 2 张、杠需手牌 3 张，弃牌算 1 张；有 2 张真牌时仍优先用真牌）。
   */
  /**
   * 副露合法性（v7）：
   *   · 硬碰/硬杠：2/3 张本牌；
   *   · 软碰：至少 1 张本牌 + 最多 1 张癞子（0 真 + 2 癞不允许）；
   *   · 软杠：至少 1 张本牌 + 最多 2 张癞子（3 真 0 癞、2 真 1 癞、1 真 2 癞；0 真 3 癞不允许）；
   *   · 1 条（癞子）不能当作自身牌参与碰/杠 → 打出的 1 条不能被碰/杠；
   *   · 血流首次胡牌后不能碰；本实现为稳妥起见，胡后暂不接受任何副露（开杠保留由自动杠另行处理）。
   */
  Game.prototype._claimInfoS = function (q, tile, claim) {
    var s = this.state;
    var pl = s.players[q];
    var v = VARIANTS[this.variant];
    var out = { legal: false, real: 0, wildNeed: 0, fly: false, hard: false, need: claim === 'gang' ? 3 : 2 };
    if (!pl || pl.surrendered) return out;
    if (v.exitOnWin && pl.won) return out;
    if (ruleOn('menqing')) return out;
    if (s.wallCount <= 0 || isMissingTileKind(tile, pl.dingque, this.variant)) return out;
    // 夹江：1 条是癞子，不能当自身牌被碰/杠
    if (this.variant === 'jiajiang' && tile === WILD_KIND) return out;
    // 血流：首次胡牌后不能碰；胡后的杠需要「开杠后仍听牌且未换听」，本实现暂不放行牌河副露杠
    if (this.variant === 'xueliu' && pl.winCount > 0) return out;
    var c = countsOf(pl.hand);
    var need = out.need;
    var real = Math.min(c[tile] || 0, need);
    var wildNeed = need - real;
    out.real = real;
    out.wildNeed = wildNeed;
    out.fly = wildNeed > 0;
    out.hard = wildNeed === 0;
    if (wildNeed === 0) {
      out.legal = true;
    } else if (this.variant === 'jiajiang' && ruleOn('flyClaim') && real >= 1 &&
               wildNeed <= (claim === 'gang' ? 2 : 1) && (c[WILD_KIND] || 0) >= wildNeed) {
      out.legal = true;
    }
    return out;
  };

  Game.prototype._canClaimS = function (q, tile, claim) {
    return this._claimInfoS(q, tile, claim).legal;
  };

  Game.prototype._claimOptionsS = function (q, tile) {
    var s = this.state;
    var pl = s.players[q];
    var opts = { canWin: this._canRonS(q, tile), canPeng: false, canGang: false, canPass: true };
    if (s.wallCount > 0 && !isMissingTileKind(tile, pl.dingque, this.variant)) {
      opts.canPeng = this._canClaimS(q, tile, 'peng');
      opts.canGang = this._canClaimS(q, tile, 'gang');
      // v7.2：该碰/杠是否为软副露（带幺鸡），供 UI 显示 软碰/软杠 或 硬碰/硬杠。
      opts.pengFly = !!(opts.canPeng && this._claimInfoS(q, tile, 'peng').fly);
      opts.gangFly = !!(opts.canGang && this._claimInfoS(q, tile, 'gang').fly);
    }
    if (opts.canWin) {
      // 血战：牌墙剩余 ≤4 张时能胡必胡；血流：非首次胡牌能胡必胡。
      // 夹江：最后两张癞子的「能胡必胡」只发生在自摸，引擎已自动和牌；牌河胡仍可选过。
      if (this.variant === 'xuezhan' && s.wallCount <= 4) opts.canPass = false;
      if (this.variant === 'xueliu' && pl.winCount > 0) opts.canPass = false;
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

  /**
   * AI / 人类建议（v7）：
   *   · 胡 > 硬杠 > 硬碰 > 软杠 > 软碰；软副露须过「值不值得动用幺鸡」评估。
   *   · AI 硬规则：一次副露最多使用 1 张癞子；需要 2 张癞子的软杠只保留给人类选择，AI 不会推荐/执行。
   */
  Game.prototype._recommendClaimS = function (q, tile, opts) {
    if (opts.canWin) return { type: 'claim', claim: 'win' };
    var pl = this.state.players[q], c = countsOf(pl.hand);
    var gi = this._claimInfoS(q, tile, 'gang');
    if (opts.canGang && gi.legal) {
      if (gi.wildNeed === 0) return { type: 'claim', claim: 'gang' };
      if (gi.wildNeed <= 1 && this._wildClaimWorthIt(q, tile, 'gang')) return { type: 'claim', claim: 'gang' };
    }
    var pi = this._claimInfoS(q, tile, 'peng');
    if (opts.canPeng && pi.legal) {
      if (pi.wildNeed === 0) return { type: 'claim', claim: 'peng' };
      if (pi.wildNeed <= 1 && this._wildClaimWorthIt(q, tile, 'peng')) return { type: 'claim', claim: 'peng' };
    }
    return { type: 'claim', claim: 'pass' };
  };

  /** 手动座位响应弃牌的 claim decision（state 不变）。 */
  Game.prototype._presentClaimDecisionS = function (q, discarder, tile) {
    var opts = this._claimOptionsS(q, tile);
    var recommendAction;
    if (opts.canWin) recommendAction = { type: 'claim', claim: 'win' };
    else {
      var skip = [false, false, false, false];
      for (var i = 0; i < 4; i++) if (this._manual[i] && i !== q) skip[i] = true;
      // 与 AI 同口径（AI 不会同时用 2/3 张癞子）；人类仍可通过 options 选择使用 2 张癞子的软杠
      var best = this._findClaimS(discarder, tile, skip, false, true);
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
        if (s.players[q].surrendered) continue;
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
        this._pendingWinTiRob = false;
      }
      return this._emitWinS(accepted[0], discarder, tile, false);
    }
    // 3) 副露：按规则优先级（硬杠 > 硬碰 > 软杠 > 软碰），候选逐个处理：
    //    · 人类候选 → 询问（一次 decision 同时给碰/杠/过）；
    //    · AI 候选 → 硬副露直接做；软副露须「值得」且一次最多用 1 张癞子（wildNeed>1 直接过）；
    //    · 已问过的人类跳过；候选都不成立才进入无人响应。
    if (s.wallCount > 0) {
      var claimSkip = [false, false, false, false];
      for (i = 0; i < 4; i++) if (this._manual[i] && ctx.asked[i]) claimSkip[i] = true;
      var cands = this._claimCandidatesS(discarder, tile, claimSkip, true, false);
      for (var ci = 0; ci < cands.length; ci++) {
        var cand = cands[ci];
        if (this._manual[cand.player]) {
          if (ctx.asked[cand.player]) continue;
          ctx.asked[cand.player] = true;
          return this._presentClaimDecisionS(cand.player, discarder, tile);
        }
        if (cand.fly) {
          if (cand.wildNeed > 1) continue; // AI 一条龙硬规则：不同时用 2/3 张癞子
          if (!this._wildClaimWorthIt(cand.player, tile, cand.claim)) continue;
        }
        this._finishResolveCtx();
        return this._applyClaimS({ player: cand.player, claim: cand.claim, fly: cand.fly }, discarder, tile);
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
   * 副露候选（按规则优先级排序）：
   *   硬杠 > 硬碰 > 软杠（本牌多优先，本牌相同按出牌者逆时针座位）> 软碰。
   *   v7：软碰最多 1 癞（至少 1 真）；软杠最多 2 癞（至少 1 真）；1 条不能被碰/杠。
   *   forAI=true 时额外套用 AI 硬规则：一次副露最多 1 张癞子（wildNeed>1 的软杠跳过）。
   *   ignoreWorth=true 时不做「值不值得」评估（供人类选项/合法性枚举用）。
   */
  Game.prototype._claimCandidatesS = function (discarder, tile, skip, ignoreWorth, forAI) {
    var s = this.state;
    var v = VARIANTS[this.variant];
    var self = this;
    var out = [];
    function collect(kind, wantFly) {
      var list = [];
      for (var off = 1; off < 4; off++) {
        var q = (discarder + off) % 4;
        if (skip && skip[q]) continue;
        var pl = s.players[q];
        if (pl.surrendered) continue;
        if (v.exitOnWin && pl.won) continue;
        var info = self._claimInfoS(q, tile, kind);
        if (!info.legal) continue;
        if (info.fly !== wantFly) continue;
        if (info.fly) {
          if (!ruleOn('flyClaim')) continue;
          if (forAI && info.wildNeed > 1) continue; // AI 极简硬规则：不一次用 2/3 张癞子
          if (!ignoreWorth && !self._wildClaimWorthIt(q, tile, kind)) continue;
        }
        list.push({ player: q, claim: kind, fly: info.fly, wildNeed: info.wildNeed, realCount: info.real, seatOrder: off });
      }
      list.sort(function (a, b) {
        if (kind === 'gang' && wantFly && a.realCount !== b.realCount) return b.realCount - a.realCount;
        return a.seatOrder - b.seatOrder;
      });
      return list;
    }
    out = out.concat(collect('gang', false), collect('peng', false), collect('gang', true), collect('peng', true));
    return out;
  };

  Game.prototype._findClaimS = function (discarder, tile, skip, ignoreWorth, forAI) {
    var c = this._claimCandidatesS(discarder, tile, skip, ignoreWorth, forAI === undefined ? true : forAI);
    return c.length ? c[0] : null;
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
    var v = VARIANTS[this.variant];
    var i;
    var info = this._claimInfoS(q, tile, claim);
    if (!info.legal) throw new Error('当前不能' + (claim === 'gang' ? '杠' : '碰') + '这张牌');
    this._claimCount = (this._claimCount || 0) + 1;

    if (fromP.discards.length && fromP.discards[fromP.discards.length - 1] === tile) {
      fromP.discards.pop();
    } else {
      var di = fromP.discards.lastIndexOf(tile);
      if (di >= 0) fromP.discards.splice(di, 1);
    }
    var need = claim === 'gang' ? 3 : 2;
    var before = countsOf(qP.hand);
    var realTake = Math.min(need, before[tile] || 0);
    var wildTake = need - realTake;
    if (wildTake > 0 && this.variant !== 'jiajiang') throw new Error('引擎内部错误：非夹江出现软副露');
    if (wildTake > 0 && !ruleOn('flyClaim')) throw new Error('当前规则不允许飞碰 / 飞杠');
    if (wildTake > 1 && wildTake > (claim === 'gang' ? 2 : 1)) throw new Error('引擎内部错误：癞子用量超过上限');
    if (tile === WILD_KIND && this.variant === 'jiajiang') throw new Error('癞子不能当作自身牌参与碰/杠');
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
    qP.xueliuMustDiscard = null;
    qP.forbidDiscard = null;
    if (this._passLock) this._passLock[q] = null;
    this._justPeng = (claim === 'peng');
    if (claim === 'peng') qP.forbidDiscard = tile; // 碰后不能马上打刚碰的这张
    // v7.2：直杠后的提牌延后到补牌摸入后执行；碰后立即提牌并可被抢胡。
    var tiClaim = claim === 'peng' ? this._autoTiS(q) : null;
    if (tiClaim) meld.tiles = qP.melds[qP.melds.length - 1].tiles.slice();

    this._pending = null;
    this._resolveCtx = null;
    this._lastDiscardAfterGang = false;
    this._lastDrawnTile = null;
    this._lastDrawWasReplacement = false;
    s.turn = q;

    if (claim === 'gang') {
      // 直杠：血流 1 倍底注；血战/夹江 2 倍底注，向点杠玩家收
      var gm = this.variant !== 'xuezhan' || ruleOn('gangMoney');
      var bonus = (this.variant === 'xueliu' ? 1 : 2) * baseScoreNow();
      if (gm) {
        this._scores[discarder] -= bonus;
        this._scores[q] += bonus;
        s.players[discarder].score = this._scores[discarder];
        s.players[q].score = this._scores[q];
        this._recordGangPay(discarder, q, bonus, 'direct');
      }
      var fourG = this._checkFourWild();
      s.phase = 'draw';
      this._replacement = true;
      this._lastReplacementSource = { kind: 'direct', from: discarder };
      this._skipAutoWin = false;
      this._winCheck = false;
      var evG = {
        type: 'claim', player: q, claim: 'gang', tile: tile, from: discarder,
        tiles: qP.melds[qP.melds.length - 1].tiles.slice(),
        ti: tiClaim || undefined,
        deltas: (function () { var d = [0, 0, 0, 0]; if (gm) { d[discarder] -= bonus; d[q] += bonus; } return d; })(),
        scores: this._scores.slice(), wallCount: s.wallCount, fly: fly ? true : undefined, fourWild: fourG
      };
      if (gm) evG.gangBonus = { from: discarder, to: q, points: bonus };
      return evG;
    }
    var fourP = this._checkFourWild();
    s.phase = 'discard';
    this._replacement = false;
    this._skipAutoWin = false;
    this._winCheck = false;
    var evP = {
      type: 'claim', player: q, claim: 'peng', tile: tile, from: discarder, tiles: qP.melds[qP.melds.length - 1].tiles.slice(),
      fly: fly ? true : undefined, fourWild: fourP, ti: tiClaim || undefined
    };
    if (claim === 'peng' && tiClaim) this._startTiRobWindowS(q, tiClaim);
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
    special = special || {};
    var selfDrawRaw = !!selfDraw;
    var winCounts = countsOf(pl.hand);
    if (!selfDrawRaw) winCounts[tile] += 1;
    // v7.2：点杠花当点炮（仅夹江，直杠后的补牌自摸）
    var diangangHuaPao = !!(selfDrawRaw && this.variant === 'jiajiang' && ruleOn('diangangHuaPao') &&
      this._lastDrawWasReplacement && this._lastReplacementFrom &&
      this._lastReplacementFrom.kind === 'direct' && this._lastReplacementFrom.from != null);
    var fromEff = selfDrawRaw ? (diangangHuaPao ? this._lastReplacementFrom.from : from) : from;
    var winSelf = selfDrawRaw && !diangangHuaPao;
    var tiRob = !!special.tiRob;
    var gangFlower = !!((selfDrawRaw && this._lastDrawWasReplacement) || diangangHuaPao);
    var tianHu = !!(selfDrawRaw && !diangangHuaPao && playerIdx === s.dealer && this._drawCounts[playerIdx] === 1 && this._claimCount === 0);
    // v7：地胡 = 闲家胡庄家打出的第 1 张牌，且此前没有任何吃/碰/杠；抢胡/点杠花不算
    var diHu = !!(!selfDrawRaw && !tiRob && playerIdx !== s.dealer && fromEff === s.dealer && this._discardCount === 1 && this._claimCount === 0 && pl.melds.length === 0);
    var qiangGang = !!(!selfDrawRaw && (this._robbedBuGang || (special && special.qiangGang)));
    var gangPao = !!(!selfDrawRaw && this._lastDiscardAfterGang && !qiangGang && !tiRob);
    var seaFloor = !!(winSelf && s.wallCount === 0);
    var seaPao = !!(!winSelf && s.wallCount === 0 && !qiangGang && !diangangHuaPao && !tiRob);
    var info = computeFan(winCounts, pl.melds, this.variant, {
      selfDraw: winSelf, gangFlower: gangFlower, gangFlowerPao: diangangHuaPao, dingque: pl.dingque,
      gangPao: gangPao, qiangGang: qiangGang, seaFloor: seaFloor, seaPao: seaPao,
      tianHu: tianHu, diHu: diHu
    });
    if (!info) throw new Error('引擎内部错误：和牌但算番失败');
    var fan = info.fan;
    var rawFan = info.rawFan;
    var points = info.points;
    var paidPoints = points;
    var deltas = [0, 0, 0, 0];
    var payers = [];

    if (winSelf) {
      for (i = 0; i < 4; i++) {
        if (i === playerIdx) continue;
        if (v.exitOnWin && (s.players[i].won || s.players[i].surrendered)) continue;
        payers.push(i);
      }
      for (i = 0; i < payers.length; i++) {
        deltas[payers[i]] -= paidPoints;
        deltas[playerIdx] += paidPoints;
      }
    } else {
      deltas[fromEff] -= paidPoints;
      deltas[playerIdx] += paidPoints;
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
      from: winSelf ? null : fromEff,
      tile: tile,
      selfDraw: winSelf,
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
      scoreCap: null,
      xiqian: null,
      mult: info.mult != null ? info.mult : undefined,
      rawMult: info.rawMult != null ? info.rawMult : Math.pow(2, rawFan),
      shape: info.shape || null,
      operation: tiRob ? '抢胡' : (diangangHuaPao ? '点杠花（当点炮）' : (info.operation || null)),
      deltas: deltas,
      scores: this._scores.slice(),
      winnerLeft: !!v.exitOnWin,
      winCount: pl.winCount,
      hands: hands,
      melds: melds,
      moreWinners: this._pendingWinSeats ? this._pendingWinSeats.length : 0,
      flags: { selfDraw: winSelf, rawSelfDraw: selfDrawRaw, tiRob: tiRob, diangangHuaPao: diangangHuaPao, gangFlower: gangFlower, tianHu: tianHu, diHu: diHu, gangPao: gangPao, qiangGang: qiangGang, seaFloor: seaFloor, seaPao: seaPao }
    };
    s.lastWin = ev;

    this._pending = null;
    this._resolveCtx = null;
    this._forcedDiscard = null;
    this._replacement = false;
    this._lastDrawnTile = null;
    this._lastDrawWasReplacement = false;
    this._lastReplacementFrom = null;
    this._skipAutoWin = false;
    this._winCheck = false;
    s.turn = playerIdx; // win 事件当下 state.turn = 赢家

    if (v.exitOnWin) {
      s.phase = 'resolve';
      var outCount = 0;
      for (i = 0; i < 4; i++) if (s.players[i].won || s.players[i].surrendered) outCount++;
      var nextSeat = this._nextActive(selfDrawRaw ? playerIdx : fromEff);
      if (nextSeat < 0) nextSeat = playerIdx;
      this._nextAfterWin = { turn: nextSeat, phase: 'draw' };
      if (outCount >= 3) this._settlePending = true;
    } else {
      if (selfDrawRaw) {
        // 血流：自摸后赢家继续；下一次摸打按「摸到不胡/不杠就打出」限制
        s.phase = 'discard';
        this._nextAfterWin = null;
        this._xueliuJustWon = playerIdx;
      } else {
        s.phase = 'resolve';
        var ns = this._nextActive(fromEff);
        this._nextAfterWin = { turn: ns < 0 ? (fromEff + 1) % 4 : ns, phase: 'draw' };
      }
    }
    if (!this._pendingWinSeats || !this._pendingWinSeats.length) {
      this._robbedBuGang = false;
      this._pendingWinTiRob = false;
    }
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
    var isDraw = !!this._settleByWall;
    var alreadyWon = function (idx) {
      return v.exitOnWin ? s.players[idx].won : s.players[idx].winCount > 0;
    };
    var checkSet = [];
    for (i = 0; i < 4; i++) if (!alreadyWon(i) && !s.players[i].surrendered) checkSet.push(i);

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

    // 2) 听牌判定（非花猪的被查对象）：有活的和牌张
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
        maxFanArr[q] = a.fanPotential; // 新规下已按当前封顶裁好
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

    // 2.5) 流局退杠：未听牌、未胡、未认输的玩家，退回自己支付过的杠钱（收多少退多少）
    if (isDraw && ruleOn('surplusGangRefund', true) && (this.variant !== 'xuezhan' || ruleOn('gangMoney'))) {
      for (i = 0; i < 4; i++) {
        q = i;
        if (alreadyWon(q) || s.players[q].surrendered) continue;
        if (tenpaiFlag[q]) continue;
        for (var gp = 0; gp < (this._gangPays || []).length; gp++) {
          var pay = this._gangPays[gp];
          if (pay.from !== q) continue;
          addItem('gangRefund', q, pay.to, pay.points, '流局退杠（未听牌）');
        }
      }
    }

    if (ruleOn('settleCheck')) {
      // 查花猪：每个花猪赔每个「非花猪」玩家（含已和牌者；其他花猪不付）
      var huazhuPay = v.huazhuPay > 0 ? v.huazhuPay * baseScoreNow() : scoreMoneyFor(v, maxFanFor(v));
      for (i = 0; i < checkSet.length; i++) {
        q = checkSet[i];
        if (!isHuazhu[q]) continue;
        for (j = 0; j < 4; j++) {
          if (j === q) continue;
          if (isHuazhu[j]) continue;
          if (s.players[j].inactive) continue;
          addItem('huazhu', q, j, huazhuPay, '花猪（仍有缺门牌）');
        }
      }

      // 查大叫：非花猪的被查对象中，未听牌者赔听牌者（按听牌者最大可和番数/倍数，封顶）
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
          var capFan = maxFanArr[to];
          var payDajiao = scoreMoneyFor(v, capFan);
          addItem('dajiao', from, to, payDajiao, '未听牌赔听牌（' + capFan + (v.scoreMode === 'mult' ? ' 倍' : ' 番') + '）');
        }
      }
    }

    // 大小相公（旧可选规则；新规默认关闭）
    if (ruleOn('xianggong')) {
      for (i = 0; i < 4; i++) {
        var xg = s.players[i].xianggong;
        if (s.players[i].inactive) continue;
        if (xg === 'big') {
          for (j = 0; j < 4; j++) if (j !== i && !s.players[j].inactive) addItem('xianggong_big', i, j, scoreMoneyFor(v, maxFanFor(v)), '大相公赔满（封顶）');
        } else if (xg === 'small') {
          for (j = 0; j < 4; j++) if (j !== i && tenpaiFlag[j] && !s.players[j].inactive) addItem('xianggong_small', i, j, 16, '小相公赔叫（4 番）');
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
    this._settleByWall = false;
    this._skipAutoWin = false;
    this._winCheck = false;

    return {
      type: 'settle',
      winners: s.winners.slice(),
      deltas: deltas,
      scores: this._scores.slice(),
      items: items,
      tenpai: tenpaiFlag.slice(),
      draw: isDraw,
      surrendered: s.players.map(function (x) { return !!x.surrendered; })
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
    if (pend.kind === 'huan') {
      if (action.type !== 'huan') throw new Error("当前是换三张决策，需要 {type:'huan', tiles:[k,k,k]}");
      this._validateHuanTilesS(pend.player, action.tiles);
      pend.chosen = { type: 'huan', tiles: action.tiles.map(Number) };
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
    if (pend.kind === 'tirob') {
      if (action.type !== 'claim') throw new Error("当前是提牌抢胡决策，需要 {type:'claim', claim:'win'|'pass'}");
      var tc = action.claim;
      if (tc !== 'win' && tc !== 'pass') throw new Error('提牌抢胡只能选择 胡 或 过');
      if (tc === 'win' && !pend.options.canWin) throw new Error('当前不能抢胡');
      pend.chosen = { type: 'claim', claim: tc };
      return this;
    }
    if (pend.kind === 'claim') {
      if (action.type !== 'claim') throw new Error("当前是响应决策，需要 {type:'claim', claim:...}");
      var claim = action.claim;
      if (['win', 'gang', 'peng', 'pass'].indexOf(claim) < 0) throw new Error('未知的 claim 选项: ' + claim);
      if (claim === 'win' && !pend.options.canWin) throw new Error('当前不能和牌');
      if (claim === 'peng' && !pend.options.canPeng) throw new Error('当前不能碰');
      if (claim === 'gang' && !pend.options.canGang) throw new Error('当前不能杠');
      if (pend.options.canWin && pend.options.canPass === false && claim !== 'win') throw new Error('当前能胡必胡，不能选择过/碰/杠');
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
    if (pend.kind === 'huan') {
      var huanPlan = this._huanPlan;
      if (!huanPlan) return null;
      huanPlan.chosen[p] = chosen.tiles.slice();
      if (huanPlan.queue[0] === p) huanPlan.queue.shift();
      return null;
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
      pl.xueliuMustDiscard = null;
      pl.forbidDiscard = null;
      if (this._passLock) this._passLock[p] = null;
      this._justPeng = false;
      return { type: 'discard', player: p, tile: chosen.tile, wallCount: s.wallCount };
    }
    if (pend.kind === 'tirob') {
      var trCtx = this._tiRob;
      if (trCtx) {
        if (chosen.claim === 'pass' && this.variant !== 'xueliu') {
          var trInfo = this._ronInfoS(p, pend.tile, { from: pend.from, qiangGang: true, tiRob: true });
          if (trInfo) this._passLock[p] = { fan: trInfo.fan, tile: pend.tile };
        }
        trCtx.winDecided[p] = true;
        trCtx.winAccepted[p] = (chosen.claim === 'win');
      }
      return null;
    }

    // claim
    var from = pend.from;
    var tile = pend.tile;
    if (chosen.claim === 'pass') {
      if (this._resolveCtx) {
        if (this._resolveCtx.winCandidates && this._resolveCtx.winCandidates.indexOf(p) >= 0) {
          // 先弃后胡：夹江/血战过掉的牌，在自己下一次操作前只能胡更高番。
          if (this.variant !== 'xueliu') {
            var linfo = this._ronInfoS(p, tile, { from: from });
            if (linfo) this._passLock[p] = { fan: linfo.fan, tile: tile };
          }
        }
        this._resolveCtx.winDecided[p] = true;
      }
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
      if (this.variant !== 'xueliu') {
        var linfo2 = this._ronInfoS(p, tile, { from: from });
        if (linfo2) this._passLock[p] = { fan: linfo2.fan, tile: tile };
      }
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
    setAILevels: setAILevels,
    getAILevels: getAILevels,
    getAILevelFor: getAILevelFor,
    AI_LEVELS: AI_LEVELS,
    setRuleOptions: setRuleOptions,
    getRuleOptions: getRuleOptions,
    RULE_DEFAULTS: RULE_DEFAULTS,
    Game: Game
  };
});
