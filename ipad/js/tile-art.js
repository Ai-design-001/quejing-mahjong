/*!
 * tile-art.js — 麻将牌面 / 牌背 Canvas 2D 美术模块
 * 34 张牌面（万 / 条 / 筒 / 字）+ 牌背；全部程序化绘制，无图片、无外部依赖。
 *   window.TileArt = { KIND_NAMES, drawFace(ctx, kind), drawBack(ctx) }
 * kind 0..33：0-8 万、9-17 条、18-26 筒、27-33 字（东 南 西 北 中 发 白）。
 * 设计基准 256 × 348；按 ctx.canvas 像素尺寸缩放，绘制前 save、绘制后 restore。
 */
(function (root) {
  'use strict';
  var W = 256, H = 348, TAU = Math.PI * 2;
  var FONT = '"KaiTi","STKaiti","Kaiti SC","SimSun","Songti SC","Noto Serif CJK SC",serif';
  var INK = '#24211b', NAVY = '#1c2b33', RED = '#b1261d', GREEN = '#157a4b', BLUE = '#1d4e89', TEAL = '#1d7c84';
  var KIND_NAMES = [
    '一万', '二万', '三万', '四万', '五万', '六万', '七万', '八万', '九万',
    '一条', '二条', '三条', '四条', '五条', '六条', '七条', '八条', '九条',
    '一筒', '二筒', '三筒', '四筒', '五筒', '六筒', '七筒', '八筒', '九筒',
    '东', '南', '西', '北', '中', '发', '白'
  ];
  var NUM = '一二三四五六七八九'.split(''), WINDS = ['東', '南', '西', '北'];
  var PAL = {
    G: { hi: '#a2e4b6', mid: '#2e9d68', base: '#157a4b', lo: '#073c26' },
    R: { hi: '#f6b39b', mid: '#d64a36', base: '#b1261d', lo: '#63100c' },
    B: { hi: '#abcff2', mid: '#3474b3', base: '#1d4e89', lo: '#0a2749' }
  };
  /* ---------- 基础小工具 ---------- */
  function rnd(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath(); ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function diamond(ctx, x, y, r) {
    ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath();
  }
  function leafPath(ctx, len, wid) {   // 竹叶：从原点向 -y 方向生长
    ctx.beginPath(); ctx.moveTo(0, 0);
    ctx.bezierCurveTo(wid, -len * 0.26, wid * 0.82, -len * 0.72, 0, -len);
    ctx.bezierCurveTo(-wid * 0.82, -len * 0.72, -wid, -len * 0.26, 0, 0); ctx.closePath();
  }
  function leaf(ctx, x, y, len, wid, angle, light, dark, vein) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle); leafPath(ctx, len, wid);
    var g = ctx.createLinearGradient(-wid, 0, wid, 0); g.addColorStop(0, dark); g.addColorStop(0.45, light); g.addColorStop(1, dark);
    ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = 1.1; ctx.strokeStyle = 'rgba(8,48,30,0.6)'; ctx.stroke();
    if (vein) {
      ctx.beginPath(); ctx.moveTo(0, -len * 0.1); ctx.lineTo(0, -len * 0.82); ctx.strokeStyle = 'rgba(245,235,200,0.5)'; ctx.lineWidth = 1; ctx.stroke();
    }
    ctx.restore();
  }
  function speck(ctx, seed, n) {   // 纸纹：细噪点 + 短纤维
    var r = rnd(seed), i, x, y, s, a;
    for (i = 0; i < n; i++) {
      x = r() * W; y = r() * H; s = 0.5 + r() * 1.2; a = 0.016 + r() * 0.05;
      ctx.fillStyle = r() < 0.6 ? 'rgba(92,68,34,' + a.toFixed(3) + ')' : 'rgba(255,252,240,' + (a * 1.35).toFixed(3) + ')';
      ctx.fillRect(x, y, s, s * (0.6 + r()));
    }
    ctx.save(); ctx.lineCap = 'round';
    for (i = 0; i < 24; i++) {
      x = r() * W; y = r() * H;
      ctx.strokeStyle = r() < 0.5 ? 'rgba(110,84,42,0.055)' : 'rgba(255,255,246,0.10)';
      ctx.lineWidth = 0.7 + r() * 0.6; ctx.beginPath(); ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + r() * 12 - 6, y + r() * 4 - 2, x + r() * 20 - 10, y + r() * 8 - 4); ctx.stroke();
    }
    ctx.restore();
  }
  function ink(ctx, text, x, y, size, color, sw) {   // 楷体墨字：压印高光 + 轻阴影 + 描边加粗
    ctx.save(); ctx.font = '600 ' + size + 'px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.fillStyle = 'rgba(255,253,244,0.7)'; ctx.fillText(text, x, y + Math.max(1.2, size * 0.018));
    ctx.shadowColor = 'rgba(46,32,14,0.36)'; ctx.shadowBlur = Math.max(1.4, size * 0.022); ctx.shadowOffsetY = Math.max(0.9, size * 0.012);
    ctx.fillStyle = color; ctx.fillText(text, x, y);
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.strokeStyle = color; ctx.lineWidth = sw == null ? Math.max(0.9, size * 0.014) : sw; ctx.strokeText(text, x, y); ctx.restore();
  }
  /* ---------- 牌底：暖象牙渐变 + 纸纹 + 柔边 + 细内边线 ---------- */
  function drawBase(ctx) {
    var g = ctx.createLinearGradient(24, 0, W - 30, H);
    g.addColorStop(0, '#fdfaf2'); g.addColorStop(0.34, '#fbf6e9'); g.addColorStop(0.7, '#f4ecda'); g.addColorStop(1, '#efe5cf');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    var glow = ctx.createRadialGradient(70, 44, 8, 70, 44, 330);
    glow.addColorStop(0, 'rgba(255,254,249,0.7)'); glow.addColorStop(0.42, 'rgba(255,251,240,0.08)'); glow.addColorStop(1, 'rgba(112,82,42,0.16)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
    var top = ctx.createLinearGradient(0, 0, 0, 28);
    top.addColorStop(0, 'rgba(255,255,252,0.55)'); top.addColorStop(1, 'rgba(255,255,252,0)');
    ctx.fillStyle = top; ctx.fillRect(0, 0, W, 28);
    var bot = ctx.createLinearGradient(0, H - 32, 0, H);
    bot.addColorStop(0, 'rgba(100,72,34,0)'); bot.addColorStop(1, 'rgba(100,72,34,0.17)');
    ctx.fillStyle = bot; ctx.fillRect(0, H - 32, W, 32);
    var left = ctx.createLinearGradient(0, 0, 18, 0);
    left.addColorStop(0, 'rgba(110,80,40,0.13)'); left.addColorStop(1, 'rgba(110,80,40,0)');
    ctx.fillStyle = left; ctx.fillRect(0, 0, 18, H);
    var right = ctx.createLinearGradient(W, 0, W - 18, 0);
    right.addColorStop(0, 'rgba(110,80,40,0.14)'); right.addColorStop(1, 'rgba(110,80,40,0)');
    ctx.fillStyle = right; ctx.fillRect(W - 18, 0, 18, H);
    speck(ctx, 0x51f15e, 560);
  }
  function drawFrame(ctx) {
    ctx.save();
    rr(ctx, 8.5, 8.5, 239, 331, 15); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(150,116,62,0.36)'; ctx.stroke();
    rr(ctx, 12.5, 12.5, 231, 323, 11.5); ctx.lineWidth = 1.1; ctx.strokeStyle = 'rgba(255,255,250,0.72)'; ctx.stroke();
    [27, 321].forEach(function (y) {   // 上下细金饰：小菱形 + 圆点
      ctx.fillStyle = 'rgba(166,128,62,0.66)'; diamond(ctx, 128, y, 3.1); ctx.fill();
      [114, 142].forEach(function (dx) { ctx.beginPath(); ctx.arc(dx, y, 1.35, 0, TAU); ctx.fill(); });
      ctx.strokeStyle = 'rgba(166,128,62,0.44)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(119, y); ctx.lineTo(123, y); ctx.moveTo(133, y); ctx.lineTo(137, y); ctx.stroke();
    });
    ctx.restore();
  }
  /* ---------- 万：上数字（墨） + 下「萬」（朱红） ---------- */
  function drawWan(ctx, i) {
    ink(ctx, NUM[i], 128, i === 0 ? 112 : 113, i === 0 ? 148 : 126, INK, i === 0 ? 2.4 : 2.1);
    ink(ctx, '萬', 128, 245, 148, RED, 2.6);
  }
  /* ---------- 条：竹节 + 一条「幺鸡」 ---------- */
  var TIAO = {   // [cx, cy, w, h, color]；颜色缺省为翠绿
    2: [[96, 174, 38, 186], [160, 174, 38, 186]],
    3: [[128, 102, 30, 106, 'R'], [96, 240, 30, 106], [160, 240, 30, 106, 'B']],
    4: [[88, 114, 27, 112], [168, 114, 27, 112], [88, 240, 27, 112], [168, 240, 27, 112]],
    5: [[77, 102, 24, 86], [179, 102, 24, 86], [128, 174, 26, 92, 'R'], [77, 248, 24, 86], [179, 248, 24, 86]],
    6: [[74, 120, 28, 98], [128, 120, 28, 98], [182, 120, 28, 98], [74, 240, 28, 98], [128, 240, 28, 98], [182, 240, 28, 98]],
    7: [[128, 80, 24, 58, 'R'], [72, 162, 26, 76], [128, 162, 26, 76], [184, 162, 26, 76], [72, 250, 26, 76], [128, 250, 26, 76], [184, 250, 26, 76]],
    8: [[71, 114, 18, 104], [109, 114, 18, 104], [147, 114, 18, 104], [185, 114, 18, 104], [71, 240, 18, 104], [109, 240, 18, 104], [147, 240, 18, 104], [185, 240, 18, 104]],
    9: [[66, 92, 30, 68], [128, 92, 30, 68, 'R'], [190, 92, 30, 68], [66, 174, 30, 68], [128, 174, 30, 68, 'R'], [190, 174, 30, 68], [66, 256, 30, 68], [128, 256, 30, 68, 'R'], [190, 256, 30, 68]]
  };
  function drawStick(ctx, cx, cy, w, h, cname) {
    var p = PAL[cname || 'G'], r = w / 2, top = cy - h / 2;
    ctx.save(); ctx.shadowColor = 'rgba(45,32,12,0.32)'; ctx.shadowBlur = 3.2; ctx.shadowOffsetY = 2.4;
    rr(ctx, cx - r, top, w, h, r);
    var lg = ctx.createLinearGradient(cx - r, 0, cx + r, 0);
    lg.addColorStop(0, p.lo); lg.addColorStop(0.16, p.base); lg.addColorStop(0.35, p.mid);
    lg.addColorStop(0.47, p.hi); lg.addColorStop(0.6, p.mid); lg.addColorStop(0.86, p.base); lg.addColorStop(1, p.lo);
    ctx.fillStyle = lg; ctx.fill();
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.lineWidth = 1.4; ctx.strokeStyle = p.lo; ctx.stroke();
    [0.3, 0.7].forEach(function (t) {   // 两处略宽的竹节环 + 高光
      var ny = top + h * t, nh = Math.max(4.4, w * 0.2), nw = w * 1.18;
      rr(ctx, cx - nw / 2, ny - nh / 2, nw, nh, nh / 2); var ng = ctx.createLinearGradient(cx - nw / 2, 0, cx + nw / 2, 0);
      ng.addColorStop(0, p.lo); ng.addColorStop(0.34, p.base); ng.addColorStop(0.5, p.hi); ng.addColorStop(0.7, p.base); ng.addColorStop(1, p.lo);
      ctx.fillStyle = ng; ctx.fill(); ctx.lineWidth = 0.9; ctx.strokeStyle = p.lo; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - w * 0.32, ny - nh / 2 - 1.2); ctx.lineTo(cx + w * 0.32, ny - nh / 2 - 1.2);
      ctx.strokeStyle = 'rgba(255,255,240,0.4)'; ctx.lineWidth = 1; ctx.stroke();
    });
    ctx.beginPath(); ctx.ellipse(cx, top + w * 0.36, w * 0.26, w * 0.11, 0, 0, TAU); ctx.fillStyle = 'rgba(255,255,240,0.22)'; ctx.fill();   // 顶端切口高光
    ctx.restore();
  }
  function drawTiao(ctx, i) {
    if (i === 0) { drawBird(ctx); return; }
    TIAO[i + 1].forEach(function (s) { drawStick(ctx, s[0], s[1], s[2], s[3], s[4]); });
  }
  /* 一条：竹枝上的简化幺鸡 */
  function drawBird(ctx) {
    var i, a, bg, body, wg, belly;
    // 淡金色月轮
    bg = ctx.createRadialGradient(128, 168, 12, 128, 168, 102);
    bg.addColorStop(0, 'rgba(226,206,146,0.17)'); bg.addColorStop(0.72, 'rgba(226,206,146,0.06)'); bg.addColorStop(1, 'rgba(226,206,146,0)');   // 月轮
    ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(128, 168, 102, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(176,134,64,0.34)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(128, 168, 102, 0, TAU); ctx.stroke();
    // 竹枝 + 竹叶
    ctx.save(); ctx.lineCap = 'round';
    ctx.strokeStyle = '#7b5a2d'; ctx.lineWidth = 8.5; ctx.beginPath(); ctx.moveTo(34, 296); ctx.bezierCurveTo(84, 282, 164, 292, 222, 274); ctx.stroke();
    ctx.strokeStyle = '#c49a5a'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(38, 292); ctx.bezierCurveTo(86, 279, 162, 289, 218, 271); ctx.stroke();
    ctx.strokeStyle = '#7b5a2d'; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(72, 286); ctx.quadraticCurveTo(58, 278, 48, 264); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(194, 283); ctx.quadraticCurveTo(208, 276, 214, 260); ctx.stroke();
    ctx.restore();
    leaf(ctx, 50, 268, 32, 8.5, -1.15, '#3aa26c', '#0f5c3c', true);
    leaf(ctx, 60, 266, 26, 7, -2.05, '#2e9461', '#0c5234', true);
    leaf(ctx, 213, 263, 30, 8, 1.02, '#3aa26c', '#0f5c3c', true);
    leaf(ctx, 212, 268, 24, 6.5, 1.72, '#2e9461', '#0c5234', false);
    // 三条尾羽
    ctx.save(); ctx.lineJoin = 'round';
    [['#2f9e6a', '#0a4630', 'M108,220 C82,238 54,262 36,294 C62,285 92,262 120,238 Z'],
     ['#2e6fb0', '#0b2d55', 'M116,232 C96,250 74,276 56,306 C80,288 106,264 130,244 Z'],
     ['#c8412f', '#64120d', 'M124,240 C114,256 104,278 88,304 C104,288 122,266 140,250 Z']].forEach(function (t) {
      var p = new Path2D(t[2]);
      ctx.fillStyle = t[0]; ctx.fill(p); ctx.strokeStyle = t[1]; ctx.lineWidth = 2; ctx.stroke(p);
    });
    ctx.restore();
    // 双脚
    ctx.save(); ctx.strokeStyle = '#a2612a'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    [[130, 250, 126, 284], [152, 252, 153, 284]].forEach(function (l) {
      ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(l[0], l[1]); ctx.lineTo(l[2], l[3]); ctx.stroke();
      ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(l[2], l[3]); ctx.lineTo(l[2] - 9, l[3] + 4);
      ctx.moveTo(l[2], l[3]); ctx.lineTo(l[2] + 7, l[3] + 4); ctx.stroke();
    });
    ctx.restore();
    // 身体
    ctx.save();
    body = ctx.createLinearGradient(84, 90, 196, 264); body.addColorStop(0, '#45ad78'); body.addColorStop(0.42, '#22905f'); body.addColorStop(0.82, '#0f6a47'); body.addColorStop(1, '#0a4e35');
    ctx.beginPath(); ctx.moveTo(184, 126);
    ctx.bezierCurveTo(179, 101, 162, 84, 141, 84); ctx.bezierCurveTo(119, 84, 103, 100, 97, 122);
    ctx.bezierCurveTo(89, 143, 82, 161, 81, 186); ctx.bezierCurveTo(79, 217, 94, 242, 121, 254);
    ctx.bezierCurveTo(147, 266, 175, 255, 187, 231); ctx.bezierCurveTo(197, 209, 193, 183, 188, 164);
    ctx.bezierCurveTo(185, 150, 182, 138, 186, 130); ctx.closePath();
    ctx.shadowColor = 'rgba(25,35,18,0.32)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 2.5; ctx.fillStyle = body; ctx.fill();
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0; ctx.strokeStyle = '#073a28'; ctx.lineWidth = 2.4; ctx.stroke();
    belly = ctx.createRadialGradient(158, 214, 4, 150, 212, 62); belly.addColorStop(0, 'rgba(255,245,190,0.3)'); belly.addColorStop(1, 'rgba(255,245,190,0)');
    ctx.save(); ctx.clip(); ctx.fillStyle = belly; ctx.beginPath(); ctx.arc(150, 210, 70, 0, TAU); ctx.fill(); ctx.restore();
    ctx.restore();
    // 翅
    ctx.save(); ctx.beginPath(); ctx.moveTo(167, 158);
    ctx.bezierCurveTo(144, 149, 111, 160, 99, 189); ctx.bezierCurveTo(91, 209, 99, 233, 115, 247);
    ctx.bezierCurveTo(139, 239, 163, 214, 173, 186); ctx.bezierCurveTo(175, 176, 173, 166, 167, 158); ctx.closePath();
    wg = ctx.createLinearGradient(100, 160, 160, 244); wg.addColorStop(0, '#2b7f96'); wg.addColorStop(0.5, '#1d5f7e'); wg.addColorStop(1, '#123f5a');
    ctx.fillStyle = wg; ctx.fill(); ctx.strokeStyle = '#082f28'; ctx.lineWidth = 2.2; ctx.stroke(); ctx.strokeStyle = 'rgba(245,231,188,0.55)'; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
    [[158, 171, 139, 183, 127, 199, 115, 222], [160, 183, 145, 198, 135, 214, 127, 234],
     [156, 196, 147, 208, 141, 220, 137, 232]].forEach(function (f) {
      ctx.beginPath(); ctx.moveTo(f[0], f[1]); ctx.bezierCurveTo(f[2], f[3], f[4], f[5], f[6], f[7]); ctx.stroke();
    });
    ctx.restore();
    // 冠羽
    ctx.save(); ctx.lineJoin = 'round';
    [['#2e8f60', 'M141,92 C133,74 119,62 101,61 C116,72 123,84 127,95 Z'],
     ['#c8412f', 'M151,88 C147,69 137,54 121,47 C134,61 140,76 139,91 Z'],
     ['#d88932', 'M161,89 C161,70 155,55 146,44 C153,61 152,77 150,90 Z']].forEach(function (c) {
      ctx.beginPath(); ctx.fillStyle = c[0]; ctx.fill(new Path2D(c[1])); ctx.strokeStyle = 'rgba(70,35,15,0.5)'; ctx.lineWidth = 1.5; ctx.stroke(new Path2D(c[1]));
    });
    ctx.restore();
    // 喙
    ctx.save();
    ctx.beginPath(); ctx.moveTo(183, 117); ctx.quadraticCurveTo(201, 116, 212, 128); ctx.quadraticCurveTo(198, 129, 185, 131); ctx.closePath();
    ctx.fillStyle = '#d3942f'; ctx.fill(); ctx.strokeStyle = '#6e3d13'; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(185, 131); ctx.quadraticCurveTo(198, 131, 205, 132); ctx.quadraticCurveTo(196, 140, 185, 139); ctx.closePath();
    ctx.fillStyle = '#b1261d'; ctx.fill(); ctx.strokeStyle = '#5e130d'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.restore();
    // 眼
    ctx.save(); ctx.beginPath(); ctx.arc(160, 111, 7.6, 0, TAU); ctx.fillStyle = '#fbf4df'; ctx.fill();
    ctx.strokeStyle = '#0a3a2a'; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.arc(162, 111.6, 3.9, 0, TAU); ctx.fillStyle = '#16201c'; ctx.fill();
    ctx.beginPath(); ctx.arc(163.2, 110.2, 1.35, 0, TAU); ctx.fillStyle = '#fffdf4'; ctx.fill(); ctx.restore();
    // 腮红 + 金点
    ctx.save(); ctx.globalAlpha = 0.38; ctx.fillStyle = '#e67e62';
    ctx.beginPath(); ctx.ellipse(174, 134, 7, 5, -0.3, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
    for (i = 0; i < 3; i++) {
      a = i * 2.1 + 0.4; ctx.beginPath(); ctx.arc(141 + Math.cos(a) * 11, 190 + Math.sin(a) * 16, 2.1, 0, TAU);
      ctx.fillStyle = 'rgba(250,226,160,0.85)'; ctx.fill();
    }
    ctx.restore();
  }
  /* ---------- 筒：同心圆「饼」 ---------- */
  var TONG = {   // [cx, cy, r, color]；排布依传统牌谱：六筒上二下四、七筒上三斜下四、八筒 2×4、九筒 3×3
    1: [[128, 174, 80, 'G']],
    2: [[128, 110, 45, 'G'], [128, 238, 45, 'B']],
    3: [[82, 100, 35, 'G'], [128, 174, 35, 'R'], [174, 248, 35, 'B']],
    4: [[83, 114, 39, 'G'], [173, 114, 39, 'B'], [83, 234, 39, 'B'], [173, 234, 39, 'G']],
    5: [[74, 100, 30, 'G'], [182, 100, 30, 'B'], [128, 175, 31, 'R'], [74, 250, 30, 'B'], [182, 250, 30, 'G']],
    6: [[84, 95, 32, 'G'], [172, 95, 32, 'G'], [93, 183, 32, 'R'], [163, 183, 32, 'R'], [93, 251, 32, 'R'], [163, 251, 32, 'R']],
    7: [[78, 82, 24, 'G'], [128, 96, 24, 'G'], [178, 110, 24, 'G'], [93, 183, 32, 'R'], [163, 183, 32, 'R'], [93, 251, 32, 'R'], [163, 251, 32, 'R']],
    8: [[52, 92, 24, 'G'], [103, 92, 24, 'B'], [154, 92, 24, 'G'], [205, 92, 24, 'B'], [52, 256, 24, 'B'], [103, 256, 24, 'G'], [154, 256, 24, 'B'], [205, 256, 24, 'G']],
    9: [[62, 94, 28, 'B'], [128, 94, 28, 'B'], [194, 94, 28, 'B'], [62, 174, 28, 'R'], [128, 174, 28, 'R'], [194, 174, 28, 'R'], [62, 254, 28, 'G'], [128, 254, 28, 'G'], [194, 254, 28, 'G']]
  };
  function drawDot(ctx, cx, cy, r, cname) {
    var p = PAL[cname || 'G'], g, g2, rim = Math.max(1, r * 0.055);
    ctx.save(); ctx.shadowColor = 'rgba(48,32,12,0.42)'; ctx.shadowBlur = r * 0.24; ctx.shadowOffsetY = r * 0.11;   // 外圆柔影
    g = ctx.createRadialGradient(cx - r * 0.36, cy - r * 0.42, r * 0.06, cx, cy, r * 1.08);
    g.addColorStop(0, p.hi); g.addColorStop(0.3, p.mid); g.addColorStop(0.76, p.base); g.addColorStop(1, p.lo);
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fillStyle = g; ctx.fill(); ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.beginPath(); ctx.arc(cx, cy, r - rim * 0.5, 0, TAU); ctx.lineWidth = rim; ctx.strokeStyle = p.lo; ctx.globalAlpha = 0.85; ctx.stroke(); ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.66, 0, TAU); ctx.fillStyle = '#f9f2df'; ctx.fill(); ctx.lineWidth = Math.max(1, r * 0.05); ctx.strokeStyle = 'rgba(62,42,20,0.42)'; ctx.stroke();   // 象牙环
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.595, 0, TAU); ctx.lineWidth = Math.max(0.8, r * 0.03); ctx.strokeStyle = 'rgba(190,152,84,0.6)'; ctx.stroke();
    g2 = ctx.createRadialGradient(cx - r * 0.14, cy - r * 0.18, r * 0.02, cx, cy, r * 0.5);   // 内圈色环
    g2.addColorStop(0, p.hi); g2.addColorStop(0.38, p.mid); g2.addColorStop(1, p.lo);
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.495, 0, TAU); ctx.fillStyle = g2; ctx.fill(); ctx.lineWidth = Math.max(0.8, r * 0.035); ctx.strokeStyle = 'rgba(40,25,10,0.5)'; ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.25, 0, TAU); ctx.fillStyle = '#fbf5e7'; ctx.fill(); ctx.lineWidth = Math.max(0.8, r * 0.03); ctx.strokeStyle = 'rgba(60,40,20,0.42)'; ctx.stroke();   // 圆心小饼 + 中心点
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.115, 0, TAU); ctx.fillStyle = p.lo; ctx.fill();
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.82, -2.58, -1.76); ctx.lineWidth = Math.max(1.3, r * 0.065); ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(255,255,250,0.4)'; ctx.stroke();   // 高光弧
    ctx.restore();
  }
  function drawTong(ctx, i) {
    var n = i + 1, list = TONG[n];
    if (n === 1) {   // 一筒：外圈细金环 + 十二金珠
      ctx.save(); ctx.strokeStyle = 'rgba(176,138,70,0.62)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(128, 174, 89, 0, TAU); ctx.stroke();
      for (var k = 0; k < 12; k++) {
        var a = k * TAU / 12 - Math.PI / 2, bx = 128 + Math.cos(a) * 96.5, by = 174 + Math.sin(a) * 96.5;
        if (k % 3 === 0) { ctx.fillStyle = 'rgba(176,138,70,0.8)'; diamond(ctx, bx, by, 4.2); ctx.fill(); }
        else { ctx.fillStyle = 'rgba(176,138,70,0.62)'; ctx.beginPath(); ctx.arc(bx, by, 2, 0, TAU); ctx.fill(); }
      }
      ctx.restore();
    }
    list.forEach(function (d) { drawDot(ctx, d[0], d[1], d[2], d[3]); });
  }
  /* ---------- 字牌：東 南 西 北 / 中 / 發 / 白 ---------- */
  function drawWhiteDragon(ctx) {
    ctx.save();
    // 外框：靛蓝粗线 + 青绿细线 + 金发丝线
    rr(ctx, 52, 60, 152, 228, 24); ctx.lineWidth = 8; ctx.strokeStyle = BLUE; ctx.stroke(); rr(ctx, 52, 60, 152, 228, 24); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(171,207,242,0.6)'; ctx.stroke();
    rr(ctx, 65, 73, 126, 202, 16); ctx.lineWidth = 2.6; ctx.strokeStyle = TEAL; ctx.stroke();
    rr(ctx, 71, 79, 114, 190, 12); ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(178,138,68,0.62)'; ctx.stroke();
    // 中央菱纹
    ctx.beginPath(); ctx.moveTo(128, 130); ctx.lineTo(164, 174); ctx.lineTo(128, 218); ctx.lineTo(92, 174); ctx.closePath();
    ctx.fillStyle = 'rgba(29,124,132,0.06)'; ctx.fill(); ctx.lineWidth = 2.4; ctx.strokeStyle = TEAL; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(128, 147); ctx.lineTo(149, 174); ctx.lineTo(128, 201); ctx.lineTo(107, 174); ctx.closePath(); ctx.lineWidth = 1.3; ctx.strokeStyle = 'rgba(29,78,137,0.55)'; ctx.stroke();
    ctx.beginPath(); ctx.arc(128, 174, 5, 0, TAU); ctx.fillStyle = '#b48a45'; ctx.fill();
    // 四角小如意点 + 上下圆点
    [[84, 99], [172, 99], [84, 249], [172, 249]].forEach(function (pt) {
      diamond(ctx, pt[0], pt[1], 5.2); ctx.fillStyle = 'rgba(29,124,132,0.8)'; ctx.fill(); ctx.beginPath(); ctx.arc(pt[0], pt[1], 1.7, 0, TAU); ctx.fillStyle = '#f7f1e2'; ctx.fill();
    });
    [[128, 101], [128, 247]].forEach(function (pt) { ctx.beginPath(); ctx.arc(pt[0], pt[1], 3.4, 0, TAU); ctx.fillStyle = 'rgba(29,78,137,0.65)'; ctx.fill(); });
    ctx.restore();
  }
  function drawHonor(ctx, i) {
    if (i < 4) ink(ctx, WINDS[i], 128, 175, 198, NAVY, 2.8);
    else if (i === 4) ink(ctx, '中', 128, 175, 196, RED, 2.9);
    else if (i === 5) ink(ctx, '發', 128, 174, 190, GREEN, 2.7);
    else drawWhiteDragon(ctx);
  }
  /* ---------- 牌背：翠玉渐变 + 金线回纹 + 竹叶团花 + 朱印「雀」 ---------- */
  function fretCorner(ctx, x, y, sx, sy) {
    ctx.save(); ctx.translate(x, y); ctx.scale(sx, sy);
    ctx.beginPath(); ctx.moveTo(0, 46); ctx.lineTo(0, 0); ctx.lineTo(46, 0); ctx.lineTo(46, 12);
    ctx.lineTo(12, 12); ctx.lineTo(12, 34); ctx.lineTo(34, 34); ctx.lineTo(34, 22); ctx.lineTo(22, 22);
    ctx.lineWidth = 1.8; ctx.lineJoin = 'miter'; ctx.lineCap = 'square'; ctx.strokeStyle = 'rgba(232,210,154,0.78)'; ctx.stroke();
    ctx.restore();
  }
  function paintBack(ctx) {
    var i, a, g;
    g = ctx.createLinearGradient(0, 0, W, H);   // 翠玉底
    g.addColorStop(0, '#1c6650'); g.addColorStop(0.32, '#124c3b'); g.addColorStop(0.68, '#0b392d'); g.addColorStop(1, '#05231d');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    var glow = ctx.createRadialGradient(92, 76, 6, 92, 76, 258); glow.addColorStop(0, 'rgba(128,212,164,0.36)'); glow.addColorStop(0.45, 'rgba(60,152,116,0.11)'); glow.addColorStop(1, 'rgba(0,18,14,0.38)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
    var r = rnd(0x0bacc0de);   // 织纹噪点
    for (i = 0; i < 420; i++) {
      ctx.fillStyle = r() < 0.55 ? 'rgba(196,236,206,' + (0.02 + r() * 0.05).toFixed(3) + ')' : 'rgba(0,18,14,' + (0.04 + r() * 0.09).toFixed(3) + ')';
      ctx.fillRect(r() * W, r() * H, 0.6 + r() * 1.2, 0.6 + r() * 1.2);
    }
    ctx.save();   // 斜菱暗纹 + 交点金粒
    ctx.lineWidth = 0.8; ctx.strokeStyle = 'rgba(228,206,146,0.075)';
    for (i = -H; i < W + H; i += 26) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + H * 0.6, H); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i - H * 0.6, H); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(232,210,154,0.16)';
    for (i = -H; i < W + H; i += 26) {
      for (var j = 0; j < H; j += 26) {
        var lx = i + j * 0.6;
        if (lx > 20 && lx < 236) { ctx.beginPath(); ctx.arc(lx, j + 13, 0.9, 0, TAU); ctx.fill(); }
      }
    }
    ctx.restore();
    var top = ctx.createLinearGradient(0, 0, 0, 70);   // 上缘柔光 / 四周暗角
    top.addColorStop(0, 'rgba(255,255,240,0.12)'); top.addColorStop(1, 'rgba(255,255,240,0)');
    ctx.fillStyle = top; ctx.fillRect(0, 0, W, 70);
    var vig = ctx.createRadialGradient(128, 160, 90, 128, 170, 318); vig.addColorStop(0, 'rgba(0,10,8,0)'); vig.addColorStop(0.72, 'rgba(0,10,8,0)'); vig.addColorStop(1, 'rgba(0,10,8,0.42)');
    ctx.fillStyle = vig; ctx.fillRect(0, 0, W, H);
    var gg = ctx.createLinearGradient(0, 0, 0, H);   // 金色双边框
    gg.addColorStop(0, '#f6e3b4'); gg.addColorStop(0.34, '#dabc7c'); gg.addColorStop(0.66, '#b8944e'); gg.addColorStop(1, '#ead095');
    rr(ctx, 9, 9, 238, 330, 17); ctx.lineWidth = 2.2; ctx.strokeStyle = gg; ctx.stroke();
    rr(ctx, 14.5, 14.5, 227, 319, 13); ctx.lineWidth = 0.9; ctx.strokeStyle = 'rgba(232,206,148,0.72)'; ctx.stroke();
    fretCorner(ctx, 23, 23, 1, 1); fretCorner(ctx, 233, 23, -1, 1);   // 四角回纹
    fretCorner(ctx, 23, 325, 1, -1); fretCorner(ctx, 233, 325, -1, -1);
    ctx.save();   // 顶部小饰
    ctx.fillStyle = 'rgba(234,212,160,0.88)'; diamond(ctx, 128, 42, 4.2); ctx.fill();
    [114, 142].forEach(function (dx) { ctx.beginPath(); ctx.arc(dx, 42, 1.6, 0, TAU); ctx.fill(); });
    ctx.strokeStyle = 'rgba(234,212,160,0.6)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(119, 42); ctx.lineTo(123, 42); ctx.moveTo(133, 42); ctx.lineTo(137, 42); ctx.stroke();
    ctx.restore();
    // ---- 中央团花 ----
    ctx.save(); ctx.translate(128, 158);
    g = ctx.createRadialGradient(-16, -20, 4, 0, 0, 62); g.addColorStop(0, '#237a5e'); g.addColorStop(0.55, '#0f4c3a'); g.addColorStop(1, '#082f26');   // 底盘
    ctx.beginPath(); ctx.arc(0, 0, 58, 0, TAU); ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = 1.3; ctx.strokeStyle = 'rgba(4,30,24,0.9)'; ctx.stroke();
    for (i = 0; i < 8; i++) {   // 金竹叶八瓣（长）
      ctx.save(); ctx.rotate(i * Math.PI / 4); leafPath(ctx, 47, 11.5);
      var lg = ctx.createLinearGradient(0, -47, 0, 0); lg.addColorStop(0, 'rgba(246,228,174,0.95)'); lg.addColorStop(0.55, 'rgba(216,185,118,0.9)'); lg.addColorStop(1, 'rgba(150,118,60,0.85)');
      ctx.fillStyle = lg; ctx.fill(); ctx.lineWidth = 0.8; ctx.strokeStyle = 'rgba(50,38,16,0.4)'; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(0, -37); ctx.strokeStyle = 'rgba(70,52,22,0.4)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.restore();
    }
    for (i = 0; i < 8; i++) {   // 青玉小叶八瓣（错位）
      ctx.save(); ctx.rotate(i * Math.PI / 4 + Math.PI / 8); leafPath(ctx, 33, 6.5);
      ctx.fillStyle = 'rgba(140,216,178,0.5)'; ctx.fill(); ctx.strokeStyle = 'rgba(5,45,34,0.35)'; ctx.lineWidth = 0.8; ctx.stroke();
      ctx.restore();
    }
    g = ctx.createRadialGradient(-4, -5, 1, 0, 0, 15); g.addColorStop(0, '#f8e7b8'); g.addColorStop(0.6, '#d9b76d'); g.addColorStop(1, '#98763a');   // 圆心
    ctx.beginPath(); ctx.arc(0, 0, 14, 0, TAU); ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(65,45,18,0.7)'; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 6.4, 0, TAU); ctx.fillStyle = '#0f4636'; ctx.fill(); ctx.beginPath(); ctx.arc(0, 0, 2.6, 0, TAU); ctx.fillStyle = '#f3dc9e'; ctx.fill();
    ctx.beginPath(); ctx.arc(0, 0, 60, 0, TAU); ctx.lineWidth = 2.2; ctx.strokeStyle = gg; ctx.stroke();   // 金环 + 珠点
    ctx.beginPath(); ctx.arc(0, 0, 66, 0, TAU); ctx.lineWidth = 0.9; ctx.strokeStyle = 'rgba(234,212,160,0.55)'; ctx.stroke();
    ctx.fillStyle = 'rgba(240,220,168,0.8)';
    for (i = 0; i < 24; i++) { a = i * TAU / 24; ctx.beginPath(); ctx.arc(Math.cos(a) * 63.2, Math.sin(a) * 63.2, i % 2 ? 1.1 : 1.7, 0, TAU); ctx.fill(); }
    ctx.restore();
    // ---- 朱印「雀」----
    ctx.save(); ctx.translate(128, 285); ctx.rotate(-0.035);
    ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 5; ctx.shadowOffsetY = 2.5;
    g = ctx.createLinearGradient(-25, -25, 25, 25); g.addColorStop(0, '#c8402f'); g.addColorStop(0.55, '#a92a1d'); g.addColorStop(1, '#7e160f');
    rr(ctx, -25, -25, 50, 50, 6); ctx.fillStyle = g; ctx.fill(); ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(60,12,8,0.7)'; ctx.stroke();
    rr(ctx, -20.2, -20.2, 40.4, 40.4, 3.2); ctx.lineWidth = 1.4; ctx.strokeStyle = 'rgba(251,232,190,0.86)'; ctx.stroke();
    ctx.font = '600 32px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';   // 印面「雀」
    ctx.fillStyle = 'rgba(255,246,220,0.9)'; ctx.fillText('雀', 0, 1.6); ctx.fillStyle = '#fbeccc'; ctx.fillText('雀', 0, 0.6);
    ctx.fillStyle = 'rgba(90,16,10,0.3)';   // 印泥斑驳
    [[-21, -17, 2.4], [20, 18, 2.8], [-18, 21, 1.8], [22, -8, 1.6]].forEach(function (b) { ctx.beginPath(); ctx.arc(b[0], b[1], b[2], 0, TAU); ctx.fill(); });
    ctx.restore();
    ctx.save(); ctx.globalAlpha = 0.05; ctx.strokeStyle = '#fff'; ctx.lineWidth = 8; rr(ctx, 6, 6, 244, 336, 19); ctx.stroke(); ctx.restore();   // 最外层细丝高光
  }
  /* ---------- v2.5：改用上传的全套牌面贴图（js/tiles/NN.png） ---------- */
  var tileImgs = null, tileImgPromise = null;
  var tileBase = 'js/tiles/';
  try {
    var _sc = (typeof document !== 'undefined' && document.currentScript && document.currentScript.src) || '';
    if (_sc) tileBase = _sc.replace(/tile-art\.js(\?.*)?$/, '') + 'tiles/';
  } catch (e) { /* 用默认相对路径 */ }
  function preloadTileImages() {
    if (tileImgPromise) return tileImgPromise;
    if (typeof Image === 'undefined') { tileImgPromise = Promise.resolve(); return tileImgPromise; }
    tileImgs = [];
    var ps = [];
    for (var i = 0; i < 34; i++) {
      (function (idx) {
        var im = new Image();
        im.decoding = 'async';
        var p = new Promise(function (res) {
          var settled = false, timer = null;
          function finish() { if (settled) return; settled = true; if (timer) clearTimeout(timer); res(); }
          // 个别 iOS Safari 对大数据 URL 的 onload 事件可能迟迟不触发；超时后继续，
          // 避免 Promise.all 永远卡在加载页（已加载成功的牌面仍会使用，其余回退内置绘制）。
          timer = setTimeout(finish, 3500);
          im.onload = finish;
          im.onerror = finish;
          setTimeout(function () { if (im.complete && im.naturalWidth > 0) finish(); }, 0);
        });
        // 优先用内嵌 WebP data URL（file:// 下也不会污染 Canvas / WebGL 贴图）；没有时退回同目录 png
        im.src = (root.MJ_TILE_DATA && root.MJ_TILE_DATA[idx]) || (tileBase + (idx < 10 ? '0' : '') + idx + '.png');
        tileImgs[idx] = im;
        ps.push(p);
      })(i);
    }
    tileImgPromise = Promise.all(ps);
    return tileImgPromise;
  }

  /* ---------- 对外接口 ---------- */
  function drawFace(ctx, kind) {
    var k = Math.round(Number(kind));
    if (!isFinite(k) || k < 0 || k > 33) k = 0;
    // 上传牌面贴图已加载：直接用（和 3D 场景 / 牌张弹窗同一套图）
    var im = tileImgs && tileImgs[k];
    if (im && im.complete && im.naturalWidth > 0) {
      ctx.save();
      ctx.drawImage(im, 0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.restore();
      return;
    }
    ctx.save(); ctx.scale(ctx.canvas.width / W, ctx.canvas.height / H);
    drawBase(ctx); drawFrame(ctx);
    if (k < 9) drawWan(ctx, k);
    else if (k < 18) drawTiao(ctx, k - 9);
    else if (k < 27) drawTong(ctx, k - 18);
    else drawHonor(ctx, k - 27);
    ctx.restore();
  }
  function drawBack(ctx) {
    ctx.save(); ctx.scale(ctx.canvas.width / W, ctx.canvas.height / H);
    paintBack(ctx);
    ctx.restore();
  }
  var api = { KIND_NAMES: KIND_NAMES, drawFace: drawFace, drawBack: drawBack, preload: preloadTileImages };
  root.TileArt = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
