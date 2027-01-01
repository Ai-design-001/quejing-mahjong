/*!
 * 雀境 · 麻将 3D —— 纯 JS 规则 / 向听 / 牌效 / AI 引擎
 * ---------------------------------------------------------------------------
 * 经典脚本（非 ES module）：浏览器挂 window.MJEngine；Node 下 module.exports。
 * 无任何外部依赖。牌编码：kind 0..33
 *   0..8   万 1-9
 *   9..17  条 1-9
 *   18..26 筒 1-9
 *   27..33 字 东 南 西 北 中 发 白
 *
 * 规则：推倒胡（吃仅下家 / 碰 / 明杠（仅从弃牌）/ 自摸 / 点炮；无暗杠、补杠、
 *       抢杠、一炮多响、花牌、癞子）。和牌型：4 面子 + 雀头 / 七对 / 十三幺。
 * 七对：4 张同牌算 2 对（pairs = Σ floor(count/2)，14 张和牌 = 全部 count 为偶数
 *       且 pairs ≥ 7）；13 张七对向听 = 6 - pairs。
 *
 * 术语：向听 -1 = 已和；0 = 听牌；n>0 = 还需 n 次有效进张。
 * 14 张手牌的 shanten = 最佳打出一张后的最小向听（与公式解一致；和牌为 -1）。
 *
 * 事件驱动：Game.startRound() → deal；Game.next() 每次一个事件，四家全 AI 自动行牌。
 */
(function (root, factory) {
  'use strict';
  var MJEngine = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = MJEngine;
  if (typeof window !== 'undefined') window.MJEngine = MJEngine;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* =========================================================================
   * 1. 常量与基础工具
   * ========================================================================= */

  var NUM_KINDS = 34;
  var CN_NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];

  var KIND_NAMES = [];
  (function () {
    var i, n;
    for (n = 0; n < 9; n++) KIND_NAMES.push(CN_NUM[n] + '万');
    for (n = 0; n < 9; n++) KIND_NAMES.push(CN_NUM[n] + '条');
    for (n = 0; n < 9; n++) KIND_NAMES.push(CN_NUM[n] + '筒');
    var honors = ['东', '南', '西', '北', '中', '发', '白'];
    for (i = 0; i < honors.length; i++) KIND_NAMES.push(honors[i]);
    Object.freeze(KIND_NAMES);
  })();

  var SEAT_NAMES = Object.freeze(['东家', '南家', '西家', '北家']);
  var WIND_NAMES = Object.freeze(['东', '南', '西', '北']);

  /** 十三幺的 13 种牌：数牌的 1/9 与全部字牌。 */
  var ORPHAN_KINDS = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];

  /** kind → 中文名（非法 kind 返回 '?'）。 */
  function kindToName(kind) {
    return KIND_NAMES[kind] || '?';
  }

  /** kind → 短码，例如 0→'1m'、9→'1s'、18→'1p'、27→'1z'（非法返回 '?'）。 */
  function kindToCode(kind) {
    if (kind < 0 || kind >= NUM_KINDS) return '?';
    if (kind < 9) return (kind + 1) + 'm';
    if (kind < 18) return (kind - 9 + 1) + 's';
    if (kind < 27) return (kind - 18 + 1) + 'p';
    return (kind - 27 + 1) + 'z';
  }

  /** 花色：0=万，1=条，2=筒，3=字（非法返回 -1）。 */
  function suitOf(kind) {
    if (kind < 0 || kind >= NUM_KINDS) return -1;
    return kind < 27 ? (kind / 9) | 0 : 3;
  }

  /**
   * 牌数组 → 长度 34 的计数数组（普通 Array）。
   * 例：countsOf([0, 0, 9]) → [2,0,...,1,...]。
   */
  function countsOf(tiles) {
    var c = new Array(NUM_KINDS);
    var k;
    for (k = 0; k < NUM_KINDS; k++) c[k] = 0;
    if (tiles) {
      for (var i = 0; i < tiles.length; i++) {
        var t = tiles[i];
        if (t >= 0 && t < NUM_KINDS) c[t]++;
      }
    }
    return c;
  }

  /** 把任意 counts（Array / Int8Array）拷成可安全改写的 34 长普通数组。 */
  function toWorkingCounts(counts) {
    if (!counts || counts.length !== NUM_KINDS) {
      throw new Error('counts 必须是长度为 34 的数组');
    }
    var c = new Array(NUM_KINDS);
    for (var k = 0; k < NUM_KINDS; k++) c[k] = counts[k] | 0;
    return c;
  }

  function normalizeMeldCount(meldCount) {
    var mc = meldCount === undefined || meldCount === null ? 0 : Number(meldCount);
    if (!isFinite(mc)) return 0;
    mc = Math.floor(mc);
    if (mc < 0) return 0;
    if (mc > 4) return 4;
    return mc;
  }

  /** 有序手牌数组里插入一张牌（保持升序）。 */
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

  /** 从升序手牌里删掉一张 tile；找不到返回 false。 */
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

  /** mulberry32：极快、可复现的 32 位种子 PRNG。 */
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** 任意种子（数字 / 字符串）→ uint32。 */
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

  /** Fisher–Yates 原地洗牌。 */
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

  /* =========================================================================
   * 2. 向听数引擎
   * -------------------------------------------------------------------------
   * 普通型：把「已副露的 meldCount 个面子」视为完整面子，手牌里最多再找
   *   cap = 4 - meldCount 组（面子 / 搭子 / 对子）。公式
   *       shanten = 8 - 2 * 已副露面子数 - (2 * 暗面子 + 暗搭子 + 雀头)
   *   其中 暗面子 + 暗搭子 <= cap；搭子含「对子当搭子」；雀头最多一个。
   *
   * 实现：枚举雀头（或不要雀头），把剩余牌拆成 万 / 条 / 筒 / 字 四组分别做
   * 完全分解（面子 + 搭子），用记忆化拿到「每个面子数下最多几个搭子」，再做
   * 一次很小的背包合并。9 张一色的分解表按花色计数（base16）全局缓存。
   *
   * 七对：pairs = Σ floor(count/2)，shanten = 6 - pairs（仅 meldCount === 0）。
   * 十三幺：shanten = 13 - 已集齐的幺九字牌种数 - 是否已有对子（仅 meldCount === 0）。
   * ========================================================================= */

  var SUIT_CACHE_LIMIT = 150000;
  var SHANTEN_CACHE_LIMIT = 220000;
  var suitCache = new Map();     // suit 9-counts(base16) → [maxTaatsu for melds 0..4]（≤0 表示不可达）
  var shantenCache = new Map();  // 34-counts + meldCount → shanten

  var EMPTY_SUIT_BEST = [0, -1, -1, -1, -1];

  /** 缓存过大时整体清空（保留正确性，只丢记忆化）。 */
  function trimCaches() {
    if (suitCache.size > SUIT_CACHE_LIMIT) suitCache.clear();
    if (shantenCache.size > SHANTEN_CACHE_LIMIT) shantenCache.clear();
  }

  /** 清空引擎内部的分析缓存（可选调用；正常情况下缓存会自动限容）。 */
  function clearCaches() {
    suitCache.clear();
    shantenCache.clear();
  }

  /**
   * 单花色 9 个计数的完全分解（允许剩牌不用）。
   * 返回 bestT：bestT[m] = 恰好用 m 个面子时最多能同时取几个搭子（-1 不可达）。
   * 对子可作搭子。搭子类型：对子 / 两面（含边张）/ 嵌张。
   */
  function suitBest(c, off) {
    // 9 个计数按 16 进制打包（每种 0..15），得到唯一整数 key
    var key = 0;
    for (var d = 8; d >= 0; d--) key = key * 16 + c[off + d];
    var hit = suitCache.get(key);
    if (hit !== undefined) return hit;

    var i = 0;
    while (i < 9 && c[off + i] === 0) i++;
    if (i === 9) {
      suitCache.set(0, EMPTY_SUIT_BEST);
      return EMPTY_SUIT_BEST;
    }

    var best = [-1, -1, -1, -1, -1];
    var x = c[off + i];
    var sub;

    // (a) 这张牌当孤张不用
    c[off + i] = x - 1;
    sub = suitBest(c, off);
    mergeBest(best, sub, 0, 0);
    c[off + i] = x;

    // (b) 刻子
    if (x >= 3) {
      c[off + i] = x - 3;
      sub = suitBest(c, off);
      mergeBest(best, sub, 1, 0);
      c[off + i] = x;
    }

    // (c) 顺子 i, i+1, i+2
    if (i <= 6 && c[off + i + 1] > 0 && c[off + i + 2] > 0) {
      c[off + i]--; c[off + i + 1]--; c[off + i + 2]--;
      sub = suitBest(c, off);
      mergeBest(best, sub, 1, 0);
      c[off + i]++; c[off + i + 1]++; c[off + i + 2]++;
    }

    // (d) 对子当搭子
    if (x >= 2) {
      c[off + i] = x - 2;
      sub = suitBest(c, off);
      mergeBest(best, sub, 0, 1);
      c[off + i] = x;
    }

    // (e) 两面 / 边张 i, i+1
    if (i <= 7 && c[off + i + 1] > 0) {
      c[off + i]--; c[off + i + 1]--;
      sub = suitBest(c, off);
      mergeBest(best, sub, 0, 1);
      c[off + i]++; c[off + i + 1]++;
    }

    // (f) 嵌张 i, i+2
    if (i <= 6 && c[off + i + 2] > 0) {
      c[off + i]--; c[off + i + 2]--;
      sub = suitBest(c, off);
      mergeBest(best, sub, 0, 1);
      c[off + i]++; c[off + i + 2]++;
    }

    suitCache.set(key, best);
    return best;
  }

  /** 把子分解结果 sub（加 dm 个面子、dt 个搭子）合并进 best。 */
  function mergeBest(best, sub, dm, dt) {
    for (var m = 0; m + dm <= 4; m++) {
      var t0 = sub[m];
      if (t0 < 0) continue;
      var t = t0 + dt;
      if (t > 4) t = 4; // 需求上限就是 4 个搭子
      var nm = m + dm;
      if (t > best[nm]) best[nm] = t;
    }
  }

  /**
   * 字牌分解：只有刻子与对子。
   * 返回 bestT[m]（同 suitBest 语义）。
   */
  function honorBest(c) {
    var dp = [0, -1, -1, -1, -1];
    for (var k = 27; k < NUM_KINDS; k++) {
      var n = c[k];
      if (n === 0) continue;
      var ndp = [-1, -1, -1, -1, -1];
      for (var m = 0; m <= 4; m++) {
        var cur = dp[m];
        if (cur < 0) continue;
        // 不用这张牌
        if (cur > ndp[m]) ndp[m] = cur;
        // 对子当搭子
        if (n >= 2 && cur + 1 <= 4 && cur + 1 > ndp[m]) ndp[m] = cur + 1;
        // 刻子
        if (n >= 3 && m < 4 && cur > ndp[m + 1]) ndp[m + 1] = cur;
        // 四张同牌：两对当两个搭子
        if (n >= 4 && cur + 2 <= 4 && cur + 2 > ndp[m]) ndp[m] = cur + 2;
      }
      dp = ndp;
    }
    return dp;
  }

  /**
   * 把四组（万/条/筒/字）的 bestT 做背包合并。
   * 返回 max(2 * 暗面子数 + 搭子数)（搭子数按 cap - 面子数 截断）。
   */
  function combineScore(c, cap) {
    var dp = [0, -1, -1, -1, -1];
    for (var g = 0; g < 4; g++) {
      var gb = g < 3 ? suitBest(c, g * 9) : honorBest(c);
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

  /** 普通型向听（不含七对 / 十三幺；c 会被临时改写后还原）。 */
  function standardShanten(c, meldCount) {
    var cap = 4 - meldCount;
    if (cap < 0) return 8;
    var best = combineScore(c, cap); // 不要雀头
    for (var k = 0; k < NUM_KINDS; k++) {
      if (c[k] < 2) continue;
      c[k] -= 2;
      var v = combineScore(c, cap) + 1; // 这 2 张当雀头
      c[k] += 2;
      if (v > best) best = v;
    }
    return 8 - 2 * meldCount - best;
  }

  /** 七对向听：pairs = Σ floor(count/2)（4 张同牌算 2 对）；13 张时 = 6 - pairs。 */
  function sevenPairsShanten(c) {
    var pairs = 0;
    for (var k = 0; k < NUM_KINDS; k++) pairs += c[k] >> 1;
    return 6 - pairs;
  }

  /** 十三幺向听：13 - 已集齐的幺九字牌种数 - 是否已有对子。 */
  function thirteenOrphansShanten(c) {
    var uniq = 0;
    var pair = 0;
    for (var i = 0; i < ORPHAN_KINDS.length; i++) {
      var k = ORPHAN_KINDS[i];
      if (c[k] > 0) uniq++;
      if (c[k] >= 2) pair = 1;
    }
    return 13 - uniq - pair;
  }

  /**
   * 原始向听（按当前张数直接算）：
   *   13 张 = 标准向听；14 张时该公式结果恰好等于「最佳打出一张后的最小向听」，
   *   和牌时返回 -1（七对、十三幺仅 meldCount === 0 时参与取 min）。
   * c 会被临时改写后还原。
   */
  function rawShanten(c, meldCount) {
    var s = standardShanten(c, meldCount);
    if (meldCount === 0) {
      var s7 = sevenPairsShanten(c);
      if (s7 < s) s = s7;
      var s13 = thirteenOrphansShanten(c);
      if (s13 < s) s = s13;
    }
    return s;
  }

  /** 缓存版 rawShanten（c 为调用方私有数组，可被临时改写；函数内会还原）。 */
  function shantenWorking(c, meldCount) {
    var key = String.fromCharCode.apply(null, c) + meldCount;
    var hit = shantenCache.get(key);
    if (hit !== undefined) return hit;
    var s = rawShanten(c, meldCount);
    shantenCache.set(key, s);
    return s;
  }

  /**
   * 向听数。-1 = 已和，0 = 听牌。
   * counts：长度 34 的牌计数（Array / Int8Array）；meldCount：已副露面子数（0..4）。
   * 14-3*meldCount 张时：和牌返回 -1，否则返回「最佳打出一张后的最小向听」。
   */
  function shanten(counts, meldCount) {
    var mc = normalizeMeldCount(meldCount);
    var c = toWorkingCounts(counts);
    if (shantenCache.size > SHANTEN_CACHE_LIMIT || suitCache.size > SUIT_CACHE_LIMIT) trimCaches();
    return shantenWorking(c, mc);
  }

  /**
   * 是否和牌。和牌型：4 面子 + 雀头 / 七对 / 十三幺。
   * counts：长度 34 的牌计数；meldCount：已副露面子数。
   * 张数必须正好是 14 - 3*meldCount，否则一律 false。
   */
  function isWin(counts, meldCount) {
    var mc = normalizeMeldCount(meldCount);
    var c = toWorkingCounts(counts);
    var total = 0;
    for (var k = 0; k < NUM_KINDS; k++) total += c[k];
    if (total !== 14 - 3 * mc) return false;
    if (shantenCache.size > SHANTEN_CACHE_LIMIT || suitCache.size > SUIT_CACHE_LIMIT) trimCaches();
    return shantenWorking(c, mc) === -1;
  }

  /** 手牌数组版 isWin。handTiles 为暗手（不含副露），须 14 - 3*meldCount 张。 */
  function isWinningHand(handTiles, meldCount) {
    if (!handTiles || handTiles.length === undefined) return false;
    return isWin(countsOf(handTiles), meldCount);
  }

  /* =========================================================================
   * 3. 向听 / 进张 / 推荐打牌
   * ========================================================================= */

  /**
   * 有效剩余张数：remaining[k] 与「4 - 手牌里已有的 k」取小并夹到 ≥0。
   * 这样即使调用方传了偏大的 remaining 也不会把手里已有的牌重复算成进张。
   */
  function effectiveRemaining(c, remaining) {
    var rem = new Array(NUM_KINDS);
    var hasRem = remaining && remaining.length >= NUM_KINDS;
    for (var k = 0; k < NUM_KINDS; k++) {
      var avail = 4 - c[k];
      if (avail < 0) avail = 0;
      var r = hasRem ? (remaining[k] | 0) : avail;
      if (r < 0 || r !== r) r = 0;
      rem[k] = r < avail ? r : avail;
    }
    return rem;
  }

  /**
   * 对当前手牌做「向听 + 进张 + 听牌张」分析（c 为私有 counts，会被临时改写）。
   *   shanten === -1 → 全空；
   *   shanten === 0  → waits = 能和牌的牌种（只列剩余张数 > 0 的活张），ukeire = waits；
   *   shanten > 0    → ukeire = 摸入后向听严格变小的牌种（只列活张）。
   * ukeireCount = 这些牌种「剩余可见张数」之和。
   */
  function analyzeWorking(c, meldCount, remaining) {
    var s = shantenWorking(c, meldCount);
    var out = { shanten: s, ukeire: [], ukeireCount: 0, waits: [] };
    if (s === -1) return out;
    var rem = effectiveRemaining(c, remaining);
    for (var k = 0; k < NUM_KINDS; k++) {
      var r = rem[k];
      if (r <= 0) continue;
      c[k]++;
      var after = shantenWorking(c, meldCount);
      c[k]--;
      if (after < s) {
        out.ukeire.push(k);
        out.ukeireCount += r;
        if (s === 0) out.waits.push(k);
      }
    }
    if (s === 0) out.waits = out.ukeire.slice();
    return out;
  }

  /**
   * 分析手牌。
   * analyzeHand(counts, meldCount, remaining?) →
   *   { shanten, ukeire:[kind], ukeireCount, waits:[kind] }
   * remaining：长度 34 的「剩余可见张数」，省略时按 4 - counts[k]。
   *   · 通常传 13 - 3*meldCount 张的听牌/待进张手牌；
   *   · 传 14 - 3*meldCount 张（刚摸牌）时：按「最佳打出一张后的分析」返回，
   *     并额外带 discard（最佳弃牌；已和则 null）与 candidates；
   *   · 已和（-1）时 ukeire / waits 为空。
   * 只统计剩余张数 > 0 的牌种（死张不算进张）。
   */
  function analyzeHand(counts, meldCount, remaining) {
    var mc = normalizeMeldCount(meldCount);
    var c = toWorkingCounts(counts);
    var total = 0;
    for (var k = 0; k < NUM_KINDS; k++) total += c[k];
    if (shantenCache.size > SHANTEN_CACHE_LIMIT || suitCache.size > SUIT_CACHE_LIMIT) trimCaches();

    if (total === 14 - 3 * mc) {
      if (shantenWorking(c, mc) === -1) {
        return { shanten: -1, ukeire: [], ukeireCount: 0, waits: [], discard: null, candidates: [] };
      }
      return recommendFromCounts(c, mc, remaining, null);
    }
    return analyzeWorking(c, mc, remaining);
  }

  /**
   * 同分（同向听、同进张数）弃牌的确定性 tie-break：分值越低越该打。
   * 只是「牌感」偏好，不改变向听 / 进张这两个硬指标：
   *   先打孤张字牌 / 孤张边张 → 留住对子、刻子 → 留住同花色厚牌。
   * 这样同分时不会拆对子、不会把清一色/碰碰胡的胚子打散。
   */
  function discardTieValue(c14, k) {
    var keep = 0;
    var same = c14[k];
    if (same >= 2) keep += 6;  // 对子 / 刻子
    if (same >= 3) keep += 4;  // 刻子额外
    if (k < 27) {
      var rank = k % 9;
      var n1 = (rank > 0 ? c14[k - 1] : 0) + (rank < 8 ? c14[k + 1] : 0);
      var n2 = (rank > 1 ? c14[k - 2] : 0) + (rank < 7 ? c14[k + 2] : 0);
      keep += n1 * 2 + n2;
      var suitCount = 0;
      var base = k - rank;
      for (var i = 0; i < 9; i++) suitCount += c14[base + i];
      keep += suitCount * 0.5; // 同一花色越厚越值得留
    } else if (same >= 2) {
      keep += 2; // 字牌对子也留
    }
    return keep;
  }

  /**
   * 内部：给定 14 - 3*meldCount 张的 counts，枚举所有不同牌种的弃牌，
   * 取「向听最低 → 进张数最大」；完全同分时按 discardTieValue 的牌感偏好取第一
   * （rng 传入才在完全同分的候选里随机）。不传 rng 时结果确定，与 Game 内 AI 的
   * 实际出牌一致，所以 UI 的「AI 建议」不会与实际出牌打架。
   * remaining 语义 = 打出前（14 张状态）的「剩余可见张数」；省略时按 4 - c14[k]。
   * 返回 { discard, shanten, ukeireCount, ukeire, waits, candidates }。
   */
  function recommendFromCounts(c14, meldCount, remaining, rng) {
    var rem = remaining && remaining.length >= NUM_KINDS ? remaining : null;
    if (!rem) {
      rem = new Array(NUM_KINDS);
      for (var q = 0; q < NUM_KINDS; q++) {
        var r0 = 4 - c14[q];
        rem[q] = r0 > 0 ? r0 : 0;
      }
    }
    var c = c14.slice();
    var candidates = [];
    for (var k = 0; k < NUM_KINDS; k++) {
      if (c14[k] <= 0) continue;
      c[k]--;
      var a = analyzeWorking(c, meldCount, rem);
      c[k]++;
      candidates.push({
        tile: k,
        shanten: a.shanten,
        ukeireCount: a.ukeireCount,
        ukeire: a.ukeire,
        waits: a.waits
      });
    }
    candidates.sort(function (x, y) {
      return x.shanten - y.shanten || y.ukeireCount - x.ukeireCount ||
        discardTieValue(c14, x.tile) - discardTieValue(c14, y.tile) || x.tile - y.tile;
    });
    var top = candidates[0];
    var tied = [];
    for (var i = 0; i < candidates.length; i++) {
      if (candidates[i].shanten === top.shanten && candidates[i].ukeireCount === top.ukeireCount) tied.push(candidates[i]);
    }
    // 硬指标完全同分：先按牌感偏好筛出「最想打」的一组；传了 rng 才在这组里随机。
    var bestTie = discardTieValue(c14, tied[0].tile);
    var preferred = [];
    for (var t = 0; t < tied.length; t++) {
      var tv = discardTieValue(c14, tied[t].tile);
      if (tv < bestTie) { bestTie = tv; preferred.length = 0; }
      if (tv === bestTie) preferred.push(tied[t]);
    }
    var chosen = preferred[0];
    if (typeof rng === 'function' && preferred.length > 1) {
      var idx = (rng() * preferred.length) | 0;
      if (idx >= preferred.length) idx = preferred.length - 1;
      chosen = preferred[idx];
    }
    return {
      discard: chosen.tile,
      shanten: chosen.shanten,
      ukeireCount: chosen.ukeireCount,
      ukeire: chosen.ukeire,
      waits: chosen.waits,
      candidates: candidates
    };
  }

  /**
   * 推荐弃牌。handTiles：14 - 3*meldCount 张手牌（刚摸牌，未打出）。
   * remaining：长度 34 的剩余可见张数（可传 Game.getRemaining(player)，按打出前的手牌算；
   *   省略时按 4 - 打出前手牌计数）。rng：可选 () => [0,1)，只在同分时用来随机。
   * 返回 { discard, shanten, ukeireCount, candidates }，其中 shanten / ukeireCount
   * 是「打出 discard 后 13 - 3*meldCount 张手牌」的向听与进张数。
   * 同分默认取牌种最小的候选（与 Game 内 AI 的确定性选择一致）。
   * 若传入的是 13 - 3*meldCount 张（尚无需打牌），返回 discard:null + 当前分析。
   */
  function recommendDiscard(handTiles, meldCount, remaining, rng) {
    var mc = normalizeMeldCount(meldCount);
    if (!handTiles || handTiles.length === undefined) throw new Error('handTiles 必须是牌数组');
    var c = countsOf(handTiles);
    var total = 0;
    for (var k = 0; k < NUM_KINDS; k++) total += c[k];
    if (shantenCache.size > SHANTEN_CACHE_LIMIT || suitCache.size > SUIT_CACHE_LIMIT) trimCaches();
    if (total === 14 - 3 * mc) {
      return recommendFromCounts(c, mc, remaining, rng);
    }
    var a = analyzeWorking(c, mc, remaining);
    return {
      discard: null,
      shanten: a.shanten,
      ukeireCount: a.ukeireCount,
      ukeire: a.ukeire,
      waits: a.waits,
      candidates: []
    };
  }

  /* =========================================================================
   * 4. 和牌型 / 计番
   * ========================================================================= */

  /** 七对和牌：14 张、全部牌种张数为偶数、pairs = Σ count/2 ≥ 7（4 张算 2 对）。 */
  function isSevenPairsWin(c) {
    var total = 0;
    var pairs = 0;
    for (var k = 0; k < NUM_KINDS; k++) {
      total += c[k];
      if (c[k] & 1) return false;
      pairs += c[k] >> 1;
    }
    return total === 14 && pairs >= 7;
  }

  /** 十三幺和牌：14 张、13 种幺九字牌全部至少 1 张（多出的 1 张必成对子）。 */
  function isThirteenOrphansWin(c) {
    var total = 0;
    for (var k = 0; k < NUM_KINDS; k++) total += c[k];
    if (total !== 14) return false;
    for (var i = 0; i < ORPHAN_KINDS.length; i++) {
      if (c[ORPHAN_KINDS[i]] < 1) return false;
    }
    return true;
  }

  /**
   * 碰碰胡形态：没有吃副露，且暗手能拆成 (4 - meldCount) 个刻子 + 1 个对子
   * （存在这样的拆法即可）。c 会被临时改写后还原。
   */
  function isAllTripletsShape(c, melds) {
    var mc = melds.length;
    if (mc > 4) return false;
    for (var m = 0; m < melds.length; m++) {
      if (melds[m].type === 'chi') return false;
    }
    for (var p = 0; p < NUM_KINDS; p++) {
      if (c[p] < 2) continue;
      c[p] -= 2;
      var ok = true;
      for (var k = 0; k < NUM_KINDS; k++) {
        if (c[k] % 3 !== 0) { ok = false; break; }
      }
      c[p] += 2;
      if (ok) return true;
    }
    return false;
  }

  /**
   * 计算和牌番型。winCounts 是「完整的 14 - 3*meldCount 张暗手」计数（点炮时须
   * 含和牌张；自摸时已含摸入牌）。返回 { patterns:[{name,fan}], fan }。
   * 番型：平胡 1（底番，恒有）/ 自摸 +1 / 门清 +1 / 碰碰胡 +2 / 清一色 +4 /
   *       混一色 +2 / 七对 +2 / 十三幺 +8 / 杠上开花 +1。
   */
  function winPatterns(winCounts, melds, selfDraw, replacement) {
    var patterns = [{ name: '平胡', fan: 1 }];
    if (selfDraw) patterns.push({ name: '自摸', fan: 1 });
    if (melds.length === 0) patterns.push({ name: '门清', fan: 1 });

    var seven = melds.length === 0 && isSevenPairsWin(winCounts);
    var orphans = melds.length === 0 && isThirteenOrphansWin(winCounts);
    if (!seven && !orphans && isAllTripletsShape(winCounts, melds)) {
      patterns.push({ name: '碰碰胡', fan: 2 });
    }

    // 清一色 / 混一色：所有牌（暗手 + 副露）只在一种数牌花色（可加字牌）里
    var suit = -1;
    var multiSuit = false;
    var hasHonor = false;
    var k;
    for (k = 0; k < NUM_KINDS; k++) {
      if (winCounts[k] <= 0) continue;
      if (k >= 27) { hasHonor = true; continue; }
      var s = (k / 9) | 0;
      if (suit < 0) suit = s;
      else if (suit !== s) multiSuit = true;
    }
    for (var m = 0; m < melds.length; m++) {
      var mt = melds[m].tiles || [];
      for (var j = 0; j < mt.length; j++) {
        var t = mt[j];
        if (t >= 27) { hasHonor = true; continue; }
        var ms = (t / 9) | 0;
        if (suit < 0) suit = ms;
        else if (suit !== ms) multiSuit = true;
      }
    }
    if (!multiSuit && suit >= 0) {
      if (!hasHonor) patterns.push({ name: '清一色', fan: 4 });
      else patterns.push({ name: '混一色', fan: 2 });
    }

    if (seven) patterns.push({ name: '七对', fan: 2 });
    if (orphans) patterns.push({ name: '十三幺', fan: 8 });
    if (selfDraw && replacement) patterns.push({ name: '杠上开花', fan: 1 });

    var fan = 0;
    for (var p = 0; p < patterns.length; p++) fan += patterns[p].fan;
    return { patterns: patterns, fan: fan };
  }

  /**
   * 纯函数：给一手「完整和牌暗手」算番型（不依赖 Game，可用于 UI 预览 / 测试）。
   * scoreWin(handTiles, melds?, options?) → { patterns, fan } 或 null（不是和牌）。
   *   handTiles：完整暗手（14 - 3*meldCount 张，点炮时含和牌张）
   *   melds：[{ type:'peng'|'gang'|'chi', tiles:[...], from?:number }]
   *   options：{ selfDraw?:boolean, replacement?:boolean }（replacement=杠上开花）
   */
  function scoreWin(handTiles, melds, options) {
    if (!handTiles || handTiles.length === undefined) return null;
    melds = melds || [];
    if (melds.length > 4) return null;
    var c = countsOf(handTiles);
    var total = 0;
    for (var k = 0; k < NUM_KINDS; k++) total += c[k];
    if (total !== 14 - 3 * melds.length) return null;
    if (!isWin(c, melds.length)) return null;
    var opts = options || {};
    return winPatterns(c, melds, !!opts.selfDraw, !!opts.replacement);
  }

  /* =========================================================================
   * 5. Game：事件驱动的一局麻将
   * ========================================================================= */

  /** 声明吃碰杠时，同一家同时可选的牌型优先级（仅用于同分 tie-break）。 */
  var CLAIM_RANK = { gang: 0, peng: 1, chi: 2 };

  /** 在同一家所有「可接受」的副露方案里挑最优：向听低 → 进张多 → 杠>碰>吃 → 牌码小。 */
  function pickBestPlan(plans) {
    var best = plans[0];
    for (var i = 1; i < plans.length; i++) {
      var p = plans[i];
      if (p.postShanten !== best.postShanten) {
        if (p.postShanten < best.postShanten) best = p;
        continue;
      }
      if (p.postUkeireCount !== best.postUkeireCount) {
        if (p.postUkeireCount > best.postUkeireCount) best = p;
        continue;
      }
      var rp = CLAIM_RANK[p.claim];
      var rb = CLAIM_RANK[best.claim];
      if (rp !== rb) {
        if (rp < rb) best = p;
        continue;
      }
      // 同牌型（吃有多种顺子）：取字典序更小的牌组
      for (var j = 0; j < p.tiles.length && j < best.tiles.length; j++) {
        if (p.tiles[j] !== best.tiles[j]) {
          if (p.tiles[j] < best.tiles[j]) best = p;
          break;
        }
      }
    }
    return best;
  }

  /**
   * 一局麻将的状态机 + 四家 AI。
   *
   *   const game = new Game({ seed: 42, scores: [0,0,0,0] });
   *   let ev = game.startRound();        // deal
   *   while ((ev = game.next())) { ... } // draw / discard / claim / win / drawGame
   *
   * 每次 next() 返回一个事件，并在返回前把 game.state 更新到与该事件一致：
   *   · draw  : 牌已入手、墙数已减；phase='discard'，turn=摸牌者
   *   · discard: 牌已离手入河；phase='resolve'，turn=下家（待响应）
   *   · claim : 弃牌已从放炮者牌河移除；副露已入 melds；phase='discard'（碰/吃）
   *             或 'draw'（杠，下一事件为补牌 draw replacement=true）
   *   · win   : 不改手牌 / 牌河（点炮的和牌张留在放炮者 discards 里）；只更新分数、
   *             phase='ended'、turn=和牌者。赢家暗手 = 当前 state 里的 hand
   *             （自摸含摸入牌，14-3*mc 张；点炮仍是 13-3*mc 张）。
   *   · drawGame: 牌墙已空（摸牌时 wallCount===0）；phase='ended'。
   *
   * 事件字段：
   *   deal    { type, round, roundWind, handNo, dealer, turn, wallCount, hands, scores }
   *   draw    { type, player, tile, replacement, wallCount }
   *   discard { type, player, tile, wallCount }
 *   claim   { type, player, claim:'peng'|'gang'|'chi', tile, from, tiles }（tiles=成形副露，含被响应的弃牌）
   *   win     { type, player, from, tile, selfDraw, hand, patterns, fan, deltas, scores, hands, melds }
   *   drawGame{ type }
   */
  function Game(options) {
    if (!(this instanceof Game)) return new Game(options);
    if (options === null || options === undefined || typeof options !== 'object') {
      options = options === undefined ? {} : { seed: options };
    }

    this.seed = options.seed !== undefined ? options.seed : ((Math.random() * 0xffffffff) >>> 0);
    this._rng = mulberry32(seedToUint(this.seed));

    this._scores = [0, 0, 0, 0];
    if (options.scores && options.scores.length) {
      for (var i = 0; i < 4; i++) {
        var v = Number(options.scores[i]);
        if (isFinite(v)) this._scores[i] = v;
      }
    }
    // v7.3：底分（1–10，整数；默认 1）。推倒胡番数不变，收付按底分缩放。
    this._baseScore = 1;
    if (options.baseScore !== undefined) this.setBaseScore(options.baseScore);

    this._round = 0;
    this.round = 0;
    this.roundWind = 0;
    this.handNo = 0;
    this.dealer = 0;
    this.state = null;

    this._ended = true;
    this._wall = [];
    this._replacement = false;         // 下一次摸牌是否为杠后补牌
    this._lastDrawnTile = null;        // 当前行动者刚摸到的牌（自摸和牌张）
    this._lastDrawWasReplacement = false;
    this._forcedDiscard = null;        // 碰/吃后已经算好的那手弃牌

    // ---- 手动座位（默认 []：四家全 AI，行为与旧版完全一致） ----
    // manualSeats: [0] / [0, 2] 等。轮到这些座位做「打牌 / 响应弃牌」决策时，
    // next() 不自动决策，而是返回 type='decision' 事件（state 不变）；
    // 调用 act(action) 提交后，再由下一次 next() 应用并产出正常事件。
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
    this._pending = null;              // 当前待决策：{kind, ..., chosen, event}
    this._resolveCtx = null;           // 手动响应流程中的弃牌响应上下文
    this._skipAutoWin = false;         // 过胡后碰/吃：紧接着的那次出牌不再自动自摸和牌
  }

  /** v7.3：设置 / 读取推倒胡底分（1–10 整数，默认 1）。 */
  Game.prototype.setBaseScore = function (score) {
    var n = Math.round(Number(score));
    if (!isFinite(n) || n < 1) n = 1;
    if (n > 10) n = 10;
    this._baseScore = n;
    return this._baseScore;
  };
  Game.prototype.getBaseScore = function () {
    return this._baseScore || 1;
  };

  /**
   * 开始新一局：round 从 1 递增；庄家=(round-1)%4；圈风=floor((round-1)/4)%4；
   * handNo=圈内第几局 1..4 = ((round-1)%4)+1；洗 136 张（种子 RNG），每人 13 张。
   * 累计分数跨局保留（初始 0 或构造参数 scores）。返回 deal 事件。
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

    // 136 张牌墙（每种 4 张），用种子 RNG 洗牌
    var wall = new Array(136);
    var k, c, n, p;
    for (k = 0; k < NUM_KINDS; k++) {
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
        score: this._scores[p]
      });
    }
    // 轮流发牌，每家 13 张 → 牌墙剩 84 张
    for (n = 0; n < 13; n++) {
      for (p = 0; p < 4; p++) players[p].hand.push(this._wall.pop());
    }
    for (p = 0; p < 4; p++) players[p].hand.sort(function (a, b) { return a - b; });

    this.state = {
      round: round,
      roundWind: roundWind,
      handNo: handNo,
      dealer: dealer,
      turn: dealer,
      phase: 'draw',
      wallCount: this._wall.length,
      players: players,
      lastDiscard: null
    };

    this._ended = false;
    this._replacement = false;
    this._lastDrawnTile = null;
    this._lastDrawWasReplacement = false;
    this._forcedDiscard = null;
    this._pending = null;
    this._resolveCtx = null;
    this._skipAutoWin = false;

    return {
      type: 'deal',
      round: round,
      roundWind: roundWind,
      handNo: handNo,
      dealer: dealer,
      turn: dealer,
      wallCount: this._wall.length,
      hands: players.map(function (pl) { return pl.hand.slice(); }),
      scores: this._scores.slice()
    };
  };

  /**
   * 返回下一个事件；局结束后（win / drawGame 事件之后）返回 null。
   * 在 startRound() 之前调用也返回 null。
   */
  Game.prototype.next = function () {
    var s = this.state;
    if (!s || this._ended) return null;

    // 有待处理的决策：
    //   · 尚未 act → 原样返回同一个 decision（state 不变；可重复调用 next() 查看）；
    //   · 已 act   → 应用它；若立刻产生正常事件（discard/claim/win/decision）就返回，
    //                否则（人类过牌后由后续流程接管）继续走正常状态机。
    if (this._pending) {
      if (!this._pending.chosen) return this._pending.event;
      var applied = this._applyChosen();
      if (applied) return applied;
      s = this.state;
      if (!s || this._ended) return null;
    }

    if (s.phase === 'draw') return this._drawEvent();
    if (s.phase === 'discard') return this._discardEvent();
    if (s.phase === 'resolve') {
      var ev = this._resolveEvent();
      if (ev) return ev;
      return this._drawEvent();
    }
    return null;
  };

  /**
   * 观察者视角的剩余未知张数：4 - 自己的手牌 - 所有弃牌 - 所有副露。
   * 不扣对手暗手。返回新的 Int8Array(34)。playerIdx 省略时取 state.turn。
   * 局开始前返回全 4。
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
    idx = idx | 0;
    out.fill(4);
    var i, j, m, p, pl;
    var own = s.players[idx].hand;
    for (i = 0; i < own.length; i++) out[own[i]]--;
    for (p = 0; p < 4; p++) {
      pl = s.players[p];
      for (i = 0; i < pl.discards.length; i++) out[pl.discards[i]]--;
      for (m = 0; m < pl.melds.length; m++) {
        var ts = pl.melds[m].tiles;
        for (j = 0; j < ts.length; j++) out[ts[j]]--;
      }
    }
    for (var k2 = 0; k2 < NUM_KINDS; k2++) {
      if (out[k2] < 0) out[k2] = 0;
    }
    return out;
  };

  /* ------------------------- 状态机内部事件 ------------------------- */

  /** 摸牌（含杠后补牌）。牌墙为空 → drawGame。 */
  Game.prototype._drawEvent = function () {
    var s = this.state;
    var p = s.turn;
    if (this._wall.length === 0) {
      s.phase = 'ended';
      s.lastDiscard = null;
      this._ended = true;
      this._replacement = false;
      this._forcedDiscard = null;
      this._lastDrawnTile = null;
      this._lastDrawWasReplacement = false;
      this._pending = null;
      this._resolveCtx = null;
      this._skipAutoWin = false;
      return { type: 'drawGame' };
    }

    var tile = this._wall.pop();
    var pl = s.players[p];
    insertSorted(pl.hand, tile);
    s.wallCount = this._wall.length;
    s.phase = 'discard';
    s.lastDiscard = null;

    var replacement = this._replacement;
    this._replacement = false;
    this._lastDrawnTile = tile;
    this._lastDrawWasReplacement = replacement;
    this._forcedDiscard = null;
    this._resolveCtx = null;

    return { type: 'draw', player: p, tile: tile, replacement: replacement, wallCount: s.wallCount };
  };

  /** 当前行动者：能自摸必自摸；否则按推荐打出一张。 */
  Game.prototype._discardEvent = function () {
    var s = this.state;
    var p = s.turn;
    var pl = s.players[p];
    var mc = pl.melds.length;
    var auto = this._forcedDiscard == null;

    // 自摸和牌：AI 与手动座位都「胡必胡」（decision 协议里没有「是否自摸」这一项）。
    // _skipAutoWin：过胡后碰/吃，或血流成河自摸和牌后的继续出牌 —— 本轮不再自动和。
    if (auto && !this._skipAutoWin && isWinningHand(pl.hand, mc)) {
      return this._emitWin(p, null, this._lastDrawnTile, true);
    }

    // 手动座位：返回打牌 decision（state 不变）。碰/吃后原本给 AI 算好的强制弃牌作废。
    if (this._manual[p]) {
      this._forcedDiscard = null;
      return this._presentDiscardDecision(p);
    }

    var tile;
    if (!auto) {
      tile = this._forcedDiscard;
      this._forcedDiscard = null;
    } else {
      // 确定性 tie-break：与 UI 侧 recommendDiscard(无 rng) 的建议完全一致
      var rec = recommendFromCounts(countsOf(pl.hand), mc, this.getRemaining(p), null);
      tile = rec.discard;
    }
    if (tile === null || tile === undefined || tile < 0) {
      throw new Error('引擎内部错误：无法选择弃牌');
    }
    if (!removeOneFromHand(pl.hand, tile)) {
      throw new Error('引擎内部错误：要打出的牌不在手牌里');
    }
    pl.discards.push(tile);
    s.lastDiscard = { player: p, tile: tile };
    s.phase = 'resolve';
    s.turn = (p + 1) % 4;

    this._lastDrawnTile = null;
    this._lastDrawWasReplacement = false;
    this._skipAutoWin = false;
    this._resolveCtx = null;

    return { type: 'discard', player: p, tile: tile, wallCount: s.wallCount };
  };

  /**
   * 处理一张弃牌。
   *
   * 自动（没有 manualSeats）时：点炮（下家起顺时针第一个能和的）> 碰/杠（下家起顺时针
   * 第一个愿意的；同一家可杠且不劣则优先杠）> 吃（仅下家，且无人碰/杠）。
   *
   * 手动座位约定（对演示够用）：
   *   1. 人类能点炮 → 先从打牌者下家起顺时针依次询问这些人类（每人一次 decision，
   *      选项里同时给出 win / 其可用的碰杠吃 / pass）。人类选「和」则人类和；
   *      人类选碰/杠/吃则按人类的选择副露（人类优先，不再让 AI 点炮）。
   *   2. 能点炮的人类都「过」之后（或没有人类能点炮）→ AI 按下家起顺时针第一家能和的
   *      直接和牌（若 AI 能和且没有人类能点和 → 直接 AI 和，不询问）。
   *   3. 无人和牌 → 人类若能碰/杠/吃（合法即可，不要求 AI 的「不劣」门槛；已经过胡的人
   *      不再被问副露）→ 从下家起顺时针依次询问；人类都过（或选择副露）后 → AI 按原
   *      有优先级处理（跳过已经问过的手动座位）。人类选副露则按人类的选择执行。
   *   4. 都没人 → 下家摸牌（或牌墙空时 drawGame / 四川的 settle）。
   *   人类选「过」：本张弃牌不再有该玩家的任何动作（一次 decision 决定所有选项）。
   *   牌墙已空时：人类与 AI 都只允许点炮，不再有副露（也不询问副露）。
   *
   * 手动流程的中间态保存在 this._resolveCtx；每个手动座位对同一张弃牌最多被问一次。
   * 返回 win / claim / decision 事件；无人响应返回 null（phase 切回 draw、turn 指向下家）。
   */
  Game.prototype._resolveEvent = function () {
    var s = this.state;
    var ld = s.lastDiscard;
    if (!ld) {
      s.phase = 'draw';
      return null;
    }
    if (!this._resolveCtx) {
      var discarder = ld.player;
      var tile = ld.tile;
      var winCandidates = [];
      for (var off = 1; off < 4; off++) {
        var q = (discarder + off) % 4;
        if (this._canRon(q, tile)) winCandidates.push(q);
      }
      this._resolveCtx = {
        discarder: discarder,
        tile: tile,
        winCandidates: winCandidates,
        asked: [false, false, false, false]
      };
    }
    return this._continueResolve();
  };

  /** 结束一次弃牌响应流程（清空上下文）。 */
  Game.prototype._finishResolveCtx = function () {
    this._resolveCtx = null;
  };

  /**
   * 弃牌响应流程的推进器（自动模式下一次走完；手动模式在需要人类决策时挂起）。
   * 返回 win / claim / decision 事件，或 null（无人响应：phase='draw'，turn=下家）。
   */
  Game.prototype._continueResolve = function () {
    var s = this.state;
    var ctx = this._resolveCtx;
    if (!ctx) {
      s.phase = 'draw';
      return null;
    }
    var discarder = ctx.discarder;
    var tile = ctx.tile;
    var i, q;

    // 1) 人类能点炮的：先从下家起顺时针依次询问（每人一次，含过）。
    for (i = 0; i < ctx.winCandidates.length; i++) {
      q = ctx.winCandidates[i];
      if (this._manual[q] && !ctx.asked[q]) {
        ctx.asked[q] = true;
        return this._presentClaimDecision(q, discarder, tile);
      }
    }
    // 2) 能点炮的人类都过了（或没有人类能点）：AI 按下家起顺时针第一家和牌。
    for (i = 0; i < ctx.winCandidates.length; i++) {
      q = ctx.winCandidates[i];
      if (!this._manual[q]) {
        this._finishResolveCtx();
        return this._emitWin(q, discarder, tile, false);
      }
    }
    // 3) 人类副露：合法即可（碰/杠/吃都给出选项，可过）。已经过胡/询问过的跳过。
    if (s.wallCount > 0) {
      for (var off = 1; off < 4; off++) {
        q = (discarder + off) % 4;
        if (!this._manual[q] || ctx.asked[q]) continue;
        var opts = this._claimOptions(q, tile);
        if (opts.canPeng || opts.canGang || opts.chi.length > 0) {
          ctx.asked[q] = true;
          return this._presentClaimDecision(q, discarder, tile);
        }
      }
      // 4) AI 副露：跳过手动座位（它们已经被问过 / 无合法选项）。
      var found = this._findClaim(discarder, tile, this._manual);
      if (found) {
        this._finishResolveCtx();
        return this._applyClaim(found, discarder, tile);
      }
    }
    // 5) 无人响应。
    this._finishResolveCtx();
    s.phase = 'draw';
    s.turn = (discarder + 1) % 4;
    return null;
  };

  /** 某玩家能否点炮和这张牌（只看牌型；番数在四川引擎里另有门槛）。 */
  Game.prototype._canRon = function (q, tile) {
    var pl = this.state.players[q];
    var c = countsOf(pl.hand);
    c[tile]++;
    return isWin(c, pl.melds.length);
  };

  /**
   * 手动座位对这张弃牌的「合法选项」（只判断合法，不用 AI 的「不劣」门槛）：
   * { canWin, canPeng, canGang, chi:[[k,k,k],...], canPass:true }。
   * 牌墙空时只允许和牌，不给碰/杠/吃选项（与 AI 一致）。
   */
  Game.prototype._claimOptions = function (q, tile) {
    var s = this.state;
    var c = countsOf(s.players[q].hand);
    var opts = { canWin: this._canRon(q, tile), canPeng: false, canGang: false, chi: [], canPass: true };
    if (s.wallCount > 0) {
      if (c[tile] >= 2) opts.canPeng = true;
      if (c[tile] >= 3) opts.canGang = true;
      var ld = s.lastDiscard;
      if (ld && q === (ld.player + 1) % 4 && tile < 27) {
        var t = tile % 9;
        if (t <= 6 && c[tile + 1] > 0 && c[tile + 2] > 0) opts.chi.push([tile, tile + 1, tile + 2]);
        if (t >= 1 && t <= 7 && c[tile - 1] > 0 && c[tile + 1] > 0) opts.chi.push([tile - 1, tile, tile + 1]);
        if (t >= 2 && c[tile - 1] > 0 && c[tile - 2] > 0) opts.chi.push([tile - 2, tile - 1, tile]);
      }
    }
    return opts;
  };

  /**
   * 手动座位的「AI 建议」响应：能胡必胡（win）；否则用与 AI 完全相同的「不劣」门槛
   * 评估碰/杠/吃（碰/杠优先于吃，同一类里按向听→进张→杠>碰>吃→牌码挑最优）；
   * 没有可接受的副露就建议 pass。这样「每次 recommendAction」时，该玩家自己的选择与
   * 全自动 AI 在同一局面下的选择一致。
   */
  Game.prototype._recommendClaim = function (q, tile, options) {
    if (options.canWin) return { type: 'claim', claim: 'win' };
    if (options.canPeng || options.canGang) {
      var plans = this._meldPlans(q, tile);
      if (plans.length > 0) {
        var best = pickBestPlan(plans);
        return { type: 'claim', claim: best.claim };
      }
    }
    if (options.chi.length > 0) {
      var chis = this._chiPlans(q, tile);
      if (chis.length > 0) {
        var b = pickBestPlan(chis);
        return { type: 'claim', claim: 'chi', tiles: b.tiles.slice() };
      }
    }
    return { type: 'claim', claim: 'pass' };
  };

  /* ------------------------- 手动决策：decision / act ------------------------- */

  Game.prototype._setPending = function (pending) {
    pending.chosen = null;
    this._pending = pending;
    return pending.event;
  };

  /**
   * 生成打牌 decision（不改变 state）。
   * options: { recommend, legalTiles, analyze }；recommendAction: {type:'discard', tile}。
   */
  Game.prototype._presentDiscardDecision = function (p) {
    var s = this.state;
    var pl = s.players[p];
    var mc = pl.melds.length;
    var remaining = this.getRemaining(p);
    var counts = countsOf(pl.hand);
    var recommend = recommendFromCounts(counts, mc, remaining, null);
    var analyze = analyzeHand(counts, mc, remaining);
    var legal = [];
    for (var k = 0; k < 34; k++) if (counts[k] > 0) legal.push(k);
    var options = { recommend: recommend, legalTiles: legal, analyze: analyze };
    var recommendAction = { type: 'discard', tile: recommend.discard };
    return this._setPending({
      kind: 'discard',
      player: p,
      options: options,
      recommendAction: recommendAction,
      event: {
        type: 'decision',
        kind: 'discard',
        player: p,
        options: options,
        recommendAction: recommendAction
      }
    });
  };

  /**
   * 生成响应弃牌的 claim decision（不改变 state）。
   * options: { canWin, canPeng, canGang, chi:[[k,k,k],...], canPass:true }；
   * recommendAction: {type:'claim', claim:'win'|'gang'|'peng'|'chi'|'pass', tiles?}。
   */
  Game.prototype._presentClaimDecision = function (q, discarder, tile) {
    var opts = this._claimOptions(q, tile);
    var recommendAction = this._recommendClaim(q, tile, opts);
    return this._setPending({
      kind: 'claim',
      player: q,
      from: discarder,
      tile: tile,
      options: opts,
      recommendAction: recommendAction,
      event: {
        type: 'decision',
        kind: 'claim',
        player: q,
        from: discarder,
        tile: tile,
        options: opts,
        recommendAction: recommendAction
      }
    });
  };

  /**
   * 提交当前 pending 决策。非法 action 抛 Error 且不修改 pending（可重试）。
   * 合法 action 只记下选择；state 仍不变，要等下一次 next() 才应用并产出正常事件。
   *   discard: {type:'discard', tile}
   *   claim  : {type:'claim', claim:'win'|'gang'|'peng'|'chi'|'pass'}（chi 另需 tiles:[k,k,k]）
   * 返回 this（链式方便调用）。
   */
  Game.prototype.act = function (action) {
    var pend = this._pending;
    if (!pend) throw new Error('当前没有待处理的决策');
    if (pend.chosen) throw new Error('已提交决策，请先调用 next() 应用');
    if (!action || typeof action !== 'object') throw new Error('act(action) 需要一个对象参数');

    if (pend.kind === 'discard') {
      if (action.type !== 'discard') throw new Error("当前是打牌决策，需要 {type:'discard', tile}");
      var tile = Number(action.tile);
      if (!isFinite(tile) || Math.floor(tile) !== tile) throw new Error('弃牌 tile 非法: ' + action.tile);
      if (pend.options.legalTiles.indexOf(tile) < 0) throw new Error('不能打出这张牌: ' + tile);
      pend.chosen = { type: 'discard', tile: tile };
      return this;
    }

    if (pend.kind === 'claim') {
      if (action.type !== 'claim') throw new Error("当前是响应决策，需要 {type:'claim', claim:...}");
      var claim = action.claim;
      if (['win', 'gang', 'peng', 'chi', 'pass'].indexOf(claim) < 0) {
        throw new Error('未知的 claim 选项: ' + claim);
      }
      if (claim === 'win' && !pend.options.canWin) throw new Error('当前不能和牌');
      if (claim === 'peng' && !pend.options.canPeng) throw new Error('当前不能碰');
      if (claim === 'gang' && !pend.options.canGang) throw new Error('当前不能杠');
      if (claim === 'chi') {
        if (!action.tiles || action.tiles.length !== 3) throw new Error('吃需要 tiles:[k,k,k]');
        var want = action.tiles.slice().map(Number).sort(function (a, b) { return a - b; });
        var found = null;
        for (var i = 0; i < pend.options.chi.length; i++) {
          var opt = pend.options.chi[i].slice().sort(function (a, b) { return a - b; });
          if (opt[0] === want[0] && opt[1] === want[1] && opt[2] === want[2]) {
            found = pend.options.chi[i].slice();
            break;
          }
        }
        if (!found) throw new Error('不合法或不可选的吃法: ' + JSON.stringify(action.tiles));
        pend.chosen = { type: 'claim', claim: 'chi', tiles: found };
      } else {
        pend.chosen = { type: 'claim', claim: claim };
      }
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

  /**
   * 应用已提交的选择：更新 state 并返回应产出的事件；
   * 返回 null 表示交给正常流程继续（人类过牌后由后续响应流程 / 摸牌接管）。
   */
  Game.prototype._applyChosen = function () {
    var pend = this._pending;
    var chosen = pend.chosen;
    var s = this.state;
    var p = pend.player;
    this._pending = null;

    if (pend.kind === 'discard') {
      var pl = s.players[p];
      if (!removeOneFromHand(pl.hand, chosen.tile)) {
        throw new Error('引擎内部错误：决策的弃牌不在手牌里');
      }
      pl.discards.push(chosen.tile);
      s.lastDiscard = { player: p, tile: chosen.tile };
      s.phase = 'resolve';
      s.turn = (p + 1) % 4;
      this._lastDrawnTile = null;
      this._lastDrawWasReplacement = false;
      this._skipAutoWin = false;
      this._resolveCtx = null;
      return { type: 'discard', player: p, tile: chosen.tile, wallCount: s.wallCount };
    }

    // claim
    var from = pend.from;
    var tile = pend.tile;
    if (chosen.claim === 'pass') {
      // 该玩家在本张弃牌上已问过（ctx.asked 已置位）：继续响应流程。
      return this._continueResolve();
    }
    if (chosen.claim === 'win') {
      this._finishResolveCtx();
      this._skipAutoWin = false;
      return this._emitWin(p, from, tile, false);
    }

    var plan;
    if (chosen.claim === 'peng') {
      plan = { claim: 'peng', tiles: [tile, tile, tile], used: [tile, tile], discard: null };
    } else if (chosen.claim === 'gang') {
      plan = { claim: 'gang', tiles: [tile, tile, tile, tile], used: [tile, tile, tile], discard: null };
    } else {
      var t3 = chosen.tiles.slice().sort(function (a, b) { return a - b; });
      var used = t3.slice();
      used.splice(used.indexOf(tile), 1); // 被吃的那张来自牌河，其余两张来自手牌
      plan = { claim: 'chi', tiles: t3, used: used, discard: null };
    }
    this._finishResolveCtx();
    // 手动座位碰/吃后，下一事件是它自己的打牌 decision；AI 的强制弃牌作废。
    // 过胡后碰/吃可能仍是一手和牌型（把点炮张留在了自己手里）——这一轮不再自动和牌。
    if (chosen.claim === 'peng' || chosen.claim === 'chi') this._skipAutoWin = true;
    return this._applyClaim({ player: p, plan: plan }, from, tile);
  };

  /**
   * 找出这张弃牌该被谁、以什么方式副露。
   * 规则：点炮优先（_resolveEvent 先查）> 碰/杠 > 吃。
   *   · 碰/杠：从打牌者下家起顺时针找第一家「愿意」的玩家；同一家可杠且方案不劣时优先杠。
   *   · 吃：仅下家；必须没有任何人愿意碰/杠时才轮到。
   * （规格只规定「点炮 > 碰/杠 > 吃」，未细分子项；这里取常见的「碰/杠按座位顺序优先于吃」。）
   * 返回 { player, plan } 或 null。
   */
  Game.prototype._findClaim = function (discarder, tile, skip) {
    var off, q, plans;
    for (off = 1; off < 4; off++) {
      q = (discarder + off) % 4;
      if (skip && skip[q]) continue;
      plans = this._meldPlans(q, tile);
      if (plans.length) return { player: q, plan: pickBestPlan(plans) };
    }
    q = (discarder + 1) % 4;
    if (skip && skip[q]) return null;
    plans = this._chiPlans(q, tile);
    if (plans.length) return { player: q, plan: pickBestPlan(plans) };
    return null;
  };

  /** 某玩家对这张弃牌的「当前手牌」评估上下文（13 - 3*mc 张听牌态）。 */
  Game.prototype._claimContext = function (q) {
    var s = this.state;
    var pl = s.players[q];
    var mc = pl.melds.length;
    var remaining = this.getRemaining(q);
    var counts = countsOf(pl.hand);
    var cur = analyzeWorking(counts, mc, remaining);
    return { mc: mc, remaining: remaining, counts: counts, cur: cur };
  };

  /** 副露后与当前相比「不劣」：向听更低；或向听相同且进张数不差。 */
  function claimNotWorse(cur, postShanten, postUkeireCount) {
    return postShanten < cur.shanten ||
      (postShanten === cur.shanten && postUkeireCount >= cur.ukeireCount);
  }

  /** 对某张弃牌，该玩家的碰 / 明杠方案（仅保留「不劣于当前」的方案）。 */
  Game.prototype._meldPlans = function (q, tile) {
    var ctx = this._claimContext(q);
    var c = ctx.counts;
    var mc = ctx.mc;
    var plans = [];
    if (c[tile] >= 2) {
      var nc = c.slice();
      nc[tile] -= 2;
      var rec = recommendFromCounts(nc, mc + 1, ctx.remaining, null);
      if (claimNotWorse(ctx.cur, rec.shanten, rec.ukeireCount)) {
        plans.push({
          claim: 'peng',
          tiles: [tile, tile, tile],
          used: [tile, tile],
          discard: rec.discard,
          postShanten: rec.shanten,
          postUkeireCount: rec.ukeireCount
        });
      }
    }
    if (c[tile] >= 3) {
      var ng = c.slice();
      ng[tile] -= 3;
      var a = analyzeWorking(ng, mc + 1, ctx.remaining);
      if (claimNotWorse(ctx.cur, a.shanten, a.ukeireCount)) {
        plans.push({
          claim: 'gang',
          tiles: [tile, tile, tile, tile],
          used: [tile, tile, tile],
          discard: null,
          postShanten: a.shanten,
          postUkeireCount: a.ukeireCount
        });
      }
    }
    return plans;
  };

  /**
   * 下家对这张弃牌的吃牌方案（试所有能成的顺子）。
   * 吃的门槛比碰/杠更保守：向听更低，或同向听时进张严格更多（「略好」才吃），
   * 避免见吃就吃、把门清和清一色胚子都吃没了。
   */
  Game.prototype._chiPlans = function (q, tile) {
    if (tile >= 27) return [];
    if (q !== (this.state.lastDiscard.player + 1) % 4) return [];
    var ctx = this._claimContext(q);
    var c = ctx.counts;
    var mc = ctx.mc;
    var rem = ctx.remaining;
    var plans = [];
    var t = tile % 9;

    function tryChi(usedA, usedB, tiles) {
      if (c[usedA] <= 0 || c[usedB] <= 0) return;
      var nc = c.slice();
      nc[usedA]--;
      nc[usedB]--;
      var rec = recommendFromCounts(nc, mc + 1, rem, null);
      // 吃是最「伤门清」的副露：同向听时必须真的多进张（严格更好）才吃，避免见吃就吃。
      var better = rec.shanten < ctx.cur.shanten ||
        (rec.shanten === ctx.cur.shanten && rec.ukeireCount > ctx.cur.ukeireCount);
      if (better) {
        plans.push({
          claim: 'chi',
          tiles: tiles,
          used: [usedA, usedB],
          discard: rec.discard,
          postShanten: rec.shanten,
          postUkeireCount: rec.ukeireCount
        });
      }
    }

    if (t <= 6 && c[tile + 1] > 0 && c[tile + 2] > 0) tryChi(tile + 1, tile + 2, [tile, tile + 1, tile + 2]);
    if (t >= 1 && t <= 7 && c[tile - 1] > 0 && c[tile + 1] > 0) tryChi(tile - 1, tile + 1, [tile - 1, tile, tile + 1]);
    if (t >= 2 && c[tile - 1] > 0 && c[tile - 2] > 0) tryChi(tile - 1, tile - 2, [tile - 2, tile - 1, tile]);
    return plans;
  };

  /** 应用一次碰 / 明杠 / 吃：移走牌河最后一张、扣手牌、加副露、切换 turn / phase。 */
  Game.prototype._applyClaim = function (found, discarder, tile) {
    var s = this.state;
    var q = found.player;
    var plan = found.plan;
    this._pending = null;
    this._resolveCtx = null;
    var fromP = s.players[discarder];
    var qP = s.players[q];

    // 放炮者牌河：去掉最后一张（理论上就是 tile）
    if (fromP.discards.length && fromP.discards[fromP.discards.length - 1] === tile) {
      fromP.discards.pop();
    } else {
      var di = fromP.discards.lastIndexOf(tile);
      if (di >= 0) fromP.discards.splice(di, 1);
    }

    // 副露者手牌：去掉相应的 2 张（碰/吃）或 3 张（杠）
    for (var i = 0; i < plan.used.length; i++) {
      if (!removeOneFromHand(qP.hand, plan.used[i])) {
        throw new Error('引擎内部错误：副露用牌不在手牌里');
      }
    }
    qP.melds.push({ type: plan.claim, tiles: plan.tiles.slice(), from: discarder });

    s.turn = q;
    this._lastDrawnTile = null;
    this._lastDrawWasReplacement = false;

    if (plan.claim === 'gang') {
      s.phase = 'draw';
      this._replacement = true; // 下一事件是杠后补牌 draw(replacement=true)
      this._forcedDiscard = null;
    } else {
      s.phase = 'discard';
      this._replacement = false;
      this._forcedDiscard = plan.discard; // 下一事件就是这家打出这张
    }

    return {
      type: 'claim',
      player: q,
      claim: plan.claim,
      tile: tile,
      from: discarder,
      tiles: plan.tiles.slice()
    };
  };

  /**
   * 结算和牌并结束本局。
   * 重要：不改动任何人的手牌 / 牌河（点炮的和牌张留在放炮者 discards 里）。
   * 只把分数写入累计分 + state.players[i].score，phase='ended'，turn=和牌者。
   */
  Game.prototype._emitWin = function (playerIdx, from, tile, selfDraw) {
    var s = this.state;
    var pl = s.players[playerIdx];
    var mc = pl.melds.length;

    // 用于算番的「完整和牌暗手」：自摸时已含摸入牌；点炮时临时加上和牌张（不改 state）
    var winCounts = countsOf(pl.hand);
    if (!selfDraw) winCounts[tile] += 1;
    var replacement = selfDraw && this._lastDrawWasReplacement;
    var info = winPatterns(winCounts, pl.melds, selfDraw, replacement);
    var patterns = info.patterns;
    var fan = info.fan;

    var baseScore = this.getBaseScore();
    var deltas = [0, 0, 0, 0];
    if (selfDraw) {
      for (var i = 0; i < 4; i++) {
        if (i === playerIdx) continue;
        deltas[i] = -fan * baseScore;
        deltas[playerIdx] += fan * baseScore;
      }
    } else {
      deltas[from] = -3 * fan * baseScore;
      deltas[playerIdx] = 3 * fan * baseScore;
    }
    for (var p = 0; p < 4; p++) {
      this._scores[p] += deltas[p];
      s.players[p].score = this._scores[p];
    }

    s.phase = 'ended';
    s.turn = playerIdx;
    this._ended = true;
    this._replacement = false;
    this._forcedDiscard = null;
    this._lastDrawnTile = null;
    this._lastDrawWasReplacement = false;
    this._pending = null;
    this._resolveCtx = null;
    this._skipAutoWin = false;
    // 点炮：lastDiscard 保留到局终；自摸：摸牌时已置 null。

    var hands = s.players.map(function (x) { return x.hand.slice(); });
    var melds = s.players.map(function (x) {
      return x.melds.map(function (m) {
        return { type: m.type, tiles: m.tiles.slice(), from: m.from };
      });
    });
    var patternOut = patterns.map(function (x) { return { name: x.name, fan: x.fan }; });

    return {
      type: 'win',
      player: playerIdx,
      from: selfDraw ? null : from,
      tile: tile,
      selfDraw: selfDraw,
      hand: pl.hand.slice(),
      patterns: patternOut,
      fan: fan,
      baseScore: baseScore,
      deltas: deltas,
      scores: this._scores.slice(),
      hands: hands,
      melds: melds
    };
  };

  /* =========================================================================
   * 6. 导出
   * ========================================================================= */

  return {
    // 牌与命名
    KIND_NAMES: KIND_NAMES,
    SEAT_NAMES: SEAT_NAMES,
    WIND_NAMES: WIND_NAMES,
    kindToName: kindToName,
    kindToCode: kindToCode,
    suitOf: suitOf,
    countsOf: countsOf,
    // 向听 / 牌效 / 和牌
    shanten: shanten,
    isWin: isWin,
    isWinningHand: isWinningHand,
    analyzeHand: analyzeHand,
    recommendDiscard: recommendDiscard,
    scoreWin: scoreWin,
    clearCaches: clearCaches,
    // 对局
    Game: Game
  };
});
