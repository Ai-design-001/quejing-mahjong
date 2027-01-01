/* ============================================================
   雀境 · 应用编排层 v2.1
   - 推倒胡 / 四川血战到底 / 四川血流成河 / 夹江幺鸡
   - 观战（AI 托管）与上手（你坐东家，点手牌出牌 / 吃碰杠胡 / 定缺）
   - 牌谱录制、导出、导入、时间轴复盘、示例牌谱
   - 直播模式（清屏 + 解说条，可透明背景给 OBS）、教学提示与推荐牌金边
   - 0.25×–4× 连续速度调节、单步暂停
   - v2.1：两次掷骰定方位/抓牌点、点牌看张数/和牌概率/AI 讲解、定缺徽标、自动理牌
   ============================================================ */
/* global THREE, MJEngine, MJSichuan, MahjongScene, Sound */
(function () {
  'use strict';

  var WIND = ['东', '南', '西', '北'];
  var SUITS = ['万', '条', '筒'];
  var CN_NUM = ['零', '一', '二', '三', '四', '五', '六', '七', '八'];
  var $ = function (id) { return document.getElementById(id); };

  var els = {
    loading: $('loading'), roundLabel: $('roundLabel'), turnLabel: $('turnLabel'), wallLabel: $('wallLabel'),
    variantLabel: $('variantLabel'), variantSwitch: $('variantSwitch'), variantMenu: $('variantMenu'),
    playerRows: $('playerRows'), godTag: $('godTag'), advice: $('advice'), adviceTile: $('adviceTile'), adviceSub: $('adviceSub'),
    playBtn: $('playBtn'), playIco: $('playIco'), playTxt: $('playTxt'), stepBtn: $('stepBtn'),
    speedRange: $('speedRange'), speedVal: $('speedVal'), nextBtn: $('nextBtn'), autoChk: $('autoChk'),
    viewSeg: $('viewSeg'), orbitBtn: $('orbitBtn'), godBtn: $('godBtn'), soundBtn: $('soundBtn'),
    feed: $('feed'), eventCount: $('eventCount'),
    resultLayer: $('resultLayer'), resultCard: $('resultCard'), resKicker: $('resKicker'), resTitle: $('resTitle'),
    resTile: $('resTile'), resPatterns: $('resPatterns'), resFan: $('resFan'), resDeltas: $('resDeltas'),
    resWins: $('resWins'), resHands: $('resHands'), resLedger: $('resLedger'),
    resDetail: $('resDetail'), resNext: $('resNext'), resNextBtn: $('resNextBtn'),
    hint: $('hint'),
    // v2
    modebar: $('modebar'), modeSeg: $('modeSeg'), replayBtn: $('replayBtn'), streamBtn: $('streamBtn'),
    teachBtn: $('teachBtn'), ruleBtn: $('ruleBtn'),
    replaybar: $('replaybar'), replayExit: $('replayExit'), replayPrev: $('replayPrev'), replayPlay: $('replayPlay'),
    replayPlayIco: $('replayPlayIco'), replayNext: $('replayNext'), replayRange: $('replayRange'),
    replayStep: $('replayStep'), replaySpeedRange: $('replaySpeedRange'), replaySpeedVal: $('replaySpeedVal'),
    replaySample: $('replaySample'), replayImportBtn: $('replayImportBtn'), replayExportBtn: $('replayExportBtn'),
    replayFile: $('replayFile'), replayCaption: $('replayCaption'),
    decisionBar: $('decisionBar'), decKicker: $('decKicker'), decText: $('decText'), decActions: $('decActions'),
    dingqueModal: $('dingqueModal'), dqOptions: $('dqOptions'),
    huanModal: $('huanModal'), huanKicker: $('huanKicker'), huanTitle: $('huanTitle'), huanMeta: $('huanMeta'), huanRec: $('huanRec'),
    huanTiles: $('huanTiles'), huanCount: $('huanCount'), huanRecBtn: $('huanRecBtn'),
    huanClearBtn: $('huanClearBtn'), huanConfirmBtn: $('huanConfirmBtn'), huanHint: $('huanHint'),
    rulesModal: $('rulesModal'), rulesClose: $('rulesClose'), ruleGrid: $('ruleGrid'), ruleNotes: $('ruleNotes'),
    ruleOptions: $('ruleOptions'), ruleCurrentName: $('ruleCurrentName'), ruleCurrentTags: $('ruleCurrentTags'),
    streamBar: $('streamBar'), streamComment: $('streamComment'), streamScores: $('streamScores'), streamExit: $('streamExit'),
    livebar: $('livebar'), liveStatus: $('liveStatus'), liveCount: $('liveCount'), liveExit: $('liveExit'),
    diceCallout: $('diceCallout'),
    inspector: $('inspector'), insTile: $('insTile'), insZone: $('insZone'), insRemain: $('insRemain'),
    insStats: $('insStats'), insWhy: $('insWhy'), insActions: $('insActions'), insClose: $('insClose'), insMore: $('insMore'),
    detailModal: $('detailModal'), detailClose: $('detailClose'), detailTitle: $('detailTitle'), detailBody: $('detailBody'),
    adviceMore: $('adviceMore'), shapeModal: $('shapeModal'), shapeClose: $('shapeClose'), shapeTitle: $('shapeTitle'), shapeBody: $('shapeBody'),
    shapeKicker: $('shapeKicker'), decAi: $('decAi'),
    teachTip: $('teachTip'), teachText: $('teachText'), toast: $('toast')
  };

  /* ----------------------------- 玩法元数据 ----------------------------- */
  var VARIANTS = {
    tuidaohu: {
      key: 'tuidaohu', label: '推倒胡', engine: 'mj', settleTitle: '本局结束',
      sub: '136 张 · 吃碰杠 · 点炮/自摸',
      desc: '经典四人推倒胡，带字牌；可吃、碰、明杠、自摸、点炮，番型简单。',
      rules: '<span class="rn-h">推倒胡 · 本演示约定</span>' +
        '<b>牌</b>：136 张（万/条/筒/东南西北中发白），无花牌、无癞子。<br>' +
        '<b>动作</b>：吃（仅下家）、碰、明杠（从弃牌）、自摸、点炮；不做暗杠 / 补杠 / 抢杠 / 一炮多响。<br>' +
        '<b>和牌</b>：4 面子 + 雀头、七对（四张同牌算两对）、十三幺。<br>' +
        '<b>计番</b>：平胡 1；自摸 +1、门清 +1、碰碰胡 +2、清一色 +4、混一色 +2、七对 +2、十三幺 +8、杠上开花 +1。' +
        '自摸时其余三家各付 <b>fan × 底分</b> 分；点炮时放炮者付 <b>3 × fan × 底分</b> 分，其余 0。底分默认 1，可在规则里设 1–10 分。<br>' +
        '<b>上手</b>：你坐东家；摸牌后点击手牌（或牌名按钮）打出；别人打出的牌若可碰/杠/吃/和，会弹出选项（可点「过」）。'
    },
    xuezhan: {
      key: 'xuezhan', label: '四川 · 血战到底', engine: 'sichuan', settleTitle: '血战结束',
      scoreMode: 'mult', maxFan: 20, capOptions: [20, 64, 128, 256],
      sub: '108 张 · 定缺 · 血战到底 · 平胡3 / 对对胡5 / 七对10 / 十八罗汉64 · 默认20倍封顶',
      desc: '108 张无字牌，定缺；胡一家少一家，直到 3 家胡牌/认输或牌墙摸完。新规：平胡3、对对胡5、七对/金钩钓10、龙七对8、十八罗汉64；清一色×4、根/杠上花/杠上炮/抢杠/海底×2、自摸+1；默认20倍封顶。好友约局：2 人血战（任意一家和牌立即结算）、刮风下雨开关、自摸加底、天地胡 32 倍。',
      rules: [
        '<span class="rn-h">四川 · 血战到底 · 新规（v7）</span>',
        '<b>牌与开局</b>：108 张（万/条/筒 1–9，无字牌）；换三张（默认开启，可在「设置 → 好友约局」或规则模块关闭；同花色 3 张，方向顺/逆/对家随机；手动选牌：上手在弹窗里点选 3 张，AI 座位自动推荐）→ 定缺 → 庄家起逆时针打牌。',
        '<b>定缺</b>：每人选 1 门为缺；手中有缺牌必须先打缺；缺门牌不能碰/杠；缺一门才能胡；花猪照查。',
        '<b>出牌与副露</b>：无吃；可碰、直杠、补杠、暗杠；牌墙为 0 不能开杠；碰后若可补杠/暗杠须等下次自己摸牌；胡牌者退出，认输者跳过；3 家胡牌/认输或墙空结束。',
        '<b>胡牌</b>：点炮、自摸、抢杠；一炮多响、多人抢杠（只抢补杠）。先弃后胡：过牌后在自己下一次操作前不能胡同张或更小番，加番可胡。牌墙剩余 ≤4 张时能胡必胡；若与先弃后胡同存，遵从先弃后胡。',
        '<b>基本牌型</b>：平胡 3、对对胡 5、七对 10、金钩钓 10、龙七对 8、十八罗汉 64（四杠单吊；带四张同牌按龙七对，二者互斥）。',
        '<b>另加番（乘）</b>：清一色 ×4；抢杠、根、杠上花、杠上炮、海底捞月、海底炮各 ×2；根仅算手牌四归一，已杠不算。',
        '<b>自摸</b>：自摸 +1（加在乘算结果之后）。',
        '<b>算分</b>：总番数 = min(基本倍数 × 加番倍数 + 自摸, 当前封顶)；牌型番钱 = 底分 × 总番数。底分默认 1，可在规则里设 1–10 分；默认 20 倍封顶，好友约局可选 20/64/128/256。',
        '<b>杠钱</b>：直杠 2 倍向点杠玩家收；补杠 1 倍、暗杠 2 倍向其他未胡且未认输玩家收；被抢的杠不算杠钱；流局未听牌且未认输玩家退回已付杠钱。',
        '<b>查花猪 / 查叫</b>：花猪固定赔 32 倍底注；花猪只赔花猪不赔查叫；查叫按未胡且听牌玩家最大番与封顶取小。',
        '<b>好友约局</b>：局数 4/8/16/32（打满自动停下，可「再来一场」）；单机音效由顶部「音效」开关控制；人数 4 / 2 —— 2 人仅血战生效：只发东南两家各 13 张、牌墙剩 82 张，换三张为两家对换，任意一家和牌后立即结算（剩下一家按未和者参加查花猪 / 查大叫）；血战规则可在设置里开关：刮风下雨（关闭后所有杠钱不计、也不退杠）、自摸加底（自摸在 +1 之外再 +1 底，总 +2）、天地胡（天胡 / 地胡按 32 倍 6 番固定，不叠加其他牌型与加成，仍受封顶）。局数立即生效，其余规则项下一局开始时生效。',
        '<b>实现说明</b>：换三张已改为手动选牌（上手点选 3 张同花色；观战与 AI 座位自动按推荐选牌）；2 人血战、刮风下雨开关、自摸加底、天地胡已接入「设置 → 好友约局」，规则项下一局生效。'
      ].join('<br>')
    },
    xueliu: {
      key: 'xueliu', label: '四川 · 血流成河', engine: 'sichuan', settleTitle: '血流结束',
      scoreMode: 'exp', maxFan: 6, capOptions: [6],
      sub: '108 张 · 定缺 · 胡后不离场 · 平胡0 / 对对胡1 / 金钩钓3 / 清龙七对5 · 6番封顶',
      desc: '108 张无字牌，无癞子；换三张（任意花色 3 张，手动选牌）→定缺；胡后不离场、可以继续胡，直到牌墙摸完。新规番型与另加番照表；查花猪 32 倍；补杠向放碰玩家收。',
      rules: [
        '<span class="rn-h">四川 · 血流成河 · 新规（v7）</span>',
        '<b>牌与开局</b>：108 张，无癞子；换三张（默认开启，可在「设置 → 好友约局」或规则模块关闭；任意花色 3 张，可跨花色，方向顺/逆/对家随机；手动选牌：上手在弹窗里点选 3 张，AI 座位自动推荐）→ 定缺 → 庄家逆时针；胡后不退出，可继续胡到牌墙摸完。',
        '<b>定缺</b>：选 1 门为缺；先打缺；缺一门才能胡。',
        '<b>出牌与副露</b>：无吃；碰/杠不能用缺牌；牌墙为 0 不能再开杠；开杠后从牌墙尾补牌。',
        '<b>胡牌</b>：点炮、自摸、抢杠；一炮多响；只抢补杠。先弃后胡允许；非首次胡牌能胡必胡（冲突时以能胡必胡为准）。',
        '<b>胡后限制</b>：不能碰牌；不能换听/换牌；摸到的牌若不胡/不杠必须打出。本实现：胡后牌河副露暂不开放；暗杠/补杠须在开杠后仍听牌且听张不变才自动执行；首次胡后摸打由锁牌自动打出。',
        '<b>基本牌型</b>：平胡 0、对对胡 1、清一色 2、七对 2、金钩钓 3、清对 3、龙七对 4、清七对 4、清金钩钓 4、清龙七对 5。',
        '<b>另加番</b>：自摸、根、杠上花、杠上炮、抢杠胡、海底捞、海底炮各 +1；根仅算手牌四归一，已杠不算。',
        '<b>算分</b>：总番数 = min(基本番型 + 另加番, 6)；牌型番钱 = 底分 × 2^总番数。底分默认 1，可在规则里设 1–10 分。',
        '<b>杠钱</b>：直杠 1 倍向点杠玩家收；补杠 1 倍向放碰玩家收；暗杠 2 倍向其他三家收；被抢的杠不算；流局退杠。',
        '<b>流局</b>：查花猪固定赔 32 倍底注；花猪只赔花猪不赔查叫；查叫按未胡且听牌玩家最大番与封顶取小。',
        '<b>实现说明</b>：换三张已改为手动选牌（任意花色 3 张，可跨花色；AI 座位自动推荐）；查缺在打牌阶段通过「必须打缺牌」强制；结束=牌墙摸完（全员认输可提前结束）。'
      ].join('<br>')
    },
jiajiang: {
  key: 'jiajiang', label: '夹江 · 幺鸡麻将', engine: 'sichuan', settleTitle: '幺鸡结算',
  scoreMode: 'exp', maxFan: 6, capOptions: [5, 6, 7],
  sub: '108 张 · 幺鸡癞子 · 软/硬碰杠 · 平胡0 / 大对子1 / 清龙七对5 · 默认6番封顶',
  desc: '108 张血战底子；1条=幺鸡癞子；换三张（同花色、手动选牌）→定缺；软碰最多1癞、软杠最多2癞；平胡0/大对子1/七对2/清七对3/龙七对4/清大对4/清龙七对5；自摸、无鸡、根等另加番；默认6番封顶；四癞子钱32倍即时；提牌真牌可被抢胡。',
  rules: [
    '<span class="rn-h">夹江 · 幺鸡麻将 · 新规（v7）</span>',
    '<b>牌与癞子</b>：108 张万/条/筒；1 条即幺鸡，为万能癞子，可替代任意牌，也可当作 1 条本身参与和牌；癞子不允许打出（仅剩癞子且无法和牌的极端情况由引擎兜底）。',
    '<b>开局</b>：换三张（默认开启，可在「设置 → 好友约局」或规则模块关闭；同花色 3 张、幺鸡不参与，方向顺/逆/对家随机；手动选牌：上手在弹窗里点选 3 张，AI 座位自动推荐）→ 定缺 → 从庄家起逆时针打牌。',
    '<b>定缺</b>：从万/筒/条选 1 门为缺；必须打完缺牌才能打其他牌；缺一门才能胡。',
    '<b>出牌</b>：当前为点选/再点或牌钮出牌（暂未做拖动）；碰牌后不能马上打出刚碰的那张牌；癞子不允许打出。',
    '<b>软 / 硬副露</b>：用癞子替代的叫软碰/软杠，不用癞子的叫硬碰/硬杠；无吃。软碰最多 1 张癞子（有 2 张本牌时不能用癞子）；软杠最多 2 张癞子（3 真 0 癞、2 真 1 癞、1 真 2 癞）；0 真 + 2/3 癞不允许；1 条不能当作自身牌参与碰/杠。操作优先级：胡 ＞ 硬杠 ＞ 硬碰 ＞ 软杠 ＞ 软碰；多人可软杠时本牌多者优先，本牌相同按出牌者逆时针顺序。结算终局手牌、实时解说与操作按钮统一标注 软碰 / 软杠 / 硬碰 / 硬杠（带幺鸡 = 软，不带 = 硬；暗杠仍显示暗杠）。',
    '<b>提牌与抢胡</b>：已用癞子参与碰/杠，手中又有该组真牌时，把癞子提回手牌、真牌补进副露（自动连续提牌）。提牌完成后，若换进副露的真牌可被对手和牌，会进入“抢胡窗口”：对手可选 胡 / 过（可一炮多响），由提牌者付分，和牌记为 抢胡；有人抢胡则回滚被抢那一步及之后的提牌（该步恢复软副露，被抢的真牌不进提牌者手牌）。全部过则提牌维持，继续摸打。好友约局可关闭「提牌可抢胡」。',
    '<b>胡牌</b>：点炮、自摸、抢杠胡、抢胡（提牌真牌被抢）；允许一炮多响、多人抢杠；只能抢补杠的那张牌。先弃后胡不允许：没胡别人打出的牌，在自己下一次操作前不能再胡同一张或更小番的牌；加番可以胡。能胡必胡：手中只剩 1 张癞子，再摸到 1 张癞子时必须胡（引擎自摸自动和牌）。抢胡窗口不强制能胡必胡，可胡可过。',
    '<b>结束</b>：3 个玩家胡牌或认输，或流局；已胡/认输玩家跳过所有打牌操作。',
    '<b>基本牌型</b>：平胡 0（至少 1 个顺子）、大对子 1、七对 2、清一色 2、清七对 3、龙七对 4、清大对 4、清龙七对 5；金钩钓按另加番 +1。',
    '<b>另加番</b>：自摸、抢杠胡、抢胡、根（每有 1 组四归一 +1；当前含杠与四张幺鸡）、杠上炮、无鸡（手牌没有癞子）、海底捞、海底炮、金钩钓各 +1；杠上花 +2；天胡（庄家起手 14 张胡牌）+3；地胡（闲家胡庄家打出的第 1 张牌且此前未吃碰杠）+3。',
    '<b>点杠花</b>：直杠（点杠）后补牌杠上花，默认按自摸结算（自摸 +1、杠上花 +2）；好友约局可选「点杠花当点炮」——只由点杠者付分，保留杠上花 +2、不计自摸 +1，番型记为 点杠花（当点炮）。暗杠 / 补杠后的杠上花仍按自摸。',
    '<b>算分</b>：总番数 = min(基本牌型番数 + 另加番, 当前封顶)；牌型番钱 = 底分 × 2^总番数（底分默认 1，规则里可设 1–10）。默认 6 番封顶；好友约局可选 5/6/7。',
    '<b>杠钱</b>：直杠 2 倍底注向点杠玩家收；补杠 1 倍向其他三家收；暗杠 2 倍向其他未胡且未认输的玩家收；被抢的杠不算杠钱。',
    '<b>四癞子钱</b>：手牌+副露累计拥有 4 张幺鸡时立即结算，其他三家各付 32 倍底注（每局一次）。',
    '<b>流局</b>：也计算杠钱与退杠钱；未听牌且未认输的玩家可退回自己支付过的杠钱（收多少退多少）。花猪=手牌仍持有定缺花色；花猪玩家只赔查花猪、不再赔查叫；查花猪按牌型番钱公式取当前封顶番数；查叫按未胡但已听牌玩家最大番与当前封顶取小。',
    '<b>好友约局</b>：夹江规则可选 点杠花当自摸（默认）/ 当点炮、提牌可抢胡（默认开）/ 不可抢胡；血战规则（2 人血战、刮风下雨、自摸加底、天地胡）仅血战生效；局数 4/8/16/32（立即生效）；单机音效由顶部「音效」开关控制；其余规则类选项下一局开始时生效。',
    '<b>实现说明</b>：换三张已改为手动选牌（同花色、幺鸡不参与；AI 座位自动推荐）；提牌后提供抢胡窗口（可在好友约局关闭）；点杠花当自摸 / 当点炮已接入；拖动出牌仍未做。'
  ].join('<br>')
}
  };

  function isSichuan(v) { return v && v !== 'tuidaohu'; }
  function variantMeta(v) { return VARIANTS[v] || VARIANTS.tuidaohu; }
  function hasSichuanWon(pl) { return !!(pl && ((pl.winCount || 0) > 0 || pl.won)); }

  /* ----------------------------- 状态 ----------------------------- */
  var game, scene;
  var gen = 0;
  var paused = false;
  var speed = 1;
  var godView = true;
  var orbitOn = false;
  var autoNext = true;
  var soundOn = false;
  var lastEvent = null;
  var lastDeal = null;
  var awaitingNext = null;
  var tenpaiAnnounced = [false, false, false, false];
  var feedCount = 0;
  var lastLogHtml = '';
  var analysisCache = new Map();
  var currentAnalyses = null;
  var currentVariant = 'tuidaohu';
  var playMode = 'watch';         // watch | manual
  var teachOn = false;
  var streaming = false;
  var stepping = false;
  var pendingDecision = null;     // { ev, resolve }
  var huanPick = null;            // r21：手动换三张选牌状态 { ev, tiles, sel }
  var matchDone = 0;              // r21：本场已打完局数（好友约局 · 局数）
  var awaitingNextIsMatchOver = false; // r21：当前结果卡等待的是「再来一场」（本场已打完）
  var roundWins = [];             // v2.9：本局所有和牌快照（结算卡展示牌型贴图/番数）
  var roundFlows = [];            // v7.1：本局所有分数变动流水（和牌 / 杠钱 / 四癞子钱 / 查花猪 / 查大叫 / 退杠）
  var roundReview = { total: 0, best: 0, lost: 0, items: [] }; // v6.0：本局上手决策 vs AI 建议
  var curRecord = null;
  var lastCompletedRecord = null;
  var recentRecords = [];
  var roundStartScores = [0, 0, 0, 0];
  var toastTimer = null;
  var pendingDicePlan = null;
  var inspect = { active: false, sel: null };
  var seedOverride = null;
  var simNonce = 0;

  var replay = { active: false, log: null, variant: 'tuidaohu', index: 0, playing: false, token: 0, sourceName: '', feedReview: null, restoreLive: false };
  var replayState = null;
  var replayLastEv = null;
  var feedEv = null;               // r21：当前正在写入解说的“第几步”（1-based），用于点击回看
  var live = { active: false, variant: 'tuidaohu', count: 0, ws: null, queue: Promise.resolve(), state: null };

  /* ----------------------------- r21：好友约局偏好（localStorage 持久化） ----------------------------- */
  var FRIEND_KEY = 'quejing-friend-v1';
  var FRIEND_DEFAULTS = {
    matchTotal: 4,          // 本场局数：4 / 8 / 16 / 32
    twoPlayers: false,      // 2 人血战（仅血战到底生效）
    gangMoney: true,        // 血战：刮风下雨（杠钱）
    selfDrawAddBase: false, // 血战：自摸加底
    tiandiHu: false,        // 血战：天地胡
    diangangHuaPao: false,  // 夹江：点杠花当点炮（false = 当自摸）
    tiRob: true             // 夹江：提牌可抢胡
  };
  var friendPrefs = null;
  function loadFriendPrefs() {
    var raw = {};
    try { raw = JSON.parse(lsGet(FRIEND_KEY, '{}')) || {}; } catch (e) { raw = {}; }
    if (typeof raw !== 'object' || raw === null) raw = {};
    var p = {};
    p.matchTotal = [4, 8, 16, 32].indexOf(Number(raw.matchTotal)) >= 0 ? Number(raw.matchTotal) : FRIEND_DEFAULTS.matchTotal;
    p.twoPlayers = raw.twoPlayers === true;
    p.gangMoney = raw.gangMoney !== false;
    p.selfDrawAddBase = raw.selfDrawAddBase === true;
    p.tiandiHu = raw.tiandiHu === true;
    p.diangangHuaPao = raw.diangangHuaPao === true;
    p.tiRob = raw.tiRob !== false;
    friendPrefs = p;
    return p;
  }
  function saveFriendPrefs() {
    try { lsSet(FRIEND_KEY, JSON.stringify(friendPrefs)); } catch (e) {}
  }
  loadFriendPrefs();

  /* ----------------------------- r21/r21：AI 分座难度 / 观战随机 / 底分 ----------------------------- */
  var AI_KEYS = ['novice', 'standard', 'expert'];
  var AI_LABELS = { novice: '新手', standard: '标准', expert: '高手' };
  var AI_WATCH_LABELS = { random: '每局随机', novice: '新手', standard: '标准', expert: '高手' };
  var AI_SEAT_NAMES = ['东家', '南家', '西家', '北家'];
  var AI_SEAT_KEY = 'quejing-ai-seats-v1';
  var AI_WATCH_KEY = 'quejing-ai-watch-v1';
  var aiSeatPrefs = ['standard', 'standard', 'standard', 'standard'];
  var aiWatchPrefs = ['random', 'random', 'random', 'random'];
  var aiActual = ['standard', 'standard', 'standard', 'standard'];
  function randomAILevel() {
    return AI_KEYS[Math.floor(Math.random() * AI_KEYS.length)] || 'standard';
  }
  function loadAIPrefs() {
    var seats = null, watch = null;
    try { seats = JSON.parse(lsGet(AI_SEAT_KEY, 'null')); } catch (e) {}
    if (Array.isArray(seats)) {
      for (var i = 0; i < 4; i++) aiSeatPrefs[i] = AI_KEYS.indexOf(seats[i]) >= 0 ? seats[i] : 'standard';
    } else {
      // r21 默认：上手四家全标准（东家默认标准）；旧的单档设置不再沿用。
      aiSeatPrefs = ['standard', 'standard', 'standard', 'standard'];
    }
    try { watch = JSON.parse(lsGet(AI_WATCH_KEY, 'null')); } catch (e) {}
    for (var j = 0; j < 4; j++) {
      var m = Array.isArray(watch) ? watch[j] : 'random';
      aiWatchPrefs[j] = (m === 'random' || AI_KEYS.indexOf(m) >= 0) ? m : 'random';
    }
    aiActual = aiSeatPrefs.slice();
    uiPrefs.ai = aiSeatPrefs[0];
  }
  function saveAISeatPrefs() {
    try { lsSet(AI_SEAT_KEY, JSON.stringify(aiSeatPrefs)); lsSet('quejing_ai_level', aiSeatPrefs[0]); } catch (e) {}
  }
  function saveAIWatchPrefs() {
    try { lsSet(AI_WATCH_KEY, JSON.stringify(aiWatchPrefs)); } catch (e) {}
  }
  function syncAILevelsToEngine() {
    try { if (window.MJSichuan && MJSichuan.setAILevels) MJSichuan.setAILevels(aiActual); } catch (e) {}
  }
  // 每局开始时：上手用设置里的固定档位；观战按「每局随机 / 固定」生成实际档位。
  function applyRoundAILevels() {
    var actual = [];
    for (var i = 0; i < 4; i++) {
      if (playMode === 'watch') {
        var m = aiWatchPrefs[i];
        actual[i] = m === 'random' ? randomAILevel() : m;
      } else {
        actual[i] = aiSeatPrefs[i];
      }
    }
    aiActual = actual;
    syncAILevelsToEngine();
    refreshAIUI();
  }
  function applyAILevelsNow() {
    syncAILevelsToEngine();
    try { if (game && game.state && playMode) updateAnalysis(game.state); } catch (e) {}
    refreshAIUI();
  }
  function refreshAIUI() {
    var box = document.getElementById('aiLevelChips');
    if (box) {
      Array.prototype.forEach.call(box.querySelectorAll('button[data-ai]'), function (b) {
        var seat = Number(b.getAttribute('data-ai-seat'));
        b.classList.toggle('on', aiSeatPrefs[seat] === b.getAttribute('data-ai'));
        b.setAttribute('aria-pressed', aiSeatPrefs[seat] === b.getAttribute('data-ai') ? 'true' : 'false');
      });
    }
    // r21：观战 AI 强度移入设置弹窗；牌桌不再有 AI 强度面板或折叠状态。
    var watchBox = document.getElementById('aiWatchBox');
    if (watchBox) {
      for (var p = 0; p < 4; p++) {
        var sel = watchBox.querySelector('select[data-ai-watch="' + p + '"]');
        if (sel) sel.value = aiWatchPrefs[p];
        var act = watchBox.querySelector('[data-ai-actual="' + p + '"]');
        if (act) act.textContent = (aiWatchPrefs[p] === 'random' ? '本局：' : '') + AI_LABELS[aiActual[p]];
        var row = watchBox.querySelector('.aiw-row[data-ai-watch-row="' + p + '"]');
        if (row) row.classList.toggle('fixed', aiWatchPrefs[p] !== 'random');
      }
    }
  }

  /* ----------------------------- r21：底分（全局，四玩法统一；下一局生效） ----------------------------- */
  var BASE_SCORE_KEY = 'quejing_base_score';
  var ruleBaseScore = 1;
  function loadBaseScore() {
    var n = Math.round(Number(lsGet(BASE_SCORE_KEY, '1')));
    if (!isFinite(n) || n < 1) n = 1;
    if (n > 10) n = 10;
    ruleBaseScore = n;
  }
  function setRuleBaseScore(value) {
    var n = Math.round(Number(value));
    if (!isFinite(n) || n < 1) n = 1;
    if (n > 10) n = 10;
    ruleBaseScore = n;
    try { lsSet(BASE_SCORE_KEY, String(n)); } catch (e) {}
    return n;
  }

  /* ----------------------------- r21：本场局数 / 再来一场 ----------------------------- */
  function matchTotalNow() { return (friendPrefs && friendPrefs.matchTotal) || 4; }
  function isMatchOver() { return matchDone >= matchTotalNow(); }
  function matchProgressText() {
    if (live.active) return '';
    var total = matchTotalNow();
    return ' · 本场 ' + Math.min(matchDone + 1, total) + '/' + total;
  }
  function matchOverText() { return '本场已打完 ' + matchDone + ' 局 · 点击「再来一场」开新一场'; }
  function updateMatchUI() {
    var over = isMatchOver();
    var total = matchTotalNow();
    if (els.nextBtn) {
      els.nextBtn.textContent = over ? '再来一场' : '下一局';
      els.nextBtn.title = over
        ? ('本场已打完 ' + matchDone + ' 局 · 再来一场（N）')
        : ('立即开始下一局（N）· 本场 ' + Math.min(matchDone + 1, total) + '/' + total + ' 局');
    }
    if (els.resNextBtn) els.resNextBtn.textContent = over ? '再来一场' : '立即下一局';
    if (els.resultLayer && !els.resultLayer.hidden && over) els.resNext.textContent = matchOverText();
  }
  function refreshResultMatchText() {
    if (!els.resultLayer || els.resultLayer.hidden) return;
    if (isMatchOver()) { els.resNext.textContent = matchOverText(); return; }
    if (awaitingNext) els.resNext.textContent = autoNext ? '下一局即将开始…' : '自动连播已关闭 · 等你点「下一局」';
  }

  /* ----------------------------- 小工具 ----------------------------- */
  function windName(p) { return WIND[p] + '家'; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function countsOf(kinds) { var c = new Int8Array(34); for (var i = 0; i < kinds.length; i++) c[kinds[i]]++; return c; }
  function suitClass(kind) {
    if (MJEngine.suitOf) return ['m', 's', 'p', 'z'][MJEngine.suitOf(kind)] || 'z';
    return kind < 9 ? 'm' : kind < 18 ? 's' : kind < 27 ? 'p' : 'z';
  }
  function tileHtml(kind) { return '<span class="tn ' + suitClass(kind) + '">' + MJEngine.KIND_NAMES[kind] + '</span>'; }
  function whoHtml(p) { return '<span class="who">' + windName(p) + '</span>'; }
  function shantenLabel(s) {
    if (s == null) return '—';
    if (s <= -1) return '已和';
    if (s === 0) return '听牌';
    if (s <= 8) return CN_NUM[s] + '向听';
    return s + '向听';
  }
  function roundText(st) { return WIND[st.roundWind] + ' ' + st.handNo + ' 局'; }
  function signed(n) { return n > 0 ? '+' + n : String(n); }
  function kindCount(arr, kind) { var n = 0; for (var i = 0; i < arr.length; i++) if (arr[i] === kind) n++; return n; }

  /* ----------------------------- r21：2 人 / 软硬副露 / 换三张 公共小工具 ----------------------------- */
  function stateIsTwoPlayers(st) { return !!(st && st.twoPlayers); }
  function activeSeatCount(st) {
    if (!st || !st.players) return 4;
    var n = 0;
    for (var p = 0; p < 4; p++) if (st.players[p] && !st.players[p].inactive) n++;
    return n || 4;
  }
  function isInactiveSeat(st, p) { return !!(st && st.players && st.players[p] && st.players[p].inactive); }
  function stateIsJiajiang(st) {
    var v = (st && st.variant) ? st.variant : null;
    if (!v) { try { v = stateVariant(st); } catch (e) { v = null; } }
    return v === 'jiajiang';
  }
  // 换三张方向 / 目标：4 人顺时针=上家(offset 3)、逆时针=下家(offset 1)、对家(offset 2)；2 人两家对换。
  function huanRelation(offset, twoPlayers) {
    if (twoPlayers) return '对家互换';
    if (offset === 3) return '上家';
    if (offset === 1) return '下家';
    return '对家';
  }
  function huanDirectionText(direction, twoPlayers) {
    if (twoPlayers) return '对家互换（对方）';
    if (direction === 'clockwise') return '顺时针（传给上家）';
    if (direction === 'counterclockwise') return '逆时针（传给下家）';
    return '对家';
  }
  function huanTargetSeat(player, offset, twoPlayers) {
    if (twoPlayers) return player === 0 ? 1 : 0;
    return (player + (offset == null ? 0 : offset)) % 4;
  }
  // 副露名称：带幺鸡 → 软碰 / 软杠；不带 → 硬碰 / 硬杠；暗杠仍显示暗杠。
  function meldNameOf(md, isJ) {
    if (!md) return '';
    var tiles = md.tiles || [];
    var soft = !!isJ && (md.fly === true || tiles.indexOf(9) >= 0);
    if (md.type === 'gang') return md.an ? '暗杠' : (soft ? '软杠' : '硬杠');
    return soft ? '软碰' : '硬碰';
  }
  function eventMeldName(ev, isJ) {
    if (!ev) return '';
    if (ev.type === 'gang' && ev.gangKind === 'an') return '暗杠';
    var tiles = ev.tiles || [];
    var soft = !!isJ && (ev.fly === true || tiles.indexOf(9) >= 0);
    var isGang = ev.type === 'gang' || ev.claim === 'gang';
    if (isGang) return soft ? '软杠' : '硬杠';
    return soft ? '软碰' : '硬碰';
  }
  // 和牌来源后缀：点炮 / 抢杠 / 抢胡 / 点杠花（当点炮）
  function winFromText(ev) {
    if (!ev || ev.selfDraw || ev.from == null) return '';
    var op = ev.operation || '';
    if (/抢胡/.test(op)) return '（' + windName(ev.from) + ' 提牌被抢胡）';
    if (/抢杠/.test(op)) return '（' + windName(ev.from) + ' 被抢杠）';
    if (/点杠花/.test(op)) return '（' + windName(ev.from) + ' 点杠）';
    return '（' + windName(ev.from) + ' 点炮）';
  }
  function winSourceSuffix(ev) {
    if (!ev || ev.selfDraw || ev.from == null) return '';
    var op = ev.operation || '';
    if (/抢胡/.test(op)) return ' · ' + windName(ev.from) + ' 被抢胡';
    if (/抢杠/.test(op)) return ' · ' + windName(ev.from) + ' 被抢杠';
    if (/点杠花/.test(op)) return ' · ' + windName(ev.from) + ' 点杠';
    return ' · ' + windName(ev.from) + '点炮';
  }

  function toast(html, ms) {
    if (!els.toast) return;
    els.toast.innerHTML = html;
    els.toast.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { els.toast.classList.remove('show'); }, ms || 2400);
  }

  function dismissHint() { if (els.hint) els.hint.classList.add('dismiss'); }

  /* ----------------------------- v2.9：和牌结算明细（每家牌型贴图 + 番数） ----------------------------- */
  function recordRoundWin(ev, st) {
    var p = ev.player;
    var pl = st && st.players && st.players[p];
    var melds = (ev.melds && ev.melds[p]) ? ev.melds[p] : (pl ? pl.melds : []);
    var hand = (ev.hand && ev.hand.length) ? ev.hand.slice() : (pl ? pl.hand.slice() : []);
    roundWins.push({
      player: p,
      from: ev.from == null ? null : ev.from,
      selfDraw: !!ev.selfDraw,
      tile: ev.tile,
      hand: hand,
      melds: melds || [],
      patterns: (ev.patterns || []).slice(),
      fan: (ev.fan == null ? null : ev.fan),
      rawFan: (ev.rawFan == null ? null : ev.rawFan),
      mult: (ev.mult == null ? null : ev.mult),
      rawMult: (ev.rawMult == null ? null : ev.rawMult),
      shape: ev.shape || null,
      operation: ev.operation || null,
      points: (ev.points == null ? null : ev.points),
      paidPoints: (ev.paidPoints == null ? null : ev.paidPoints),
      scoreCap: ev.scoreCap || null,
      xiqian: ev.xiqian || null,
      winCount: ev.winCount || 0,
      deltas: (ev.deltas || []).slice()
    });
  }
  function winFromEvent(ev, st) {
    var p = ev.player;
    var pl = st && st.players && st.players[p];
    return {
      player: p, from: ev.from == null ? null : ev.from, selfDraw: !!ev.selfDraw, tile: ev.tile,
      hand: (ev.hand && ev.hand.length) ? ev.hand.slice() : (pl ? pl.hand.slice() : []),
      melds: (ev.melds && ev.melds[p]) ? ev.melds[p] : (pl ? pl.melds : []),
      patterns: ev.patterns || [], fan: ev.fan, rawFan: ev.rawFan,
      mult: ev.mult, rawMult: ev.rawMult, shape: ev.shape || null, operation: ev.operation || null, points: ev.points,
      paidPoints: ev.paidPoints, scoreCap: ev.scoreCap || null, xiqian: ev.xiqian || null,
      winCount: ev.winCount || 0, deltas: ev.deltas || []
    };
  }
  // v7.1：每一手分数的“收付方 → 赢家”说明。自摸写出几家付、哪几家、每家多少；
  // 点炮/抢杠/抢胡写出放炮者；已和/认输家不付时直接标明，避免“本手 +4”看不懂。
  // r21：标签“付款”→“收付”；“已和/认输家不付”仅在付款家数少于其他仍在局（非 inactive）家数时出现（2 人血战不误报）。
  function resultPayLineHtml(w, st) {
    var deltas = (w.deltas && w.deltas.length === 4) ? w.deltas : null;
    if (!deltas) return '';
    var payers = [];
    for (var p = 0; p < 4; p++) {
      if (p !== w.player && deltas[p] < 0) payers.push({ p: p, amt: -deltas[p] });
    }
    var gain = deltas[w.player] || 0;
    if (!payers.length) {
      if (gain > 0) return '<div class="win-recap-pay"><span class="pay-k">收付</span>无其他玩家付分 · 本手 <b>' + signed(gain) + '</b> 分</div>';
      return '';
    }
    // 其他仍在局（非 inactive）玩家数：4 人=3；2 人血战=1。只有付款家数少于它时才提示“已和/认输家不付”。
    var others = 3;
    if (st && st.players) {
      others = 0;
      for (var oq = 0; oq < 4; oq++) {
        var oqpl = st.players[oq];
        if (!oqpl || oq === w.player || oqpl.inactive) continue;
        others++;
      }
    }
    var each = payers[0].amt, same = true;
    for (var i = 1; i < payers.length; i++) if (payers[i].amt !== each) same = false;
    var names = payers.map(function (x) { return windName(x.p); }).join('、');
    var detail;
    if (w.selfDraw) {
      detail = same
        ? ('每家 <b>' + each + '</b> 分')
        : (payers.map(function (x) { return windName(x.p) + ' <b>' + x.amt + '</b>'; }).join('、') + ' 分');
      detail = '自摸 · <b>' + payers.length + '</b> 家付（' + names + '）· ' + detail +
        (payers.length < others ? ' · 已和/认输家不付' : '');
    } else {
      var wop = w.operation || '';
      var op = /抢胡/.test(wop) ? '抢胡' : (/抢杠/.test(wop) ? '抢杠' : (/点杠花/.test(wop) ? '点杠花（当点炮）' : '点炮'));
      detail = payers.length === 1
        ? (op + ' · ' + windName(payers[0].p) + ' 付 <b>' + payers[0].amt + '</b> 分')
        : (op + ' · ' + payers.map(function (x) { return windName(x.p) + ' <b>' + x.amt + '</b>'; }).join('、') + ' 分');
    }
    return '<div class="win-recap-pay"><span class="pay-k">收付</span>' + detail +
      ' <span class="pay-total">→ 本手 <b>' + signed(gain) + '</b> 分</span></div>';
  }
  function resultWinRecapHtml(wins, st, variant) {
    var isJ = variant === 'jiajiang';
    var html = '';
    (wins || []).forEach(function (w) {
      var pl = st && st.players && st.players[w.player];
      var melds = w.melds || (pl ? pl.melds : []) || [];
      var hand = (w.hand && w.hand.length ? w.hand.slice() : (pl ? pl.hand.slice() : []));
      // 点炮和牌时，推倒胡/四川的 win 事件里 hand 可能只含 13 张（不含和牌张）→ 补上，保证 14 张牌面完整
      if (w.tile != null && hand.length + melds.length * 3 < 14 && hand.indexOf(w.tile) < 0) hand.push(w.tile);
      hand.sort(function (a, b) { return a - b; });
      var entries = winEntries(hand, melds, isJ);
      var isMult = w.mult != null || (w.patterns || []).some(function (p) { return p.mult != null; });
      var pats = (w.patterns || []).map(function (p) {
        var val = p.mult != null ? '×' + p.mult : '+' + p.fan;
        return '<span class="pat-chip">' + p.name + ' <b>' + val + '</b></span>';
      }).join('');
      var fanNum = (w.fan != null ? w.fan : (w.patterns || []).reduce(function (a, p) { return a + (p.fan || 0); }, 0));
      var fanTxt;
      if (isMult) {
        var multNum = (w.mult != null ? w.mult : (w.points != null ? w.points : Math.pow(2, fanNum)));
        fanTxt = '合计 <b>×' + multNum + '</b> 倍';
        if (w.rawFan != null && w.rawFan > fanNum) {
          fanTxt += '（原始 ×' + (w.rawMult != null ? w.rawMult : Math.pow(2, w.rawFan)) + ' 倍，封顶 ×' + multNum + ' 倍）';
        }
      } else {
        fanTxt = '合计 <b>' + fanNum + '</b> 番';
        if (w.rawFan != null && w.rawFan > fanNum) fanTxt += '（原始 ' + w.rawFan + ' 番，封顶 ' + fanNum + ' 番）';
      }
      var dv = (w.deltas && w.deltas.length > w.player) ? w.deltas[w.player] : null;
      var fromTxt = (!w.selfDraw && w.from != null) ? winFromText(w) : '';
      var noteTxt = '';
      if (w.xiqian) noteTxt += '<div class="win-recap-note">3/4 鸡喜钱：其余每家 +' + w.xiqian.perPlayer + ' 分（提前和牌的也要给）</div>';
      if (w.scoreCap) noteTxt += '<div class="win-recap-note">自由桌：单次胡牌得分 ≤ 当前分数 ' + w.scoreCap.before + ' → 本手按 ' + w.scoreCap.to + ' 分/家 计（原 ' + w.points + ' 分/家）</div>';
      var payTxt = resultPayLineHtml(w, st);
      html += '<div class="win-recap">' +
        '<div class="win-recap-h">' +
          '<span class="win-recap-who">' + windName(w.player) + ' ' + (w.operation || (w.selfDraw ? '自摸' : '胡牌')) + '</span>' +
          '<span class="win-recap-tag">和 ' + (MJEngine.KIND_NAMES[w.tile] || '—') + fromTxt + (w.winCount > 1 ? ' · 第 ' + w.winCount + ' 次和牌' : '') + '</span>' +
          (dv != null ? '<span class="win-recap-pts">本手 ' + signed(dv) + ' 分</span>' : '') +
        '</div>' +
        '<div class="shp-tiles win-recap-tiles">' + entries.map(mjTileHtml).join('') + '</div>' +
        '<div class="win-recap-pats">' + (pats || '<span class="pat-chip">和牌</span>') + '<span class="pat-total">' + fanTxt + '</span></div>' +
        payTxt +
        noteTxt +
      '</div>';
    });
    return html;
  }

  /* ----------------------------- v7.1：结算卡全量明细 ----------------------------- */
  // 四家终局手牌 + 状态（已和 / 听牌 / 花猪 / 未听 / 认输）。让“未和牌：东家、南家、北家”
  // 不再只是一行名字，能看到每家最后手里有什么、听什么、为什么被查。
  function resultHandsHtml(st, variant, settleEv) {
    if (!st || !st.players) return '';
    var isJ = variant === 'jiajiang';
    var twoP = activeSeatCount(st) === 2;
    var winCounts = [0, 0, 0, 0];
    (roundWins || []).forEach(function (w) { winCounts[w.player] = (winCounts[w.player] || 0) + 1; });
    var html = '<div class="res-section-h"><span>' + (twoP ? '两家终局手牌' : '四家终局手牌') + '</span><small>' +
      (twoP ? '2 人血战 · 已和 · 听牌 · 花猪 · 未听' : '已和 · 听牌 · 花猪 · 未听，一眼看清') + '</small></div><div class="res-hands-grid">';
    for (var p = 0; p < 4; p++) {
      var pl = st.players[p];
      if (!pl || pl.inactive) continue;
      var hand = (pl.hand || []).slice().sort(function (a, b) { return a - b; });
      var melds = pl.melds || [];
      var wonN = winCounts[p] || (pl.winCount || 0);
      var status = '', stCls = '';
      var ana = null;
      try { if (window.MJSichuan) ana = MJSichuan.analyzeState(st, p); } catch (e) { ana = null; }
      var need13 = 13 - 3 * melds.length;
      if (pl.surrendered) { status = '认输'; stCls = 'lost'; }
      else if (wonN > 0) { status = '已和' + (wonN > 1 ? ' ×' + wonN : ''); stCls = 'won'; }
      else if (ana && ana.missing > 0) { status = '花猪 · 缺门 ' + ana.missing + ' 张'; stCls = 'bad'; }
      else if (hand.length === need13 && ana && ana.tenpai) {
        var waits = (ana.waits || []).map(function (k) { return MJEngine.KIND_NAMES[k]; }).join(' ');
        status = '听牌' + (waits ? ' · 听 ' + waits : '');
        stCls = 'tenpai';
      } else if (hand.length === need13 && ana && ana.shanten != null) {
        status = shantenLabel(ana.shanten); stCls = 'lost';
      } else {
        status = '未听牌'; stCls = 'lost';
      }
      var handHtml = hand.map(function (k) {
        var wild = isJ && k === 9;
        return mjTileHtml({ k: k, wild: wild, tag: wild ? '鸡' : '' });
      }).join('');
      var meldHtml = '';
      melds.forEach(function (md) {
        var arr = (md.tiles || []).slice().sort(function (a, b) { return a - b; });
        meldHtml += '<div class="hand-meld"><span class="hand-meld-k">' +
          meldNameOf(md, isJ) + '</span>' +
          arr.map(function (k) {
            var wild = isJ && k === 9;
            return mjTileHtml({ k: k, wild: wild, tag: wild ? '鸡' : '' });
          }).join('') + '</div>';
      });
      html += '<div class="res-hand-row ' + stCls + '">' +
        '<div class="res-hand-who"><b>' + windName(p) + '</b><span class="res-hand-status">' + status + '</span></div>' +
        '<div class="res-hand-tiles">' + (handHtml || '<span class="hand-empty">（无手牌）</span>') + meldHtml + '</div>' +
      '</div>';
    }
    html += '</div>';
    return html;
  }

  // 分数对账：把本局每次和牌 / 杠钱 / 四癞子钱 / 查花猪 / 查大叫 / 退杠按玩家汇总。
  // 与「整局总分变化」相加结果必须一致；如记录缺失（实时接入等）以“其他”兜底并保持可核对。
  function resultLedgerHtml(totalDeltas, st) {
    if (!roundFlows || !roundFlows.length) return '';
    var cats = [
      { key: 'win', label: '和牌' },
      { key: 'gang', label: '杠钱' },
      { key: 'fourWild', label: '四癞子钱' },
      { key: 'huazhu', label: '查花猪' },
      { key: 'dajiao', label: '查大叫' },
      { key: 'gangRefund', label: '退杠' },
      { key: 'xianggong_big', label: '大相公' },
      { key: 'xianggong_small', label: '小相公' }
    ];
    var flowSum = [0, 0, 0, 0];
    (roundFlows || []).forEach(function (f) {
      if (!f || !f.deltas) return;
      for (var i = 0; i < 4; i++) flowSum[i] += (f.deltas[i] || 0);
    });
    var twoP = st && activeSeatCount(st) === 2;
    var html = '<div class="res-section-h"><span>分数构成</span><small>每一分从哪里来、到哪里去（按' + (twoP ? '在局两家' : '玩家') + '合计）</small></div><div class="res-ledger">';
    for (var p = 0; p < 4; p++) {
      if (st && isInactiveSeat(st, p)) continue;
      var parts = [];
      for (var ci = 0; ci < cats.length; ci++) {
        var net = 0;
        for (var fi = 0; fi < roundFlows.length; fi++) {
          var f = roundFlows[fi];
          if (f.kind === cats[ci].key) net += (f.deltas[p] || 0);
        }
        if (net !== 0) parts.push(cats[ci].label + ' <b>' + signed(net) + '</b>');
      }
      var total = totalDeltas[p] || 0;
      var resid = total - flowSum[p];
      if (resid !== 0) parts.push('其他 <b>' + signed(resid) + '</b>');
      var cls = total > 0 ? 'pos' : total < 0 ? 'neg' : '';
      html += '<div class="res-ledger-row"><span class="ledger-who">' + windName(p) + '</span>' +
        '<span class="ledger-parts">' + (parts.length ? parts.join(' · ') : '本局无分数变动') + '</span>' +
        '<span class="ledger-total ' + cls + '">= ' + signed(total) + '</span></div>';
    }
    html += '</div>';
    return html;
  }

  // 记录本局所有会改变分数的流水（供结算卡“分数构成”对账）。
  function recordRoundFlows(ev, st) {
    if (!ev) return;
    var isJ = stateIsJiajiang(st);
    function pushFlow(kind, label, deltas) {
      if (!deltas || !deltas.length) return;
      var any = false;
      for (var i = 0; i < deltas.length; i++) if (deltas[i]) any = true;
      if (!any) return;
      roundFlows.push({ kind: kind, label: label, deltas: deltas.slice() });
    }
    if (ev.fourWild && ev.fourWild.deltas) {
      pushFlow('fourWild', '四癞子钱 · ' + windName(ev.fourWild.player), ev.fourWild.deltas);
    }
    if (ev.type === 'win') {
      pushFlow('win', windName(ev.player) + ' ' + (ev.operation || (ev.selfDraw ? '自摸' : '点炮')) + ' 和 ' +
        (MJEngine.KIND_NAMES[ev.tile] || '—'), ev.deltas);
    } else if (ev.type === 'claim' && ev.claim === 'gang') {
      pushFlow('gang', windName(ev.player) + ' ' + eventMeldName(ev, isJ) + ' ' + (MJEngine.KIND_NAMES[ev.tile] || '—') +
        '（' + windName(ev.from) + ' 放杠）', ev.deltas);
    } else if (ev.type === 'gang') {
      pushFlow('gang', windName(ev.player) + ' ' + eventMeldName(ev, isJ) + ' ' +
        (MJEngine.KIND_NAMES[ev.tile] || '—'), ev.deltas);
    } else if (ev.type === 'settle') {
      (ev.items || []).forEach(function (it) {
        var labMap = { huazhu: '查花猪', dajiao: '查大叫', gangRefund: '流局退杠', xianggong_big: '大相公', xianggong_small: '小相公' };
        var d = [0, 0, 0, 0];
        d[it.from] -= it.points; d[it.to] += it.points;
        pushFlow(it.kind, (labMap[it.kind] || it.kind) + ' · ' + windName(it.from) + ' → ' + windName(it.to), d);
      });
    }
  }

  function showResultBefore() {
    els.resDetail.innerHTML = '';
    if (els.resHands) els.resHands.innerHTML = '';
    if (els.resLedger) els.resLedger.innerHTML = '';
    els.resTile.style.display = '';
    els.resFan.parentNode.style.display = '';
    if (els.resPatterns) els.resPatterns.style.display = '';
    if (els.resWins) els.resWins.innerHTML = '';
  }

  /* ----------------------------- 引擎创建 ----------------------------- */
  function createGame() {
    var seed = seedOverride != null ? seedOverride : ((Date.now() ^ (Math.random() * 0x7fffffff)) >>> 0);
    if (currentVariant === 'tuidaohu') {
      game = new MJEngine.Game({ seed: seed, manualSeats: [0] });
    } else {
      game = new MJSichuan.Game({ seed: seed, variant: currentVariant, manualSeats: [0] });
    }
    return game;
  }

  /* ----------------------------- 玩家列表 ----------------------------- */
  function buildRows() {
    var html = '';
    for (var p = 0; p < 4; p++) {
      html += '<div class="prow" data-seat="' + p + '" title="点击切换至' + windName(p) + '视角">' +
        '<span class="wind">' + WIND[p] + '</span>' +
        '<span class="pinfo"><span class="pname">' + windName(p) + '</span><span class="dealer" hidden>庄</span><span class="dq-chip" hidden></span></span>' +
        '<span class="pstat"><b>—</b><i></i></span>' +
        '<span class="pscore">0</span>' +
        '</div>';
    }
    els.playerRows.innerHTML = html;
    Array.prototype.forEach.call(els.playerRows.querySelectorAll('.prow'), function (row) {
      row.addEventListener('click', function () {
        var seat = +row.getAttribute('data-seat');
        if (isInactiveSeat(game && game.state, seat)) { toast('2 人血战：' + windName(seat) + '座位空置'); return; }
        flyToSeat(seat);
      });
    });
  }

  function flyToSeat(p) {
    if (!scene || replay.active) return;
    dismissHint();
    orbitOn = false;
    scene.setOrbit(false);
    els.orbitBtn.classList.remove('on');
    clearViewButtons();
    if (p === 0) setViewButton('east');
    scene.flyToSeat(p);
    Sound.ui();
  }

  /* ----------------------------- 分析（基于 state，可同时用于实时与复盘） ----------------------------- */
  function remainingFor(st, p) {
    // 4 - 自己手牌 - 所有弃牌 - 所有副露；与引擎 getRemaining 的语义一致
    var rem = new Int8Array(34);
    for (var k = 0; k < 34; k++) rem[k] = 4;
    var pl = st.players[p];
    for (var i = 0; i < pl.hand.length; i++) rem[pl.hand[i]]--;
    for (var q = 0; q < 4; q++) {
      var plq = st.players[q];
      for (var d = 0; d < plq.discards.length; d++) rem[plq.discards[d]]--;
      for (var m = 0; m < plq.melds.length; m++) {
        var ts = plq.melds[m].tiles;
        for (var t = 0; t < ts.length; t++) rem[ts[t]]--;
      }
    }
    for (var j = 0; j < 34; j++) if (rem[j] < 0) rem[j] = 0;
    return rem;
  }

  function analysisKey(counts, mc, rem) {
    var s = mc + '|';
    for (var i = 0; i < 34; i++) s += counts[i];
    s += '|';
    for (var j = 0; j < 34; j++) s += rem ? rem[j] : 0;
    return s;
  }

  function analyzeSeat(st, p, variant) {
    var pl = st.players[p];
    if (!pl) return null;
    if (isSichuan(variant) && window.MJSichuan) {
      var a = MJSichuan.analyzeState(st, p);
      var r = MJSichuan.recommendState(st, p);
      // 只有「可出牌」的 14 张等效手牌才把 recommend 当作可执行建议
      var canDiscard = pl.hand.length === 14 - 3 * pl.melds.length;
      if (!canDiscard) r = null;
      return {
        ana: a || { shanten: null, ukeire: [], ukeireCount: 0, waits: [], missing: 0, dingque: pl.dingque },
        rec: r || null,
        mc: pl.melds.length,
        missing: (a && a.missing) || 0,
        dingque: (a && a.dingque != null) ? a.dingque : pl.dingque,
        sichuan: true
      };
    }
    var mc = pl.melds.length, hand = pl.hand, need = 13 - 3 * mc;
    var rem = remainingFor(st, p);
    var arr = hand.slice();
    var rec = null;
    if (hand.length === need + 1) {
      rec = MJEngine.recommendDiscard(arr, mc, rem);
      if (rec && rec.discard != null) {
        var idx = arr.lastIndexOf(rec.discard);
        if (idx >= 0) arr.splice(idx, 1);
      }
    }
    var counts = countsOf(arr);
    var key = analysisKey(counts, mc, rem);
    var ana = analysisCache.get(key);
    if (!ana) {
      ana = MJEngine.analyzeHand(counts, mc, rem);
      if (analysisCache.size > 1200) analysisCache.clear();
      analysisCache.set(key, ana);
    }
    return { ana: ana, rec: rec, mc: mc, missing: 0, dingque: null };
  }

  function stateVariant(st) {
    if (replay.active) return replay.variant;
    if (live.active) return live.variant;
    return currentVariant;
  }

  function isEnded(st, ev, variant) {
    if (!ev) return false;
    if (ev.type === 'settle' || ev.type === 'drawGame') return true;
    if (ev.type === 'win' && !isSichuan(variant)) return true;
    return false;
  }

  /* ----------------------------- 顶部状态 ----------------------------- */
  function updateTopbar(st, ended, variant) {
    els.variantLabel.textContent = variantMeta(variant).label + (stateIsTwoPlayers(st) ? ' · 2人' : '');
    els.roundLabel.textContent = roundText(st);
    if (ended || st.phase === 'ended') els.turnLabel.textContent = '本局结束';
    else if (st.phase === 'huan') els.turnLabel.textContent = '换三张中';
    else if (st.phase === 'dingque') els.turnLabel.textContent = '定缺中';
    else els.turnLabel.textContent = windName(st.turn) + ' 行牌';
    els.wallLabel.textContent = String(st.wallCount);
  }

  /* ----------------------------- 行 / 建议 / 教学 ----------------------------- */
  function rowUpdate(p, info, st, ended, variant) {
    var row = els.playerRows.querySelector('.prow[data-seat="' + p + '"]');
    if (!row) return;
    var pl = st.players[p];
    // r21：2 人血战 inactive 座位显示「空位」并隐藏其分析
    if (pl && pl.inactive) {
      row.classList.add('inactive');
      row.classList.remove('active', 'tenpai', 'win', 'dark');
      var iDealer = row.querySelector('.dealer'); if (iDealer) iDealer.hidden = true;
      var iDq = row.querySelector('.dq-chip'); if (iDq) { iDq.hidden = true; iDq.textContent = ''; }
      var iB = row.querySelector('.pstat b'), iI = row.querySelector('.pstat i'), iS = row.querySelector('.pscore');
      if (iB) iB.textContent = '空位';
      if (iI) iI.textContent = '';
      if (iS) { iS.textContent = '—'; iS.className = 'pscore'; }
      row.title = '2 人血战：此座位空置';
      return;
    }
    row.classList.remove('inactive');
    var dealerEl = row.querySelector('.dealer');
    if (dealerEl) dealerEl.hidden = (p !== st.dealer);
    // 每家定缺哪一门：长期标记（定缺选定后一直显示，直到下一局重置）
    var dqEl = row.querySelector('.dq-chip');
    if (dqEl) {
      if (isSichuan(variant) && pl.dingque != null && pl.dingque >= 0 && pl.dingque <= 2) {
        dqEl.hidden = false;
        dqEl.className = 'dq-chip dq-' + ['m', 's', 'p'][pl.dingque];
        dqEl.textContent = '缺' + SUITS[pl.dingque];
      } else {
        dqEl.hidden = true;
        dqEl.textContent = '';
      }
    }
    var b = row.querySelector('.pstat b');
    var i = row.querySelector('.pstat i');
    var scoreEl = row.querySelector('.pscore');
    var score = pl.score || 0;
    scoreEl.textContent = signed(score);
    scoreEl.className = 'pscore' + (score > 0 ? ' pos' : score < 0 ? ' neg' : '');

    row.classList.toggle('active', !ended && st.phase !== 'dingque' && st.turn === p);
    row.classList.remove('tenpai', 'win', 'dark');
    row.title = '点击切换至' + windName(p) + '视角';
    b.textContent = '—'; i.textContent = '';

    if (ended) {
      var winners = [];
      if (lastEvent && lastEvent.type === 'win') winners = [lastEvent.player];
      if (lastEvent && lastEvent.type === 'settle') winners = lastEvent.winners || [];
      if (winners.indexOf(p) >= 0) {
        row.classList.add('win');
        b.textContent = '已和';
        if (lastEvent.type === 'win') i.textContent = scoreSummaryText(lastEvent);
        else i.textContent = (pl.winCount > 1 ? '×' + pl.winCount : '') + (pl.winCount ? '' : '');
      } else if (lastEvent && lastEvent.type === 'drawGame') {
        b.textContent = '荒庄';
      } else {
        b.textContent = '—';
      }
      return;
    }

    if (st.phase === 'dingque') { b.textContent = '定缺'; return; }
    if (st.phase === 'huan') { b.textContent = '换三张'; return; }

    if (isSichuan(variant) && hasSichuanWon(pl)) {
      if (variant !== 'xueliu' || st.turn !== p) {
        row.classList.add('win');
        b.textContent = '已和' + (pl.winCount > 1 ? ' ×' + pl.winCount : '');
        return;
      }
    }

    var hidden = !godView && !replay.active && p !== 0 && !(isSichuan(variant) && hasSichuanWon(pl));
    if (hidden) { row.classList.add('dark'); b.textContent = '暗牌'; return; }
    if (!info) { b.textContent = '—'; return; }

    if (isSichuan(variant) && info.missing > 0) {
      b.textContent = '缺' + (SUITS[info.dingque] || '?') + ' ' + info.missing + ' 张';
      i.textContent = '先打缺门';
      return;
    }
    var a = info.ana || {};
    var s = a.shanten;
    if (s == null) { b.textContent = '—'; return; }
    b.textContent = shantenLabel(s);
    if (s === 0) {
      var ws = a.waits || [];
      if (ws.length) {
        var wtxt = ws.slice(0, 4).map(function (k) { return MJEngine.KIND_NAMES[k]; }).join('·');
        i.textContent = '听 ' + wtxt + (ws.length > 4 ? '…' : '');
        row.title = '点击切换至' + windName(p) + '视角 · 听 ' + ws.map(function (k) { return MJEngine.KIND_NAMES[k]; }).join('、') + '（共 ' + (a.ukeireCount || 0) + ' 张）';
      } else {
        i.textContent = '听 ' + (a.ukeireCount || 0) + ' 张';
      }
    }
    else if (s > 0) i.textContent = '进张 ' + (a.ukeireCount || 0) + ' 张';
    if (s === 0) row.classList.add('tenpai');
    if (s === -1) row.classList.add('win');
  }

  function updateAdvice(st, analyses, ended, variant) {
    var p = st.turn;
    var info = analyses ? analyses[p] : null;
    var hiddenActor = !godView && !replay.active && p !== 0 && !(isSichuan(variant) && hasSichuanWon(st.players[p]));
    if (els.adviceMore) els.adviceMore.hidden = true;

    if (ended) {
      els.advice.classList.add('waiting');
      els.adviceTile.textContent = '本局结束';
      els.adviceSub.textContent = '';
      return;
    }
    if (st.phase === 'dingque') {
      els.advice.classList.add('waiting');
      els.adviceTile.textContent = '定缺中…';
      els.adviceSub.textContent = (stateIsTwoPlayers(st) ? '两家' : '四家') + '各选一门要缺的花色';
      return;
    }
    if (st.phase === 'huan') {
      els.advice.classList.add('waiting');
      els.adviceTile.textContent = '换三张…';
      els.adviceSub.textContent = '手动选 3 张换出（同花色 / 任意花色）';
      return;
    }

    if (info && info.rec && info.rec.discard != null && !hiddenActor) {
      if (els.adviceMore) els.adviceMore.hidden = false;
      var name = MJEngine.KIND_NAMES[info.rec.discard];
      els.advice.classList.remove('waiting');
      var recRisk = (info.rec && typeof info.rec.risk === 'number') ? info.rec.risk : 0;
      if (isSichuan(variant) && info.missing > 0) {
        els.adviceTile.textContent = '打缺 ' + name;
        els.adviceSub.textContent = '→ 先清缺门 · 还剩 ' + info.missing + ' 张' + (recRisk > 0.08 ? ' · 放铳风险 ' + recRisk.toFixed(2) : '');
      } else {
        var a = info.ana;
        els.adviceTile.textContent = '打 ' + name;
        var sub = '→ ' + shantenLabel(a.shanten);
        if (a.shanten === 0) {
          var waits = (a.waits || []).slice(0, 5).map(function (k) { return MJEngine.KIND_NAMES[k]; }).join('·');
          if ((a.waits || []).length > 5) waits += '…';
          sub += ' · 听 ' + waits + ' · ' + (a.ukeireCount || 0) + ' 张';
        } else if (a.shanten > 0) {
          sub += ' · 进张 ' + (a.ukeireCount || 0) + ' 张';
        }
        if (recRisk > 0.08) sub += ' · 放铳风险 ' + recRisk.toFixed(2);
        els.adviceSub.textContent = sub;
      }
      return;
    }

    els.advice.classList.add('waiting');
    if (hiddenActor) {
      els.adviceTile.textContent = '对手行牌中';
      els.adviceSub.textContent = '开启「明牌」查看 AI 建议';
      return;
    }
    if (st.phase === 'resolve' || (lastEvent && lastEvent.type === 'discard')) {
      els.adviceTile.textContent = '等待响应';
      els.adviceSub.textContent = '其他家 碰 / 杠 / 和';
    } else if (st.phase === 'draw') {
      els.adviceTile.textContent = '等待摸牌';
      els.adviceSub.textContent = windName(p) + ' 行牌';
    } else {
      els.adviceTile.textContent = '思考中…';
      els.adviceSub.textContent = '';
    }
  }

  function updateTeach(st, analyses, ended, variant) {
    if (!teachOn) { els.teachTip.hidden = true; return; }
    els.teachTip.hidden = false;
    var txt = '';
    var p = st.turn;
    var info = analyses ? analyses[p] : null;
    if (ended) {
      txt = lastEvent && lastEvent.type === 'settle'
        ? '本局已按四川规则结算。查花猪：未和牌且仍带缺门牌；查大叫：未听牌者赔听牌者。'
        : '本局已结束。可以点「复盘」逐手回看，或点「下一局」继续。';
    } else if (st.phase === 'dingque') {
      txt = '四川麻将先定缺：选一门作为缺门，之后必须先打光这门牌。缺门牌不能碰/杠，和牌时不能带缺门牌。';
    } else if (st.phase === 'huan') {
      txt = '换三张：手动点选 3 张换出（' + (variant === 'xueliu' ? '任意花色，可跨花色' : (variant === 'jiajiang' ? '同花色，幺鸡不参与' : '同花色')) +
        '）；确认后' + (stateIsTwoPlayers(st) ? '两家' : '四家') + '手牌同时交换，再进入定缺。';
    } else if (isSichuan(variant)) {
      if (info && info.rec && info.rec.discard != null) {
        if (info.missing > 0) {
          txt = '定缺后必须先打缺：' + MJEngine.KIND_NAMES[info.rec.discard] + ' 是你缺门牌，还差 ' + info.missing + ' 张。把缺门清光，才方便做牌。';
        } else {
          var a = info.ana;
          txt = '向听 = 还差几步有效进张能听牌；进张 = 能让向听下降的剩余牌数。现在 ' + shantenLabel(a.shanten) + '，进张 ' + (a.ukeireCount || 0) + ' 张。';
          if (a.shanten === 0) txt += ' 已听牌：' + (a.waits || []).map(function (k) { return MJEngine.KIND_NAMES[k]; }).join('、') + '。';
          if (variant === 'xueliu' && st.players[p] && st.players[p].won) txt += ' 血流成河：已经和过牌，还能继续和。';
        }
      } else {
        txt = '等待对手行动：看牌河与副露判断安全牌。点任意手牌可看未现张数、和牌概率与 AI 为什么这样打。' + (variant === 'jiajiang' ? ' 夹江幺鸡：1 条是癞子（万能），可软碰/软杠、不能打出；软碰最多 1 癞、软杠最多 2 癞；默认 6 番封顶、四癞子钱 32 倍即时；提牌换出的真牌可被抢胡（弹 胡/过 窗口）。' : '');
      }
if (variant === 'jiajiang' && info && info.rec) txt += ' 幺鸡可当任意牌（只作听用，不另加鸡番）。';
    } else {
      if (info && info.rec && info.rec.discard != null) {
        var a2 = info.ana;
        txt = '向听 = 离听牌还差几步；进张 = 能让向听下降的剩余牌数。现在 ' + shantenLabel(a2.shanten) + '（进张 ' + (a2.ukeireCount || 0) + ' 张）。建议打 ' +
          MJEngine.KIND_NAMES[info.rec.discard] + '，打完 ' + shantenLabel(a2.shanten) + '、进张 ' + (a2.ukeireCount || 0) + ' 张。';
        if (a2.shanten === 0) txt += ' 已听牌：' + (a2.waits || []).map(function (k) { return MJEngine.KIND_NAMES[k]; }).join('、') + '。';
      } else {
        txt = '轮到你时先点手牌看讲解（未现张数 / 和牌概率 / AI 为什么这样打），再点一次或按「打出」确认；别人打出的牌若能吃/碰/杠/和，会弹出选项。';
      }
    }
    els.teachText.textContent = txt;

    // 推荐牌金边
    if (teachOn && !ended && info && info.rec && info.rec.discard != null) {
      var hiddenActor = !godView && !replay.active && p !== 0 && !(isSichuan(variant) && hasSichuanWon(st.players[p]));
      if (!hiddenActor && scene) scene.setHintTile(p, info.rec.discard);
    } else if (scene) {
      scene.clearHintTile();
    }
  }

  function updateStream(st) {
    if (!streaming) return;
    var html = '';
    for (var p = 0; p < 4; p++) {
      if (isInactiveSeat(st, p)) continue;
      var sc = (st.players[p] && st.players[p].score) || 0;
      html += '<span class="score-pill ' + (sc > 0 ? 'pos' : sc < 0 ? 'neg' : '') + '">' + WIND[p] + '<b>' + signed(sc) + '</b></span>';
    }
    els.streamScores.innerHTML = html;
    if (lastLogHtml) els.streamComment.innerHTML = lastLogHtml;
  }

  function updateAnalysis(stArg) {
    var st, variant;
    if (replay.active) {
      st = replayState || (game && game.state);
      variant = replay.variant;
    } else {
      st = stArg || (game && game.state);
      variant = live.active ? live.variant : currentVariant;
    }
    if (!st) return null;
    var ended = isEnded(st, lastEvent, variant);
    var analyses = [null, null, null, null];
    if (st.phase !== 'dingque' && st.phase !== 'huan') {
      for (var p = 0; p < 4; p++) {
        if (ended) continue;
        if (isInactiveSeat(st, p)) continue;
        var hidden = !godView && !replay.active && p !== 0 && !(isSichuan(variant) && hasSichuanWon(st.players[p]));
        if (hidden) continue;
        try { analyses[p] = analyzeSeat(st, p, variant); } catch (e) { console.error(e); }
      }
    }
    for (var q = 0; q < 4; q++) rowUpdate(q, analyses[q], st, ended, variant);
    updateAdvice(st, analyses, ended, variant);
    updateTeach(st, analyses, ended, variant);
    updateTopbar(st, ended, variant);
    updateStream(st);
    currentAnalyses = analyses;
    return analyses;
  }

  /* ----------------------------- 开局骰子（方位 / 起牌位置） ----------------------------- */
  function diceSideCounts(variant) { return isSichuan(variant) ? [14, 14, 13, 13] : [17, 17, 17, 17]; }
  function planFromRolls(dealer, variant, a, b) {
    dealer = ((dealer || 0) % 4 + 4) % 4;
    var sc = diceSideCounts(variant);
    var sumA = a[0] + a[1], sumB = b[0] + b[1];
    var seat = (dealer + sumA - 1) % 4;
    var offset = (sumB - 1) % sc[seat];
    return { a: a, b: b, sumA: sumA, sumB: sumB, seat: seat, offset: offset, dealer: dealer };
  }
  function makeDicePlan(dealer, variant) {
    var a = [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)];
    var b = [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)];
    return planFromRolls(dealer, variant, a, b);
  }
  function normalizeDicePlan(plan, dealer, variant) {
    if (plan && Array.isArray(plan.a) && plan.a.length === 2 && Array.isArray(plan.b) && plan.b.length === 2) {
      return planFromRolls(plan.dealer != null ? plan.dealer : dealer, variant,
        [plan.a[0] | 0, plan.a[1] | 0], [plan.b[0] | 0, plan.b[1] | 0]);
    }
    return planFromRolls(dealer, variant, [3, 4], [2, 5]);
  }
  function updateDiceCallout(info) {
    if (!els.diceCallout) return;
    if (!info || info.stage === 'done') { els.diceCallout.hidden = true; return; }
    if (info.stage === 'roll1' || info.stage === 'roll2') Sound.diceRoll();
    else if (info.stage === 'rolled1' || info.stage === 'rolled2') Sound.diceLand();
    else if (info.stage === 'deal') Sound.deal();
    var plan = pendingDicePlan;
    if (!plan) { els.diceCallout.hidden = true; return; }
    var seatName = windName(plan.seat);
    var html = '';
    if (info.stage === 'roll1') {
      html = '<span class="dc-dice">🎲 🎲</span>第一次掷骰 · <b>' + windName(plan.dealer) + '</b> 掷出 <b>' +
        plan.a[0] + ' + ' + plan.a[1] + ' = ' + plan.sumA + '</b> 点 <span class="dc-arrow">→</span> 起牌方位：<b>' + seatName + '</b>';
    } else if (info.stage === 'roll2') {
      html = '<span class="dc-dice">🎲 🎲</span>第二次掷骰 · <b>' +
        plan.b[0] + ' + ' + plan.b[1] + ' = ' + plan.sumB + '</b> 点 <span class="dc-arrow">→</span> 从 <b>' +
        seatName + '</b> 牌墙起数第 <b>' + (plan.offset + 1) + '</b> 墩开牌';
    } else if (info.stage === 'rolled2') {
      html = '开牌方位确定：<b>' + seatName + '</b> 牌墙 · 起数第 <b>' + (plan.offset + 1) + '</b> 墩' +
        '<span class="dc-sub">从开牌点起逆时针抓牌 · 每家 13 张 · 庄家 ' + windName(plan.dealer) + ' 先摸</span>';
    } else if (info.stage === 'deal') {
      html = '开牌！从 <b>' + seatName + '</b> 牌墙第 <b>' + (plan.offset + 1) + '</b> 墩起，逆时针抓牌…';
    } else {
      return;
    }
    els.diceCallout.innerHTML = html;
    els.diceCallout.hidden = false;
  }

  /* ----------------------------- 点牌查看：还剩多少张 / 和牌概率 / AI 为什么这样打 ----------------------------- */
  // 张数统计口径：当前行动者的可见信息（自己的手牌 + 四家弃牌 + 四家副露；不含对手暗手）
  // 这样「未现」、引擎的进张数、和牌概率模拟用的是同一套信息，和 AI 看到的一致（明牌模式也按此口径）。
  function seenParts(st, kind, actor) {
    var hand = 0, disc = 0, meld = 0;
    var pl = st.players[actor];
    if (pl) hand = kindCount(pl.hand, kind);
    for (var p = 0; p < 4; p++) {
      var plq = st.players[p];
      if (!plq) continue;
      disc += kindCount(plq.discards, kind);
      for (var m = 0; m < plq.melds.length; m++) {
        var ts = plq.melds[m].tiles || [];
        for (var t = 0; t < ts.length; t++) if (ts[t] === kind) meld++;
      }
    }
    return { hand: hand, disc: disc, meld: meld, total: hand + disc + meld };
  }

  // 模拟「打出这张后」的向听/进张（14 张等效手牌才可算）
  function candidateAnalysis(st, actor, kind, variant) {
    var pl = st.players[actor];
    if (!pl) return null;
    var mc = pl.melds.length;
    if (pl.hand.length !== 14 - 3 * mc) return null;
    var i = pl.hand.lastIndexOf(kind);
    if (i < 0) return null;
    if (isSichuan(variant) && window.MJSichuan) {
      var cs = clone(st);
      cs.players[actor].hand.splice(i, 1);
      cs.players[actor].discards.push(kind);
      try {
        var a = MJSichuan.analyzeState(cs, actor);
        return { ana: a, rem: remainingFor(st, actor) };
      } catch (e) { console.error(e); return null; }
    }
    var arr = pl.hand.slice();
    arr.splice(i, 1);
    var rem = remainingFor(st, actor);
    var counts = countsOf(arr);
    var key = analysisKey(counts, mc, rem);
    var ana = analysisCache.get(key);
    if (!ana) {
      ana = MJEngine.analyzeHand(counts, mc, rem);
      if (analysisCache.size > 1200) analysisCache.clear();
      analysisCache.set(key, ana);
    }
    return { ana: ana, rem: rem };
  }

  // 「未现」牌池：明牌/复盘用真实牌墙剩余；暗牌用自己可见信息（含对手暗手）的未知牌
  function poolFor(st, actor, reveal) {
    if (!reveal) return remainingFor(st, actor);
    var rem = new Int8Array(34);
    for (var k = 0; k < 34; k++) rem[k] = 4;
    for (var p = 0; p < 4; p++) {
      var pl = st.players[p];
      if (!pl) continue;
      for (var i = 0; i < pl.hand.length; i++) rem[pl.hand[i]]--;
      for (var d = 0; d < pl.discards.length; d++) rem[pl.discards[d]]--;
      for (var m = 0; m < pl.melds.length; m++) {
        var ts = pl.melds[m].tiles || [];
        for (var t = 0; t < ts.length; t++) rem[ts[t]]--;
      }
    }
    for (var j = 0; j < 34; j++) if (rem[j] < 0) rem[j] = 0;
    return rem;
  }

  function weightedDraw(pool, rng) {
    var total = 0, k;
    for (k = 0; k < 34; k++) total += pool[k];
    if (total <= 0) return -1;
    var r = (rng || Math.random)() * total;
    for (k = 0; k < 34; k++) {
      r -= pool[k];
      if (r < 0) { pool[k]--; return k; }
    }
    for (k = 33; k >= 0; k--) if (pool[k] > 0) { pool[k]--; return k; }
    return -1;
  }

  function hashStr(s) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // 固定种子：同一局面 + 同一张牌 + 同一轮次 → 模拟结果可复现（「再模拟」把轮次 +1 换一组随机数）
  function simSeedOf(st, actor, kind, variant, nonce) {
    var s = variant + '|' + actor + '|' + kind + '|' + nonce + '|' + (st.wallCount || 0) + '|' + (st.round || 0);
    var pl = st.players[actor];
    s += '|H' + pl.hand.slice().sort(function (a, b) { return a - b; }).join(',');
    for (var p = 0; p < 4; p++) {
      var q = st.players[p];
      s += '|' + q.discards.join(',') + '|';
      for (var m = 0; m < q.melds.length; m++) s += q.melds[m].type + ':' + q.melds[m].tiles.join(',') + '/';
      s += '|S' + q.score;
    }
    s += '|DQ' + st.players.map(function (x) { return x.dingque; }).join(',');
    return hashStr(s) || 1;
  }

  // 和牌概率：从当前手牌出发，按 AI 最优弃牌做 N 次随机摸打模拟（不计对手和牌/副露，仅供参考）
  function estimateWin(st, actor, variant, baseAna, selectedKind) {
    if (!baseAna || baseAna.shanten == null) return null;
    var active = 4;
    if (isSichuan(variant) && variant !== 'xueliu') {
      active = 0;
      for (var q = 0; q < 4; q++) if (!hasSichuanWon(st.players[q]) && !(st.players[q] && st.players[q].inactive)) active++;
      active = Math.max(1, active);
    }
    var turns = Math.max(0, Math.round((st.wallCount || 0) / active));
    var baseShanten = baseAna.shanten;
    var pl = st.players[actor];
    var mc = pl.melds.length;
    var isSz = isSichuan(variant);
    // 与进张同一个信息口径：当前行动者可见的未现牌（自己的手牌 + 弃牌 + 副露之外的牌；不含对手暗手）
    var basePool = remainingFor(st, actor);
    var unknown = 0;
    for (var k0 = 0; k0 < 34; k0++) unknown += basePool[k0];
    var nonce = simNonce || 0;
    var seed = simSeedOf(st, actor, selectedKind, variant, nonce);
    var rng = mulberry32(seed);
    if (baseShanten < 0) {
      return { win: 1, tenpai: 1, turns: turns, sims: 0, wins: 0, tenpaiOnly: 0, none: 0, outcomes: [], unknown: unknown, active: active, baseShanten: baseShanten, seed: seed, nonce: nonce };
    }
    var sims = 160, wins = 0, reached = 0, outcomes = [];
    if (!isSz) {
      var handBase = pl.hand.slice();
      var hi = handBase.lastIndexOf(selectedKind);
      if (hi >= 0) handBase.splice(hi, 1);
      for (var sim = 0; sim < sims; sim++) {
        var hand = handBase.slice();
        var pool = Array.from(basePool);
        var tp = baseShanten === 0;
        var won = false;
        for (var t = 0; t < turns; t++) {
          var dk = weightedDraw(pool, rng);
          if (dk < 0) break;
          hand.push(dk);
          if (MJEngine.isWinningHand(hand, mc)) { won = true; break; }
          var rec = MJEngine.recommendDiscard(hand, mc, pool);
          var dd = rec && rec.discard != null ? rec.discard : hand[hand.length - 1];
          var di = hand.lastIndexOf(dd);
          if (di >= 0) hand.splice(di, 1);
          if (rec && rec.shanten != null && rec.shanten <= 0) tp = true;
        }
        if (won) { wins++; reached++; outcomes.push('win'); }
        else if (tp) { reached++; outcomes.push('tenpai'); }
        else outcomes.push('none');
      }
    } else {
      var base = clone(st);
      var hh = base.players[actor].hand;
      var si = hh.lastIndexOf(selectedKind);
      if (si >= 0) { hh.splice(si, 1); base.players[actor].discards.push(selectedKind); }
      for (var sim2 = 0; sim2 < sims; sim2++) {
        var cs = clone(base);
        cs.turn = actor;
        var tps = baseShanten === 0;
        var won2 = false;
        for (var t2 = 0; t2 < turns; t2++) {
          var pool2 = remainingFor(cs, actor);
          var dk2 = weightedDraw(pool2, rng);
          if (dk2 < 0) break;
          cs.players[actor].hand.push(dk2);
          cs.wallCount = Math.max(0, (cs.wallCount || 0) - 1);
          var a2 = MJSichuan.analyzeState(cs, actor);
          if (a2 && a2.shanten != null && a2.shanten < 0) { won2 = true; break; }
          var r2 = MJSichuan.recommendState(cs, actor);
          var dd2 = r2 && r2.discard != null ? r2.discard : null;
          if (dd2 == null) dd2 = cs.players[actor].hand[cs.players[actor].hand.length - 1];
          var idx2 = cs.players[actor].hand.lastIndexOf(dd2);
          if (idx2 >= 0) cs.players[actor].hand.splice(idx2, 1);
          cs.players[actor].discards.push(dd2);
          if (r2 && r2.shanten != null && r2.shanten <= 0) tps = true;
        }
        if (won2) { wins++; reached++; outcomes.push('win'); }
        else if (tps) { reached++; outcomes.push('tenpai'); }
        else outcomes.push('none');
      }
    }
    return {
      win: wins / sims, tenpai: reached / sims, turns: turns, sims: sims,
      wins: wins, tenpaiOnly: reached - wins, none: sims - reached, outcomes: outcomes,
      unknown: unknown, active: active, baseShanten: baseShanten, seed: seed, nonce: nonce
    };
  }

  function waitsPhrase(x) {
    if (!x) return '';
    var ws = x.waits || [];
    if ((x.shanten === 0 || x.shanten == null) && ws.length) {
      return '，听 <b>' + ws.slice(0, 5).map(function (k) { return MJEngine.KIND_NAMES[k]; }).join('·') +
        (ws.length > 5 ? '…' : '') + '</b>（' + (x.ukeireCount || 0) + ' 张）';
    }
    return '';
  }

  function zoneLabel(seat, zone) {
    if (zone === 'hand') return seat === 0 ? '你的手牌' : windName(seat) + ' 手牌';
    if (zone === 'discard') return windName(seat) + ' 牌河';
    return windName(seat) + ' 副露';
  }

  function insChip(label, val, cls) {
    return '<span class="is-chip ' + (cls || '') + '"><span>' + label + '</span><b>' + val + '</b></span>';
  }

  function syncCandidateButtons() {
    if (!els.decActions) return;
    Array.prototype.forEach.call(els.decActions.querySelectorAll('.dec-btn.tilebtn'), function (b) {
      b.classList.toggle('sel', !!(inspect.sel && !inspect.sel.hidden && inspect.sel.zone === 'hand' && +b.dataset.tile === inspect.sel.kind));
    });
  }

  function clearInspector() {
    document.body.classList.remove('inspecting');
    inspect.active = false;
    inspect.sel = null;
    inspect.ctx = null;
    simNonce = 0;
    if (els.inspector) els.inspector.hidden = true;
    if (els.insMore) els.insMore.hidden = true;
    closeDetailModal();
    if (scene) scene.clearSelectedTile();
    syncCandidateButtons();
  }

  function showInspector(info) {
    if (!info) return;
    document.body.classList.add('inspecting');
    if (info.hidden) {
      inspect.active = true;
      inspect.sel = { hidden: true, seat: info.seat, zone: info.zone };
      els.insTile.className = 'ins-tile tn';
      els.insTile.textContent = '暗牌';
      els.insZone.textContent = info.zone === 'hand' ? windName(info.seat) + ' 手牌' : '';
      els.insRemain.innerHTML = '对手暗牌 · 开启「明牌」后可查看牌张、未现张数与 AI 讲解';
      els.insStats.innerHTML = '';
      els.insWhy.innerHTML = '<span class="iw-k">提示</span>暗牌模式下不能查看对手手牌；开启「明牌」即可。';
      els.insActions.innerHTML = '';
      els.insMore.hidden = true;
      inspect.ctx = null;
      els.inspector.hidden = false;
      if (scene) scene.clearSelectedTile();
      syncCandidateButtons();
      return;
    }
    var st, variant;
    if (replay.active) { st = replayState; variant = replay.variant; }
    else if (live.active) { st = live.state || (game && game.state); variant = live.variant; }
    else { st = game && game.state; variant = currentVariant; }
    if (!st) return;
    var actor = st.turn != null ? st.turn : 0;
    var kind = info.kind;
    var name = MJEngine.KIND_NAMES[kind];
    var sp = seenParts(st, kind, actor);
    var seen = sp.total;
    var remain = Math.max(0, 4 - seen);
    inspect.active = true;
    inspect.sel = { kind: kind, seat: info.seat, zone: info.zone, hidden: false };
    els.insTile.className = 'ins-tile tn ' + suitClass(kind);
    els.insTile.textContent = name;
    els.insZone.textContent = zoneLabel(info.seat, info.zone);
    els.insRemain.innerHTML = '未现 <b>' + remain + '</b> 张 · 已现 ' + seen + ' 张' +
      ' <span class="ir-dim">' + (actor === 0 ? '按你的可见信息' : '按' + windName(actor) + '可见信息') + '</span>';

    var pd = pendingDecision ? pendingDecision.ev : null;
    var legalKinds = null;
    if (pd && pd.kind === 'discard') {
      legalKinds = (pd.options && pd.options.legalTiles && pd.options.legalTiles.length) ? pd.options.legalTiles : null;
    }
    var isActorHand = info.zone === 'hand' && info.seat === actor;
    var notLegal = false;
    var cand = null;
    if (isActorHand) {
      if (legalKinds && legalKinds.indexOf(kind) < 0) notLegal = true;
      else cand = candidateAnalysis(st, actor, kind, variant);
    }
    // 点牌时按当前 state 现算该行动者的分析（比缓存的 currentAnalyses 更稳，避免动画/事件边界错位）
    var curInfo = null;
    var hiddenActor = !godView && !replay.active && actor !== 0 && !(isSichuan(variant) && hasSichuanWon(st.players[actor]));
    if (!hiddenActor && st.phase !== 'dingque' && st.phase !== 'ended') {
      try { curInfo = analyzeSeat(st, actor, variant); } catch (e) { console.error(e); }
    }
    var rec = curInfo && curInfo.rec && curInfo.rec.discard != null ? curInfo.rec : null;
    var recName = rec ? MJEngine.KIND_NAMES[rec.discard] : null;

    var statsHtml = '';
    var est = null;
    if (cand && cand.ana) {
      var a = cand.ana;
      var s = a.shanten;
      if (isSichuan(variant) && a.missing > 0) {
        statsHtml += insChip('若打此张', '还缺 ' + a.missing + ' 张', 'warn');
      } else if (s != null) {
        statsHtml += insChip('若打此张', shantenLabel(s), s <= 0 ? 'good' : 'gold');
        if (s === 0) {
          var wl = (a.waits || []).map(function (k) { return MJEngine.KIND_NAMES[k]; });
          statsHtml += insChip('听', wl.length ? wl.slice(0, 4).join('·') + (wl.length > 4 ? '…' : '') : '—', 'gold');
          statsHtml += insChip('听牌张数', (a.ukeireCount || 0) + ' 张', 'good');
        } else if (s > 0) {
          statsHtml += insChip('进张', (a.ukeireCount || 0) + ' 张', 'gold');
        }
        est = estimateWin(st, actor, variant, a, kind);
        if (est) {
          statsHtml += insChip('和牌概率 ≈', Math.round(est.win * 100) + '%', est.win >= 0.2 ? 'good' : 'gold');
          if (s > 0) statsHtml += insChip('听牌概率 ≈', Math.round(est.tenpai * 100) + '%', '');
        }
      }
    } else if (notLegal) {
      statsHtml += insChip('当前不能打', '定缺：先打缺门牌', 'warn');
    }
    els.insStats.innerHTML = statsHtml;

    var why = '';
    var stillMissing = !!(cand && isSichuan(variant) && cand.ana && cand.ana.missing > 0);
    if (rec) {
      if (stillMissing) {
        why = '<span class="iw-k">AI 为什么这样打</span>定缺优先：AI 建议打 <b>' + recName + '</b>' +
          (rec.discard === kind ? '（就是这张）' : '') + '。';
        why += '<br>打 <b>' + name + '</b> 后还缺 <b>' + cand.ana.missing + ' 张</b>缺门牌；清光缺门后才进入向听 / 听牌计算，所以现在先不估算和牌概率。';
        if (rec.discard !== kind) why += ' 缺门牌内部也按向听 → 进张 → 牌感排序，' + recName + ' 能让清缺更顺、后续更快听牌。';
      } else if (cand && !notLegal && rec.discard === kind) {
        why = '<span class="iw-k">AI 为什么这样打</span>AI 也建议打 <b>' + name + '</b>：打后 ' +
          shantenLabel(cand.ana.shanten) + '、进张 <b>' + (cand.ana.ukeireCount || 0) + ' 张</b>' + waitsPhrase(cand.ana) + '。' +
          '这是当前向听最低、进张最多的选择，所以 AI 选它。';
      } else if (cand && !notLegal) {
        var cs = cand.ana.shanten, rs = rec.shanten;
        var cu = cand.ana.ukeireCount || 0, ru = rec.ukeireCount || 0;
        why = '<span class="iw-k">AI 为什么这样打</span>AI 建议打 <b>' + recName + '</b>：打后 ' +
          shantenLabel(rs) + '、进张 <b>' + ru + ' 张</b>' + waitsPhrase(rec) + '。';
        why += '<br>你点的 <b>' + name + '</b>：打后 ' + shantenLabel(cs) + '、进张 ' + cu + ' 张' + waitsPhrase(cand.ana) + '。';
        if (cs != null && rs != null) {
          if (cs > rs) why += '向听多了 ' + (cs - rs) + ' 手，离听牌更远，所以 AI 不选它。';
          else if (cs === rs && cu < ru) why += '向听相同，但有效进张少了 ' + (ru - cu) + ' 张，摸到有用牌的机会更小，所以 AI 不选它。';
          else if (cs === rs && cu > ru) why += '虽然进张更多，但 AI 的牌感评分 / 番数潜力更偏向 ' + recName + '（本演示 AI 以向听→进张→番数潜力为主）。';
          else if (cs < rs) why += '向听更少，但进张 / 番数潜力不如推荐；本演示 AI 以向听→进张为主。';
        }
      } else if (notLegal) {
        why = '<span class="iw-k">AI 为什么这样打</span>当前必须先打缺门牌（还差 ' + ((curInfo && curInfo.missing) || 0) +
          ' 张），你点的 <b>' + name + '</b> 暂时不能打；AI 建议打 <b>' + recName + '</b>。';
      } else if (isActorHand) {
        why = '<span class="iw-k">AI 为什么这样打</span>AI 本手建议打 <b>' + recName + '</b>：' +
          (rec.reason ? rec.reason + '。' : '') + (rec.discard === kind ? '就是这张。' : '不是这张。');
      } else {
        why = '<span class="iw-k">AI 本手建议</span>当前行动者 <b>' + windName(actor) + '</b>：打 <b>' + recName + '</b>，' +
          shantenLabel(rec.shanten) + ' · 进张 ' + (rec.ukeireCount || 0) + ' 张' + waitsPhrase(rec) +
          '。点行动者的手牌可看「为什么打这张 / 为什么不打那张」。';
      }
    } else if (notLegal) {
      why = '<span class="iw-k">当前不能打</span>定缺阶段必须先打缺门牌；这张暂时不能打出。';
    } else if (isSichuan(variant) && curInfo && curInfo.missing > 0) {
      why = '<span class="iw-k">定缺提示</span>' + windName(actor) + ' 还要先打 ' + curInfo.missing + ' 张缺门牌；点自己的手牌可看模拟打出的向听与和牌概率。';
    } else if (cand) {
      why = '<span class="iw-k">若打这张</span>现在不是可出牌的回合；这是按当前手牌模拟打出后的结果。';
    } else {
      why = '<span class="iw-k">牌张信息</span>当前行动者：<b>' + windName(actor) + '</b>。点手牌可查看未现张数、和牌概率与 AI 讲解。';
    }
    if (est) {
      why += '<span class="iw-note">概率为简化估算：按当前手牌与剩余牌墙约 ' + est.turns + ' 次摸牌，用 AI 最优弃牌做了 ' +
        est.sims + ' 次随机摸打模拟（固定随机种子，可复现）；不计对手和牌与副露，仅供参考。</span>';
    }
    if (paused && !pendingDecision) why += '<span class="iw-note">已暂停，方便查看 · 点「继续」或按空格恢复。</span>';
    els.insWhy.innerHTML = why;

    els.insActions.innerHTML = '';
    if (pd && pd.kind === 'discard' && isActorHand && !notLegal && cand) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dec-btn primary';
      btn.innerHTML = '打出 <span class="tn ' + suitClass(kind) + '">' + name + '</span>';
      btn.addEventListener('click', function () { Sound.ui(); finishDecision({ type: 'discard', tile: kind }); });
      els.insActions.appendChild(btn);
      var tip = document.createElement('span');
      tip.className = 'ins-tip';
      tip.textContent = '再点一次这张牌也可打出';
      els.insActions.appendChild(tip);
    }
    inspect.ctx = {
      kind: kind, name: name, actor: actor, actorName: windName(actor), seat: info.seat, zone: info.zone,
      isActorHand: isActorHand, notLegal: notLegal, seen: seen, remain: remain, seenParts: sp,
      hasCand: !!cand, shanten: cand ? cand.ana.shanten : null, missing: cand ? (cand.ana.missing || 0) : 0,
      ukeire: cand ? (cand.ana.ukeire || []).slice() : [], waits: cand ? (cand.ana.waits || []).slice() : [],
      ukeireCount: cand ? (cand.ana.ukeireCount || 0) : 0,
      pool: cand && cand.rem ? Array.from(cand.rem) : null,
      est: est, rec: rec, recName: recName, variant: variant, whyHtml: why,
      wallCount: st.wallCount, active: est ? est.active : null
    };
    els.insMore.hidden = false;
    els.inspector.hidden = false;
    if (scene) scene.setSelectedTile(info.zone === 'hand' ? info.seat : null, kind);
    syncCandidateButtons();
  }

  function handleTileInspect(info) {
    if (!info || streaming || replay.active || !scene) return;
    if (info.hidden) {
      if (!pendingDecision && !paused) setPaused(true);
      Sound.ui();
      showInspector(info);
      return;
    }
    var pd = pendingDecision ? pendingDecision.ev : null;
    if (pd && pd.kind === 'discard' && info.zone === 'hand' && info.seat === pd.player) {
      var legal = (pd.options && pd.options.legalTiles && pd.options.legalTiles.length) ? pd.options.legalTiles : null;
      if (legal && legal.indexOf(info.kind) < 0) {
        Sound.ui();
        showInspector(info);
        return;
      }
      var same = inspect.sel && !inspect.sel.hidden && inspect.sel.kind === info.kind &&
        inspect.sel.seat === info.seat && inspect.sel.zone === 'hand';
      if (same) { Sound.ui(); finishDecision({ type: 'discard', tile: info.kind }); return; }
      Sound.ui();
      showInspector(info);
      return;
    }
    // 观战 / 教学时点牌即暂停，方便看张数与 AI 讲解
    if (!pendingDecision && !paused) setPaused(true);
    Sound.ui();
    showInspector(info);
  }

  /* ----------------------------- 数据详情弹窗：这数据是怎么算出来的 ----------------------------- */
  function detailSec(title, inner) {
    return '<div class="det-sec"><div class="det-h">' + title + '</div>' + inner + '</div>';
  }

  function openDetailModal() {
    var c = inspect.ctx;
    if (!c) { toast('先点一张牌，再看数据详情'); return; }
    els.detailTitle.innerHTML = '数据 · <span class="tn ' + suitClass(c.kind) + '">' + c.name + '</span>';
    var h = '';
    // ① 张数
    var sp = c.seenParts;
    h += detailSec('① 张数：未现 ' + c.remain + ' 张 · 已现 ' + c.seen + ' 张',
      '<div class="det-p">每种牌共 <b>4</b> 张。已现 = 当前行动者（' + c.actorName + '）自己的手牌中该牌 + 四家弃牌中该牌 + 四家副露中该牌。</div>' +
      '<div class="det-kv"><span class="is-chip">行动者手牌 <b>' + sp.hand + '</b></span><span class="is-chip">四家弃牌 <b>' + sp.disc + '</b></span><span class="is-chip">四家副露 <b>' + sp.meld + '</b></span><span class="is-chip">已现合计 <b>' + c.seen + '</b></span><span class="is-chip">未现 <b>4 − ' + c.seen + ' = ' + c.remain + '</b></span></div>' +
      '<span class="det-note">口径：按<b>当前行动者</b>的可见信息统计（自己的手牌 + 全部弃牌 + 副露），<b>不含对手暗手</b>；明牌模式下也按这个口径，这样「未现 / 进张 / 概率」与 AI 掌握的信息一致，能互相对上。界面上能看见的对手明牌不算进已现。</span>'
    );
    // ② 向听 / 进张
    if (!c.isActorHand) {
      h += detailSec('② 若打这张：不在当前行动者手里',
        '<div class="det-p">这张牌属于' + zoneLabel(c.seat, c.zone) + '，不是当前行动者（' + c.actorName + '）的手牌，所以不计算「若打这张」的向听 / 进张 / 概率。</div>' +
        (c.rec ? '<div class="det-p">AI 本手建议：打 <b>' + c.recName + '</b> · ' + shantenLabel(c.rec.shanten) + ' · 进张 ' + (c.rec.ukeireCount || 0) + ' 张' + waitsPhrase(c.rec) + '。</div>' : '') +
        '<span class="det-note">点当前行动者（' + c.actorName + '）的手牌，就能看「AI 为什么打这张 / 为什么不打那张」的逐项对比。</span>');
    } else if (c.notLegal) {
      h += detailSec('② 若打这张：当前不能打（定缺）',
        '<div class="det-p">你点的 <b>' + c.name + '</b> 不是当前合法出牌：四川定缺后必须先打缺门牌（还差 ' + (c.missing || 0) + ' 张）。</div>' +
        (c.rec ? '<div class="det-p">AI 建议打 <b>' + c.recName + '</b>；清光缺门牌后，向听 / 进张 / 和牌概率才会开始计算。</div>' : ''));
    } else if (c.hasCand && c.shanten == null && c.missing > 0) {
      h += detailSec('② 若打这张：还缺 ' + c.missing + ' 张缺门牌',
        '<div class="det-p">打掉 <b>' + c.name + '</b> 后，手里仍有缺门牌。四川规则下缺门牌清光之前 <b>missing &gt; 0</b>，向听记为「无」，进张为 0，也不做概率模拟。</div>' +
        '<span class="det-note">这是引擎 analyzeState 的约定：missing &gt; 0 的 13 张手牌返回 shanten=null、空 ukeire/waits。先清缺，再看向听。</span>');
    } else if (c.hasCand && c.shanten != null) {
      var tiles = '';
      var list = c.ukeire || [];
      var sum = 0;
      if (list.length && c.pool) {
        list.forEach(function (k) {
          var cnt = c.pool[k] || 0; sum += cnt;
          tiles += '<span class="det-tile"><span class="tn ' + suitClass(k) + '">' + MJEngine.KIND_NAMES[k] + '</span><b>×' + cnt + '</b></span>';
        });
      }
      h += detailSec('② 若打这张：' + shantenLabel(c.shanten) + ' · 进张 ' + c.ukeireCount + ' 张',
        '<div class="det-p"><b>' + c.name + '</b> 打掉后，按 13 张等效手牌（扣除副露）计算：<b>' + shantenLabel(c.shanten) + '</b>。向听 = 还差几步有效摸牌能听牌（0 = 听牌，-1 = 已和）。</div>' +
        (list.length ? '<div class="det-p">进张 = 所有能让向听下降的牌 × 各自的未现张数（同一套行动者可见口径）：</div><div class="det-tiles">' + tiles + '</div><div class="det-p">逐项相加 = <b>' + sum + ' 张</b>（引擎给出 ' + c.ukeireCount + ' 张' + (sum === c.ukeireCount ? '，一致' : '') + '）。</div>' : '<div class="det-p">当前没有有效进张（进张 0 张）。</div>') +
        (c.shanten === 0 && c.waits.length ? '<div class="det-p">已听牌：听 ' + c.waits.map(function (k) { return MJEngine.KIND_NAMES[k]; }).join('、') + '（' + c.ukeireCount + ' 张）。</div>' : '') +
        '<span class="det-note">向听 / 进张不是模拟出来的，是引擎精确算的：推倒胡 MJEngine.analyzeHand；四川 / 夹江幺鸡 MJSichuan.analyzeState（已计入定缺限制、幺鸡万能牌、番数门槛；夹江幺鸡的向听是近似，听张是精确活张）。</span>');
    } else {
      h += detailSec('② 若打这张', '<div class="det-p">当前不是可出牌的 14 张等效手牌（还在等待摸牌 / 已和 / 定缺中），所以不计算「若打这张」。</div>');
    }
    // ③ 和牌概率 / 听牌概率
    if (c.est && c.hasCand && c.shanten != null && !(c.missing > 0)) {
      var e = c.est;
      var grid = '';
      (e.outcomes || []).forEach(function (o, i) {
        grid += '<span class="det-outcome ' + o + '" title="第 ' + (i + 1) + ' 次模拟：' + (o === 'win' ? '和牌' : o === 'tenpai' ? '听牌但未和' : '未听') + '"></span>';
      });
      var formula = '每次：从 <b>' + e.unknown + '</b> 张未现牌中，按各牌剩余张数加权随机摸 1 张 → 能和就记「和」 → 不能和就用 AI 推荐弃牌（与实局 AI 同一套 recommendState / recommendDiscard） → 到达听牌记「听」。最多摸 <b>' + e.turns + '</b> 次。';
      h += detailSec('③ 和牌概率 ≈ ' + Math.round(e.win * 100) + '% · 听牌概率 ≈ ' + Math.round(e.tenpai * 100) + '%',
        '<div class="det-p">这不是查表 / 拍脑袋，是一次 <b>' + e.sims + ' 次随机摸打模拟（蒙特卡洛）</b>：</div>' +
        '<div class="det-formula">' + formula + '</div>' +
        '<div class="det-kv"><span class="is-chip">模拟次数 <b>' + e.sims + '</b></span><span class="is-chip">每次摸牌次数 <b>' + e.turns + '</b>（牌墙 ' + c.wallCount + ' ÷ 在局 ' + e.active + ' 人）</span><span class="is-chip">未现牌池 <b>' + e.unknown + ' 张</b></span><span class="is-chip">和 <b>' + e.wins + '</b> 次</span><span class="is-chip">只听未和 <b>' + e.tenpaiOnly + '</b> 次</span><span class="is-chip">未听 <b>' + e.none + '</b> 次</span></div>' +
        '<div class="det-kv"><span class="is-chip">随机种子 <b>0x' + (e.seed >>> 0).toString(16) + '</b></span><span class="is-chip">轮次 <b>' + e.nonce + '</b></span><span class="is-chip">同一局面重复点这张 → 同一结果</span></div>' +
        '<div class="det-p">逐次结果（从左到右 = 第 1..' + e.sims + ' 次）：</div><div class="det-outcomes">' + grid + '</div>' +
        '<div class="det-legend"><span><i class="lg-win"></i>和牌 ' + e.wins + '</span><span><i class="lg-tenpai"></i>听牌未和 ' + e.tenpaiOnly + '</span><span><i class="lg-none"></i>未听 ' + e.none + '</span></div>' +
        '<div class="det-p">和牌概率 = 和牌次数 ÷ ' + e.sims + ' ≈ <b>' + Math.round(e.win * 100) + '%</b>；听牌概率 =（和牌 + 听牌未和）÷ ' + e.sims + ' ≈ <b>' + Math.round(e.tenpai * 100) + '%</b>。</div>' +
        '<div class="det-actions"><button type="button" class="tr-btn" id="detailRerun">再模拟 ' + e.sims + ' 次</button><span>每次重新随机，数字会有 ±几% 起伏</span></div>' +
        '<span class="det-note">口径与局限：① 按当前行动者可见的未现牌池；② 只模拟<b>你自己摸打</b>，<b>不计对手和牌、对手碰 / 杠 / 副露、你的回合外响应</b>，也不模拟未来碰杠改变摸牌数；③ 推倒胡每一步用 isWinningHand / recommendDiscard；四川 / 夹江幺鸡每一步克隆 state 调 analyzeState / recommendState（含定缺、幺鸡与起胡番数）；④ 摸牌次数是牌墙 ÷ 在局人数取整，实际会因副露 / 流局变化；⑤ 听牌后的和牌沿用模拟中实际摸牌，不是独立公式。仅用于比较不同打法的相对好坏，<b>不是真实胜率</b>。</span>'
      );
    } else if (c.hasCand && c.shanten != null && c.missing > 0) {
      h += detailSec('③ 和牌概率 / 听牌概率', '<div class="det-p">还在定缺清缺阶段（还缺 ' + c.missing + ' 张），暂无向听 / 听牌，不做概率模拟；清光缺门后再看。</div>');
    } else {
      h += detailSec('③ 和牌概率 / 听牌概率', '<div class="det-p">这张牌不在当前行动者手里，或当前不算「若打此张」，所以没有概率数据。</div>');
    }
    // ④ AI 为什么这样打
    h += detailSec('④ AI 为什么这样打', '<div class="det-why">' + (c.whyHtml || '—') + '</div>' +
      '<div class="det-p" style="margin-top:6px">AI 的偏好顺序：<b>向听（越小越好）→ 进张（越多越好）→ 番数潜力 → 牌感 tie-break</b>（推倒胡的牌感是确定性弃牌偏好；四川按 recommendState 的排序）。四川 / 夹江的 AI 还会按难度把<b>放铳风险</b>折成进张损失（新手 0 / 标准 2.2× / 高手 4.5×），只使用对手副露、牌河、定缺、手牌张数等公开信息，<b>不读对手暗手</b>；推荐与 decision.options.recommend 是同一个来源。</div>');
    // ⑤ 数据来源
    h += detailSec('⑤ 数据来源 & 复现',
        '<div class="det-p">当前牌局 state 快照 → 引擎：推倒胡 <b>MJEngine.analyzeHand / recommendDiscard / isWinningHand</b>；四川 / 夹江幺鸡 <b>MJSichuan.analyzeState / recommendState</b>。模拟用 <b>固定随机种子</b>：由 玩法 + 行动者 + 所点牌 + 轮次 + 牌墙/手牌/弃牌/副露/定缺状态 的哈希生成（种子与轮次见 ③）。所以<b>同一局面重复点这张牌，数字一致、可复现</b>；点「再模拟 N 次」会把轮次 +1，换一组随机数（向听 / 进张 不变，概率会轻微变化）。</div>');
    els.detailBody.innerHTML = h;
    els.detailModal.hidden = false;
    var rr = els.detailBody.querySelector('#detailRerun');
    if (rr) rr.addEventListener('click', function () {
      Sound.ui();
      var cc = inspect.ctx; if (!cc) return;
      simNonce = (simNonce || 0) + 1;
      showInspector({ kind: cc.kind, seat: cc.seat, zone: cc.zone });
      openDetailModal();
    });
    Sound.ui();
  }

  function closeDetailModal() {
    if (els.detailModal) els.detailModal.hidden = true;
  }

  /* ----------------------------- 进张 / 牌型 / 幺鸡组合弹窗 ----------------------------- */
  function closeShapeModal() {
    if (els.shapeModal) els.shapeModal.hidden = true;
  }

  function mjTileHtml(e) {
    var kind = typeof e === 'number' ? e : e.k;
    var o = typeof e === 'number' ? {} : e;
    return '<span class="mj3tile' + (o.wild ? ' wild' : '') + (o.hl ? ' discard-hl' : '') + '" title="' +
      (o.title || MJEngine.KIND_NAMES[kind]) + '"><canvas data-mjkind="' + kind + '" width="256" height="348"></canvas>' +
      (o.tag ? '<span class="mjtag' + (o.dq ? ' dq' : '') + '">' + o.tag + '</span>' : '') + '</span>';
  }
  function mjTilesHtml(entries) {
    return '<div class="shp-tiles">' + entries.map(mjTileHtml).join('') + '</div>';
  }
  function paintMjCanvases(root) {
    if (!root) return;
    Array.prototype.forEach.call(root.querySelectorAll('canvas[data-mjkind]'), function (cv) {
      try {
        var ctx = cv.getContext('2d');
        if (window.TileArt && typeof window.TileArt.drawFace === 'function') window.TileArt.drawFace(ctx, +cv.dataset.mjkind);
        else { ctx.fillStyle = '#f5eedb'; ctx.fillRect(0, 0, cv.width, cv.height); }
      } catch (e) { console.error(e); }
    });
  }
  /* v5.5：和牌组合 / 牌型弹窗自适应 —— 每排牌按卡宽自动缩小；手机端内容超高时自动缩放适配 */
  function fitShapeTiles(root) {
    if (!root) return;
    Array.prototype.forEach.call(root.querySelectorAll('.shp-tiles'), function (row) {
      if (!row.offsetParent) return;
      var kids = Array.prototype.slice.call(row.children);
      if (!kids.length) return;
      var items = [];
      kids.forEach(function (c) {
        var t = c.classList && c.classList.contains('mj3tile') ? c : c.querySelector && c.querySelector('.mj3tile');
        if (!t) return;
        t.style.width = ''; t.style.height = ''; t.style.marginLeft = ''; t.style.marginRight = '';
        var cs = getComputedStyle(t);
        items.push({ t: t, slot: c, w: t.offsetWidth, h: t.offsetHeight, ml: parseFloat(cs.marginLeft) || 0, mr: parseFloat(cs.marginRight) || 0 });
      });
      if (!items.length) return;
      var rcs = getComputedStyle(row);
      var padL = parseFloat(rcs.paddingLeft) || 0, padR = parseFloat(rcs.paddingRight) || 0;
      var gap = parseFloat(rcs.columnGap || rcs.gap) || 0;
      var avail = row.clientWidth - padL - padR;
      var parentW = row.parentElement ? row.parentElement.clientWidth : avail;
      if (parentW > 0) avail = Math.min(avail, parentW - 2);
      var sumW = 0, sumM = 0;
      items.forEach(function (it) { sumW += it.w; sumM += it.ml + it.mr; });
      var total = sumW + sumM + gap * (items.length - 1);
      if (total > avail + 0.75 && sumW > 0) {
        var k = Math.max(0.35, (avail - sumM - gap * (items.length - 1)) / sumW);
        if (k < 1) {
          items.forEach(function (it) {
            it.t.style.width = Math.max(8, it.w * k).toFixed(2) + 'px';
            it.t.style.height = Math.max(11, it.h * k).toFixed(2) + 'px';
            if (it.ml > 0) it.t.style.marginLeft = Math.max(1, it.ml * k).toFixed(2) + 'px';
            if (it.mr > 0) it.t.style.marginRight = Math.max(1, it.mr * k).toFixed(2) + 'px';
          });
        }
      }
      row.scrollLeft = 0;
    });
  }

  function applyShapePager(body) {
    // v5.11：手机横屏也不再两两并排——单列全宽、每张牌自适应列宽，内容全部可见、上下滑动 /
    // 滚轮查看。这里只清理旧版 .shp-wins / .shp-pager 包装并确保所有和牌组都显示。
    Array.prototype.forEach.call(body.querySelectorAll('.shp-wins'), function (w) {
      var par = w.parentNode;
      while (w.firstChild) par.insertBefore(w.firstChild, w);
      par.removeChild(w);
    });
    Array.prototype.forEach.call(body.querySelectorAll('.shp-pager'), function (p) { p.remove(); });
    Array.prototype.forEach.call(body.querySelectorAll('.shp-win'), function (w) {
      if (w.style.display === 'none' || w.style.display === '') w.style.display = 'block';
    });
  }

  function fitShapeModal() {
    var modal = els.shapeModal;
    if (!modal || modal.hidden || !els.shapeBody) return;
    var body = els.shapeBody;
    body.style.zoom = '';
    body.style.overflowY = '';
    applyShapePager(body);
    fitShapeTiles(body);
    var ww = window.innerWidth, hh = window.innerHeight;
    var phone = (ww <= 600 && hh > ww) || (ww <= 1000 && ww > hh);
    if (!phone) return;
    // v5.11：手机横屏：单列全宽 + 正常字号，全部内容靠上下滑动查看；不做自动 zoom，避免缩放造成裁切 / 错位
    if (ww > hh) {
      body.style.zoom = '';
      body.style.overflowY = 'auto';
      return;
    }
    // 竖屏：等一帧让 tile 缩放后的布局稳定
    var avail = body.clientHeight;
    var natural = body.scrollHeight;
    if (natural > avail + 2) {
      var raw = (avail - 10) / natural;
      if (raw >= 0.70) {
        // 只差一点 → 自动缩一档放进屏幕（字牌仍够大）
        body.style.zoom = String(Math.max(0.70, Math.min(1, raw)));
        body.style.overflowY = (body.scrollHeight > body.clientHeight + 2) ? 'auto' : 'hidden';
      } else {
        // 内容很多（如一向听 60+ 组）：不强行缩成蚂蚁字，也不分页；保持正常字号上下滑动 / 滚轮查看
        body.style.zoom = '';
        body.style.overflowY = 'auto';
      }
    } else {
      body.style.overflowY = 'hidden';
    }
  }

  var _shapeFitTimer = null;
  function scheduleShapeFit() {
    if (_shapeFitTimer) clearTimeout(_shapeFitTimer);
    _shapeFitTimer = setTimeout(function () {
      _shapeFitTimer = null;
      requestAnimationFrame(function () { requestAnimationFrame(fitShapeModal); });
    }, 30);
  }
  window.addEventListener('resize', function () { if (els.shapeModal && !els.shapeModal.hidden) scheduleShapeFit(); });
  window.addEventListener('orientationchange', function () { if (els.shapeModal && !els.shapeModal.hidden) setTimeout(scheduleShapeFit, 240); });

  function patChipsHtml(sc) {
    if (!sc || !sc.patterns) return '';
    var isMult = sc.mult != null || sc.patterns.some(function (p) { return p.mult != null; });
    var html = '<span class="pats">';
    sc.patterns.forEach(function (p) {
      html += '<span class="pat-chip">' + p.name + ' <b>' + (p.mult != null ? '×' + p.mult : '+' + p.fan) + '</b></span>';
    });
    if (isMult) {
      var mm = (sc.mult != null ? sc.mult : (sc.points != null ? sc.points : Math.pow(2, sc.fan || 0)));
      html += '</span><span class="pat-total">合计 ×' + mm + ' 倍</span>';
    } else {
      html += '</span><span class="pat-total">合计 ' + sc.fan + ' 番</span>';
    }
    return html;
  }
  function isMultScore(sc) {
    return !!(sc && (sc.mult != null || (sc.patterns || []).some(function (p) { return p.mult != null; })));
  }
  function scoreSummaryText(sc) {
    if (!sc) return '';
    if (isMultScore(sc)) return '×' + (sc.mult != null ? sc.mult : (sc.points != null ? sc.points : Math.pow(2, sc.fan || 0))) + ' 倍';
    return (sc.fan || 0) + ' 番';
  }
  function winEntries(hand, melds, isJ) {
    var entries = hand.map(function (k) {
      var wild = !!isJ && k === 9;
      return { k: k, wild: wild, tag: wild ? '鸡' : '', title: wild ? '幺鸡（一条）' : MJEngine.KIND_NAMES[k] };
    });
if (melds && melds.length) {
  melds.forEach(function (md) {
    (md.tiles || []).forEach(function (k) {
      var wild = !!isJ && k === 9;
      entries.push({ k: k, wild: wild, tag: wild ? '鸡' : '', title: wild ? '副露 · 幺鸡（软碰/软杠）' : '副露 · ' + MJEngine.KIND_NAMES[k] });
    });
  });
}
    return entries;
  }

  // 枚举夹江幺鸡的所有成和替代方案（自然牌 + 把若干张幺鸡当某牌 → 标准型/七对）
  function wildAssignments(winHand, melds, limit) {
    limit = limit || 36;
    var mc = melds.length;
    var nat = []; for (var q = 0; q < 27; q++) nat.push(0);
    var w = 0;
    winHand.forEach(function (k) { if (k === 9) w++; else if (k >= 0 && k < 27) nat[k]++; });
    var naturals = [];
    for (var nk = 0; nk < 27; nk++) for (var nn = 0; nn < nat[nk]; nn++) naturals.push(nk);
    var out = [], seen = {}, truncated = false;
    function isSeven(arr) {
      if (mc !== 0 || arr.length !== 14) return false;
      var c = {}; arr.forEach(function (k) { c[k] = (c[k] || 0) + 1; });
      for (var k = 0; k < 27; k++) if ((c[k] || 0) % 2) return false;
      return true;
    }
    function shapeLabel(arr) {
      if (isSeven(arr)) return '七对';
      var c = {}; arr.forEach(function (k) { c[k] = (c[k] || 0) + 1; });
      var trips = 0, pairs = 0, ok = true;
      for (var k = 0; k < 27; k++) {
        var n = c[k] || 0; if (!n) continue;
        if (n % 3 === 0) trips += n / 3;
        else if (n % 3 === 2) { trips += (n - 2) / 3; pairs++; }
        else { ok = false; break; }
      }
      if (ok && pairs === 1 && trips === 4 - mc) return mc === 4 ? '金钩钓' : '碰碰胡';
      return '平胡';
    }
    function addAssign(acc) {
      var arr = naturals.concat(acc).sort(function (a, b) { return a - b; });
      var key = arr.join(',');
      if (seen[key]) return;
      seen[key] = 1;
      if (out.length >= limit) { truncated = true; return; }
      out.push({ assigned: arr, acc: acc.slice(), shape: shapeLabel(arr) });
    }
    function firstNat(rem) { for (var k = 0; k < 27; k++) if (rem[k] > 0) return k; return -1; }
    function enumMelds(rem, wl, slots, acc) {
      if (out.length >= limit) { truncated = true; return; }
      if (slots === 0) {
        if (wl !== 0) return;
        for (var z = 0; z < 27; z++) if (rem[z] > 0) return;
        addAssign(acc); return;
      }
      var k = firstNat(rem);
      if (k < 0) {
        // 剩余面子全部由幺鸡组成：取「一万×3」作代表（纯幺鸡组合可按任意牌算）
        if (wl === slots * 3) {
          for (var i = 0; i < slots; i++) acc.push(0, 0, 0);
          addAssign(acc);
          for (var j = 0; j < slots; j++) acc.splice(acc.length - 3, 3);
        }
        return;
      }
      // 刻子（含用幺鸡补足）
      var maxN = Math.min(3, rem[k]);
      for (var nt = maxN; nt >= 1; nt--) {
        var wu = 3 - nt;
        if (wl < wu) continue;
        rem[k] -= nt;
        for (var wi = 0; wi < wu; wi++) acc.push(k);
        enumMelds(rem, wl - wu, slots - 1, acc);
        for (var wj = 0; wj < wu; wj++) acc.pop();
        rem[k] += nt;
      }
      // 顺子（k 是当前最小自然牌，必须在以它为中心的某个顺子里）
      var base = Math.floor(k / 9) * 9;
      var sMin = Math.max(base, k - 2), sMax = Math.min(base + 6, k);
      for (var s = sMin; s <= sMax; s++) {
        (function (s) {
          var pos = [s, s + 1, s + 2];
          function walk(pi, usedW) {
            if (out.length >= limit) { truncated = true; return; }
            if (usedW > wl) return;
            if (pi === 3) { enumMelds(rem, wl - usedW, slots - 1, acc); return; }
            var p = pos[pi];
            if (p === k) {
              if (rem[k] <= 0) return;
              rem[k]--; walk(pi + 1, usedW); rem[k]++;
            } else if (p < k) {
              acc.push(p); walk(pi + 1, usedW + 1); acc.pop();
            } else {
              if (rem[p] > 0) { rem[p]--; walk(pi + 1, usedW); rem[p]++; }
              if (usedW < wl) { acc.push(p); walk(pi + 1, usedW + 1); acc.pop(); }
            }
          }
          walk(0, 0);
        })(s);
      }
    }
    var rem = nat.slice(), acc = [], slots = 4 - mc;
    // 雀头：自然对子 / 1 自然 + 1 鸡 / 2 鸡（任意牌）
    for (var pk = 0; pk < 27; pk++) {
      if (rem[pk] >= 2) { rem[pk] -= 2; enumMelds(rem, w, slots, acc); rem[pk] += 2; }
    }
    if (w >= 1) {
      for (var sk = 0; sk < 27; sk++) {
        if (rem[sk] >= 1) { rem[sk]--; acc.push(sk); enumMelds(rem, w - 1, slots, acc); acc.pop(); rem[sk]++; }
      }
    }
    if (w >= 2) {
      for (var wk = 0; wk < 27; wk++) { acc.push(wk, wk); enumMelds(rem, w - 2, slots, acc); acc.pop(); acc.pop(); }
    }
    // 七对
    if (mc === 0) {
      var singles = [], odd = 0;
      for (var qk = 0; qk < 27; qk++) if (nat[qk] % 2 === 1) { singles.push(qk); odd++; }
      if (w >= odd && (w - odd) % 2 === 0) {
        var pairs = (w - odd) / 2;
        if (pairs === 0) addAssign(singles.slice());
        else if (pairs === 1) {
          for (var a = 0; a < 27; a++) addAssign(singles.concat([a, a]));
        } else if (pairs === 2) {
          for (var a2 = 0; a2 < 27; a2++) for (var b2 = a2; b2 < 27; b2++) addAssign(singles.concat([a2, a2, b2, b2]));
        }
      }
    }
    return { combos: out, truncated: truncated };
  }

  function collectWinCombos(st, actor, variant, info, baseHand, poolBase, recDiscard) {
    var pl = st.players[actor], mc = pl.melds.length;
    var isSz = isSichuan(variant);
    var s = info.ana.shanten;
    var list = [], hash = {}, truncated = false;
    var totalSeen = 0;
    function addCombo(winHand, path) {
      var key = winHand.slice().sort(function (a, b) { return a - b; }).join(',');
      if (!hash[key]) {
        var sc = isSz ? MJSichuan.scoreWin(variant, winHand, pl.melds, { selfDraw: false, dingque: pl.dingque })
          : MJEngine.scoreWin(winHand, pl.melds, { selfDraw: false });
        if (!sc) return;
        totalSeen++;
        if (list.length >= 80) { truncated = true; return; }
      hash[key] = {
        winHand: winHand.slice(), patterns: sc.patterns, fan: (sc.fan != null ? sc.fan : 0),
        rawFan: sc.rawFan, mult: sc.mult, rawMult: sc.rawMult, points: sc.points,
        shape: sc.shape || null, operation: sc.operation || null, paths: []
      };
        list.push(hash[key]);
      }
      if (path && hash[key].paths.length < 6) hash[key].paths.push(path);
    }
    if (s === 0) {
      (info.ana.waits || []).forEach(function (W) { addCombo(baseHand.concat(W), { w: W }); });
    } else if (s === 1) {
      if (!isSz) {
        (info.ana.ukeire || []).forEach(function (U) {
          var rem = new Int8Array(poolBase); if (rem[U] <= 0) return; rem[U]--;
          var hand14 = baseHand.concat(U);
          var r = MJEngine.recommendDiscard(hand14, mc, rem);
          if (!r || r.discard == null || r.shanten !== 0) return;
          var D = r.discard, h13 = hand14.slice(), di = h13.lastIndexOf(D); if (di >= 0) h13.splice(di, 1);
          (r.waits || []).forEach(function (W) { addCombo(h13.concat(W), { u: U, d: D, w: W }); });
        });
      } else {
        var base = clone(st), bp = base.players[actor];
        var hi0 = bp.hand.lastIndexOf(recDiscard); if (hi0 >= 0) bp.hand.splice(hi0, 1); bp.discards.push(recDiscard);
        base.turn = actor;
        (info.ana.ukeire || []).forEach(function (U) {
          var cs = clone(base); cs.players[actor].hand.push(U); cs.wallCount = Math.max(0, (cs.wallCount || 0) - 1);
          var r = MJSichuan.recommendState(cs, actor);
          if (!r || r.discard == null || r.shanten !== 0) return;
          var D = r.discard, hh = cs.players[actor].hand, di = hh.lastIndexOf(D); if (di >= 0) hh.splice(di, 1);
          cs.players[actor].discards.push(D);
          var a13 = MJSichuan.analyzeState(cs, actor);
          ((a13 && a13.waits) || []).forEach(function (W) { addCombo(cs.players[actor].hand.concat(W), { u: U, d: D, w: W }); });
        });
      }
    }
    return { list: list, truncated: truncated, totalSeen: totalSeen };
  }

  function openShapeModal() {
    var st, variant;
    if (replay.active) { st = replayState; variant = replay.variant; }
    else if (live.active) { st = live.state || (game && game.state); variant = live.variant; }
    else { st = game && game.state; variant = currentVariant; }
    if (!st) return;
    var actor = st.turn != null ? st.turn : 0;
    var hidden = !godView && !replay.active && actor !== 0 && !(isSichuan(variant) && hasSichuanWon(st.players[actor]));
    if (hidden) { toast('对手手牌为暗牌，开启「明牌」后可看进张与牌型'); return; }
    if (st.phase === 'dingque') { toast('定缺完成后才有进张 / 牌型'); return; }
    if (st.phase === 'ended' || (lastEvent && (lastEvent.type === 'settle' || lastEvent.type === 'drawGame' || (lastEvent.type === 'win' && !isSichuan(variant))))) {
      toast('本局已结束，点「复盘」逐步看'); return;
    }
    var info;
    try { info = analyzeSeat(st, actor, variant); } catch (e) { console.error(e); toast('分析失败：' + e.message); return; }
    if (!info || !info.rec || info.rec.discard == null) { toast('当前没有 AI 建议（等待摸牌 / 其他家行动）'); return; }
    var pd = pendingDecision ? pendingDecision.ev : null;
    if (!pd && !paused && !replay.active) setPaused(true);
    if (variant === 'jiajiang') Sound.joker(); else Sound.ui();
    if (els.shapeKicker) els.shapeKicker.textContent = '进张 · 和牌组合 · 牌型';
    buildShapeModal(st, actor, variant, info);
  }

  function buildShapeModal(st, actor, variant, info) {
    var pl = st.players[actor], mc = pl.melds.length;
    var recDiscard = info.rec.discard;
    var ana = info.ana, s = ana.shanten;
    var ukeire = (ana.ukeire || []).slice();
    var pool = remainingFor(st, actor);
    var baseHand = pl.hand.slice();
    var bi = baseHand.lastIndexOf(recDiscard); if (bi >= 0) baseHand.splice(bi, 1);
    var isJ = variant === 'jiajiang';
    els.shapeTitle.innerHTML = '进张与牌型 · <span class="tn ' + suitClass(recDiscard) + '">打 ' + MJEngine.KIND_NAMES[recDiscard] + '</span> 后 · ' +
      (s == null ? '—' : shantenLabel(s)) + ' · 进张 <b style="color:var(--gold-strong)">' + (ana.ukeireCount || 0) + '</b> 张';

    var h = '';
    // 现手牌（带 3D 牌面）
    var handEntries = [];
    var marked = false;
    pl.hand.forEach(function (k) {
      var wild = isJ && k === 9;
      if (!marked && k === recDiscard) { marked = true; handEntries.push({ k: k, hl: true, tag: '打', dq: true, wild: wild, title: 'AI 建议打出的牌' }); }
      else handEntries.push({ k: k, wild: wild, tag: wild ? '鸡' : '', title: wild ? '幺鸡（一条）' : MJEngine.KIND_NAMES[k] });
    });
    var meldEntries = [];
    pl.melds.forEach(function (md) { (md.tiles || []).forEach(function (k) { var w = isJ && k === 9; meldEntries.push({ k: k, wild: w, tag: w ? '鸡' : '', title: w ? '副露 · 幺鸡（软碰/软杠）' : '副露 · ' + MJEngine.KIND_NAMES[k] }); }); });
    h += '<div class="shp-sec"><div class="shp-h">① 现手牌 <span class="shp-sub">' + windName(actor) + ' · ' + pl.hand.length + ' 张' + (mc ? ' + ' + mc + ' 副露' : '') + (isJ ? ' · 金边 = 幺鸡' : '') + ' · 橙框 = AI 建议打</span></div>' +
      '<div class="shp-tiles">' + handEntries.map(mjTileHtml).join('') + '</div>' +
      (meldEntries.length ? '<div class="shp-tiles gap">' + meldEntries.map(mjTileHtml).join('') + '</div>' : '') +
      '<span class="shp-note">牌面使用与 3D 场景同一套牌面贴图（TileArt），DOM 中做成立体牌块；可点「这数据是怎么算的？查看详情」看张数/概率的算法。</span></div>';

    // 进张
    if (s == null && info.missing > 0) {
      h += '<div class="shp-sec"><div class="shp-h">② 进张</div><div class="shp-empty">还在定缺：还缺 ' + info.missing + ' 张缺门牌（必须先打缺门牌），清光后才计算向听 / 进张。</div></div>';
    } else if (!ukeire.length) {
        h += '<div class="shp-sec"><div class="shp-h">② 进张</div><div class="shp-empty">当前没有有效进张（可能受定缺 / 已听牌无活张限制）。</div></div>';
    } else {
      var uHtml = ukeire.map(function (k) {
        var cnt = pool[k] || 0;
        return '<span class="mj3tile-slot">' + mjTileHtml(k) + '<span class="shp-path" style="font-size:9px">余 ' + cnt + '</span></span>';
      }).join('');
      h += '<div class="shp-sec"><div class="shp-h">② 进张 ' + (ana.ukeireCount || 0) + ' 张 <span class="shp-sub">进张 = 能让向听下降的牌 × 各自的未现张数（当前行动者可见信息）</span></div>' +
        '<div class="shp-tiles" style="gap:3px">' + uHtml + '</div>' +
        '<span class="shp-note">' + (s === 0 ? '已经听牌：上面就是所有能和的牌（' + ukeire.length + ' 种，共 ' + (ana.ukeireCount || 0) + ' 张活张）。' : '以上 ' + ukeire.length + ' 种牌 × 各自未现张数 = ' + (ana.ukeireCount || 0) + ' 张。') + '</span></div>';
    }

    // 和牌组合 / 牌型
    var note = '';
    if (s == null || s > 1) {
      h += '<div class="shp-sec"><div class="shp-h">③ 能组成的和牌 / 牌型</div><div class="shp-empty">' +
        (s == null ? '定缺还没清完，暂无向听 / 和牌组合。' : '当前 ' + shantenLabel(s) + '：还需要 ' + s + ' 次有效进张才听牌。先按上面的进张摸打；到 <b>一向听 / 听牌</b> 后再点这条 AI 建议，就能列出完整的和牌组合、牌型与幺鸡拆解（带 3D 牌面的组合）。') +
        (ana.fanPotential ? '<br>当前最高可和' + (variant === 'jiajiang' ? '倍数：<b>×' + Math.pow(2, ana.fanPotential) + ' 倍</b>' : '番（引擎 fanPotential）：<b>' + ana.fanPotential + ' 番</b>') + '。' : '') + '</div></div>';
    } else {
      var res = collectWinCombos(st, actor, variant, info, baseHand, pool, recDiscard);
      var list = res.list;
      if (!list.length) {
        h += '<div class="shp-sec"><div class="shp-h">③ 能组成的和牌 / 牌型</div><div class="shp-empty">这条路径下暂时没有找到合规的和牌组合（可能受缺门 / 无活张限制）。</div></div>';
      } else {
        // 汇总可能牌型
        var patSet = {}, patNames = [];
        list.forEach(function (w) {
          w.patterns.forEach(function (p) {
            if (p.op || p.name === '自摸' || p.name === '杠上花') return;
            if (!patSet[p.name]) { patSet[p.name] = 1; patNames.push(p.name); }
          });
        });
        var sumHtml = patNames.map(function (n) { return '<span class="shp-tag">' + n + '</span>'; }).join('');
        h += '<div class="shp-sec"><div class="shp-h">③ 能组成的和牌 / 牌型 <span class="shp-sub">共 ' + list.length + ' 组和牌形' + (isJ ? '（夹江幺鸡按万能牌拆解，见下）' : '') + ' · 牌型按点炮计</span></div>';
        h += '<div class="shp-summary">' + sumHtml + '</div>';
        h += '<span class="shp-note">牌型来自引擎 scoreWin()（当前手牌 + 摸到的和牌张 + 副露，按点炮算）：' + (isJ ? '夹江幺鸡：基本番型（平胡0 / 大对子1 / 七对·清一色2 / 清七对3 / 龙七对·清大对4 / 清龙七对5）+ 另加番（自摸、抢杠胡、根、杠上炮、无鸡、海底捞、海底炮、金钩钓各+1；杠上花+2；天胡/地胡+3）；默认6番封顶；四癞子钱另算。' : (variant === 'xuezhan' ? '血战：基本倍数（平胡×3 / 对对胡×5 / 七对·金钩钓×10 / 龙七对×8 / 十八罗汉×64）× 加番（清一色×4；抢杠、根、杠上花、杠上炮、海底×2）+ 自摸+1；默认20倍封顶。' : (variant === 'xueliu' ? '血流：基本番型（平胡0 / 对对胡1 / 清一色·七对2 / 金钩钓·清对3 / 龙七对·清七对·清金钩钓4 / 清龙七对5）+ 另加番（自摸、根、杠上花、杠上炮、抢杠胡、海底各+1）；6番封顶。' : '推倒胡算 门清/碰碰胡/清一色 等。'))) + ' 此弹窗按点炮计；幺鸡的替代方案逐条列在每组里。</span>';
        if (isJ) h += '<span class="shp-note">幺鸡组合：下行把每张幺鸡「当成什么牌」直接画成对应的 3D 牌面（金边 + 鸡标）；纯幺鸡组成的面子/对子只列代表（如 一万×3），它们可按任意同数牌等价替换。</span>';
        var totalWildCombos = 0, truncatedWild = false;
        list.forEach(function (w, wi) {
          var pathsText = '';
          if (w.paths.length) {
            pathsText = w.paths.map(function (p) {
              if (p.u == null || p.d == null) return '听 ' + MJEngine.KIND_NAMES[p.w];
              return '摸 ' + MJEngine.KIND_NAMES[p.u] + ' → 打 ' + MJEngine.KIND_NAMES[p.d] + ' → 和 ' + MJEngine.KIND_NAMES[p.w];
            }).join('；');
            if (w.paths.length >= 6) pathsText += ' …';
          }
          h += '<div class="shp-win"><div class="shp-win-head"><span class="shp-win-title">和牌组合 #' + (wi + 1) + (w.paths.length && w.paths[0].u != null ? '' : '') + '</span>' + patChipsHtml(w) + '</div>';
          if (pathsText) h += '<div class="shp-path">' + pathsText + '</div>';
          var wa = null;
          if (isJ) {
            wa = wildAssignments(w.winHand, pl.melds, 36);
            totalWildCombos += wa.combos.length;
            if (wa.truncated) truncatedWild = true;
            var wildCount = 0; w.winHand.forEach(function (k) { if (k === 9) wildCount++; });
            if (wildCount > 0 && wa.combos.length) {
              var uniq = {}, order = [];
              wa.combos.forEach(function (cb) {
                var accCount = {}; cb.acc.forEach(function (k) { accCount[k] = (accCount[k] || 0) + 1; });
                var ks = Object.keys(accCount).map(Number).sort(function (a, b) { return a - b; });
                var key = ks.map(function (k) { return k + 'x' + accCount[k]; }).join(',');
                if (!uniq[key]) { uniq[key] = 1; order.push({ ks: ks, c: accCount }); }
              });
              var sumTxt = order.slice(0, 8).map(function (it) {
                return it.ks.map(function (k) { return MJEngine.KIND_NAMES[k] + '×' + it.c[k]; }).join(' + ');
              }).join('；');
              if (order.length > 8) sumTxt += ' …';
              h += '<div class="shp-path" style="color:#f3d9a2;font-size:11px">幺鸡可当：<b style="color:var(--gold-strong);font-weight:600">' + sumTxt + '</b>' +
                (wa.truncated ? '（≥ ' + order.length + ' 种，已截断）' : '（' + order.length + ' 种）') + ' → 都能和牌</div>';
            } else if (wildCount === 0) {
              var meldHasWild = pl.melds.some(function (md) { return (md.tiles || []).indexOf(9) >= 0; });
              h += '<div class="shp-path" style="color:#f3d9a2;font-size:11px">' + (meldHasWild ? '幺鸡已在副露里（暗手没有幺鸡）：按普通和牌形显示' : '本手没有幺鸡（无鸡 ×2）：按普通和牌形显示') + '</div>';
            }
          }
          if (!isJ) {
            h += mjTilesHtml(winEntries(w.winHand, pl.melds, false));
          } else {
            if (!wa.combos.length) {
              h += mjTilesHtml(winEntries(w.winHand, [], true));
            } else {
              h += '<div class="shp-combos">';
              wa.combos.forEach(function (cb, ci) {
                var natList = w.winHand.filter(function (k) { return k !== 9; });
                var entries = natList.map(function (k) { return { k: k }; });
                // 幺鸡替代的牌（金边 + 鸡标 + 「当X」）
                var accCount = {};
                cb.acc.forEach(function (k) { accCount[k] = (accCount[k] || 0) + 1; });
                cb.assigned.forEach(function (k, idx) {
                  // 有多少张该牌属于「幺鸡当的」——按 acc 多重集标记
                });
                var wildLeft = {};
                cb.acc.forEach(function (k) { wildLeft[k] = (wildLeft[k] || 0) + 1; });
                // 先放普通牌；对每个 kind 数量补齐后，把其中 wildLeft[k] 张标为鸡（从后往前）
                var byKind = {};
                cb.assigned.forEach(function (k) { (byKind[k] = byKind[k] || []).push(k); });
                var finalEntries = [];
                Object.keys(byKind).map(Number).sort(function (a, b) { return a - b; }).forEach(function (k) {
                  var arr = byKind[k]; var wc = wildLeft[k] || 0;
                  arr.forEach(function (_, j) {
                    if (j >= arr.length - wc) finalEntries.push({ k: k, wild: true, tag: '鸡', title: '幺鸡当 ' + MJEngine.KIND_NAMES[k] });
                    else finalEntries.push({ k: k });
                  });
                });
    // 副露（v3.0 夹江幺鸡：幺鸡可软碰/软杠，金边 + 鸡标）
    var meldE = [];
    pl.melds.forEach(function (md) { (md.tiles || []).forEach(function (k) { var w = isJ && k === 9; meldE.push({ k: k, wild: w, tag: w ? '鸡' : '' }); }); });
                var whenTxt = [];
                Object.keys(accCount).map(Number).sort(function (a, b) { return a - b; }).forEach(function (k) {
                  whenTxt.push(MJEngine.KIND_NAMES[k] + '×' + accCount[k]);
                });
                h += '<div class="shp-combo"><span class="c-label"><b>' + cb.shape + '</b>形' + (whenTxt.length ? ' · 幺鸡当 ' + whenTxt.join('、') : ' · 本手无幺鸡') + '</span>' +
                  '<div class="shp-tiles">' + finalEntries.map(mjTileHtml).join('') + (meldE.length ? '<span style="width:8px"></span>' + meldE.map(mjTileHtml).join('') : '') + '</div></div>';
              });
              h += '</div>';
              if (wa.truncated) h += '<span class="shp-note">这组和牌的幺鸡替代方案很多，以上为前 36 种（其余同形方案略）。</span>';
            }
          }
          h += '</div>';
        });
        if (isJ) h += '<span class="shp-note">共列出 ' + totalWildCombos + ' 种幺鸡替代和牌组合' + (truncatedWild ? '（部分截断）' : '') + '；如组数很多，手机上下滑动 / 电脑滚轮查看。</span>';
        if (res.truncated) h += '<span class="shp-note">和牌形超过 80 组，仅列前 80 组；其余同类牌型省略。</span>';
      }
    }
    els.shapeBody.innerHTML = h;
    paintMjCanvases(els.shapeBody);
    els.shapeModal.hidden = false;
    scheduleShapeFit();
    Sound.ui();
  }

  /* ----------------------------- 碰 / 杠 / 胡（点炮） / 吃 / 过 的 AI 建议 ----------------------------- */
  function claimActLabel(a) {
    a = a || {};
    if (a.claim === 'win') return a.tiRob ? '抢胡' : '胡';
    if (a.claim === 'gang') return '杠';
    if (a.claim === 'peng') return '碰';
    if (a.claim === 'chi') return '吃 ' + (a.tiles || []).map(function (k) { return MJEngine.KIND_NAMES[k]; }).join('');
    return '过';
  }
  function claimSame(a, b) {
    if (!a || !b || a.claim !== b.claim) return false;
    if (a.claim === 'chi') {
      var x = (a.tiles || []).slice().sort(function (p, r) { return p - r; });
      var y = (b.tiles || []).slice().sort(function (p, r) { return p - r; });
      if (x.length !== y.length) return false;
      for (var i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
    }
    return true;
  }
  function claimMetricText(m) {
    if (!m) return '—';
    if (m.missing > 0) return '还缺 <b>' + m.missing + '</b> 张缺门牌（先清缺）';
    if (m.shanten == null) return '—';
    var t = shantenLabel(m.shanten) + ' · 进张 <b>' + (m.ukeireCount || 0) + '</b> 张';
    if (m.fanPotential) t += ' · 番潜 ' + m.fanPotential;
    return t;
  }
  function openClaimAdvice() {
    if (!pendingDecision || pendingDecision.ev.kind !== 'claim') { toast('当前没有可响应的出牌'); return; }
    var ev = pendingDecision.ev, st = game.state, q = ev.player, from = ev.from, tile = ev.tile;
    var variant = currentVariant, isSz = isSichuan(variant), opt = ev.options || {};
    var pl = st.players[q], mc = pl.melds.length, rec = ev.recommendAction || { type: 'claim', claim: 'pass' };
    var handTileCount = 0; pl.hand.forEach(function (k) { if (k === tile) handTileCount++; });
    // r21：提牌抢胡窗口 + 软/硬副露标签（优先用引擎 options.gangFly / pengFly）
    var tiRob = !!(ev.tiRob || opt.tiRob);
    var flyGang = opt.gangFly != null ? !!opt.gangFly : (isSz && variant === 'jiajiang' && handTileCount < 3);
    var flyPeng = opt.pengFly != null ? !!opt.pengFly : (isSz && variant === 'jiajiang' && handTileCount < 2);
    var gangL = flyGang ? '软杠' : '硬杠';
    var pengL = flyPeng ? '软碰' : '硬碰';
    var before = null, ctx = null;
    try {
      if (isSz) before = MJSichuan.analyzeState(st, q);
      else { ctx = game._claimContext(q); before = ctx.cur; }
    } catch (e) { console.warn('claim advice before', e); }
    // 胡牌信息
    var huSc = null;
    if (opt.canWin) {
      try {
        huSc = isSz ? MJSichuan.scoreWin(variant, pl.hand.concat(tile), pl.melds, { selfDraw: false, dingque: pl.dingque })
          : MJEngine.scoreWin(pl.hand.concat(tile), pl.melds, { selfDraw: false });
      } catch (e) { console.warn('claim advice win', e); }
    }
    // 推倒胡：直接取引擎的碰/杠/吃方案（含向听/进张/建议打哪张）
    var plans = [];
    if (!isSz) {
      try {
        if (opt.canPeng || opt.canGang) plans = plans.concat(game._meldPlans(q, tile) || []);
        if (opt.chi && opt.chi.length) plans = plans.concat(game._chiPlans(q, tile) || []);
      } catch (e) { console.warn('claim advice plans', e); }
    }
    function planOf(claim, tiles) {
      for (var i = 0; i < plans.length; i++) {
        var p = plans[i];
        if (p.claim !== claim) continue;
        if (claim === 'chi' && tiles) {
          var a = p.tiles.slice().sort(function (x, y) { return x - y; }), b = tiles.slice().sort(function (x, y) { return x - y; });
          if (a.join(',') !== b.join(',')) continue;
        }
        return p;
      }
      return null;
    }
    function removeOne(hh, k, n) { for (var i = 0; i < n; i++) { var j = hh.lastIndexOf(k); if (j >= 0) hh.splice(j, 1); } }
    function rawPost(claim, tiles) {
      if (!ctx) return null;
      var hh = pl.hand.slice();
      try {
        if (claim === 'peng') {
          removeOne(hh, tile, 2);
          var r = MJEngine.recommendDiscard(hh, mc + 1, ctx.remaining);
          return r ? { shanten: r.shanten, ukeireCount: r.ukeireCount, discard: r.discard } : null;
        }
        if (claim === 'gang') {
          removeOne(hh, tile, 3);
          var a = MJEngine.analyzeHand(countsOf(hh), mc + 1, ctx.remaining);
          return a ? { shanten: a.shanten, ukeireCount: a.ukeireCount, discard: null } : null;
        }
        if (claim === 'chi') {
          tiles.forEach(function (k) { if (k !== tile) removeOne(hh, k, 1); });
          var r2 = MJEngine.recommendDiscard(hh, mc + 1, ctx.remaining);
          return r2 ? { shanten: r2.shanten, ukeireCount: r2.ukeireCount, discard: r2.discard } : null;
        }
      } catch (e) { console.warn('claim advice raw', e); }
      return null;
    }
    function planMetric(claim, tiles) {
      if (isSz) {
        if (claim !== 'peng') return null;
        try {
          var cs = clone(st), qs = cs.players[q], dp = cs.players[from];
          var di = dp.discards.lastIndexOf(tile); if (di >= 0) dp.discards.splice(di, 1);
          // v3.0 夹江幺鸡：碰可以用幺鸡补足（软碰）；按真实手牌决定拿真牌还是幺鸡
          var realCnt = 0; qs.hand.forEach(function (k) { if (k === tile) realCnt++; });
          var takeReal = Math.min(2, realCnt);
          var takeWild = (variant === 'jiajiang' && tile !== 9) ? (2 - takeReal) : 0;
          if (takeWild > 0 && qs.hand.filter(function (k) { return k === 9; }).length < takeWild) return null;
          removeOne(qs.hand, tile, takeReal);
          if (takeWild > 0) removeOne(qs.hand, 9, takeWild);
          var mt = [tile];
          for (var rr = 0; rr < takeReal; rr++) mt.push(tile);
          for (var ww = 0; ww < takeWild; ww++) mt.push(9);
          qs.melds.push({ type: 'peng', tiles: mt, from: from });
          cs.turn = q;
          var r = MJSichuan.recommendState(cs, q);
          if (!r || r.discard == null) return null;
          var j = qs.hand.lastIndexOf(r.discard); if (j >= 0) qs.hand.splice(j, 1);
          qs.discards.push(r.discard);
          var a = MJSichuan.analyzeState(cs, q);
          return { shanten: a.shanten, ukeireCount: a.ukeireCount, fanPotential: a.fanPotential, missing: a.missing, discard: r.discard };
        } catch (e) { console.warn('claim advice sz peng', e); return null; }
      }
      var p = planOf(claim, tiles);
      if (p) return { shanten: p.postShanten, ukeireCount: p.postUkeireCount, discard: p.discard };
      return rawPost(claim, tiles);
    }
    function betterThanBefore(m) {
      if (!m || !before || before.shanten == null || m.shanten == null) return false;
      return m.shanten < before.shanten || (m.shanten === before.shanten && (m.ukeireCount || 0) >= (before.ukeireCount || 0));
    }
    var avail = [];
    if (opt.canWin) avail.push(tiRob ? '抢胡' : '胡');
    if (!tiRob && opt.canGang) avail.push(gangL);
    if (!tiRob && opt.canPeng) avail.push(pengL);
    if (opt.chi && opt.chi.length) avail.push('吃 ×' + opt.chi.length);
    avail.push('过');
    var rows = '';
    function addRow(action, title, detail) {
      var isRec = claimSame(action, rec);
      var act = encodeURIComponent(JSON.stringify(action));
      rows += '<div class="claim-row clickable' + (isRec ? ' rec' : '') + '" role="button" tabindex="0" data-claim-act="' + act + '" title="点这里选择这一项">' +
        '<div class="claim-row-h"><span class="claim-opt">' + title + '</span>' +
        (isRec ? '<span class="claim-best">AI 建议 · 最优</span>' : '') +
        '<span class="claim-pick">点此选择 ›</span></div><div class="claim-row-m">' + detail + '</div></div>';
    }
    if (opt.canWin) {
      var hd = (tiRob ? '抢胡：提牌换出的真牌正好可和，直接和牌（由提牌者付分）' : '直接和牌（点炮）') + (huSc ? ' · ' + patChipsHtml(huSc) : '') +
        '<br><span class="claim-pass-hint">' + (tiRob ? '抢胡窗口不强制能胡必胡：可胡可过；过牌后仍按先弃后胡记录。' : 'AI 策略：能胡必胡，把确定的和牌拿到手；自摸/杠开/海底等操作倍数另算。') + '</span>';
      addRow({ type: 'claim', claim: 'win' }, '胡（' + tileHtml(tile) + (tiRob ? ' 抢胡' : ' 点炮') + '）', hd);
    }
    if (opt.canGang) {
      var gm = planMetric('gang');
      var gd;
      if (isSz) {
        gd = '<b>' + gangL + '</b>' + (flyGang ? '（幺鸡补足）' : '') + '：杠后补一张再打；直杠由点杠者出 2 倍底分；' +
          (variant === 'jiajiang'
            ? '夹江幺鸡：软杠要用幺鸡补足，AI 会先评估——向听 / 进张更优才建议软杠，否则保留幺鸡。'
            : '四川血战 / 血流：直杠向点杠者收杠钱（好友约局关闭刮风下雨时不计杠钱）。') +
          (gm ? ' 估算：' + claimMetricText(gm) : '') + '<br><span class="claim-pass-hint">杠后需补一张牌，向听会随补牌变化；此处不硬算一个固定数字。</span>';
      } else {
        gd = (gm ? '杠后（补牌前结构）：' + claimMetricText(gm) : '杠后需要补一张再打。') +
          '<br>当前：' + claimMetricText(before) + '。' +
          (gm && betterThanBefore(gm) ? '<span class="claim-pass-hint">向听/进张不劣于当前，AI 会考虑杠。</span>' : '<span class="claim-warn">不满足「不劣于当前」门槛或没有可接受方案 → AI 不建议杠。</span>');
      }
      addRow({ type: 'claim', claim: 'gang' }, gangL + '（' + tileHtml(tile) + '）', gd);
    }
    if (opt.canPeng) {
      var pm = planMetric('peng');
      var pd2;
      if (isSz) {
        pd2 = (pm ? '碰后最优：' + claimMetricText(pm) + (pm.discard != null ? ' · 打 ' + tileHtml(pm.discard) : '') : '碰后分析失败 / 不划算') +
          '<br>当前：' + claimMetricText(before) + '。<span class="claim-pass-hint">' +
          (variant === 'jiajiang'
            ? '碰后要打一张；夹江幺鸡：硬杠 > 硬碰 > 软杠 > 软碰；软碰最多 1 癞、软杠最多 2 癞；AI 一次最多用 1 张癞子，需要 2 张癞子的软杠只供你手动选择。'
            : '碰后要打一张；四川血战 / 血流无吃，AI 按向听 / 进张决定是否碰；碰后不能马上打出刚碰的那张牌。') + '</span>';
      } else {
        pd2 = (pm ? '碰后：' + claimMetricText(pm) + (pm.discard != null ? ' · 建议打 ' + tileHtml(pm.discard) : '') : '碰后无方案') +
          '<br>当前：' + claimMetricText(before) + '。' +
          (pm && betterThanBefore(pm) ? '' : '<span class="claim-warn">AI 的「不劣于当前」门槛未过：向听更高，或同向听但进张更少 → 不建议碰。</span>');
      }
      addRow({ type: 'claim', claim: 'peng' }, pengL + '（' + tileHtml(tile) + '）', pd2);
    }
    if (opt.chi && opt.chi.length) {
      opt.chi.forEach(function (tiles) {
        var cm = planMetric('chi', tiles);
        var label = '吃 ' + tiles.map(function (k) { return tileHtml(k); }).join(' ');
        var cd = (cm ? '吃后：' + claimMetricText(cm) + (cm.discard != null ? ' · 建议打 ' + tileHtml(cm.discard) : '') : '吃后无方案') +
          '<br>当前：' + claimMetricText(before) + '。' +
          (cm && betterThanBefore(cm) && (cm.shanten < before.shanten || (cm.ukeireCount || 0) > (before.ukeireCount || 0)) ? '<span class="claim-pass-hint">吃只在不劣于当前时考虑（同向听时要求进张严格更多；吃最伤门清）。</span>' : '<span class="claim-warn">吃后没有更好（同向听需进张严格更多）→ AI 不建议吃。</span>');
        addRow({ type: 'claim', claim: 'chi', tiles: tiles }, label, cd);
      });
    }
    if (tiRob) {
      addRow({ type: 'claim', claim: 'pass' }, '过（不抢胡）',
        '放弃抢胡：提牌维持已执行，轮到你正常摸牌打牌。' +
        '<br><span class="claim-pass-hint">不抢胡不会强制能胡必胡；过牌后按先弃后胡记录（后续不能胡同张或更小番，加番可胡）。</span>');
    } else {
      addRow({ type: 'claim', claim: 'pass' }, '过（不操作）',
        '保持当前：' + claimMetricText(before) + (before && before.waits && before.waits.length ? ' · 听 ' + before.waits.map(function (k) { return tileHtml(k); }).join(' ') : '') +
        '<br><span class="claim-pass-hint">不副露：保留门清 / 摸牌机会与牌型变化；对手继续，轮到你再摸打。</span>');
    }
    // AI 建议理由
    var recLabel = (tiRob && rec.claim === 'win') ? '抢胡' : claimActLabel(rec), reason = '';
    if (rec.claim === 'win') {
      reason = tiRob
        ? ('抢胡窗口：' + windName(from) + ' 提牌换出的 ' + tileHtml(tile) + ' 正好可抢胡，' + (huSc ? '（<b>' + scoreSummaryText(huSc) + '</b>）' : '') + 'AI 建议直接和牌；也可以点「过」放弃抢胡。')
        : ('能胡必胡：' + windName(from) + ' 打出的 ' + tileHtml(tile) + ' 正好点炮，直接和牌' + (huSc ? '（<b>' + scoreSummaryText(huSc) + '</b>）' : '') + '。把确定的和牌拿到手，比碰/杠后再搏更稳。');
    } else if (isSz) {
      if (variant === 'jiajiang') {
        reason = '四川 / 夹江幺鸡 AI 的响应优先级：<b>能胡必胡 → 硬杠 > 硬碰 > 软杠 > 软碰</b>；软副露须过局势评估，且 <b>AI 一次最多用 1 张癞子</b>（需要 2 张癞子的软杠不会由 AI 执行/推荐）。按这个规则，当前建议 <b>' + recLabel + '</b>。';
      } else {
        reason = '四川' + (variant === 'xuezhan' ? '血战' : '血流') + ' AI 的响应优先级：<b>能胡必胡 → 杠 > 碰 > 过</b>；AI 按向听 / 进张与番数潜力评估是否碰杠。按这个规则，当前建议 <b>' + recLabel + '</b>。';
      }
      if (rec.claim === 'peng' && pm) reason += ' 对比：碰后 ' + claimMetricText(pm) + '；当前 ' + claimMetricText(before) + '。';
      if (rec.claim === 'pass' && !tiRob) reason += ' 当前没有可用的 杠 / 碰，或副露后不如保持现状。';
    } else {
      if (rec.claim === 'pass') {
        reason = 'AI 评估后建议 <b>过</b>：碰 / 杠 / 吃 要么没有可选方案，要么副露后向听或进张不如现在（当前 ' + claimMetricText(before) + '）。不副露保留门清、牌型变化与下一次摸牌。';
      } else {
        var rm = planMetric(rec.claim, rec.tiles);
        reason = 'AI 评估：<b>' + recLabel + '</b> 后 ' + (rm ? claimMetricText(rm) + (rm.discard != null ? '、打 ' + tileHtml(rm.discard) : '') : '向听 / 进张不劣于当前') +
          '，对比当前 ' + claimMetricText(before) + '。按「先胡 → 向听低 → 进张多 → 杠>碰>吃 → 牌码小」的偏好，这是这一步的最优解（夹江幺鸡的软碰 / 软杠已先过「值不值得动用幺鸡」评估）。' +
          (rec.claim === 'chi' ? ' 吃最伤门清，只有真的更优才会建议吃。' : '');
      }
    }
    var h = '';
    h += '<div class="shp-sec"><div class="shp-h">① 局面 <span class="shp-sub">' + windName(from) + (tiRob ? ' 提牌 ' : ' 打出 ') + tileHtml(tile) + (tiRob ? '（可抢胡）' : '') + ' · 你是 ' + windName(q) + ' · 手牌 ' + pl.hand.length + ' 张' + (mc ? ' + ' + mc + ' 副露' : '') + '</span></div>' +
      '<div class="shp-p">可选：' + avail.join(' / ') + ' · 当前 <b>' + claimMetricText(before) + '</b></div></div>';
    h += '<div class="shp-sec claim-ai-box"><div class="claim-ai-k">AI 建议 · 最优解</div><div class="claim-ai-v">' + recLabel + '</div><div class="claim-ai-r">' + reason + '</div>' +
      '<span class="claim-ai-note">' + (tiRob
        ? '抢胡窗口：只可 胡 / 过，不强制能胡必胡；过牌后按先弃后胡记录。点任意一行直接选择。'
        : (variant === 'jiajiang'
          ? 'AI 按难度综合向听 / 进张 / 番数潜力与放铳风险（只用副露、牌河、定缺等公开信息，不读对手暗手）。<b>AI 一次副露最多用 1 张癞子</b>：需要 2 张癞子的软杠不会由 AI 执行/推荐；人类仍可按规则手动选择。仅供参考。'
          : 'AI 按难度综合向听 / 进张 / 番数潜力与放铳风险（只用副露、牌河、定缺等公开信息，不读对手暗手）。仅供参考。')) + '</span></div>';
    h += '<div class="shp-sec"><div class="shp-h">② 各选项对比 <span class="shp-sub">亮金 = AI 推荐；点任意一行直接选择 / 执行</span></div><div class="claim-rows">' + rows + '</div></div>';
    els.shapeKicker.textContent = tiRob ? '提牌 · 可抢胡 · 胡 / 过对比' : '碰 / 杠 / 胡 / 过 · AI 建议对比';
    els.shapeTitle.innerHTML = '这一步怎么走？ · ' + windName(q) + ' · ' + windName(from) + (tiRob ? ' 提牌 ' : ' 打出 ') + tileHtml(tile);
    els.shapeBody.innerHTML = h;
    els.shapeModal.hidden = false;
    scheduleShapeFit();
    Sound.ui();
  }

  /* ----------------------------- 解说 ----------------------------- */
  function addFeed(cls, html) {
    var div = document.createElement('div');
    div.className = 'fi ' + cls;
    if (feedEv !== null && feedEv !== undefined) {
      div.setAttribute('data-ev', String(feedEv));
      div.title = '点击回溯到这一步';
      div.tabIndex = 0;
    }
    var ft = document.createElement('span');
    ft.className = 'ft';
    ft.innerHTML = html;
    div.appendChild(ft);
    els.feed.appendChild(div);
    // r21：点击解说可回溯，保留更长历史（原 90）；300 行足以覆盖绝大多数整局，开销仍很小。
    while (els.feed.children.length > 300) els.feed.removeChild(els.feed.firstChild);
    els.feed.scrollTop = els.feed.scrollHeight;
    feedCount++;
    els.eventCount.textContent = String(feedCount);
    lastLogHtml = html;
    if (streaming) els.streamComment.innerHTML = html;
    requestAnimationFrame(function () { els.feed.scrollTop = els.feed.scrollHeight; });
  }

  function addRoundSeparator(deal, matchInfo) {
    var extra = '';
    if (matchInfo && matchInfo.total) extra = ' · 本场 ' + matchInfo.no + '/' + matchInfo.total + ' 局';
    addFeed('info', '—  ' + WIND[deal.roundWind] + deal.handNo + ' 局 · ' + windName(deal.dealer) + '坐庄' + extra + '  —');
  }

  function logEvent(ev, st) {
    var html = '';
    var isJ = stateIsJiajiang(st);
    switch (ev.type) {
      case 'dingque':
        html = whoHtml(ev.player) + ' 定缺 <b>' + (SUITS[ev.suit] || '?') + '</b>';
        addFeed('claim', html);
        break;
      case 'draw':
        html = whoHtml(ev.player) + (ev.replacement ? ' 杠后补牌 · 摸入 ' : ' 摸入 ') + tileHtml(ev.tile);
        if (ev.swapWild || ev.ti) html += ' · <b>提牌</b>：真牌补进软副露，幺鸡回到手牌';
        addFeed('draw', html);
        break;
      case 'discard':
        html = whoHtml(ev.player) + ' 打出 ' + tileHtml(ev.tile);
        if (ev.robbedGang) html += ' · <b>补杠被抢</b>（抢杠胡）';
        addFeed('discard', html);
        break;
      case 'gang':
        html = whoHtml(ev.player) + ' ' + eventMeldName(ev, isJ) + ' ' + tileHtml(ev.tile);
        if (ev.gangPay && ev.gangPay.length) {
          html += ' · 杠分 ' + ev.gangPay.map(function (x) { return windName(x.from) + ' −' + x.points; }).join('、');
        }
        if (ev.ti) html += ' · 提牌 ×' + ev.ti.count;
        addFeed('claim', html);
        break;
      case 'claim':
        var claimSoft = isJ && (ev.fly === true || (ev.tiles || []).indexOf(9) >= 0);
        html = whoHtml(ev.player) + ' ' + eventMeldName(ev, isJ) + ' ' + tileHtml(ev.tile);
        if (claimSoft) html += '（幺鸡补足）';
        if (ev.ti) html += ' · 提牌 ×' + ev.ti.count;
        if (ev.gangBonus && ev.gangBonus.points) {
          html += ' · 刮风 +' + ev.gangBonus.points + '（放杠：' + windName(ev.gangBonus.from) + '）';
        }
        addFeed('claim', html);
        break;
      case 'win':
        if (st && st.variant) {
          var pats = (ev.patterns || []).map(function (x) { return x.name; }).join(' + ');
        var paidW = ev.paidPoints != null ? ev.paidPoints : ev.points;
        html = whoHtml(ev.player) + ' ' + (ev.operation || (ev.selfDraw ? '自摸' : '胡牌')) + ' ' + tileHtml(ev.tile) +
          ' · ' + pats + ' · ' + scoreSummaryText(ev) + (paidW != null ? ' · ' + paidW + ' 分/家' : '');
        if (!ev.selfDraw && ev.from != null) html += winFromText(ev);
        if (ev.xiqian) html += ' · ' + ev.xiqian.chickens + ' 鸡喜钱 +' + ev.xiqian.perPlayer + '/家';
        if (ev.scoreCap) html += ' · 自由桌封顶 ' + ev.scoreCap.to + ' 分/家';
          if (ev.winnerLeft) html += ' · 和牌离场';
          else if (ev.winCount > 1) html += ' · 第 ' + ev.winCount + ' 次和牌';
          addFeed('win', html);
        } else {
          html = whoHtml(ev.player) + ' ' + (ev.selfDraw ? '自摸 ' : '胡牌 ') + tileHtml(ev.tile) +
            ' · ' + scoreSummaryText(ev) + (ev.selfDraw ? '' : ' · ' + whoHtml(ev.from) + '点炮');
          addFeed('win', html);
        }
        break;
      case 'huan':
        var hDir = ev.direction || (st && st.huanSanZhang && st.huanSanZhang.direction);
        var hOff = ev.offset != null ? ev.offset : ((st && st.huanSanZhang && st.huanSanZhang.offset) || 0);
        var hTwo = !!(ev.twoPlayers || (st && st.twoPlayers) || (st && st.huanSanZhang && st.huanSanZhang.twoPlayers));
        var hGiven = ev.given || (st && st.huanSanZhang && st.huanSanZhang.given) || [];
        var hParts = [];
        for (var hp = 0; hp < 4; hp++) {
          var hg = hGiven[hp];
          if (!hg || !hg.length) continue;
          var hTo = huanTargetSeat(hp, hOff, hTwo);
          hParts.push(whoHtml(hp) + ' 换出 ' + hg.map(function (k) { return tileHtml(k); }).join('') + ' → ' + windName(hTo));
        }
        addFeed('claim', '<b>换三张</b> · ' + huanDirectionText(hDir, hTwo) + (hParts.length ? ' · ' + hParts.join('；') : ''));
        break;
      case 'settle':
        var ws = (ev.winners || []).map(function (w) { return windName(w); }).join('、');
        var hasRefund = (ev.items || []).some(function (it) { return it.kind === 'gangRefund'; });
        addFeed('win', '本局结算 · ' + (ws ? '和牌：' + ws : '荒庄') + ' · 查花猪 / 查大叫' + (hasRefund ? ' / 退杠' : '') + '已结算');
        break;
      case 'drawGame':
        addFeed('info', '牌墙摸尽 · 流局荒庄');
        break;
      default:
        break;
    }
  }

  function announceTenpai(ev, analyses, st, variant) {
    if (!analyses) return;
    if (st && (st.phase === 'huan' || st.phase === 'dingque')) return;
    if (ev.type === 'win' || ev.type === 'settle' || ev.type === 'drawGame' || ev.type === 'deal' || ev.type === 'dingque') return;
    for (var p = 0; p < 4; p++) {
      if (isInactiveSeat(st, p)) continue;
      if (tenpaiAnnounced[p]) continue;
      var hidden = !godView && !replay.active && p !== 0 && !(isSichuan(variant) && hasSichuanWon(st.players[p]));
      if (hidden) continue;
      var info = analyses[p];
      if (!info || !info.ana) continue;
      if (isSichuan(variant) && info.missing > 0) continue;
      var need = 13 - 3 * st.players[p].melds.length;
      if (st.players[p].hand.length === need && info.ana.shanten === 0) {
        tenpaiAnnounced[p] = true;
        Sound.tenpai();
        var waits = (info.ana.waits || []).map(function (k) { return tileHtml(k); }).join(' ');
        addFeed('tenpai', whoHtml(p) + ' 听牌 · 听 ' + (waits || '—') + ' · ' + (info.ana.ukeireCount || 0) + ' 张');
      }
    }
  }

  function onEvent(ev, st) {
    if (inspect.active) clearInspector();
    lastEvent = ev;
    if (curRecord && !replay.active) curRecord.events.push({ ev: clone(ev), state: clone(st) });
    if (ev.type === 'win') recordRoundWin(ev, st);
    recordRoundFlows(ev, st);
    if (ev.type === 'draw') {
      Sound.draw();
      if (ev.swapWild || ev.ti) toast('提牌：' + (MJEngine.KIND_NAMES[ev.tile] || '牌') + ' 补进软副露，幺鸡回到手牌');
    }
    else if (ev.type === 'discard') Sound.discard();
      else if (ev.type === 'claim') {
      if (ev.claim === 'gang') Sound.gang();
      else if (ev.claim === 'chi') Sound.chi();
        else Sound.peng();
      }
      else if (ev.type === 'gang') Sound.gang();
    else if (ev.type === 'dingque') Sound.dingque();
    else if (ev.type === 'win') Sound.win((ev.fan || 0) >= 5);
    else if (ev.type === 'settle') { Sound.settle(); if (!(ev.winners || []).length) Sound.lose(); }
    else if (ev.type === 'drawGame') Sound.lose();

    var feedIdx = (curRecord && !replay.active) ? curRecord.events.length : null;
    feedEv = feedIdx;
    try {
      logEvent(ev, st);
      if (ev.fourWild) {
        var fwEv = ev.fourWild;
        addFeed('win', whoHtml(fwEv.player) + ' <b>四癞子钱</b> · 其他三家各付 ' + fwEv.points + ' 分（32 倍底注）');
        toast(whoHtml(fwEv.player) + ' 四癞子钱 +' + fwEv.points + ' 分/家');
      }
      var analyses = updateAnalysis(st);
      announceTenpai(ev, analyses, st, stateVariant(st));
    } finally {
      feedEv = null;
    }

    if (ev.type === 'win' && st.variant) {
      var pats = (ev.patterns || []).map(function (x) { return x.name; }).join(' + ');
      toast(whoHtml(ev.player) + ' ' + (ev.operation || (ev.selfDraw ? '自摸' : '胡牌')) + ' ' + tileHtml(ev.tile) + ' · ' + pats + ' · ' + scoreSummaryText(ev) + ' · ' + (ev.paidPoints != null ? ev.paidPoints : (ev.points || 0)) + ' 分/家' + (ev.xiqian ? ' · ' + ev.xiqian.chickens + '鸡喜钱 +' + ev.xiqian.perPlayer + '/家' : ''), 2800);
    }
  }

  /* ----------------------------- 结果卡 ----------------------------- */
  function setResultAutoText() {
    if (!els.resultLayer || els.resultLayer.hidden) return;
    if (awaitingNextIsMatchOver) { els.resNext.textContent = matchOverText(); return; }
    if (awaitingNext !== null) els.resNext.textContent = autoNext ? '下一局即将开始…' : '自动连播已关闭';
    else els.resNext.textContent = autoNext ? '下一局即将自动开始…' : '自动连播已关闭';
  }

  function fillDeltas(ev, st) {
    var deltas = ev.deltas || [0, 0, 0, 0];
    var stt = st || (game && game.state) || null;
    var activeN = activeSeatCount(stt);
    if (els.resDeltas) els.resDeltas.classList.toggle('two', activeN === 2);
    var html = '';
    for (var p = 0; p < 4; p++) {
      if (isInactiveSeat(stt, p)) continue;
      var d = deltas[p] || 0;
      html += '<div class="rd ' + (d > 0 ? 'pos' : d < 0 ? 'neg' : '') + '">' +
        '<span>' + windName(p) + '</span><b>' + signed(d) + '</b></div>';
    }
    els.resDeltas.innerHTML = html;
  }

  function showResult(ev, st) {
    st = st || (game && game.state) || {};
    els.resNextBtn.style.display = '';
    if (els.toast) els.toast.classList.remove('show');
    showResultBefore();
    var roundTag = WIND[st.roundWind] + st.handNo + '局';
    if (ev.type === 'win') {
      els.resKicker.textContent = '本局结束 · ' + roundTag + (stateIsTwoPlayers(st) ? ' · 2人' : '') + matchProgressText() + winSourceSuffix(ev);
      els.resTitle.innerHTML = '<span class="win-who">' + windName(ev.player) + '</span> ' + (ev.operation || (ev.selfDraw ? '自摸' : '胡牌'));
      // v2.9：用「和牌牌型贴图 + 各番型 / 合计番」的结算明细替换旧的纯文字行
      els.resTile.style.display = 'none';
      els.resTile.textContent = '';
      els.resPatterns.style.display = 'none';
      els.resPatterns.innerHTML = '';
      els.resFan.parentNode.style.display = 'none';
      if (els.resWins) {
        var winList = roundWins.length ? roundWins.slice() : [winFromEvent(ev, st)];
        els.resWins.innerHTML = resultWinRecapHtml(winList, st, stateVariant(st));
        paintMjCanvases(els.resWins);
      }
      fillDeltas(ev, st);
    } else {
      els.resKicker.textContent = '本局结束 · ' + roundTag + (stateIsTwoPlayers(st) ? ' · 2人' : '') + matchProgressText();
      els.resTitle.innerHTML = '流局 <span class="win-who">荒庄</span>';
      els.resTile.style.display = 'none';
      els.resTile.textContent = '';
      els.resPatterns.innerHTML = '<span>牌墙摸尽</span><span>无人和牌</span>';
      els.resFan.parentNode.style.display = 'none';
      els.resDeltas.innerHTML = '';
      if (els.resWins) els.resWins.innerHTML = '';
    }
    els.resNext.textContent = autoNext ? '下一局即将自动开始…' : '自动连播已关闭';
    appendReviewToResult();
    els.resultLayer.hidden = false;
  }

  function showSettle(ev, st) {
    st = st || (game && game.state) || {};
    els.resNextBtn.style.display = '';
    if (els.toast) els.toast.classList.remove('show');
    var meta = variantMeta(stateVariant(st));
    showResultBefore();
    var roundTag = WIND[st.roundWind] + st.handNo + '局';
    var twoP = stateIsTwoPlayers(st);
    els.resKicker.textContent = '本局结束 · ' + roundTag + ' · ' + meta.label + (twoP ? ' · 2人' : '') + matchProgressText();
    els.resTitle.innerHTML = '<span class="win-who">' + meta.settleTitle + '</span>' + ((ev.winners || []).length ? '' : ' · 荒庄');
    els.resTile.style.display = 'none';
    els.resTile.textContent = '';
    els.resPatterns.style.display = 'none';
    els.resPatterns.innerHTML = '';
    els.resFan.parentNode.style.display = 'none';
    // v2.9：列出本局每一位和牌玩家的和牌牌面贴图 + 每个番型 + 合计番（血流多次和牌逐次列出）
    if (els.resWins) {
      var recaps = roundWins.slice();
      if (recaps.length) {
        els.resWins.innerHTML = resultWinRecapHtml(recaps, st, stateVariant(st));
        var wonSeats = {};
        recaps.forEach(function (w) { wonSeats[w.player] = 1; });
        var losers = [];
        for (var lp = 0; lp < 4; lp++) {
          if (wonSeats[lp] || isInactiveSeat(st, lp)) continue;
          losers.push(windName(lp));
        }
        if (losers.length) els.resWins.innerHTML += '<div class="win-recap-losers">未和牌：' + losers.join('、') + '</div>';
      } else {
        els.resWins.innerHTML = '<div class="win-recap-empty">本局无人和牌</div>';
      }
      paintMjCanvases(els.resWins);
    }
    // v7.1：四家终局手牌 + 状态（未和牌家不再只有一行名字）
    if (els.resHands) {
      els.resHands.innerHTML = resultHandsHtml(st, stateVariant(st), ev);
      paintMjCanvases(els.resHands);
    }
    // 结算卡展示「整局总分变化」（含此前各次和牌/刮风），而不仅是 settle 事件本身的收付
    var totalDeltas = [0, 0, 0, 0];
    for (var di = 0; di < 4; di++) {
      var curScore = (st.players[di] && st.players[di].score) || 0;
      totalDeltas[di] = curScore - ((roundStartScores && roundStartScores[di]) || 0);
    }
    fillDeltas({ deltas: totalDeltas }, st);
    var detail = '';
    (ev.items || []).forEach(function (it) {
      var labMap = { huazhu: '查花猪', dajiao: '查大叫', gangRefund: '流局退杠', xianggong_big: '大相公赔满', xianggong_small: '小相公赔叫' };
      var lab = labMap[it.kind] || it.kind;
      detail += '<div class="res-line"><span>' + lab + ' · ' + windName(it.from) + ' → ' + windName(it.to) + '</span><b>' + windName(it.to) + ' +' + it.points + '</b></div>';
    });
    if (!detail) detail += '<div class="res-line"><span>查花猪 / 查大叫 / 退杠</span><b>无赔付</b></div>';
    var tp = [];
    (ev.tenpai || []).forEach(function (t, i) { if (t && !isInactiveSeat(st, i)) tp.push(windName(i)); });
    detail += '<div class="res-line"><span>听牌</span><b>' + (tp.length ? tp.join('、') : '无') + '</b></div>';
    els.resDetail.innerHTML = detail;
    // v7.1：分数构成（每家按来源汇总，与上面的整局总分变化逐项对账）
    if (els.resLedger) els.resLedger.innerHTML = resultLedgerHtml(totalDeltas, st);
    els.resNext.textContent = autoNext ? '下一局即将自动开始…' : '自动连播已关闭';
    appendReviewToResult();
    els.resultLayer.hidden = false;
  }

  function hideResult() { els.resultLayer.hidden = true; }

  /* ----------------------------- 实时接入（外部真实牌局事件流） ----------------------------- */
  function liveBarUpdate(text) {
    if (!els.livebar) return;
    if (text) els.liveStatus.textContent = text;
    els.liveCount.textContent = live.count + ' 条事件';
  }

  function liveCleanup() {
    live.active = false;
    live.count = 0;
    live.state = null;
    if (live.ws) { try { live.ws.close(); } catch (e) {} live.ws = null; }
    document.body.classList.remove('livefeed');
    if (els.livebar) els.livebar.hidden = true;
  }

  function liveEnqueue(fn) {
    live.queue = live.queue.then(function () {
      return fn().catch(function (e) {
        console.error(e);
        if (els.liveStatus) els.liveStatus.textContent = '接入出错：' + e.message;
      });
    }, function () {});
    return live.queue;
  }

  async function liveApplyRound(msg) {
    if (!msg || !msg.deal || !msg.state) { toast('实时接入：round 消息需要 deal 与 state'); return; }
    if (replay.active) hardExitReplay();
    gen++;
    var myGen = gen;
    cancelPendingDecision();
    if (awaitingNext) { var f = awaitingNext; awaitingNext = null; f(); }
    scene.ticker.clear();
    hideResult();
    hideDecisionUI();
    setPaused(false);
    live.active = true;
    live.variant = (msg.variant && VARIANTS[msg.variant]) ? msg.variant : ((msg.state && msg.state.variant) || 'tuidaohu');
    if (!VARIANTS[live.variant]) live.variant = 'tuidaohu';
    live.count = 0;
    live.state = msg.state;
    document.body.classList.add('livefeed');
    document.body.classList.remove('replaying', 'awaiting');
    els.livebar.hidden = false;
    els.liveStatus.textContent = '牌局进行中';
    els.liveCount.textContent = '0 条事件';
    lastDeal = msg.deal;
    lastEvent = null;
    roundWins = [];
    roundFlows = [];
    if (inspect.active) clearInspector();
    closeShapeModal();
    if (els.diceCallout) els.diceCallout.hidden = true;
    pendingDicePlan = normalizeDicePlan(msg.dice, msg.deal.dealer || 0, live.variant);
    roundStartScores = (msg.deal.scores && msg.deal.scores.length === 4)
      ? msg.deal.scores.slice()
      : msg.state.players.map(function (p) { return p.score || 0; });
    if (msg.deal && msg.deal.fourWild) recordRoundFlows(msg.deal, msg.state);
    scene.instant = true;
    await scene.startRound(msg.deal, msg.state, { dice: pendingDicePlan });
    scene.instant = false;
    if (!live.active || myGen !== gen) return;
    if (scene) scene.enableTileInspect(handleTileInspect);
    els.feed.innerHTML = '';
    feedCount = 0;
    lastLogHtml = '';
    els.eventCount.textContent = '0';
    addRoundSeparator(msg.deal);
    addFeed('info', '实时接入 · ' + variantMeta(live.variant).label + ' · 来自外部牌局事件流');
    updateAnalysis(msg.state);
    liveBarUpdate('牌局进行中');
  }

  async function liveApplyEvent(msg) {
    if (!live.active) return;
    if (!msg.ev || !msg.state) { toast('实时接入：event 消息需要 ev 与 state'); return; }
    if (inspect.active) clearInspector();
    closeShapeModal();
    var myGen = gen;
    var ev = msg.ev, st = msg.state;
    await scene.handle(ev, st);
    if (!live.active || myGen !== gen) return;
    live.count++;
    live.state = st;
    lastEvent = ev;
    if (ev.type === 'win') recordRoundWin(ev, st);
    recordRoundFlows(ev, st);
    if (ev.type === 'win' && st.variant) scene.setActiveSeat(st.turn != null ? st.turn : ev.player, false);
    logEvent(ev, st);
    var analyses = updateAnalysis(st);
    announceTenpai(ev, analyses, st, live.variant);
    var endedNow = false;
    if (ev.type === 'win' && !isSichuan(live.variant)) { showResult(ev, st); endedNow = true; }
    else if (ev.type === 'win' && st.variant) {
      var pats = (ev.patterns || []).map(function (x) { return x.name; }).join(' + ');
    toast(whoHtml(ev.player) + ' ' + (ev.selfDraw ? '自摸' : '胡牌') + ' ' + tileHtml(ev.tile) + ' · ' + pats + ' · ' + scoreSummaryText(ev), 2400);
    } else if (ev.type === 'settle') { showSettle(ev, st); endedNow = true; }
    else if (ev.type === 'drawGame') { showResult(ev, st); endedNow = true; }
    if (endedNow) {
      els.resNext.textContent = '实时接入 · 等待外部牌局下一局数据…';
      els.resNextBtn.style.display = 'none';
    }
    liveBarUpdate(endedNow ? '本局结束 · 等待下一局' : '牌局进行中');
  }

  function liveExit() {
    if (!live.active && !live.ws) return;
    var ws = live.ws;
    liveCleanup();
    if (ws) { try { ws.close(); } catch (e) {} }
    if (!replay.active) beginRound(false);
  }

  function liveConnect(url) {
    try {
      if (live.ws) { try { live.ws.close(); } catch (e) {} live.ws = null; }
      var ws = new WebSocket(url);
      live.ws = ws;
      ws.onopen = function () { if (live.ws === ws) { if (els.liveStatus) els.liveStatus.textContent = '已连接 · 等待牌局'; } };
      ws.onmessage = function (m) {
        var msg; try { msg = JSON.parse(m.data); } catch (e) { return; }
        if (msg && msg.__mjLive) handleLiveMessage(msg);
      };
      ws.onerror = function () { if (live.ws === ws) { if (els.liveStatus) els.liveStatus.textContent = '连接出错'; toast('实时接入连接失败：' + url, 2600); } };
      ws.onclose = function () {
        if (live.ws === ws) {
          live.ws = null;
          if (live.active) { els.liveStatus.textContent = '连接已断开'; liveBarUpdate(); }
        }
      };
    } catch (e) { console.error(e); toast('实时接入失败：' + e.message, 2600); }
  }

  function handleLiveMessage(msg) {
    if (!msg || !msg.__mjLive) return;
    if (msg.kind === 'exit') { liveEnqueue(function () { liveExit(); return Promise.resolve(); }); return; }
    if (msg.kind === 'round') { liveEnqueue(function () { return liveApplyRound(msg); }); return; }
    if (msg.kind === 'event') { liveEnqueue(function () { return liveApplyEvent(msg); }); return; }
  }

  /* ----------------------------- 决策（上手 / 定缺） ----------------------------- */
  function hideDecisionUI() {
    els.decisionBar.hidden = true;
    els.dingqueModal.hidden = true;
    if (els.huanModal) els.huanModal.hidden = true;
    huanPick = null;
    if (els.decAi) els.decAi.hidden = true;
    closeShapeModal();
    document.body.classList.remove('awaiting');
    if (scene) scene.disableHandPick();
    if (inspect.active) clearInspector();
  }

  /* ----------------------------- v6.0：复盘评分 ----------------------------- */
  function reviewTileName(k) {
    return (window.MJEngine && MJEngine.KIND_NAMES && MJEngine.KIND_NAMES[k]) || String(k);
  }
  function reviewActionLabel(a) {
    if (!a) return '过';
    return ({ win: '胡', gang: '杠', peng: '碰', chi: '吃', pass: '过', discard: '打' })[a.claim || a.type] || String(a.claim || a.type || '');
  }
  // 在 finishDecision 真正应用动作之前记录：比较「你选的」与 AI 推荐，并估算进张损失。
  function recordReviewDecision(ev, action) {
    if (!ev || !action || ev.player !== 0) return;
    if (ev.kind !== 'discard' && ev.kind !== 'claim') return;
    var item = { kind: ev.kind, turn: roundReview.total + 1, best: true, loss: 0, text: '' };
    if (ev.kind === 'discard') {
      if (action.type !== 'discard' || action.tile == null) return;
      var recT = null;
      if (ev.options && ev.options.recommend && ev.options.recommend.discard != null) recT = ev.options.recommend.discard;
      else if (ev.recommendAction && ev.recommendAction.tile != null) recT = ev.recommendAction.tile;
      var bestT = recT, bestU = null, chosenU = null, bestRisk = 0, chosenRisk = 0;
      try {
        var st = game && game.state;
        if (st && st.variant && st.variant !== 'tuidaohu' && window.MJSichuan && MJSichuan.evaluateDiscards) {
          var evl = MJSichuan.evaluateDiscards(st, ev.player);
          if (evl && evl.best) {
            bestT = evl.best.tile;
            bestU = evl.best.ukeireCount;
            bestRisk = evl.best.risk || 0;
            var chosen = null;
            (evl.candidates || []).forEach(function (c) { if (c.tile === action.tile) chosen = c; });
            if (chosen) { chosenU = chosen.ukeireCount; chosenRisk = chosen.risk || 0; }
          }
        }
      } catch (e) { /* 只影响复盘统计，不影响出牌 */ }
      var same = recT != null && action.tile === recT;
      item.best = same;
      item.text = '打 ' + reviewTileName(action.tile) + (same ? '（与 AI 一致）' : ' · AI 建议打 ' + (bestT != null ? reviewTileName(bestT) : '—'));
      if (!same && bestU != null && chosenU != null && (bestU > 0 || chosenU > 0)) {
        item.loss = Math.max(0, bestU - chosenU);
        item.text += ' · 进张 ' + chosenU + ' / 最优 ' + bestU + (item.loss > 0 ? '（−' + item.loss + '）' : '');
      }
      if (!same && chosenRisk > 0.05) item.text += ' · 放铳危险度 ' + chosenRisk.toFixed(2);
      item.risk = chosenRisk;
    } else {
      if (action.type !== 'claim') return;
      var rec = ev.recommendAction || { type: 'claim', claim: 'pass' };
      var same2 = rec.claim === action.claim;
      if (same2 && rec.claim === 'chi') {
        same2 = JSON.stringify((rec.tiles || []).slice().sort()) === JSON.stringify((action.tiles || []).slice().sort());
      }
      item.best = same2;
      item.text = reviewActionLabel(action) + (same2 ? '（与 AI 一致）' : ' · AI 建议 ' + reviewActionLabel(rec));
    }
    roundReview.items.push(item);
    roundReview.total++;
    if (item.best) roundReview.best++; else roundReview.lost += item.loss || 0;
  }

  function reviewScoreHtml() {
    if (!roundReview.total) return '';
    var t = roundReview.total, b = roundReview.best, pct = Math.round((b / t) * 100);
    var bad = roundReview.items.filter(function (it) { return !it.best; });
    var html = '<div class="review-box"><div class="review-head"><span class="review-k">本局复盘评分</span>' +
      '<b class="review-score">' + b + ' / ' + t + ' <small>与 AI 一致</small></b><span class="review-pct">' + pct + '%</span></div>' +
      '<div class="review-meta">共 ' + t + ' 次决策 · 不一致 ' + bad.length + ' 次' + (roundReview.lost > 0 ? ' · 进张损失合计约 ' + roundReview.lost + ' 张' : '') + '</div>';
    if (bad.length) {
      html += '<div class="review-list">' + bad.slice(0, 6).map(function (it) {
        return '<div class="review-item"><span>#' + it.turn + '</span>' + it.text + '</div>';
      }).join('') + '</div>';
      if (bad.length > 6) html += '<div class="review-meta">还有 ' + (bad.length - 6) + ' 次不一致…</div>';
    } else {
      html += '<div class="review-good">全部与 AI 建议一致，漂亮！</div>';
    }
    return html + '</div>';
  }
  function appendReviewToResult() {
    try {
      var html = reviewScoreHtml();
      if (html && els.resDetail) els.resDetail.insertAdjacentHTML('beforeend', html);
    } catch (e) {}
  }

  function copyText(text) {
    function fallback() {
      try {
        var ta = document.createElement('textarea');
        ta.value = text; ta.style.position = 'fixed'; ta.style.left = '-9999px'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.focus(); ta.select();
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        toast(ok ? '已复制到剪贴板' : '复制失败，请手动选择文字');
        return ok;
      } catch (e) { toast('复制失败：' + e.message); return false; }
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        return navigator.clipboard.writeText(text).then(function () { toast('已复制到剪贴板'); return true; }, fallback);
      }
    } catch (e) {}
    return Promise.resolve(fallback());
  }

  function buildShareText() {
    var st = game && game.state ? game.state : null;
    var lines = [];
    lines.push('雀境麻将 · ' + variantMeta(currentVariant).label + ' · ' + ((els.resTitle && els.resTitle.innerText) || '本局结果').trim());
    if (st && st.players) {
      var scoreParts = [];
      for (var sp = 0; sp < 4; sp++) {
        if (isInactiveSeat(st, sp)) continue;
        scoreParts.push(windName(sp) + ' ' + ((st.players[sp].score || 0) >= 0 ? '+' : '') + (st.players[sp].score || 0));
      }
      lines.push('比分：' + scoreParts.join(' / '));
    }
    if (els.resDetail) {
      var txt = (els.resDetail.innerText || '').replace(/\n{2,}/g, '\n').trim();
      if (txt) lines.push(txt.slice(0, 1400));
    }
    if (roundReview.total) lines.push('本局决策：与 AI 一致 ' + roundReview.best + '/' + roundReview.total);
    lines.push('https://ai-design-001.github.io/quejing-mahjong/');
    return lines.join('\n');
  }

  function finishDecision(action) {
    if (!pendingDecision) return;
    var pd = pendingDecision;
    try { recordReviewDecision(pd.ev, action); } catch (e) { console.warn('review log', e); }
    pendingDecision = null;
    hideDecisionUI();
    pd.resolve(action);
  }

  function cancelPendingDecision() {
    if (!pendingDecision) return;
    var pd = pendingDecision;
    pendingDecision = null;
    hideDecisionUI();
    pd.resolve(null);
  }

  function addDecButton(labelHtml, cls, action, title) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'dec-btn ' + (cls || '');
    b.innerHTML = labelHtml;
    if (title) b.title = title;
    b.addEventListener('click', function () { Sound.ui(); finishDecision(action); });
    els.decActions.appendChild(b);
    return b;
  }

  function showDecisionBar(ev) {
    els.decisionBar.hidden = false;
    document.body.classList.add('awaiting');
    els.decActions.innerHTML = '';
    els.decKicker.textContent = '轮到你 · ' + windName(ev.player);
    var opt = ev.options || {};
    if (els.decAi) { els.decAi.hidden = true; els.decAi.innerHTML = ''; }
    if (ev.kind === 'discard') {
      var st = game.state;
      var hand = st.players[ev.player].hand;
      var legal = (opt.legalTiles && opt.legalTiles.length) ? opt.legalTiles : [];
      if (!legal.length) {
        var seen = {};
        hand.forEach(function (k) { if (!seen[k]) { seen[k] = 1; legal.push(k); } });
      }
      var recDiscard = opt.recommend && opt.recommend.discard != null ? opt.recommend.discard : (ev.recommendAction ? ev.recommendAction.tile : null);
      els.decText.innerHTML = '点手牌看张数 / 概率 / 讲解，再点一次打出' +
        (recDiscard != null ? ' <span class="hint-dim">· AI 建议 ' + MJEngine.KIND_NAMES[recDiscard] + '</span>' : '');
      legal.forEach(function (k) {
        var cnt = kindCount(hand, k);
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'dec-btn tilebtn' + (k === recDiscard ? ' primary' : '');
        b.dataset.tile = String(k);
        b.innerHTML = '<span class="tn ' + suitClass(k) + '">' + MJEngine.KIND_NAMES[k] + '</span>' + (cnt > 1 ? '<span class="dec-tilecount">×' + cnt + '</span>' : '');
        b.addEventListener('click', function () {
          Sound.ui();
          var same = inspect.sel && !inspect.sel.hidden && inspect.sel.kind === k && inspect.sel.zone === 'hand' && inspect.sel.seat === ev.player;
          if (same) { finishDecision({ type: 'discard', tile: k }); return; }
          showInspector({ seat: ev.player, zone: 'hand', kind: k });
        });
        els.decActions.appendChild(b);
      });
      addDecButton('让 AI 打', 'pass', ev.recommendAction, '按 AI 建议出牌');
      scene.enableTileInspect(handleTileInspect);
    } else if (ev.kind === 'claim') {
      var rec = ev.recommendAction || { type: 'claim', claim: 'pass' };
      var recTag = '<span class="dec-rec">AI 建议</span>';
      // r21：提牌抢胡窗口 —— 只显示「胡」「过」，文案“提牌 · 可抢胡”
      var tiRob = !!(ev.tiRob || opt.tiRob);
      if (tiRob) {
        els.decKicker.textContent = '提牌 · 可抢胡 · ' + windName(ev.player);
        els.decText.innerHTML = whoHtml(ev.from) + ' 提牌 ' + tileHtml(ev.tile) + ' · <b>可以抢胡</b>';
        if (opt.canWin) addDecButton('胡' + (rec.claim === 'win' ? recTag : ''), 'win' + (rec.claim === 'win' ? ' primary' : ''), { type: 'claim', claim: 'win' }, '抢胡：和牌');
        addDecButton('过' + (rec.claim === 'pass' ? recTag : ''), 'pass' + (rec.claim === 'pass' ? ' primary' : ''), { type: 'claim', claim: 'pass' }, '不抢胡，继续行牌');
        if (els.decAi) {
          els.decAi.hidden = false;
          els.decAi.innerHTML = 'AI 建议：<b>' + (rec.claim === 'win' ? '胡（能胡必胡）' : '过') + '</b> · 看对比 / 为什么 ›';
        }
        scene.disableHandPick();
        return;
      }
      els.decText.innerHTML = whoHtml(ev.from) + ' 打出 ' + tileHtml(ev.tile) + ' · 要怎么做？';
      var forcedWin = !!(opt.canWin && opt.canPass === false);
      if (forcedWin) els.decText.innerHTML = whoHtml(ev.from) + ' 打出 ' + tileHtml(ev.tile) + ' · <b>能胡必胡，只能和牌</b>';
      // r21：软碰 / 软杠 / 硬碰 / 硬杠（引擎 options.pengFly / gangFly；缺省按手牌真牌数回退）
      var isJ = currentVariant === 'jiajiang';
      var handC = (game.state.players[ev.player] && game.state.players[ev.player].hand) || [];
      var realCnt = kindCount(handC, ev.tile);
      var gangFly = opt.gangFly != null ? !!opt.gangFly : (isJ && realCnt < 3);
      var pengFly = opt.pengFly != null ? !!opt.pengFly : (isJ && realCnt < 2);
      var gangLabel = gangFly ? '软杠' : '硬杠';
      var pengLabel = pengFly ? '软碰' : '硬碰';
      if (opt.canWin) addDecButton('胡' + (rec.claim === 'win' ? recTag : ''), 'win' + (rec.claim === 'win' ? ' primary' : ''), { type: 'claim', claim: 'win' }, '和牌');
      if (!forcedWin && opt.canGang) addDecButton(gangLabel + (rec.claim === 'gang' ? recTag : ''), rec.claim === 'gang' ? 'primary' : '', { type: 'claim', claim: 'gang' }, gangLabel + (gangFly ? '（幺鸡补足）' : '（真牌成杠）'));
      if (!forcedWin && opt.canPeng) addDecButton(pengLabel + (rec.claim === 'peng' ? recTag : ''), rec.claim === 'peng' ? 'primary' : '', { type: 'claim', claim: 'peng' }, pengLabel + (pengFly ? '（幺鸡补足）' : '（真牌碰）'));
      if (opt.chi && opt.chi.length) {
        opt.chi.forEach(function (tiles) {
          var label = '吃 ' + tiles.map(function (k) { return '<span class="tn ' + suitClass(k) + '">' + MJEngine.KIND_NAMES[k] + '</span>'; }).join('');
          var isRecChi = rec.claim === 'chi' && rec.tiles && rec.tiles.length === tiles.length && rec.tiles.every(function (k, i) { return k === tiles[i]; });
          addDecButton(label + (isRecChi ? recTag : ''), isRecChi ? 'primary' : '', { type: 'claim', claim: 'chi', tiles: tiles }, '吃');
        });
      }
      if (!forcedWin) addDecButton('过' + (rec.claim === 'pass' ? recTag : ''), 'pass' + (rec.claim === 'pass' ? ' primary' : ''), { type: 'claim', claim: 'pass' }, '不操作');
      if (els.decAi) {
        els.decAi.hidden = false;
        var recDisp = rec.claim === 'win' ? '胡' : (rec.claim === 'gang' ? gangLabel : (rec.claim === 'peng' ? pengLabel : claimActLabel(rec)));
        els.decAi.innerHTML = 'AI 建议：<b>' + recDisp + '</b> · 看对比 / 为什么 ›';
      }
      scene.disableHandPick();
    } else {
      finishDecision(ev.recommendAction);
    }
  }

  function showDingque(ev) {
    els.dingqueModal.hidden = false;
    document.body.classList.add('awaiting');
    var opt = ev.options || {};
    var counts = opt.counts || [0, 0, 0];
    var rec = opt.recommend;
    els.dqOptions.innerHTML = '';
    for (var s = 0; s < 3; s++) {
      (function (suit) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'dq-opt' + (suit === rec ? ' rec' : '');
        b.innerHTML = (suit === rec ? '<span class="dq-rec">AI 建议</span>' : '') +
          '<span class="dq-suit">' + SUITS[suit] + '</span>' +
          '<span class="dq-name">' + SUITS[suit] + '门</span>' +
          '<span class="dq-count">手里 ' + (counts[suit] || 0) + ' 张</span>';
        b.addEventListener('click', function () { Sound.ui(); finishDecision({ type: 'dingque', suit: suit }); });
        els.dqOptions.appendChild(b);
      })(s);
    }
    scene.disableHandPick();
  }

  /* ----------------------------- r21：手动换三张弹窗 ----------------------------- */
  function huanCurrentInfo(ev) {
    var opt = (ev && ev.options) || {};
    var st = (game && game.state) || {};
    var hh = st.huanSanZhang || {};
    var twoPlayers = !!(opt.twoPlayers || st.twoPlayers || hh.twoPlayers);
    var direction = opt.direction || hh.direction || 'opposite';
    var offset = opt.offset != null ? opt.offset : (hh.offset != null ? hh.offset : 0);
    var sameSuit = opt.sameSuit === undefined
      ? (hh.sameSuit === undefined ? currentVariant !== 'xueliu' : !!hh.sameSuit)
      : !!opt.sameSuit;
    var excludeWild = opt.excludeWild === undefined
      ? (hh.excludeWild === undefined ? currentVariant === 'jiajiang' : !!hh.excludeWild)
      : !!opt.excludeWild;
    var need = opt.need || 3;
    var rec = (opt.recommend && opt.recommend.length)
      ? opt.recommend.slice()
      : ((ev.recommendAction && ev.recommendAction.tiles) ? ev.recommendAction.tiles.slice() : []);
    return { opt: opt, st: st, hh: hh, twoPlayers: twoPlayers, direction: direction, offset: offset, sameSuit: sameSuit, excludeWild: excludeWild, need: need, rec: rec };
  }
  function huanRuleText(info) {
    if (!info.sameSuit) return '任意花色 ' + info.need + ' 张（可跨花色）';
    return '同花色 ' + info.need + ' 张' + (info.excludeWild ? ' · 幺鸡不能参与' : '');
  }
  function huanValidateSel() {
    if (!huanPick || !huanPick.ev) return { ok: false, msg: '请选牌' };
    var info = huanCurrentInfo(huanPick.ev);
    var sel = huanPick.sel, tiles = huanPick.tiles;
    if (sel.length !== info.need) return { ok: false, msg: '还需 ' + (info.need - sel.length) + ' 张' };
    var kinds = sel.map(function (i) { return tiles[i]; });
    var cnt = {};
    kinds.forEach(function (k) { cnt[k] = (cnt[k] || 0) + 1; });
    for (var kk in cnt) if (kindCount(tiles, +kk) < cnt[kk]) return { ok: false, msg: '手牌不足' };
    if (info.excludeWild && kinds.indexOf(9) >= 0) return { ok: false, msg: '幺鸡不能换' };
    if (info.sameSuit) {
      var s0 = Math.floor(kinds[0] / 9);
      for (var i = 1; i < kinds.length; i++) if (Math.floor(kinds[i] / 9) !== s0) return { ok: false, msg: '必须同花色' };
    }
    return { ok: true, msg: '' };
  }
  function showHuan(ev) {
    var pl = game.state.players[ev.player];
    var hand = (pl && pl.hand) ? pl.hand.slice().sort(function (a, b) { return a - b; }) : [];
    var info = huanCurrentInfo(ev);
    huanPick = { ev: ev, tiles: hand, sel: [] };
    var meta = variantMeta(currentVariant);
    if (els.huanKicker) els.huanKicker.textContent = '手动换三张 · ' + meta.label;
    if (els.huanTitle) els.huanTitle.textContent = '选择 ' + info.need + ' 张' + (info.sameSuit ? '同花色' : '任意花色') + '换出';
    if (els.huanHint) els.huanHint.textContent = (info.twoPlayers ? '两家手牌互换' : '四家手牌同时交换') + '；确认后进入定缺。' +
      (info.sameSuit ? '' : '血流成河可跨花色，只要凑满 ' + info.need + ' 张。');
    if (els.huanModal) els.huanModal.hidden = false;
    document.body.classList.add('awaiting');
    renderHuan();
    scene.disableHandPick();
    Sound.ui();
  }
  function renderHuan() {
    if (!huanPick || !huanPick.ev || !els.huanTiles) return;
    var ev = huanPick.ev, info = huanCurrentInfo(ev);
    var tiles = huanPick.tiles, sel = huanPick.sel, need = info.need;
    var selSuit = sel.length ? Math.floor(tiles[sel[0]] / 9) : -1;
    var html = '';
    for (var i = 0; i < tiles.length; i++) {
      var kind = tiles[i], suit = Math.floor(kind / 9);
      var isWild = info.excludeWild && kind === 9;
      var picked = sel.indexOf(i) >= 0;
      var otherSuit = info.sameSuit && sel.length > 0 && !picked && suit !== selSuit;
      var cls = 'huan-tile' + (picked ? ' sel' : '') + (isWild ? ' ban' : (otherSuit ? ' dim' : ''));
      var tag = isWild ? '幺鸡不可换' : (picked ? '已选' : (otherSuit ? '需同花色' : ''));
      html += '<button type="button" class="' + cls + '" data-huan-idx="' + i + '" aria-pressed="' + (picked ? 'true' : 'false') + '" title="' +
        (isWild ? '幺鸡（一条）不能参与换牌' : ('点击' + (picked ? '取消' : '选择') + MJEngine.KIND_NAMES[kind])) + '">' +
        '<span class="huan-tile-k tn ' + suitClass(kind) + '">' + MJEngine.KIND_NAMES[kind] + '</span>' +
        '<span class="huan-tile-tag">' + tag + '</span></button>';
    }
    els.huanTiles.innerHTML = html;
    var target = huanTargetSeat(ev.player, info.offset, info.twoPlayers);
    els.huanMeta.innerHTML =
      '<span>方向：<b>' + huanDirectionText(info.direction, info.twoPlayers) + '</b></span>' +
      '<span>你的牌换给：<b>' + windName(target) + '</b>（' + huanRelation(info.offset, info.twoPlayers) + '）</span>' +
      '<span>换牌规则：<b>' + huanRuleText(info) + '</b></span>';
    if (info.rec && info.rec.length) {
      els.huanRec.hidden = false;
      els.huanRec.innerHTML = 'AI 推荐：' + info.rec.map(function (k) {
        return '<span class="tn ' + suitClass(k) + '">' + MJEngine.KIND_NAMES[k] + '</span>';
      }).join('') + ' <b>（点「AI 推荐」自动选好）</b>';
    } else {
      els.huanRec.hidden = true;
      els.huanRec.innerHTML = '';
    }
    var valid = huanValidateSel();
    if (els.huanCount) {
      els.huanCount.textContent = '已选 ' + sel.length + ' / ' + need +
        (valid.ok ? ' · 可确认' : (sel.length >= need ? ' · ' + valid.msg : ''));
    }
    if (els.huanConfirmBtn) {
      els.huanConfirmBtn.disabled = !valid.ok;
      els.huanConfirmBtn.textContent = valid.ok ? '确认换牌' : '确认换牌' + (sel.length >= need && valid.msg ? '（' + valid.msg + '）' : '');
    }
  }
  function huanClickTile(i) {
    if (!huanPick || !huanPick.ev) return;
    var info = huanCurrentInfo(huanPick.ev);
    var tiles = huanPick.tiles, sel = huanPick.sel;
    if (i < 0 || i >= tiles.length) return;
    var kind = tiles[i];
    if (info.excludeWild && kind === 9) { toast('夹江换三张：幺鸡（一条）不能参与换牌'); return; }
    var at = sel.indexOf(i);
    if (at >= 0) { sel.splice(at, 1); renderHuan(); Sound.ui(); return; }
    if (info.sameSuit && sel.length) {
      var s0 = Math.floor(tiles[sel[0]] / 9), s1 = Math.floor(kind / 9);
      if (s0 !== s1) { toast('换三张必须同花色：先取消已选或点「清空」再换花色'); return; }
    }
    if (sel.length >= info.need) { toast('最多选 ' + info.need + ' 张，可先取消一张'); return; }
    sel.push(i);
    renderHuan();
    Sound.ui();
  }
  function huanApplyRecommend() {
    if (!huanPick || !huanPick.ev) return;
    var info = huanCurrentInfo(huanPick.ev);
    if (!info.rec || info.rec.length !== info.need) { toast('当前没有可用的 AI 推荐'); return; }
    var tiles = huanPick.tiles, used = {}, sel = [];
    for (var r = 0; r < info.rec.length; r++) {
      var found = -1;
      for (var i = 0; i < tiles.length; i++) {
        if (used[i]) continue;
        if (tiles[i] === info.rec[r]) { found = i; break; }
      }
      if (found < 0) { toast('AI 推荐与手牌不符，请手动选择'); return; }
      used[found] = 1;
      sel.push(found);
    }
    sel.sort(function (a, b) { return a - b; });
    huanPick.sel = sel;
    renderHuan();
    Sound.ui();
  }
  function huanClear() {
    if (!huanPick) return;
    huanPick.sel = [];
    renderHuan();
    Sound.ui();
  }
  function huanConfirm() {
    if (!huanPick || !huanPick.ev) return;
    var v = huanValidateSel();
    if (!v.ok) { toast('换三张：请选满 ' + (huanPick.sel.length < 3 ? '3 张' : (v.msg || '合规的 3 张'))); return; }
    var tiles = huanPick.sel.map(function (i) { return huanPick.tiles[i]; });
    Sound.ui();
    finishDecision({ type: 'huan', tiles: tiles });
  }

  function resolveDecision(ev, g) {
    if (playMode === 'watch' || ev.player !== 0) {
      return new Promise(function (resolve) {
        // 用 ticker.sleep 而不是 setTimeout：暂停时 AI 的“思考”也一起冻结
        scene.ticker.sleep(0.24).then(function () { resolve(g === gen ? ev.recommendAction : null); });
      });
    }
    pendingDecision = { ev: ev, resolve: null };
    return new Promise(function (resolve) {
      pendingDecision.resolve = resolve;
      if (ev.kind === 'dingque') showDingque(ev);
      else if (ev.kind === 'huan') showHuan(ev);
      else if (ev.kind === 'discard' || ev.kind === 'claim') showDecisionBar(ev);
      else finishDecision(ev.recommendAction);
    });
  }

  /* ----------------------------- 回合生命周期 ----------------------------- */
  function hideLoading() {
    if (!els.loading || els.loading.classList.contains('done')) return;
    els.loading.classList.add('done');
    setTimeout(function () { if (els.loading) els.loading.style.display = 'none'; }, 520);
  }

  // 进复盘时用来「硬退出」，不自动开新局
  function hardExitReplay() {
    replay.active = false;
    replay.feedReview = null;
    replay.token++;
    replay.playing = false;
    replayState = null;
    replayLastEv = null;
    scene.instant = false;
    if (scene) scene.ticker.clear();
    document.body.classList.remove('replaying', 'feed-review');
    els.replaybar.hidden = true;
    var frb = document.getElementById('feedReviewBar'); if (frb) frb.hidden = true;
    if (scene) scene.clearHintTile();
    setPaused(false);
  }

  async function beginRound(isFirst) {
    var g = ++gen;
    var roundRules = syncRulesToEngine(); // v6.0：规则开关在每局开始时生效
    if (game && game.setBaseScore) { try { game.setBaseScore(roundRules.baseScore || ruleBaseScore || 1); } catch (e) {} }
    applyRoundAILevels(); // r21：上手用固定座位档位；观战随机座位每局重抽
    updateMatchUI();     // r21：本场进度 / 再来一场按钮状态
    if (live.active) liveCleanup();
    awaitingNext = null;
    awaitingNextIsMatchOver = false;
    lastEvent = null;
    currentAnalyses = null;
    analysisCache.clear();
    tenpaiAnnounced = [false, false, false, false];
    roundWins = [];
    roundFlows = [];
    roundReview = { total: 0, best: 0, lost: 0, items: [] };
    stepping = false;
    hideResult();
    cancelPendingDecision();
    if (inspect.active) clearInspector();
    closeShapeModal();
    if (els.diceCallout) els.diceCallout.hidden = true;
    if (replay.active) {
      replay.active = false;
      replay.feedReview = null;
      replay.token++;
      document.body.classList.remove('replaying', 'feed-review');
      els.replaybar.hidden = true;
      var frb = document.getElementById('feedReviewBar'); if (frb) frb.hidden = true;
      replayState = null;
      if (scene) scene.instant = false;
    }
    refreshAIUI();
    setPaused(false);
    if (scene) scene.instant = false;
    if (scene) scene.enableTileInspect(handleTileInspect);

    var deal;
    var preRoundScores = (game._scores && game._scores.slice) ? game._scores.slice() : null;
    try { deal = game.startRound(); }
    catch (e) { console.error(e); toast('开局失败：' + e.message, 3000); return; }
    lastDeal = deal;
    pendingDicePlan = makeDicePlan(deal.dealer || 0, currentVariant);
    roundStartScores = preRoundScores || ((deal.scores && deal.scores.length === 4)
      ? deal.scores.slice()
      : game.state.players.map(function (p) { return p.score || 0; }));
    if (deal && deal.fourWild) recordRoundFlows(deal, game.state);
    curRecord = {
      version: 2, variant: currentVariant,
      deal: clone(deal), dealState: clone(game.state), dice: clone(pendingDicePlan), events: [],
      createdAt: new Date().toISOString()
    };

    var startPromise;
    try { startPromise = scene.startRound(deal, game.state, { dice: pendingDicePlan }); }
    catch (e) { console.error(e); return; }

    if (isFirst) hideLoading();

    updateAnalysis(game.state);
    var matchNo = Math.min(matchDone + 1, matchTotalNow());
    var twoP = stateIsTwoPlayers(game.state);
    addRoundSeparator(deal, { no: matchNo, total: matchTotalNow() });
    if (game.state && game.state.huanSanZhang) {
      var hh = game.state.huanSanZhang;
      var hTwo = twoP || !!hh.twoPlayers;
      var dirTxt = huanDirectionText(hh.direction, hTwo);
      var hSame = hh.sameSuit === undefined ? currentVariant !== 'xueliu' : !!hh.sameSuit;
      var hExclude = hh.excludeWild === undefined ? currentVariant === 'jiajiang' : !!hh.excludeWild;
      var ruleTxt = hSame ? ('同花色 3 张' + (hExclude ? ' · 幺鸡不参与' : '')) : '任意花色 3 张（可跨花色）';
      var hManual = hh.auto === false;
      if (hManual) {
        var waitTxt = playMode === 'manual' ? '方向已定，请选择 3 张换出' : '方向已定，AI 正在选牌…';
        addFeed('info', '手动换三张：' + ruleTxt + ' · 方向 ' + dirTxt + ' · ' + waitTxt);
      } else {
        addFeed('info', '换三张：' + ruleTxt + ' · 方向 ' + dirTxt + '（系统自动选牌）');
      }
    }
    if (deal && deal.fourWild) {
      var fwDeal = deal.fourWild;
      addFeed('win', whoHtml(fwDeal.player) + ' <b>四癞子钱</b> · 其他三家各付 ' + fwDeal.points + ' 分（32 倍底注）');
    }
    if (isFirst) {
      addFeed('info', (twoP ? '两家' : '四家') + ' AI 已入座 · ' + variantMeta(currentVariant).label +
        (twoP ? '（2人血战 · 任意一家和牌立即结算）' : '') + ' · 本场 ' + matchTotalNow() + ' 局' + (isFirst ? '，演示开始' : ''));
    }
    await startPromise;
    if (g !== gen) return;
    updateAnalysis(game.state);
    runLoop(g);
  }

  function requestNextRound() {
    Sound.ui();
    if (replay.active) { exitReplay(true); return; }
    if (awaitingNext) {
      var r = awaitingNext;
      awaitingNext = null;
      r();
    } else {
      beginRound(false);
    }
  }

  async function runLoop(g) {
    while (g === gen) {
      var ev;
      try { ev = game.next(); }
      catch (e) { console.error(e); break; }
      if (!ev) break;

      if (ev.type === 'decision') {
        var action = await resolveDecision(ev, g);
        if (g !== gen) return;
        if (!action) return;
        try { game.act(action); }
        catch (e) { console.error('act failed', e); toast('操作无效：' + e.message, 1800); }
        continue;
      }

      var st = game.state;
      try { await scene.handle(ev, st); }
      catch (e) { console.error(e); }
      if (g !== gen) return;

      onEvent(ev, st);

      if (ev.type === 'win' && !st.variant) {
        showResult(ev, st);
        await finishRound(g, ev);
        return;
      }
      if (ev.type === 'win' && st.variant) {
        // 四川：把指示框移到下一位（或继续行动的赢家）
        scene.setActiveSeat(st.turn != null ? st.turn : ev.player, false);
        await scene.ticker.sleep(ev.selfDraw ? 0.45 : 0.3);
        if (g !== gen) return;
        continue;
      }
      if (ev.type === 'settle') {
        showSettle(ev, st);
        await finishRound(g, ev);
        return;
      }
      if (ev.type === 'drawGame') {
        showResult(ev, st);
        await finishRound(g, ev);
        return;
      }
      if (stepping && !paused) { stepping = false; setPaused(true); }
      var gap = ev.type === 'discard' ? 0.13 : (ev.type === 'claim' ? 0.2 : (ev.type === 'dingque' ? 0.32 : 0.04));
      await scene.ticker.sleep(gap);
      if (g !== gen) return;
    }
  }

  // 结果卡等待逻辑：可被 finishRound 与「回溯后返回当前」复用（不重复累计 matchDone）。
  function armNextRound(g, over) {
    return new Promise(function (resolve) {
      function goNext() {
        if (awaitingNext === goNext) awaitingNext = null;
        awaitingNextIsMatchOver = false;
        // 已被新的一局 / 回溯 / 退出复盘取代：只释放等待，不重置本场也不开新局
        if (g !== gen) { resolve(); return; }
        // 「再来一场」：重置本场已打局数并沿用当前局数开新一场；若等待期间目标被调高，则继续本场
        if (isMatchOver()) { matchDone = 0; updateMatchUI(); }
        beginRound(false);
        resolve();
      }
      if (over) {
        awaitingNextIsMatchOver = true;
        els.resNext.textContent = matchOverText();
        awaitingNext = goNext;
      } else if (autoNext) {
        awaitingNextIsMatchOver = false;
        els.resNext.textContent = '下一局即将自动开始…';
        scene.ticker.sleep(5.4).then(function () {
          if (g !== gen) { resolve(); return; }
          // 倒计时期间若把本场局数调低到已打局数 → 不再自动开下一局，停在结果卡等「再来一场」
          if (isMatchOver()) {
            awaitingNextIsMatchOver = true;
            els.resNext.textContent = matchOverText();
            awaitingNext = goNext;
            updateMatchUI();
            return;
          }
          beginRound(false);
          resolve();
        });
      } else {
        awaitingNextIsMatchOver = false;
        els.resNext.textContent = '自动连播已关闭 · 等你点「下一局」';
        awaitingNext = goNext;
      }
    });
  }

  function finishRound(g, ev) {
    if (curRecord) {
      lastCompletedRecord = curRecord;
      recentRecords.unshift(curRecord);
      recentRecords = recentRecords.slice(0, 4);
    }
    stepping = false;
    // r21：本场已打局数 +1；达到目标后停止自动连播，按钮变「再来一场」
    matchDone++;
    updateMatchUI();
    return armNextRound(g, isMatchOver());
  }

  /* ----------------------------- 复盘 ----------------------------- */
  function normalizeLog(log) {
    if (!log || typeof log !== 'object') return null;
    if (!log.deal || !Array.isArray(log.events) || !log.dealState) return null;
    if (!log.deal.hands || log.deal.hands.length !== 4) return null;
    var v = log.variant || 'tuidaohu';
    if (!VARIANTS[v]) v = 'tuidaohu';
    var out = {
      version: 2, variant: v, deal: log.deal, dealState: log.dealState,
      events: [], title: log.title || '', createdAt: log.createdAt || '',
      dice: (log.dice && log.dice.a && log.dice.b) ? log.dice : null
    };
    for (var i = 0; i < log.events.length; i++) {
      var it = log.events[i];
      if (!it || !it.ev || !it.state) continue;
      out.events.push({ ev: it.ev, state: it.state });
    }
    if (!out.events.length) return null;
    return clone(out);
  }

  function eventIsEnd(ev, variant) {
    if (!ev) return false;
    if (ev.type === 'settle' || ev.type === 'drawGame') return true;
    if (ev.type === 'win' && !isSichuan(variant)) return true;
    return false;
  }

  function applyReplaySceneSide(ev, st) {
    if (ev.type === 'win' && st.variant) {
      scene.setActiveSeat(st.turn != null ? st.turn : ev.player, true);
    }
  }

  async function replayRebuild(index) {
    var log = replay.log;
    var st;
    scene.ticker.clear();
    scene.instant = true;
    hideResult();
    if (inspect.active) clearInspector();
    if (els.diceCallout) els.diceCallout.hidden = true;
    pendingDicePlan = normalizeDicePlan(log.dice, log.deal.dealer || 0, log.variant);
    await scene.startRound(log.deal, log.dealState, { dice: pendingDicePlan });
    st = log.dealState;
    roundStartScores = (log.deal.scores && log.deal.scores.length === 4)
      ? log.deal.scores.slice()
      : log.dealState.players.map(function (p) { return p.score || 0; });
    for (var i = 0; i < index; i++) {
      var it = log.events[i];
      st = it.state;
      await scene.handle(it.ev, st);
      applyReplaySceneSide(it.ev, st);
    }
    scene.instant = false;
    replay.index = index;
    replayState = st;
    lastEvent = index > 0 ? log.events[index - 1].ev : null;
    replayLastEv = lastEvent;
    // rebuild feed
    els.feed.innerHTML = '';
    feedCount = 0;
    lastLogHtml = '';
    els.eventCount.textContent = '0';
    addRoundSeparator(log.deal);
    if (replay.restoreLive) addFeed('info', '已回到当前牌局 · 共 ' + log.events.length + ' 步');
    else addFeed('info', replay.feedReview ? ('回溯 · ' + (replay.sourceName || '当前牌局') + ' · 共 ' + log.events.length + ' 步（点解说条目或 ◀ ▶ 跳转）') : ('复盘 · ' + (replay.sourceName || '牌谱') + ' · 共 ' + log.events.length + ' 步'));
    for (var j = 0; j < index; j++) {
      feedEv = j + 1;
      try { logEvent(log.events[j].ev, log.events[j].state); } finally { feedEv = null; }
    }
    // analysis without recomputing from game
    updateAnalysis(st);
    updateReplayUI();
  }

  async function runReplayLoop(token) {
    while (replay.active && token === replay.token && replay.playing) {
      if (replay.index >= replay.log.events.length) {
        replay.playing = false;
        updateReplayUI();
        break;
      }
      var item = replay.log.events[replay.index];
      scene.instant = false;
      await scene.handle(item.ev, item.state);
      if (!replay.active || token !== replay.token) return;
      replay.index++;
      replayState = item.state;
      lastEvent = item.ev;
      replayLastEv = item.ev;
      applyReplaySceneSide(item.ev, item.state);
      feedEv = replay.index;
      try { logEvent(item.ev, item.state); } finally { feedEv = null; }
      updateAnalysis(item.state);
      updateReplayUI();
      if (eventIsEnd(item.ev, replay.variant)) {
        replay.playing = false;
        updateReplayUI();
        break;
      }
      await scene.ticker.sleep(0.55);
      if (!replay.active || token !== replay.token) return;
    }
  }

  function updateReplayPlayUI() {
    if (!els.replayPlayIco) return;
    els.replayPlayIco.textContent = (!paused && replay.playing) ? '❚❚' : '▶';
  }

  function updateFeedReviewUI() {
    var bar = document.getElementById('feedReviewBar');
    if (!bar) return;
    if (!replay.active || !replay.feedReview) { bar.hidden = true; return; }
    bar.hidden = false;
    var n = replay.log ? replay.log.events.length : 0;
    var step = document.getElementById('feedReviewStep');
    if (step) step.textContent = '回溯 · 第 ' + replay.index + ' / ' + n + ' 步';
    var prev = document.getElementById('feedReviewPrev'), next = document.getElementById('feedReviewNext');
    if (prev) prev.disabled = replay.index <= 0;
    if (next) next.disabled = replay.index >= n;
    // 手机/窄解说栏：步数独占一行、按钮第二行；极窄时“返回当前”缩短为“返回”，避免横向溢出。
    var fp = document.getElementById('feedPanel');
    var fpw = fp ? fp.getBoundingClientRect().width : 999;
    bar.classList.toggle('wrap', fpw < 160);
    var exit = document.getElementById('feedReviewExit');
    if (exit) exit.textContent = fpw < 130 ? '返回' : '返回当前';
    Array.prototype.forEach.call(document.querySelectorAll('#feed .fi[data-ev]'), function (el) {
      el.classList.toggle('current', Number(el.getAttribute('data-ev')) === replay.index);
    });
    var cur = document.querySelector('#feed .fi.current');
    if (cur && cur.scrollIntoView) { try { cur.scrollIntoView({ block: 'nearest' }); } catch (e) {} }
  }

  function updateReplayUI() {
    if (!els.replaybar) return;
    if (!replay.active) { els.replaybar.hidden = true; updateFeedReviewUI(); return; }
    if (replay.feedReview) {
      els.replaybar.hidden = true;
      updateFeedReviewUI();
      return;
    }
    els.replaybar.hidden = false;
    updateFeedReviewUI();
    var n = replay.log.events.length;
    els.replayRange.max = String(n);
    els.replayRange.value = String(replay.index);
    els.replayStep.textContent = replay.index + ' / ' + n;
    updateReplayPlayUI();
    var cap = '第 ' + replay.index + ' 步 / ' + n + ' · ';
    if (replay.index === 0) cap += '发牌完成 · 点击 ▶ 播放，或拖动进度条跳转';
    else cap += (lastLogHtml || '');
    els.replayCaption.innerHTML = cap;
  }

  async function replaySeek(index) {
    if (!replay.active) return;
    index = Math.max(0, Math.min(replay.log.events.length, index));
    var wasPlaying = replay.playing && !paused;
    replay.token++;
    scene.ticker.clear();
    setPaused(true);
    replay.playing = false;
    await replayRebuild(index);
    if (wasPlaying) {
      replay.playing = true;
      replay.token++;
      setPaused(false);
      runReplayLoop(replay.token);
    } else {
      updateReplayUI();
    }
  }

  function replayTogglePlay() {
    if (!replay.active) return;
    if (!paused) { setPaused(true); updateReplayPlayUI(); return; }
    if (!replay.playing) {
      if (replay.index >= replay.log.events.length) { replaySeek(0); return; }
      replay.playing = true;
      replay.token++;
      setPaused(false);
      runReplayLoop(replay.token);
    } else {
      setPaused(false);
    }
    updateReplayPlayUI();
  }

  async function enterReplay(log, sourceName) {
    var norm = normalizeLog(log);
    if (!norm) { toast('牌谱格式不正确（需要 deal / dealState / events）', 2600); return; }
    if (live.active) liveCleanup();
    if (!replay.active) {
      gen++;
      cancelPendingDecision();
      if (awaitingNext) { var f = awaitingNext; awaitingNext = null; f(); }
      scene.ticker.clear();
      setPaused(true);
    } else {
      replay.token++;
      scene.ticker.clear();
    }
    replay.active = true;
    replay.feedReview = null;
    replay.log = norm;
    replay.variant = norm.variant;
    replay.index = 0;
    roundWins = [];
    roundFlows = [];
    replay.playing = false;
    replay.sourceName = sourceName || norm.title || '牌谱';
    replay.token++;
    document.body.classList.add('replaying');
    document.body.classList.remove('feed-review');
    var frb = document.getElementById('feedReviewBar'); if (frb) frb.hidden = true;
    document.body.classList.remove('awaiting');
    els.replaybar.hidden = false;
    hideResult();
    hideDecisionUI();
    if (inspect.active) clearInspector();
    closeShapeModal();
    if (els.diceCallout) els.diceCallout.hidden = true;
    if (scene) scene.disableTileInspect();
    try {
      await replayRebuild(0);
      if (!replay.active) return;
      replay.playing = true;
      replay.token++;
      setPaused(false);
      runReplayLoop(replay.token);
    } catch (e) { console.error(e); toast('复盘失败：' + e.message, 2600); }
  }

  function exitReplay(startNewRound) {
    if (!replay.active) return;
    hardExitReplay();
    if (startNewRound) beginRound(false);
  }

  /* ----------------------------- r21：实时解说点击回溯（只读） ----------------------------- */
  async function enterFeedReview(index) {
    if (live.active) { toast('实时接入模式暂不支持解说回溯'); return; }
    if (replay.active) {
      if (replay.feedReview) await replaySeek(index);
      return;
    }
    if (!curRecord || !curRecord.events || !curRecord.events.length) { toast('还没有可回溯的步骤'); return; }
    var target = Math.max(0, Math.min(curRecord.events.length, Number(index) || 0));
    var wasEnded = !els.resultLayer.hidden;
    var wasPaused = paused;
    // 只停住当前回放/循环，不改 game.state、curRecord、roundWins/roundFlows 与分数
    gen++;
    if (awaitingNext) {
      var oldNext = awaitingNext;
      awaitingNext = null;
      awaitingNextIsMatchOver = false;
      try { oldNext(); } catch (e) {}
    }
    cancelPendingDecision();
    scene.ticker.clear();
    setPaused(true);
    replay.active = true;
    replay.log = curRecord;
    replay.variant = currentVariant;
    replay.index = 0;
    replay.playing = false;
    replay.sourceName = '实时解说';
    replay.token++;
    replay.feedReview = { wasEnded: wasEnded, wasPaused: wasPaused };
    replay.restoreLive = false;
    document.body.classList.add('replaying', 'feed-review');
    document.body.classList.remove('awaiting');
    els.replaybar.hidden = true;
    hideResult();
    hideDecisionUI();
    if (inspect.active) clearInspector();
    closeShapeModal();
    if (els.diceCallout) els.diceCallout.hidden = true;
    if (scene) scene.disableTileInspect();
    applyFeedCollapsed(false);
    try {
      await replayRebuild(target);
      if (!replay.active || !replay.feedReview) return;
      updateReplayUI();
    } catch (e) {
      console.error(e);
      toast('回溯失败：' + (e && e.message || e), 2600);
    }
  }

  async function exitFeedReview() {
    if (!replay.active || !replay.feedReview) return;
    var fr = replay.feedReview;
    var log = replay.log || curRecord;
    var latest = log && log.events ? log.events.length : 0;
    replay.token++;
    scene.ticker.clear();
    replay.playing = false;
    setPaused(true);
    replay.feedReview = null;
    replay.restoreLive = true;
    try {
      await replayRebuild(latest);
    } catch (e) {
      console.error(e);
    } finally {
      replay.restoreLive = false;
    }
    replay.active = false;
    replay.token++;
    replayState = null;
    replayLastEv = null;
    document.body.classList.remove('replaying', 'feed-review');
    els.replaybar.hidden = true;
    var frb = document.getElementById('feedReviewBar'); if (frb) frb.hidden = true;
    scene.instant = false;
    if (scene) scene.clearHintTile();
    var g = ++gen;
    awaitingNext = null;
    awaitingNextIsMatchOver = false;
    if (fr && fr.wasEnded) {
      setPaused(false);
      var last = log && log.events.length ? log.events[log.events.length - 1] : null;
      if (last) {
        lastEvent = last.ev;
        if (last.ev.type === 'settle') showSettle(last.ev, last.state);
        else if (last.ev.type === 'win' || last.ev.type === 'drawGame') showResult(last.ev, last.state);
      }
      updateMatchUI();
      armNextRound(g, isMatchOver());
      refreshAIUI();
      return;
    }
    setPaused(!!(fr && fr.wasPaused));
    if (fr && fr.wasPaused) {
      // 进入回溯前是暂停状态：等用户点“继续”后再从当前牌局往下走
      scene.ticker.sleep(0.001).then(function () { if (g === gen) runLoop(g); });
    } else {
      runLoop(g);
    }
    refreshAIUI();
  }

  function openReplayCurrent() {
    if (replay.active) return;
    var log = null, label = '';
    if (curRecord && curRecord.events && curRecord.events.length >= 3) { log = curRecord; label = '当前牌局'; }
    else if (lastCompletedRecord) { log = lastCompletedRecord; label = '上一局'; }
    else if (curRecord && curRecord.events && curRecord.events.length) { log = curRecord; label = '当前牌局'; }
    if (!log) {
      var sample = window.MJ_REPLAY_SAMPLES && window.MJ_REPLAY_SAMPLES.tuidaohu;
      if (sample) { enterReplay(sample, '示例 · 推倒胡'); return; }
      toast('还没有可复盘的牌局'); return;
    }
    enterReplay(log, label);
  }

  function loadReplaySample(key) {
    var sample = window.MJ_REPLAY_SAMPLES && window.MJ_REPLAY_SAMPLES[key];
    if (!sample) { toast('示例牌谱不存在'); return; }
    var labels = { tuidaohu: '示例 · 推倒胡', xuezhan: '示例 · 四川血战', xueliu: '示例 · 血流成河', jiajiang: '示例 · 夹江幺鸡' };
    enterReplay(sample, labels[key] || '示例牌谱');
  }

  function downloadReplay() {
    var log = replay.active ? replay.log : (curRecord && curRecord.events && curRecord.events.length ? curRecord : lastCompletedRecord);
    if (!log || !log.events || !log.events.length) { toast('暂无牌谱可导出'); return; }
    try {
      var blob = new Blob([JSON.stringify(log)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'mj-replay-' + (log.variant || 'tuidaohu') + '-' + Date.now() + '.json';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); if (a.parentNode) a.parentNode.removeChild(a); }, 1200);
      toast('牌谱已导出（' + log.events.length + ' 步）');
    } catch (e) { console.error(e); toast('导出失败'); }
  }

  function importReplayFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = JSON.parse(String(reader.result));
        var norm = normalizeLog(data);
        if (!norm) { toast('这份文件不是有效的牌谱（需要 deal / dealState / events）', 2800); return; }
        enterReplay(norm, '导入 · ' + (file.name || '牌谱'));
      } catch (e) {
        console.error(e);
        toast('牌谱解析失败：' + e.message, 2800);
      }
    };
    reader.readAsText(file);
  }

  /* ----------------------------- 模式 / 速度 / 暂停 / 单步 ----------------------------- */
  function setPaused(p) {
    paused = !!p;
    if (scene) scene.ticker.paused = paused;
    if (els.playTxt) els.playTxt.textContent = paused ? '继续' : '暂停';
    if (els.playIco) els.playIco.textContent = paused ? '▶' : '❚❚';
    if (els.playBtn) els.playBtn.setAttribute('aria-pressed', paused ? 'true' : 'false');
    updateReplayPlayUI();
  }

  function updateRangeFill(input) {
    if (!input) return;
    var min = +input.min || 0.25, max = +input.max || 4, v = +input.value || 1;
    var pct = Math.max(0, Math.min(100, (v - min) / (max - min) * 100));
    input.style.background = 'linear-gradient(90deg, rgba(232,194,127,.78) 0%, rgba(232,194,127,.78) ' + pct + '%, rgba(255,255,255,.14) ' + pct + '%)';
  }

  function speedText(s) {
    var t = (Math.round(s * 100) / 100).toString();
    if (t.indexOf('.') < 0) t += '.0';
    else if (t.length - t.indexOf('.') === 2) t += '0';
    return t + '×';
  }

  function setSpeed(s) {
    s = Math.max(0.25, Math.min(4, +s || 1));
    speed = s;
    if (scene) scene.ticker.speed = speed;
    if (els.speedRange) { els.speedRange.value = String(speed); updateRangeFill(els.speedRange); }
    if (els.speedVal) els.speedVal.textContent = speedText(speed);
    if (els.replaySpeedRange) { els.replaySpeedRange.value = String(speed); updateRangeFill(els.replaySpeedRange); }
    if (els.replaySpeedVal) els.replaySpeedVal.textContent = speedText(speed);
    try { localStorage.setItem('mj_speed', String(speed)); } catch (e) {}
  }

  function stepForward() {
    if (replay.active) { replaySeek(replay.index + 1); return; }
    if (pendingDecision) return;
    if (!els.resultLayer.hidden) return; // 结果卡阶段：等下一局
    if (paused) {
      stepping = true;
      setPaused(false);
    } else {
      stepping = true; // 下一事件结束后暂停
    }
    Sound.ui();
  }

  function clearViewButtons() {
    Array.prototype.forEach.call(els.viewSeg.querySelectorAll('button'), function (b) { b.classList.remove('on'); });
  }
  function setViewButton(name) {
    clearViewButtons();
    var b = els.viewSeg.querySelector('button[data-view="' + name + '"]');
    if (b) b.classList.add('on');
  }
  function setView(name) {
    if (!scene) return;
    dismissHint();
    orbitOn = false;
    scene.setOrbit(false);
    els.orbitBtn.classList.remove('on');
    scene.setView(name);
    setViewButton(name);
    Sound.ui();
  }
  function toggleOrbit() {
    if (!scene) return;
    dismissHint();
    orbitOn = !orbitOn;
    els.orbitBtn.classList.toggle('on', orbitOn);
    scene.setOrbit(orbitOn);
    if (orbitOn) clearViewButtons();
    Sound.ui();
  }

  async function applyGodView(on, silent) {
    if (inspect.active) clearInspector();
    godView = !!on;
    if (els.godBtn) {
      els.godBtn.classList.toggle('on', godView);
      els.godBtn.textContent = godView ? '明牌' : '暗牌';
    }
    if (els.godTag) els.godTag.textContent = godView ? '明牌 · 实时' : '暗牌 · 实时';
    if (scene) await scene.setGodView(godView);
    updateAnalysis();
    if (!silent) Sound.ui();
  }

  function toggleGod() { applyGodView(!godView); }

  async function setPlayMode(mode) {
    if (mode !== 'manual' && mode !== 'watch') return;
    if (replay.active) return;
    if (inspect.active) clearInspector();
    playMode = mode;
    Array.prototype.forEach.call(els.modeSeg.querySelectorAll('button'), function (b) {
      b.classList.toggle('on', b.getAttribute('data-mode') === mode);
    });
    document.body.classList.toggle('manual', mode === 'manual');
    if (pendingDecision && mode === 'watch') {
      finishDecision(pendingDecision.ev.recommendAction);
    }
    if (mode === 'manual') {
      if (godView) await applyGodView(false, true);
      toast('上手模式：你坐东家 · 点击手牌出牌', 2200);
    } else {
      if (!godView) await applyGodView(true, true);
      var twoW = stateIsTwoPlayers(game && game.state);
      toast('观战模式：' + (twoW ? '两家' : '四家') + '由 AI 托管', 2000);
    }
    dismissHint();
    Sound.ui();
    updateAnalysis();
  }

  function toggleSound() {
    soundOn = !soundOn;
    Sound.setEnabled(soundOn);
    els.soundBtn.classList.toggle('on', soundOn);
    els.soundBtn.textContent = soundOn ? '音效 开' : '音效';
    if (soundOn) Sound.ui();
  }

  function toggleTeach() {
    teachOn = !teachOn;
    els.teachBtn.classList.toggle('on', teachOn);
    els.teachTip.hidden = !teachOn;
    if (!teachOn && scene) scene.clearHintTile();
    updateAnalysis();
    if (teachOn) {
      toast('教学提示已开启：推荐牌会加金边，左下角有讲解', 2200);
    }
    Sound.ui();
  }

  async function setStreaming(on) {
    if (on && inspect.active) clearInspector();
    streaming = !!on;
    document.body.classList.toggle('streaming', streaming);
    els.streamBar.hidden = !streaming;
    els.streamBtn.classList.toggle('on', streaming);
    if (streaming) {
      dismissHint();
      if (playMode === 'manual') { try { await setPlayMode('watch'); } catch (e) { console.error(e); } }
      updateStream(game ? game.state : null);
    }
    Sound.ui();
  }

  function toggleStream() { setStreaming(!streaming); }

  /* ----------------------------- 规则切换 ----------------------------- */
  function updateVariantUI() {
    els.variantLabel.textContent = variantMeta(currentVariant).label;
    rebuildRuleUI();
  }

  var RULE_ICON = { tuidaohu: '胡', xuezhan: '战', xueliu: '流', jiajiang: '鸡' };
  // 规则模块：每个模块是一个可开关的规则条目；secs 指向规则书里对应的小节标题。
  // 新增玩法：在 VARIANTS 加一项 + 在这里加一组模块；新增规则：在 rules 里按 <b>小节</b>：正文 写一节即可。
  var RULE_MODULES = {
    tuidaohu: [
      { key: 't136', label: '136 张', secs: [], locked: true },
      { key: 'tchow', label: '可吃碰杠', secs: [], locked: true },
      { key: 'tself', label: '点炮/自摸', secs: [], locked: true },
      { key: 'tfan', label: '经典番型', secs: [], locked: true },
      { key: 't13', label: '十三幺', secs: [], locked: true }
    ],
    xuezhan: [
      { key: 'x108', label: '108 张', secs: [], locked: true },
      { key: 'xdq', label: '定缺', secs: [], locked: true },
      { key: 'xnochi', label: '无吃', secs: [], locked: true },
      { key: 'xexit', label: '和牌退出', secs: [], locked: true },
      { key: 'xhuan', label: '换三张（手动）', secs: [] },
      { key: 'xsettle', label: '查花猪/查大叫', secs: [] }
    ],
    xueliu: [
      { key: 'l108', label: '108 张', secs: [], locked: true },
      { key: 'ldq', label: '定缺', secs: [], locked: true },
      { key: 'lgo', label: '和牌继续', secs: [], locked: true },
      { key: 'lmore', label: '可多次和牌', secs: [], locked: true },
      { key: 'lhuan', label: '换三张（手动）', secs: [] },
      { key: 'lsettle', label: '查花猪/查大叫', secs: [] }
    ],
    jiajiang: [
      { key: 'j108', label: '108 张', secs: [], locked: true },
      { key: 'jwild', label: '幺鸡赖子', secs: [], locked: true },
      { key: 'jhuan', label: '换三张（手动）', secs: [] },
      { key: 'jgold', label: '金钩钓', secs: [] },
      { key: 'jhaidi', label: '海底捞/海底炮', secs: [] },
      { key: 'jfly', label: '软碰/软杠', secs: [] },
      { key: 'jsettle', label: '查花猪/查大叫', secs: [] }
    ]
  };
  var RULE_MOD_KEY = 'quejing-rule-modules-v1';
  var ruleModulePrefs = (function () {
    try { return JSON.parse(localStorage.getItem(RULE_MOD_KEY) || '{}') || {}; } catch (e) { return {}; }
  })();
  function ruleModuleOn(variant, key) {
    var mods = RULE_MODULES[variant] || [];
    var mod = null;
    for (var i = 0; i < mods.length; i++) if (mods[i].key === key) { mod = mods[i]; break; }
    if (mod && mod.locked) return true; // 核心规则固定启用
    var st = ruleModulePrefs[variant];
    if (st && st[key] !== undefined) return st[key] !== false;
    return !(mod && mod.defaultOff);
  }
  function setRuleModule(variant, key, on) {
    var mods = RULE_MODULES[variant] || [];
    for (var i = 0; i < mods.length; i++) if (mods[i].key === key && mods[i].locked) return;
    if (!ruleModulePrefs[variant]) ruleModulePrefs[variant] = {};
    ruleModulePrefs[variant][key] = !!on;
    try { localStorage.setItem(RULE_MOD_KEY, JSON.stringify(ruleModulePrefs)); } catch (e) {}
  }
  // v7.0：规则模块 / 封顶 → 引擎开关。固定规则始终开启；只有下列选项可由 UI 控制。
  var RULE_ENGINE_MAP = {
    tuidaohu: {},
    xuezhan: { xhuan: 'huanSanZhang', xsettle: 'settleCheck' },
    xueliu: { lhuan: 'huanSanZhang', lsettle: 'settleCheck' },
    jiajiang: { jhuan: 'huanSanZhang', jgold: 'goldHook', jhaidi: 'haidi', jfly: 'flyClaim', jsettle: 'settleCheck' }
  };
  // 封顶：按玩法读取/保存；默认用 VARIANTS.maxFan。存到 ruleModulePrefs[variant].capValue。
  function ruleCapValue(variant) {
    var meta = VARIANTS[variant] || {};
    var opts = meta.capOptions || [meta.maxFan];
    var st = ruleModulePrefs[variant];
    var v = st && st.capValue != null ? Number(st.capValue) : NaN;
    if (isFinite(v) && opts.indexOf(v) >= 0) return v;
    return meta.maxFan || opts[0] || 0;
  }
  function setRuleCap(variant, value) {
    var meta = VARIANTS[variant] || {};
    var opts = meta.capOptions || [meta.maxFan];
    var v = Number(value);
    if (opts.indexOf(v) < 0) return;
    if (!ruleModulePrefs[variant]) ruleModulePrefs[variant] = {};
    ruleModulePrefs[variant].capValue = v;
    try { localStorage.setItem(RULE_MOD_KEY, JSON.stringify(ruleModulePrefs)); } catch (e) {}
  }
  // 每局开始时调用：把当前规则模块 / 封顶状态同步给四川引擎（下一局生效）。
  function syncRulesToEngine() {
    var fp = friendPrefs || FRIEND_DEFAULTS;
    var out = {
      cap: true, capValue: ruleCapValue(currentVariant),
      baseScore: ruleBaseScore,
      fourWild: true, swapWild: true, qiangGang: true, anGang: true, multiWin: true,
      haidi: true, goldHook: true, flyClaim: true, settleCheck: true, huanSanZhang: true,
      // r21：好友约局 → 引擎开关（规则类下一局生效）
      twoPlayers: currentVariant === 'xuezhan' && !!fp.twoPlayers,
      gangMoney: !!fp.gangMoney,
      selfDrawAddBase: !!fp.selfDrawAddBase,
      tiandiHu: !!fp.tiandiHu,
      diangangHuaPao: !!fp.diangangHuaPao,
      tiRob: !!fp.tiRob
    };
    var map = RULE_ENGINE_MAP[currentVariant] || {};
    Object.keys(map).forEach(function (mk) { out[map[mk]] = ruleModuleOn(currentVariant, mk); });
    try {
      if (window.MJSichuan && window.MJSichuan.setRuleOptions) window.MJSichuan.setRuleOptions(out);
    } catch (e) { console.warn('规则同步失败', e); }
    return out;
  }
  function escRuleAttr(t) {
    return String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  }

  // 解析 variant.rules 为 [{t: 小节标题, b: 正文}]；新规规则书不再做夹江特殊拆节。
  function ruleSectionItems(raw, variantKey) {
    var txt = String(raw || '').replace(/<span class="rn-h">[\s\S]*?<\/span>/, '').trim();
    if (!txt) return [];
    var paras = txt.split(/<br\s*\/?>/i).map(function (x) { return x.trim(); }).filter(Boolean);
    var items = [];
    paras.forEach(function (para) {
      var m = para.match(/^<b>([\s\S]*?)<\/b>\s*[：:]?\s*([\s\S]*)$/);
      items.push({ t: m ? m[1] : '说明', b: m ? m[2] : para });
    });
    return items;
  }

  // 按开关刷新模块 chips、当前玩法标签、以及下方规则小节的显示 / 隐藏。
  function refreshRuleModules() {
    var mods = RULE_MODULES[currentVariant] || [];
    var enabled = mods.filter(function (m) { return ruleModuleOn(currentVariant, m.key); });
    if (els.ruleOptions) {
      Array.prototype.forEach.call(els.ruleOptions.querySelectorAll('.ro-tag[data-mod]'), function (btn) {
        var on = ruleModuleOn(currentVariant, btn.getAttribute('data-mod'));
        btn.classList.toggle('off', !on);
        btn.setAttribute('aria-checked', on ? 'true' : 'false');
      });
      var curCap = ruleCapValue(currentVariant);
      Array.prototype.forEach.call(els.ruleOptions.querySelectorAll('.ro-tag[data-cap]'), function (btn) {
        btn.classList.toggle('on', Number(btn.getAttribute('data-cap')) === curCap);
      });
      Array.prototype.forEach.call(els.ruleOptions.querySelectorAll('.ro-tag[data-base]'), function (btn) {
        btn.classList.toggle('on', Number(btn.getAttribute('data-base')) === ruleBaseScore);
      });
      var cnt = document.getElementById('ruleModuleCount');
      if (cnt) cnt.textContent = '已启用 ' + enabled.length + ' / ' + mods.length;
    }
    if (els.ruleNotes) {
      Array.prototype.forEach.call(els.ruleNotes.querySelectorAll('.rule-sec'), function (sec) {
        var t = sec.getAttribute('data-sec');
        var owners = mods.filter(function (m) { return m.secs.indexOf(t) >= 0; });
        var show = !owners.length || owners.some(function (m) { return ruleModuleOn(currentVariant, m.key); });
        sec.style.display = show ? '' : 'none';
      });
    }
    if (els.ruleCurrentTags) {
      var labels = ['底分 ' + ruleBaseScore + ' 分',
        '封顶 ' + ruleCapValue(currentVariant) + ((VARIANTS[currentVariant] || {}).scoreMode === 'mult' ? ' 倍' : ' 番')].concat(enabled.map(function (m) { return m.label; }));
      els.ruleCurrentTags.innerHTML = labels.length
        ? labels.slice(0, 5).map(function (t) { return '<span class="rm-tag">' + t + '</span>'; }).join('') + (labels.length > 5 ? '<span class="rm-tag rm-more">+' + (labels.length - 5) + ' 项</span>' : '')
        : '<span class="rm-tag rm-more">规则模块全部关闭</span>';
    }
  }

  function rebuildRuleUI() {
    if (!els.ruleGrid) return;
    var keys = ['tuidaohu', 'xuezhan', 'xueliu', 'jiajiang'];
    els.ruleGrid.innerHTML = '';
    keys.forEach(function (k) {
      var m = VARIANTS[k];
      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'rule-card' + (k === currentVariant ? ' on' : '');
      card.dataset.rule = k;
      card.innerHTML = '<span class="rc-icon">' + (RULE_ICON[k] || '牌') + '</span>' +
        '<span class="rc-body"><span class="rc-top"><span class="rc-name">' + m.label + '</span>' +
        (k === currentVariant ? '<span class="rc-on">当前</span>' : '') + '</span>' +
        '<span class="rc-sub">' + m.sub + '</span>' +
        '<span class="rc-desc">' + m.desc + '</span></span>';
      card.addEventListener('click', function () {
        if (k === currentVariant) { closeRules(); return; }
        switchVariant(k);
      });
      els.ruleGrid.appendChild(card);
    });
    var meta = variantMeta(currentVariant);
    var mods = RULE_MODULES[currentVariant] || [];
    if (els.ruleCurrentName) els.ruleCurrentName.textContent = meta.label;
    if (els.ruleOptions) {
      var capOpts = meta.capOptions || [meta.maxFan];
      var curCap = ruleCapValue(currentVariant);
      var baseHtml = '<div class="ro-cap ro-base"><span class="ro-cap-label">底分</span><span class="ro-cap-btns">' + [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(function (n) {
        return '<button type="button" class="ro-tag cap base' + (n === ruleBaseScore ? ' on' : '') + '" data-base="' + n + '" title="底分 ' + n + ' 分（所有收付 ×' + n + '）">' + n + '</button>';
      }).join('') + '</span></div>';
      var capHtml = '';
      if (capOpts.length > 1) {
        capHtml = '<div class="ro-cap"><span class="ro-cap-label">封顶</span><span class="ro-cap-btns">' + capOpts.map(function (c) {
          return '<button type="button" class="ro-tag cap' + (c === curCap ? ' on' : '') + '" data-cap="' + c + '" title="' + (meta.scoreMode === 'mult' ? '封顶倍数' : '封顶番数') + '">' + c + (meta.scoreMode === 'mult' ? ' 倍' : ' 番') + '</button>';
        }).join('') + '</span></div>';
      } else {
        capHtml = '<div class="ro-cap"><span class="ro-cap-label">封顶</span><span class="ro-cap-fixed">固定 ' + curCap + (meta.scoreMode === 'mult' ? ' 倍' : ' 番') + '</span></div>';
      }
      els.ruleOptions.innerHTML = '<div class="ro-head">规则模块 <span id="ruleModuleCount"></span></div>' +
        '<div class="ro-tags">' + mods.map(function (m) {
          var on = ruleModuleOn(currentVariant, m.key);
          return '<button type="button" role="switch" aria-checked="' + (on ? 'true' : 'false') + '" class="ro-tag' + (on ? '' : ' off') + (m.locked ? ' locked' : '') + '"' +
            (m.locked ? ' disabled aria-disabled="true" title="核心规则，本玩法固定启用"' : '') +
            ' data-mod="' + escRuleAttr(m.key) + '"><i></i>' + m.label + '</button>';
        }).join('') + '</div>' + baseHtml + capHtml +
        '<div class="ro-note">带锁的是核心规则，本玩法固定启用；其余开关、底分与封顶在<b>下一局开始时生效</b>。底分 1–10 分，四玩法统一，所有收付（和牌 / 杠钱 / 自摸加底 / 四癞子 / 查花猪 / 查大叫 / 退杠）按底分缩放，番型、倍数与封顶不变。规则书见下方。</div>';
      Array.prototype.forEach.call(els.ruleOptions.querySelectorAll('.ro-tag[data-mod]'), function (btn) {
        btn.addEventListener('click', function (e) {
          e.preventDefault(); e.stopPropagation();
          var key = btn.getAttribute('data-mod'), mod = null;
          mods.forEach(function (m) { if (m.key === key) mod = m; });
          if (!mod || mod.locked) return;
          var on = !ruleModuleOn(currentVariant, key);
          setRuleModule(currentVariant, key, on);
          refreshRuleModules();
          Sound.ui();
          toast((on ? '已启用：' : '已关闭：') + mod.label + ' · 下一局生效');
        });
      });
      Array.prototype.forEach.call(els.ruleOptions.querySelectorAll('.ro-tag[data-cap]'), function (btn) {
        btn.addEventListener('click', function (e) {
          e.preventDefault(); e.stopPropagation();
          var cap = Number(btn.getAttribute('data-cap'));
          setRuleCap(currentVariant, cap);
          refreshRuleModules();
          Sound.ui();
          toast('封顶：' + cap + (meta.scoreMode === 'mult' ? ' 倍' : ' 番') + ' · 下一局生效');
        });
      });
      Array.prototype.forEach.call(els.ruleOptions.querySelectorAll('.ro-tag[data-base]'), function (btn) {
        btn.addEventListener('click', function (e) {
          e.preventDefault(); e.stopPropagation();
          var n = setRuleBaseScore(Number(btn.getAttribute('data-base')));
          refreshRuleModules();
          Sound.ui();
          toast('底分：' + n + ' 分 · 四玩法统一 · 下一局生效');
        });
      });
    }
    if (els.ruleNotes) {
      var items = ruleSectionItems(meta.rules, currentVariant);
      els.ruleNotes.innerHTML = items.length ? items.map(function (it) {
        return '<details class="rule-sec" data-sec="' + escRuleAttr(it.t) + '"><summary><span class="rule-sec-t">' + it.t + '</span><span class="rule-sec-arrow">⌄</span></summary><div class="rule-sec-b">' + it.b + '</div></details>';
      }).join('') : '<div class="rule-empty">暂无规则说明</div>';
    }
    refreshRuleModules();
  }

  function openRules() {
    closeVariantMenu();
    rebuildRuleUI();
    els.rulesModal.hidden = false;
    dismissHint();
    Sound.ui();
  }
  function closeRules() { els.rulesModal.hidden = true; }

  /* ---------- 顶部「夹江 · 幺鸡麻将」→ 直接切换主要玩法 ---------- */
  var variantMenuOpen = false;
  function closeVariantMenu() {
    variantMenuOpen = false;
    if (els.variantMenu) els.variantMenu.hidden = true;
    if (els.variantSwitch) els.variantSwitch.setAttribute('aria-expanded', 'false');
  }
  function openVariantMenu() {
    if (!els.variantMenu || !els.variantSwitch) return;
    var keys = ['tuidaohu', 'xuezhan', 'xueliu', 'jiajiang'];
    els.variantMenu.innerHTML = keys.map(function (k) {
      var m = VARIANTS[k]; var on = k === currentVariant;
      return '<button type="button" role="menuitemradio" aria-checked="' + (on ? 'true' : 'false') + '" class="variant-opt' + (on ? ' on' : '') + '" data-variant="' + k + '">' +
        '<span class="vo-icon">' + (RULE_ICON[k] || '牌') + '</span>' +
        '<span class="vo-body"><span class="vo-name">' + m.label + '</span><span class="vo-sub">' + m.sub + '</span></span>' +
        '<span class="vo-check">' + (on ? '✓' : '') + '</span></button>';
    }).join('');
    els.variantMenu.hidden = false;
    variantMenuOpen = true;
    els.variantSwitch.setAttribute('aria-expanded', 'true');
    var r = els.variantSwitch.getBoundingClientRect();
    var mw = Math.min(340, window.innerWidth - 20);
    els.variantMenu.style.width = mw + 'px';
    var left = Math.max(10, Math.min(window.innerWidth - mw - 10, r.left + r.width / 2 - mw / 2));
    els.variantMenu.style.left = left + 'px';
    els.variantMenu.style.top = Math.round(r.bottom + 8) + 'px';
  }
  function toggleVariantMenu() { if (variantMenuOpen) closeVariantMenu(); else openVariantMenu(); }

  async function switchVariant(key) {
    if (!VARIANTS[key]) return;
    closeVariantMenu();
    closeRules();
    if (key !== 'tuidaohu' && !window.MJSichuan) { toast('四川/夹江幺鸡引擎未加载'); return; }
    if (live.active) liveCleanup();
    if (replay.active) hardExitReplay();
    if (inspect.active) clearInspector();
    closeShapeModal();
    if (els.diceCallout) els.diceCallout.hidden = true;
    if (key === currentVariant) { updateVariantUI(); return; }
    currentVariant = key;
    updateVariantUI();
    matchDone = 0;              // r21：切换玩法 = 开新一场（本场计数归零）
    awaitingNextIsMatchOver = false;
    updateMatchUI();
    gen++;
    cancelPendingDecision();
    if (awaitingNext) { var f = awaitingNext; awaitingNext = null; f(); }
    scene.ticker.clear();
    hideResult();
    els.feed.innerHTML = '';
    feedCount = 0;
    lastLogHtml = '';
    els.eventCount.textContent = '0';
    createGame();
    await beginRound(false);
    toast('已切换玩法：' + variantMeta(key).label + ' · 新开一局', 2400);
    Sound.ui();
  }

  /* ----------------------------- 事件绑定 ----------------------------- */
  /* =========================================================================
   * v6.0：设置 / 主题 / 新手引导 / 更新与诊断
   * ========================================================================= */
  var PREF_KEYS = { ai: 'quejing_ai_level', quality: 'quejing_quality', theme: 'quejing_theme' };
  var uiPrefs = { ai: 'standard', quality: 'auto', theme: 'jade' };
  var GUIDE_STEPS = [
    { title: '① 先认识目标：定缺 → 打牌 → 和牌', body:
      '<p>四川麻将用万 / 条 / 筒 108 张，<b>不能吃</b>，可以碰、杠、胡。</p>' +
      '<p>血战到底 / 血流成河 / 夹江幺鸡开局先<b>手动换三张</b>：上手会在弹窗里点选 3 张换出（血战、夹江必须同花色，夹江幺鸡不参与；血流任意 3 张）；电脑座位自动按推荐选牌。换完再<b>定缺</b>。</p>' +
      '<p>开局先选一门<b>定缺</b>：它就是你本局不要的花色。手上有缺门牌时必须先打掉；和牌时手里不能剩缺门牌。</p>' +
      '<p>夹江幺鸡玩法里，<b>一条是幺鸡（赖子）</b>：可以代替任意牌组成和牌，还能用来软碰 / 软杠，所以别乱打。</p>' +
      '<div class="guide-tip">左上角「? / 玩法名」可以随时换玩法；右上「规则」有完整规则和计算说明。</div>' },
    { title: '② 看懂牌局分析：向听、进张、缺张', body:
      '<p>左下「牌局分析」是 AI 实时读牌：</p><ul>' +
      '<li><b>向听</b>：离听牌还差几手，数字越小越接近；<b>听牌</b>表示已经可以胡。</li>' +
      '<li><b>进张</b>：还能摸到多少张有效牌（已经扣掉桌面上看得见的牌）。</li>' +
      '<li><b>缺张</b>：还有几张定缺牌没打完——没清完缺之前先不要想着胡。</li></ul>' +
      '<p>「AI 建议」会告诉你这一手推荐打哪张；右下「实时解说」记录每一手发生了什么。点解说里的任意一步，可以只读回溯到那一步的操作，再点「返回当前」回到牌局。</p>' },
    { title: '③ 亲手打：观战 ↔ 上手', body:
      '<p>顶部「观战」是 AI 自动打（四家，或 2 人血战的两家）；切到 <b>「上手」</b>，你坐东家，轮到你时底部会出现决策条。</p>' +
      '<p>点一张手牌可以看张数 / 概率 / AI 讲解，<b>再点一次同一张就是打出</b>；也可以直接点底部牌名按钮。</p>' +
      '<p>不想自己选就点「让 AI 打」；想暂停看牌，按底部「暂停」或空格。</p>' +
      '<div class="guide-tip">底部「单步 / 下一局 / 自动连播」可以控制节奏，随时调整。</div>' },
    { title: '④ 碰 / 杠 / 胡 / 过，还有幺鸡飞牌', body:
      '<p>别人打出一张牌，如果你能胡 / 杠 / 碰，底部会弹出选项；操作优先级：<b>胡 ＞ 硬杠 ＞ 硬碰 ＞ 软杠 ＞ 软碰</b>（四川无吃）。</p>' +
      '<p>夹江幺鸡的<b>软碰 / 软杠</b>会用癞子补足：软碰最多 1 癞、软杠最多 2 癞；<b>AI 一次最多只用 1 张癞子</b>，需要 2 张癞子的软杠只会留给你手动选择，AI 绝不一次拿 2/3 张幺鸡去碰杠。</p>' +
      '<p>夹江<b>提牌抢胡</b>：提牌换进副露的真牌若可被对手和牌，会弹出「提牌 · 可抢胡」响应条，只可 <b>胡 / 过</b>（可一炮多响）；抢胡成立时提牌者付分、和牌记为 抢胡。</p>' +
      '<p>点底部「AI 建议 · 看对比 / 为什么」可以打开逐项对比；<b>对比里的每一行都可以直接点</b>来胡 / 杠 / 碰 / 过。</p>' },
    { title: '⑤ 和牌组合、牌型与复盘', body:
      '<p>点「进张 · 牌型」或 AI 建议卡片，可以看完整和牌组合、番型、幺鸡拆解；手机横屏里是<b>单列全宽、上下滑动</b>查看。</p>' +
      '<p>顶部「复盘」可以逐步看重播、导入 / 导出牌谱；「直播」是干净的牌桌 + 解说画面；「教学」会高亮推荐牌。</p>' +
      '<p>一局结束的结算卡会给出<b>本局复盘评分</b>：你的决策与 AI 建议的一致率、每次不一致的进张损失。</p>' },
    { title: '⑥ 设置、难度、画质与更新', body:
      '<p>顶部「设置」里可以调：</p><ul>' +
      '<li><b>AI 设置</b>：设置里分「AI 难度 · 上手」与「AI 强度 · 观战」两栏，均按东/南/西/北四座设置。上手：东家（AI 建议）默认标准，其余默认标准，选强度同时切换该座行牌与 AI 分析深度；观战：每局默认随机，逐座选择 每局随机 / 新手 / 标准 / 高手，并显示本局实际档位（固定档即时生效并保持，随机座位每局重抽）；牌桌不再显示 AI 强度控件；</li>' +
      '<li><b>画质 / 省电</b>：低耗模式降低渲染像素比，卡顿或省电时用；</li>' +
      '<li><b>界面主题</b>：翡翠 / 夜蓝 / 暖檀；</li>' +
      '<li><b>好友约局</b>：本场局数 4/8/16/32（打满自动停下，点「再来一场」开新一场）；单机音效由顶部「音效」开关控制；人数 4 / 2（2 人仅血战，任意一家和牌立即结算）；血战/血流/夹江三种玩法的换三张开关（手动选牌，默认开）；血战 刮风下雨 / 自摸加底 / 天地胡；夹江 点杠花当自摸 / 当点炮、提牌可抢胡；规则类选项下一局生效；</li>' +
      '<li><b>规则与底分/封顶</b>：规则 →「规则模块」可开关换三张（手动）/ 海底 / 软副露等，与好友约局里的换三张是同一个开关；底分 1–10 分任选（四玩法统一，所有收付按底分缩放）；封顶可选（夹江 5/6/7 番、血战 20/64/128/256 倍）；均下一局生效；</li>' +
      '<li><b>检查更新 / 清缓存重载 / 复制诊断信息</b>：iPad 主屏幕旧版本也能一键处理；</li></ul>' +
      '<p>一局打完后点「复制战绩」可以把比分和评分分享给朋友。</p>' +
      '<div class="guide-tip">遇到布局或加载问题：设置 →「复制诊断信息」发给开发者即可。</div>' }
  ];
  var guideIdx = 0;

  function lsGet(k, def) { try { var v = localStorage.getItem(k); return v == null ? def : v; } catch (e) { return def; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  function applyTheme(theme) {
    if (['jade', 'night', 'amber'].indexOf(theme) < 0) theme = 'jade';
    uiPrefs.theme = theme;
    document.documentElement.setAttribute('data-theme', theme);
    try { var mt = document.querySelector('meta[name="theme-color"]'); if (mt) mt.setAttribute('content', theme === 'night' ? '#061226' : (theme === 'amber' ? '#140d07' : '#06110d')); } catch (e) {}
  }
  function applyAILevel(level) {
    if (['novice', 'standard', 'expert'].indexOf(level) < 0) level = 'standard';
    uiPrefs.ai = level;
    try { if (window.MJSichuan && MJSichuan.setAIDifficulty) MJSichuan.setAIDifficulty(level); } catch (e) {}
  }
  function applyQualityLevel(q) {
    if (['auto', 'high', 'low'].indexOf(q) < 0) q = 'auto';
    uiPrefs.quality = q;
    try { if (scene && typeof scene.setQuality === 'function') scene.setQuality(q); } catch (e) {}
  }

  /* ----------------------------- r21：好友约局设置交互 ----------------------------- */
  // 换三张：三玩法各自绑定到规则书里同一个模块开关（xhuan / lhuan / jhuan），避免两处状态不同步。
  var HUAN_MOD_KEY = { xuezhan: 'xhuan', xueliu: 'lhuan', jiajiang: 'jhuan' };
  var FRIEND_NOTE_BASE = '单机音效由顶部「音效」开关控制。局数立即生效；换三张（血战 / 血流 / 夹江，默认开，手动选牌）与规则书里的规则模块是同一个开关；底分在「规则」里设 1–10 分；人数（仅血战）、刮风下雨、自摸加底、天地胡、点杠花、提牌抢胡在下一局开始时生效。';
  function friendValOf(key, el) {
    if (!friendPrefs) return '';
    if (key === 'matchTotal') return String(friendPrefs.matchTotal);
    if (key === 'twoPlayers') return friendPrefs.twoPlayers ? '2' : '4';
    if (key === 'huan') {
      var v = el && el.getAttribute ? el.getAttribute('data-huan-variant') : null;
      var mk = HUAN_MOD_KEY[v];
      return (mk && ruleModuleOn(v, mk)) ? '1' : '0';
    }
    if (key === 'gangMoney' || key === 'selfDrawAddBase' || key === 'tiandiHu' || key === 'diangangHuaPao' || key === 'tiRob') {
      return friendPrefs[key] ? '1' : '0';
    }
    return '';
  }
  function refreshFriendChips() {
    var box = document.getElementById('friendSec');
    if (!box) return;
    Array.prototype.forEach.call(box.querySelectorAll('button[data-friend]'), function (b) {
      var key = b.getAttribute('data-friend');
      var on = b.getAttribute('data-val') === friendValOf(key, b);
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var note = document.getElementById('friendNote');
    if (note) note.textContent = FRIEND_NOTE_BASE;
  }
  function applyFriendChange(key, val, btn) {
    if (!friendPrefs) return;
    // 换三张：血战 / 血流 / 夹江 三玩法各自开关（同一来源 = 规则模块）
    if (key === 'huan') {
      var v = btn && btn.getAttribute ? btn.getAttribute('data-huan-variant') : null;
      var mk = HUAN_MOD_KEY[v];
      if (!mk) return;
      var on = val === '1';
      setRuleModule(v, mk, on);
      refreshRuleModules();
      refreshFriendChips();
      Sound.ui();
      toast(({ xuezhan: '血战', xueliu: '血流', jiajiang: '夹江' }[v] || v) + '换三张：' + (on ? '开启（手动选牌）' : '关闭') + ' · 下一局生效');
      return;
    }
    if (key === 'matchTotal') {
      var m = Number(val);
      if ([4, 8, 16, 32].indexOf(m) < 0) return;
      friendPrefs.matchTotal = m;
      saveFriendPrefs();
      refreshFriendChips();
      updateMatchUI();
      // 结果卡等待中：目标变化后同步按钮 / 文案 / 自动连播
      if (awaitingNext && awaitingNextIsMatchOver && !isMatchOver()) {
        if (autoNext) {
          var r = awaitingNext;
          awaitingNext = null;
          awaitingNextIsMatchOver = false;
          r();
          Sound.ui();
          return;
        }
        awaitingNextIsMatchOver = false;
      } else if (awaitingNext && !awaitingNextIsMatchOver && isMatchOver()) {
        awaitingNextIsMatchOver = true;
      }
      refreshResultMatchText();
      Sound.ui();
      toast('本场局数：' + m + ' 局' + (isMatchOver() ? '（已达标，可「再来一场」）' : ''));
      return;
    }
    if (key === 'twoPlayers') {
      var two = val === '2';
      friendPrefs.twoPlayers = two;
      var otherVariant = currentVariant !== 'xuezhan';
      saveFriendPrefs();
      refreshFriendChips();
      Sound.ui();
      toast('人数：' + (two ? '2 人（仅血战 · 任意一家和牌立即结算）' : '4 人') +
        (two && otherVariant ? ' · 当前玩法不受影响' : '') + ' · 下一局生效');
      return;
    }
    if (key === 'gangMoney' || key === 'selfDrawAddBase' || key === 'tiandiHu' || key === 'diangangHuaPao' || key === 'tiRob') {
      friendPrefs[key] = val === '1';
      saveFriendPrefs();
      refreshFriendChips();
      Sound.ui();
      var labelMap = { gangMoney: '刮风下雨', selfDrawAddBase: '自摸加底', tiandiHu: '天地胡', diangangHuaPao: '点杠花', tiRob: '提牌抢胡' };
      var onTxt = key === 'diangangHuaPao'
        ? (friendPrefs[key] ? '当点炮' : '当自摸')
        : (key === 'tiRob' ? (friendPrefs[key] ? '可抢胡' : '不可抢胡') : (friendPrefs[key] ? '开启' : '关闭'));
      var onlyTxt = (key === 'gangMoney' || key === 'selfDrawAddBase' || key === 'tiandiHu') ? '（仅血战生效）' : '（仅夹江生效）';
      toast((labelMap[key] || key) + '：' + onTxt + onlyTxt + ' · 下一局生效');
    }
  }

  function refreshSettingsChips() {
    function mark(boxId, attr, cur) {
      var box = document.getElementById(boxId); if (!box) return;
      Array.prototype.forEach.call(box.querySelectorAll('button[' + attr + ']'), function (b) {
        b.classList.toggle('on', b.getAttribute(attr) === cur);
      });
    }
    refreshAIUI();
    mark('qualityChips', 'data-q', uiPrefs.quality);
    mark('themeChips', 'data-theme', uiPrefs.theme);
    refreshFriendChips();
    var sv = document.getElementById('settingsVersion');
    if (sv) {
      var isIpad = location.pathname.indexOf('/ipad/') >= 0;
      sv.textContent = '版本 r21 · ' + (isIpad ? 'iPad 版' : '手机/通用版') + ' · ' + (navigator.onLine ? '在线' : '离线');
    }
  }

  async function collectDiagnostics() {
    var lines = [];
    var ver = (document.querySelector('.loading-ver') || {}).textContent || '未知';
    var isIpad = location.pathname.indexOf('/ipad/') >= 0;
    var swTxt = '未注册 / 不支持';
    var cacheTxt = '无';
    try {
      if ('serviceWorker' in navigator) {
        var reg = await navigator.serviceWorker.getRegistration();
        if (reg && reg.active) swTxt = reg.active.scriptURL.split('/').pop() + ' · ' + reg.active.state + (reg.waiting ? ' · waiting' : '');
        else if (reg) swTxt = '注册中 / 无 active';
      }
    } catch (e) { swTxt = '读取失败: ' + (e.message || e); }
    try { if ('caches' in window) cacheTxt = (await caches.keys()).join(', ') || '无'; } catch (e) {}
    var vv = window.visualViewport;
    var dpr = window.devicePixelRatio || 1;
    var glTxt = '—';
    try { if (window.__MJ__ && window.__MJ__.scene) glTxt = window.__MJ__.scene.softwareGL ? '软件渲染' : '硬件 / 未知'; } catch (e) {}
    lines.push('版本: ' + ver + ' · ' + (isIpad ? 'iPad 版' : '手机/通用版'));
    lines.push('页面: ' + location.protocol + '//' + location.host + location.pathname);
    lines.push('UA: ' + navigator.userAgent);
    lines.push('视口: ' + window.innerWidth + '×' + window.innerHeight + ' · DPR ' + dpr + ' · visualViewport ' + (vv ? Math.round(vv.width) + '×' + Math.round(vv.height) + ' @' + (+vv.scale).toFixed(2) : '—'));
    lines.push('显示模式: ' + (window.matchMedia && matchMedia('(display-mode: standalone)').matches ? 'standalone' : 'browser') + ' · 在线: ' + (navigator.onLine ? '是' : '否'));
    lines.push('SW: ' + swTxt + ' · cache: ' + cacheTxt);
    lines.push('WebGL: ' + glTxt + ' · 牌面数据: ' + ((window.MJ_TILE_DATA && window.MJ_TILE_DATA.length) || 0) + ' · 错误: ' + ((window.__MJ_ERRORS && window.__MJ_ERRORS.length) || 0));
    try {
      (window.__MJ_ERRORS || []).slice(-5).forEach(function (e) {
        lines.push('· [' + e.type + '] ' + String(e.message || '').slice(0, 180) + (e.source ? ' @' + e.source + ':' + (e.line || 0) : ''));
      });
    } catch (e) {}
    return lines.join('\n');
  }

  async function refreshDiagnostics() {
    var box = document.getElementById('diagInfo');
    if (!box) return;
    box.textContent = '正在收集诊断信息…';
    try { box.textContent = await collectDiagnostics(); } catch (e) { box.textContent = '收集失败：' + (e.message || e); }
  }

  function renderGuide() {
    var stp = GUIDE_STEPS[guideIdx] || GUIDE_STEPS[0];
    var k = document.getElementById('guideKicker'), t = document.getElementById('guideTitle'), b = document.getElementById('guideBody'), dots = document.getElementById('guideDots');
    if (k) k.textContent = '新手引导 · ' + (guideIdx + 1) + ' / ' + GUIDE_STEPS.length;
    if (t) t.textContent = stp.title;
    if (b) b.innerHTML = stp.body;
    if (dots) {
      var h = '';
      for (var i = 0; i < GUIDE_STEPS.length; i++) h += '<span class="guide-dot' + (i === guideIdx ? ' on' : '') + '"></span>';
      dots.innerHTML = h;
    }
    var prev = document.getElementById('guidePrev'), next = document.getElementById('guideNext');
    if (prev) prev.disabled = guideIdx === 0;
    if (next) next.textContent = guideIdx === GUIDE_STEPS.length - 1 ? '开始体验' : '下一步';
  }
  function openGuide(idx) {
    guideIdx = Math.max(0, Math.min(GUIDE_STEPS.length - 1, idx || 0));
    var gm = document.getElementById('guideModal');
    if (gm) gm.hidden = false;
    renderGuide();
    Sound.ui();
  }
  function closeGuide() {
    var gm = document.getElementById('guideModal');
    if (gm) gm.hidden = true;
    lsSet('quejing_guide_seen', '1');
  }
  function maybeGuideHint() {
    try {
      if (lsGet('quejing_guide_seen', '')) return;
      if (lsGet('quejing_guide_hint_shown', '')) return;
      lsSet('quejing_guide_hint_shown', '1');
    } catch (e) { return; }
    setTimeout(function () { toast('第一次玩？点顶部「设置」→「新手引导」6 步上手', 4600); }, 1400);
  }

  function setupV6UI(qs) {
    var q = qs && qs.get('quality');
    var th = lsGet(PREF_KEYS.theme, 'jade');
    uiPrefs.quality = q && ['auto', 'high', 'low'].indexOf(q) >= 0 ? q : (['auto', 'high', 'low'].indexOf(lsGet(PREF_KEYS.quality, 'auto')) >= 0 ? lsGet(PREF_KEYS.quality, 'auto') : 'auto');
    uiPrefs.theme = ['jade', 'night', 'amber'].indexOf(th) >= 0 ? th : 'jade';
    loadAIPrefs();
    loadBaseScore();
    applyTheme(uiPrefs.theme);
    syncAILevelsToEngine();
    applyQualityLevel(uiPrefs.quality);
    refreshSettingsChips();
    refreshAIUI();

    var settingsModal = document.getElementById('settingsModal');
    var guideModal = document.getElementById('guideModal');
    // r21：设置弹窗 UI —— 粘性顶栏 + 分区导航；只影响滚动与高亮，不改任何设置逻辑。
    var settingsCard = settingsModal ? settingsModal.querySelector('.settings-card') : null;
    var settingsTop = document.getElementById('settingsTop');
    var settingsNav = document.getElementById('setNav');
    var setNavChips = settingsNav ? Array.prototype.slice.call(settingsNav.querySelectorAll('[data-set-jump]')) : [];
    var setNavLockUntil = 0;
    function markSetNav(id) {
      for (var i = 0; i < setNavChips.length; i++) {
        var on = setNavChips[i].getAttribute('data-set-jump') === id;
        setNavChips[i].classList.toggle('on', on);
        if (on) setNavChips[i].setAttribute('aria-current', 'true');
        else setNavChips[i].removeAttribute('aria-current');
      }
    }
    function syncSetNav() {
      if (!settingsModal || settingsModal.hidden || !settingsCard || !settingsTop || !setNavChips.length) return;
      // 点击分区导航后的平滑滚动期间/短尾期保留所点的高亮（底部分区无法顶到粘性栏下时不串到相邻项）。
      if (Date.now() < setNavLockUntil) return;
      var cardRect = settingsCard.getBoundingClientRect();
      var offset = settingsTop.offsetHeight + 26;
      var active = setNavChips[0].getAttribute('data-set-jump');
      for (var i = 0; i < setNavChips.length; i++) {
        var sec = document.getElementById(setNavChips[i].getAttribute('data-set-jump'));
        if (sec && sec.getBoundingClientRect().top - cardRect.top <= offset) active = setNavChips[i].getAttribute('data-set-jump');
      }
      if (settingsCard.scrollTop + settingsCard.clientHeight >= settingsCard.scrollHeight - 2) {
        active = setNavChips[setNavChips.length - 1].getAttribute('data-set-jump');
      }
      markSetNav(active);
    }
    function jumpToSetSection(id) {
      if (!settingsCard) return;
      var target = document.getElementById(id);
      if (!target) return;
      var offset = (settingsTop ? settingsTop.offsetHeight : 0) + 12;
      var y = target.getBoundingClientRect().top - settingsCard.getBoundingClientRect().top + settingsCard.scrollTop - offset;
      markSetNav(id);
      setNavLockUntil = Date.now() + 1300;
      try { settingsCard.scrollTo({ top: Math.max(0, y), behavior: 'smooth' }); }
      catch (e) { settingsCard.scrollTop = Math.max(0, y); }
    }
    if (settingsNav) settingsNav.addEventListener('click', function (e) {
      var chip = e.target && e.target.closest ? e.target.closest('[data-set-jump]') : null;
      if (!chip) return;
      jumpToSetSection(chip.getAttribute('data-set-jump'));
      Sound.ui();
    });
    if (settingsCard) {
      var navTick = false;
      var releaseSetNavLock = function () { setNavLockUntil = 0; };
      ['wheel', 'touchstart', 'pointerdown'].forEach(function (ev) {
        settingsCard.addEventListener(ev, releaseSetNavLock, { passive: true });
      });
      settingsCard.addEventListener('scroll', function () {
        if (navTick) return;
        navTick = true;
        window.requestAnimationFrame(function () { navTick = false; syncSetNav(); });
      }, { passive: true });
    }
    function openSettings() {
      closeVariantMenu();
      if (settingsModal) settingsModal.hidden = false;
      if (settingsCard) settingsCard.scrollTop = 0;
      setNavLockUntil = 0;
      markSetNav('aiSec');
      refreshSettingsChips();
      refreshAIUI();
      refreshDiagnostics();
      syncSetNav();
      Sound.ui();
    }
    function closeSettings() { if (settingsModal) settingsModal.hidden = true; }
    var sbtn = document.getElementById('settingsBtn');
    if (sbtn) sbtn.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); openSettings(); });
    var sclose = document.getElementById('settingsClose');
    if (sclose) sclose.addEventListener('click', closeSettings);
    if (settingsModal) settingsModal.addEventListener('click', function (e) { if (e.target === settingsModal) closeSettings(); });
    if (guideModal) guideModal.addEventListener('click', function (e) { if (e.target === guideModal) closeGuide(); });

    var aiBox = document.getElementById('aiLevelChips');
    if (aiBox) aiBox.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('button[data-ai]'); if (!b) return;
      var lv = b.getAttribute('data-ai');
      var seat = Number(b.getAttribute('data-ai-seat'));
      if (AI_KEYS.indexOf(lv) < 0 || !(seat >= 0 && seat < 4)) return;
      aiSeatPrefs[seat] = lv;
      saveAISeatPrefs();
      uiPrefs.ai = aiSeatPrefs[0];
      if (playMode !== 'watch') aiActual[seat] = lv;
      applyAILevelsNow();
      refreshSettingsChips();
      Sound.ui();
      toast(AI_SEAT_NAMES[seat] + ' AI 难度：' + AI_LABELS[lv] + (playMode === 'watch' ? '（上手档位；观战强度见 设置 → AI 强度 · 观战）' : ' · 即时生效'));
    });
    // r21：观战 AI 强度控件已移入「设置 → AI 强度 · 观战」；固定档即时生效，随机座位则本局重抽。
    var aiWatchBox = document.getElementById('aiWatchBox');
    if (aiWatchBox) {
      aiWatchBox.addEventListener('change', function (e) {
        var sel = e.target && e.target.closest ? e.target.closest('select[data-ai-watch]') : null;
        if (!sel) return;
        var p = Number(sel.getAttribute('data-ai-watch'));
        var mode = sel.value;
        if (!(p >= 0 && p < 4)) return;
        if (mode !== 'random' && AI_KEYS.indexOf(mode) < 0) mode = 'random';
        aiWatchPrefs[p] = mode;
        saveAIWatchPrefs();
        // 与 r21 观战面板的可见范围保持一致：仅正常观战行牌中即时生效；
        // 上手、复盘、直播清屏、实时接入时只保存偏好（r21 设置入口始终可用）。
        if (playMode === 'watch' && !replay.active && !streaming && !live.active) {
          aiActual[p] = mode === 'random' ? randomAILevel() : mode;
          applyAILevelsNow();
          toast(AI_SEAT_NAMES[p] + ' 观战 AI 强度：' + AI_WATCH_LABELS[mode] + (mode === 'random' ? '（本局 ' + AI_LABELS[aiActual[p]] + '）' : ' · 即时生效'));
        } else {
          refreshAIUI();
          toast('观战 AI 强度已保存：' + AI_WATCH_LABELS[mode] + (mode === 'random' ? '（每局随机）' : '（观战开局生效）'));
        }
      });
    }
    // r21：点击实时解说条目 → 只读回溯到那一步；回溯条 ◀ ▶ / 返回当前
    function onFeedStepClick(row) {
      if (!row) return;
      var idx = Number(row.getAttribute('data-ev'));
      if (!isFinite(idx) || idx <= 0) return;
      Sound.ui();
      if (replay.active) {
        if (replay.feedReview) replaySeek(idx);
        return;
      }
      enterFeedReview(idx);
    }
    if (els.feed) {
      els.feed.addEventListener('click', function (e) {
        var row = e.target && e.target.closest ? e.target.closest('.fi[data-ev]') : null;
        if (row) onFeedStepClick(row);
      });
      els.feed.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        var row = e.target && e.target.closest ? e.target.closest('.fi[data-ev]') : null;
        if (!row) return;
        e.preventDefault();
        onFeedStepClick(row);
      });
    }
    var frPrev = document.getElementById('feedReviewPrev');
    var frNext = document.getElementById('feedReviewNext');
    var frExit = document.getElementById('feedReviewExit');
    if (frPrev) frPrev.addEventListener('click', function () { Sound.ui(); replaySeek(replay.index - 1); });
    if (frNext) frNext.addEventListener('click', function () { Sound.ui(); replaySeek(replay.index + 1); });
    if (frExit) frExit.addEventListener('click', function () { Sound.ui(); exitFeedReview(); });

    var qBox = document.getElementById('qualityChips');
    if (qBox) qBox.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('button[data-q]'); if (!b) return;
      var qv = b.getAttribute('data-q'); applyQualityLevel(qv); lsSet(PREF_KEYS.quality, qv); refreshSettingsChips(); Sound.ui();
      toast('画质：' + ({ auto: '自动', high: '高清', low: '低耗' })[qv]);
    });
    var thBox = document.getElementById('themeChips');
    if (thBox) thBox.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('button[data-theme]'); if (!b) return;
      var tv = b.getAttribute('data-theme'); applyTheme(tv); lsSet(PREF_KEYS.theme, tv); refreshSettingsChips(); Sound.ui();
      toast('界面主题：' + ({ jade: '翡翠', night: '夜蓝', amber: '暖檀' })[tv]);
    });
    // r21：好友约局（局数 / 人数 / 换三张 / 血战规则 / 夹江规则）
    var friendSec = document.getElementById('friendSec');
    if (friendSec) friendSec.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('button[data-friend]') : null;
      if (!b) return;
      e.preventDefault();
      applyFriendChange(b.getAttribute('data-friend'), b.getAttribute('data-val'), b);
    });
    var guideOpen = document.getElementById('guideOpen');
    if (guideOpen) guideOpen.addEventListener('click', function () { closeSettings(); openGuide(0); });
    var rulesOpen2 = document.getElementById('rulesOpen2');
    if (rulesOpen2) rulesOpen2.addEventListener('click', function () { closeSettings(); openRules(); });
    var gclose = document.getElementById('guideClose');
    if (gclose) gclose.addEventListener('click', closeGuide);
    var gprev = document.getElementById('guidePrev');
    if (gprev) gprev.addEventListener('click', function () { if (guideIdx > 0) { guideIdx--; renderGuide(); Sound.ui(); } });
    var gnext = document.getElementById('guideNext');
    if (gnext) gnext.addEventListener('click', function () {
      if (guideIdx < GUIDE_STEPS.length - 1) { guideIdx++; renderGuide(); Sound.ui(); }
      else { closeGuide(); Sound.ui(); toast('祝你手气旺旺，先开一局吧！'); }
    });

    var checkBtn = document.getElementById('checkUpdateBtn');
    if (checkBtn) checkBtn.addEventListener('click', async function () {
      if (!('serviceWorker' in navigator)) { toast('当前环境不支持 Service Worker（请用 https 打开）'); return; }
      try {
        var reg = await navigator.serviceWorker.getRegistration();
        if (!reg) { toast('还没有注册离线更新，刷新页面后重试'); return; }
        toast('正在检查更新…', 1200);
        await reg.update();
        var nw = reg.waiting || reg.installing;
        if (nw) {
          try { nw.postMessage({ type: 'SKIP_WAITING' }); } catch (e) {}
          toast('发现新版本，正在应用…', 2000);
        } else {
          toast('已是最新版本（' + ((document.querySelector('.loading-ver') || {}).textContent || 'r21') + '）', 2200);
        }
        setTimeout(refreshDiagnostics, 700);
      } catch (e) { toast('检查更新失败：' + (e.message || e), 2800); }
    });
    var clearBtn = document.getElementById('clearCacheBtn');
    if (clearBtn) clearBtn.addEventListener('click', async function () {
      try {
        if ('caches' in window) { var ks = await caches.keys(); await Promise.all(ks.map(function (k) { return caches.delete(k); })); }
        if ('serviceWorker' in navigator) { var rs = await navigator.serviceWorker.getRegistrations(); await Promise.all(rs.map(function (r) { return r.unregister(); })); }
      } catch (e) {}
      toast('离线缓存已清空，正在重新加载最新版本…', 1800);
      setTimeout(function () { location.reload(); }, 450);
    });
    var copyDiagBtn = document.getElementById('copyDiagBtn');
    if (copyDiagBtn) copyDiagBtn.addEventListener('click', async function () {
      try { copyText(await collectDiagnostics()); } catch (e) { toast('诊断信息收集失败'); }
    });
    var surrenderBtn = document.getElementById('surrenderBtn');
    if (surrenderBtn) surrenderBtn.addEventListener('click', function () {
      Sound.ui();
      if (!game || currentVariant === 'tuidaohu') { toast('认输仅支持四川血战 / 血流 / 夹江'); return; }
      if (playMode !== 'manual') { toast('观战模式由 AI 操作；认输仅上手模式可用'); return; }
      var spl = game.state && game.state.players && game.state.players[0];
      if (!spl || spl.won || spl.surrendered) { toast('本局已结束或已认输'); return; }
      if (pendingDecision) { toast('请先完成当前操作，再认输'); return; }
      var okConfirm = true;
      try { okConfirm = window.confirm('确认认输本局？认输后不再摸打，并按规则参与结算。'); } catch (e) { okConfirm = true; }
      if (!okConfirm) return;
      try {
        if (game.surrender(0)) {
          closeSettings();
          addFeed('info', whoHtml(0) + ' 认输本局');
          toast('已认输本局');
        }
      } catch (e) { toast('认输失败：' + (e.message || e)); }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (guideModal && !guideModal.hidden) { e.preventDefault(); closeGuide(); return; }
      if (settingsModal && !settingsModal.hidden) { e.preventDefault(); closeSettings(); }
    });
  }

  function bindUI() {
    els.playBtn.addEventListener('click', function () { setPaused(!paused); Sound.ui(); });
    els.stepBtn.addEventListener('click', stepForward);

    els.speedRange.addEventListener('input', function () { setSpeed(+els.speedRange.value); });
    els.replaySpeedRange.addEventListener('input', function () { setSpeed(+els.replaySpeedRange.value); });

    els.nextBtn.addEventListener('click', requestNextRound);
    if (els.resNextBtn) els.resNextBtn.addEventListener('click', requestNextRound);
    var resShareBtnEl = document.getElementById('resShareBtn');
    if (resShareBtnEl) resShareBtnEl.addEventListener('click', function () { Sound.ui(); copyText(buildShareText()); });

    els.autoChk.addEventListener('change', function () {
      autoNext = els.autoChk.checked;
      Sound.ui();
      if (autoNext && awaitingNext && !awaitingNextIsMatchOver) {
        var r = awaitingNext;
        awaitingNext = null;
        r();
      } else {
        setResultAutoText();
      }
    });

    els.viewSeg.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-view]');
      if (!b) return;
      setView(b.getAttribute('data-view'));
    });
    els.orbitBtn.addEventListener('click', toggleOrbit);
    els.godBtn.addEventListener('click', function () { toggleGod(); });
    els.soundBtn.addEventListener('click', toggleSound);

    // v2
    els.modeSeg.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-mode]');
      if (!b) return;
      setPlayMode(b.getAttribute('data-mode'));
    });
    els.replayBtn.addEventListener('click', function () { Sound.ui(); openReplayCurrent(); });
    els.streamBtn.addEventListener('click', function () { toggleStream(); });
    els.teachBtn.addEventListener('click', toggleTeach);
    els.ruleBtn.addEventListener('click', openRules);
    if (els.variantSwitch) els.variantSwitch.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation(); toggleVariantMenu(); Sound.ui();
    });
    if (els.variantMenu) els.variantMenu.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('.variant-opt') : null;
      if (!b) return;
      e.preventDefault(); e.stopPropagation();
      var k = b.getAttribute('data-variant');
      closeVariantMenu();
      if (k && k !== currentVariant) switchVariant(k);
    });
    document.addEventListener('click', function (e) {
      if (!variantMenuOpen) return;
      if (e.target && e.target.closest && (e.target.closest('#variantMenu') || e.target.closest('#variantSwitch'))) return;
      closeVariantMenu();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && variantMenuOpen) { closeVariantMenu(); }
    });
    window.addEventListener('resize', closeVariantMenu);
    window.addEventListener('orientationchange', function () { closeVariantMenu(); });
    els.rulesClose.addEventListener('click', closeRules);
    els.rulesModal.addEventListener('click', function (e) { if (e.target === els.rulesModal) closeRules(); });
    els.dingqueModal.addEventListener('click', function (e) {
      // 定缺必须选一个，点遮罩不关闭
    });
    // r21：手动换三张弹窗（必须选满 3 张确认，点遮罩 / Esc 不关闭）
    if (els.huanTiles) els.huanTiles.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('[data-huan-idx]') : null;
      if (!b) return;
      e.preventDefault();
      huanClickTile(+b.getAttribute('data-huan-idx'));
    });
    if (els.huanRecBtn) els.huanRecBtn.addEventListener('click', function (e) { e.preventDefault(); huanApplyRecommend(); });
    if (els.huanClearBtn) els.huanClearBtn.addEventListener('click', function (e) { e.preventDefault(); huanClear(); });
    if (els.huanConfirmBtn) els.huanConfirmBtn.addEventListener('click', function (e) { e.preventDefault(); huanConfirm(); });
    if (els.huanModal) els.huanModal.addEventListener('click', function (e) {
      // 换三张必须选 3 张：点遮罩不关闭，避免误触跳过
    });

    els.replayExit.addEventListener('click', function () { Sound.ui(); exitReplay(true); });
    els.replayPrev.addEventListener('click', function () { Sound.ui(); replaySeek(replay.index - 1); });
    els.replayNext.addEventListener('click', function () { Sound.ui(); replaySeek(replay.index + 1); });
    els.replayPlay.addEventListener('click', function () { Sound.ui(); replayTogglePlay(); });
    els.replayRange.addEventListener('change', function () { replaySeek(+els.replayRange.value); });
    els.replaySample.addEventListener('change', function () {
      var v = els.replaySample.value;
      els.replaySample.value = '';
      if (v) loadReplaySample(v);
    });
    els.replayImportBtn.addEventListener('click', function () { els.replayFile.click(); });
    els.replayFile.addEventListener('change', function () {
      var f = els.replayFile.files && els.replayFile.files[0];
      els.replayFile.value = '';
      if (f) importReplayFile(f);
    });
    els.replayExportBtn.addEventListener('click', downloadReplay);
    els.streamExit.addEventListener('click', function () { setStreaming(false); });
    els.liveExit.addEventListener('click', function () { Sound.ui(); liveExit(); });
    els.insClose.addEventListener('click', function () { Sound.ui(); clearInspector(); });
    els.insMore.addEventListener('click', function () { Sound.ui(); openDetailModal(); });
    els.detailClose.addEventListener('click', function () { Sound.ui(); closeDetailModal(); });
    els.detailModal.addEventListener('click', function (e) { if (e.target === els.detailModal) closeDetailModal(); });
    els.advice.addEventListener('click', function () { openShapeModal(); });
    els.decAi.addEventListener('click', function () { Sound.ui(); openClaimAdvice(); });
    els.advice.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); openShapeModal(); }
    });
    els.shapeClose.addEventListener('click', function () { Sound.ui(); closeShapeModal(); });
    els.shapeModal.addEventListener('click', function (e) { if (e.target === els.shapeModal) closeShapeModal(); });

    // keyboard
    window.addEventListener('keydown', function (e) {
      var tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'Escape') {
        if (!els.shapeModal.hidden) { closeShapeModal(); return; }
        if (!els.detailModal.hidden) { closeDetailModal(); return; }
        if (!els.rulesModal.hidden) { closeRules(); return; }
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (replay.active) replayTogglePlay();
        else setPaused(!paused);
        Sound.ui();
      } else if (e.key === 'ArrowLeft' && replay.active) { e.preventDefault(); replaySeek(replay.index - 1); }
      else if (e.key === 'ArrowRight' && replay.active) { e.preventDefault(); replaySeek(replay.index + 1); }
      else if (e.key === '1') setView('wide');
      else if (e.key === '2') setView('east');
      else if (e.key === '3') setView('top');
      else if (e.key === 'g' || e.key === 'G') { toggleGod(); }
      else if (e.key === 'o' || e.key === 'O') toggleOrbit();
      else if (e.key === 'm' || e.key === 'M') toggleSound();
      else if (e.key === 'n' || e.key === 'N') requestNextRound();
      else if (e.key === 's' || e.key === 'S') stepForward();
      else if (e.key === '[') { setSpeed(Math.round((speed - 0.25) * 100) / 100); }
      else if (e.key === ']') { setSpeed(Math.round((speed + 0.25) * 100) / 100); }
    });

    window.addEventListener('pointerdown', function () {
      if (soundOn) Sound.unlock();
      dismissHint();
    }, { passive: true });
    window.addEventListener('keydown', dismissHint, { once: true });
  }

  /* ----------------------------- 短屏竖屏：牌局分析可收起（给牌桌让出完整空间） ----------------------------- */
  var analysisCollapsed = false;
  function defaultAnalysisCollapsed() {
    return window.innerWidth <= 600 && window.innerHeight > window.innerWidth && window.innerHeight < 780;
  }
  function applyAnalysisCollapsed(collapsed, refit) {
    analysisCollapsed = !!collapsed;
    document.body.classList.toggle('analysis-collapsed', analysisCollapsed);
    var btn = document.getElementById('analysisToggle');
    if (btn) {
      btn.setAttribute('aria-expanded', String(!analysisCollapsed));
      btn.setAttribute('aria-label', analysisCollapsed ? '展开牌局分析' : '收起牌局分析');
      btn.title = analysisCollapsed ? '展开牌局分析' : '收起牌局分析';
    }
    if (refit && scene && typeof scene.setView === 'function') {
      scene.setView(scene.currentView || 'wide');
    }
  }
  // v5.7：竖屏手机实时解说 —— 长屏常显；短屏默认收成右下胶囊（与牌局分析并列），点开 / 收起。
  var feedCollapsed = false;
  function defaultFeedCollapsed() { return defaultAnalysisCollapsed(); }
  function applyFeedCollapsed(collapsed) {
    feedCollapsed = !!collapsed;
    document.body.classList.toggle('feed-collapsed', feedCollapsed);
    var btn = document.getElementById('feedToggle');
    if (btn) {
      btn.setAttribute('aria-expanded', String(!feedCollapsed));
      btn.setAttribute('aria-label', feedCollapsed ? '展开实时解说' : '收起实时解说');
      btn.title = feedCollapsed ? '展开实时解说' : '收起实时解说';
    }
  }

  /* ----------------------------- 启动 ----------------------------- */
  async function init() {
    if (!window.MJEngine) throw new Error('推倒胡引擎未加载');
    if (!window.MahjongScene) throw new Error('场景脚本未加载');
    if (!window.THREE) throw new Error('Three.js 未加载');
    // v2.5：先加载上传的 34 张牌面贴图（js/tiles/*.png），再建场景，保证 3D 牌面 / 点牌详情 / 牌型弹窗全部用同一套图
    if (window.TileArt && typeof window.TileArt.preload === 'function') {
      try { await window.TileArt.preload(); } catch (e) { console.warn('牌面贴图加载失败，回退内置绘制', e); }
    }

    var qs = new URLSearchParams(window.location.search);
    if (/[?&]bg=transparent/.test(window.location.search)) document.documentElement.classList.add('bg-transparent');

    var qv = qs.get('variant');
    if (qv && VARIANTS[qv]) currentVariant = qv;
    if (currentVariant !== 'tuidaohu' && !window.MJSichuan) {
      console.warn('四川引擎未加载，回退到推倒胡');
      currentVariant = 'tuidaohu';
    }
    playMode = qs.get('mode') === 'manual' ? 'manual' : 'watch';
    godView = playMode !== 'manual';
    teachOn = qs.get('teach') === '1';
    streaming = qs.get('stream') === '1';
    if (streaming && playMode === 'manual') { playMode = 'watch'; godView = true; }

    var sp = parseFloat(qs.get('speed') || '');
    if (!isFinite(sp) || sp <= 0) {
      try { sp = parseFloat(localStorage.getItem('mj_speed') || ''); } catch (e) { sp = NaN; }
    }
    if (!isFinite(sp) || sp <= 0) sp = 1;
    speed = Math.max(0.25, Math.min(4, sp));

    // 初始 URL 参数：示例牌谱自动进入复盘
    var qr = qs.get('replay');
    var qws = qs.get('ws') || qs.get('live');
    var qseed = parseInt(qs.get('seed') || '', 10);
    if (isFinite(qseed) && qseed >= 0) seedOverride = qseed >>> 0;

    game = createGame();
    applyAnalysisCollapsed(defaultAnalysisCollapsed(), false);
    applyFeedCollapsed(defaultFeedCollapsed());
    scene = new MahjongScene($('gl'));
    scene.onOrbitChange = function (on) {
      if (!on) { orbitOn = false; els.orbitBtn.classList.remove('on'); }
    };
    scene.godView = godView;
    scene.onDiceUpdate = function (info) { updateDiceCallout(info); };
    scene.enableTileInspect(handleTileInspect);

    buildRows();
    bindUI();
    setupV6UI(qs);
    if (els.shapeBody) {
      function pickClaimRow(row) {
        if (!row || !pendingDecision || pendingDecision.ev.kind !== 'claim') return false;
        var act = row.getAttribute('data-claim-act'); if (!act) return false;
        var action;
        try { action = JSON.parse(decodeURIComponent(act)); } catch (e) { return false; }
        Sound.ui();
        finishDecision(action);
        return true;
      }
      els.shapeBody.addEventListener('click', function (e) {
        var row = e.target && e.target.closest ? e.target.closest('.claim-row[data-claim-act]') : null;
        if (!row) return;
        e.preventDefault(); e.stopPropagation();
        pickClaimRow(row);
      });
      els.shapeBody.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        var row = e.target && e.target.closest ? e.target.closest('.claim-row[data-claim-act]') : null;
        if (!row) return;
        e.preventDefault(); e.stopPropagation();
        pickClaimRow(row);
      });
    }
    var analysisToggleBtn = document.getElementById('analysisToggle');
    if (analysisToggleBtn) analysisToggleBtn.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      applyAnalysisCollapsed(!analysisCollapsed, true);
    });
    var feedToggleBtn = document.getElementById('feedToggle');
    if (feedToggleBtn) feedToggleBtn.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      applyFeedCollapsed(!feedCollapsed);
    });
    // 决策条实际高度 → CSS 变量 --dec-h：竖屏时让分析 / 解说面板正好落在决策条上方
    var decBarEl = document.getElementById('decisionBar');
    function syncDecisionHeight() {
      var h = decBarEl ? decBarEl.offsetHeight : 0;
      if (h > 0) document.documentElement.style.setProperty('--dec-h', h + 'px');
      else document.documentElement.style.removeProperty('--dec-h');
    }
    if (decBarEl && window.ResizeObserver) {
      try { new ResizeObserver(syncDecisionHeight).observe(decBarEl); } catch (e) {}
    }
    window.addEventListener('orientationchange', function () {
      setTimeout(function () { applyAnalysisCollapsed(defaultAnalysisCollapsed(), true); applyFeedCollapsed(defaultFeedCollapsed()); }, 260);
    });

    // 初始 UI
    setSpeed(speed);
    setPaused(false);
    els.godBtn.classList.toggle('on', godView);
    els.godBtn.textContent = godView ? '明牌' : '暗牌';
    els.godTag.textContent = godView ? '明牌 · 实时' : '暗牌 · 实时';
    els.autoChk.checked = true;
    autoNext = true;
    Array.prototype.forEach.call(els.modeSeg.querySelectorAll('button'), function (b) {
      b.classList.toggle('on', b.getAttribute('data-mode') === playMode);
    });
    document.body.classList.toggle('manual', playMode === 'manual');
    if (teachOn) { els.teachBtn.classList.add('on'); els.teachTip.hidden = false; }
    if (streaming) { document.body.classList.add('streaming'); els.streamBar.hidden = false; els.streamBtn.classList.add('on'); }
    rebuildRuleUI();
    updateMatchUI();

    window.__MJ__ = {
      get game() { return game; },
      get scene() { return scene; },
      get roundWins() { return roundWins; },
      get roundFlows() { return roundFlows; },
      get autoNext() { return autoNext; },
      get replay() { return replay; },
      get replayState() { return replayState; },
      get paused() { return paused; },
      get lastEvent() { return lastEvent; },
      get playMode() { return playMode; },
      get variant() { return currentVariant; },
      get streaming() { return streaming; },
      get teachOn() { return teachOn; },
      get friendPrefs() { return friendPrefs ? JSON.parse(JSON.stringify(friendPrefs)) : null; },
      get aiSeats() { return aiSeatPrefs.slice(); },
      get aiWatch() { return aiWatchPrefs.slice(); },
      get aiActual() { return aiActual.slice(); },
      get baseScore() { return ruleBaseScore; },
      get curRecord() { return curRecord; },
      get matchDone() { return matchDone; },
      get matchTotal() { return matchTotalNow(); },
      get huanPick() { return huanPick ? { ev: huanPick.ev, tiles: huanPick.tiles.slice(), sel: huanPick.sel.slice() } : null; },
      get pendingDecision() { return pendingDecision && pendingDecision.ev; },
      get live() { return { active: live.active, variant: live.variant, count: live.count }; },
      get inspect() { return { active: inspect.active, sel: inspect.sel }; },
      get lastDice() { return pendingDicePlan; },
      openDetail: openDetailModal,
      openShape: openShapeModal,
      openClaimAdvice: openClaimAdvice,
      inspectTile: function (kind, seat, zone) {
        showInspector({ kind: kind, seat: seat == null ? 0 : seat, zone: zone || 'hand' });
      },
      clearInspector: clearInspector,
      liveApplyRound: liveApplyRound,
      liveApplyEvent: liveApplyEvent,
      liveExit: liveExit,
      liveConnect: liveConnect,
      beginRound: beginRound,
      requestNextRound: requestNextRound,
      togglePause: function () { setPaused(!paused); },
      setPaused: setPaused,
      stepForward: stepForward,
      setView: setView,
      setSpeed: setSpeed,
      applyGodView: applyGodView,
      toggleGod: toggleGod,
      setPlayMode: setPlayMode,
      setStreaming: setStreaming,
      toggleTeach: toggleTeach,
      switchVariant: switchVariant,
      enterReplay: enterReplay,
      exitReplay: exitReplay,
      enterFeedReview: enterFeedReview,
      exitFeedReview: exitFeedReview,
      openReplayCurrent: openReplayCurrent,
      replaySeek: replaySeek,
      replayTogglePlay: replayTogglePlay,
      loadReplaySample: loadReplaySample,
      downloadReplay: downloadReplay,
      showResult: showResult,
      showSettle: showSettle,
      hideResult: hideResult,
      openRules: openRules,
      closeRules: closeRules,
      finishDecision: finishDecision
    };

    window.MJLive = {
      get active() { return live.active; },
      get variant() { return live.variant; },
      get count() { return live.count; },
      round: function (msg) { return liveEnqueue(function () { return liveApplyRound(msg); }); },
      event: function (msg) { return liveEnqueue(function () { return liveApplyEvent(msg); }); },
      push: function (msg) {
        if (msg && msg.__mjLive) return handleLiveMessage(msg);
        if (msg && msg.deal && msg.state) return liveEnqueue(function () { return liveApplyRound(msg); });
        if (msg && msg.ev && msg.state) return liveEnqueue(function () { return liveApplyEvent(msg); });
      },
      exit: function () { return liveEnqueue(function () { liveExit(); return Promise.resolve(); }); },
      connect: liveConnect
    };
    window.addEventListener('message', function (e) {
      if (e.data && typeof e.data === 'object' && e.data.__mjLive) handleLiveMessage(e.data);
    });

    await beginRound(true);
    if (teachOn) updateAnalysis(game.state);
    window.__MJ_READY = true;
    maybeGuideHint();

    if (qr && window.MJ_REPLAY_SAMPLES && window.MJ_REPLAY_SAMPLES[qr]) {
      setTimeout(function () { loadReplaySample(qr); }, 1600);
    }
    if (qws) setTimeout(function () { liveConnect(qws); }, 400);
  }

  window.addEventListener('error', function (e) { console.error('Global error:', e.message); });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();

  function start() {
    init().catch(function (err) {
      console.error(err);
      if (els.loading) {
        els.loading.classList.remove('done');
        els.loading.style.display = '';
        var txt = els.loading.querySelector('.loading-text');
        if (txt) txt.textContent = '初始化失败：' + (err && err.message ? err.message : err);
        var rb = document.getElementById('loadingRetry');
        if (rb) rb.hidden = false;
      }
    });
  }
})();
