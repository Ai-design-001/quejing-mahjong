/* ============================================================
   雀境 · 3D 场景与动画（Three.js r128，全局 THREE）
   - 牌桌 / 牌墙 / 四家手牌 / 牌河 / 副露 / 罗盘 / 当前行动指示
   - 引擎事件 → 逐帧动画；自带 Ticker（暂停 / 倍速）
   - 相机：全景 / 主位 / 俯瞰 / 环绕 / 任意座位 / 自由轨道
   ============================================================ */
/* global THREE */
(function () {
  'use strict';

  /* ----------------------------- 尺寸常量 ----------------------------- */
  var TW = 0.50, TH = 0.68, TT = 0.26;        // 牌宽 / 牌高 / 牌厚
  var FELT_Y = 0.02;
  var FLAT_Y = FELT_Y + TT / 2 + 0.004;
  var HAND_Z = 7.12;
  var MELD_Z = 6.12;
  var WALL_R = 4.95;
  var WALL_PITCH = 0.52;
  var WALL_STACKS = 17;
  // v2.5：牌河整体外移，给相邻两家牌河的转角留出空隙（原 1.93 会让四角互相叠牌）
  var DISCARD_Z = 2.42;
  var DISCARD_ROW_PITCH = 0.70;
  var DISCARD_COL = 7;
  var DISCARD_COL_PITCH = 0.535;
  var HAND_PITCH = 0.545;
  var HAND_PITCH_WIDE = 0.512;
  var MELD_PITCH = 0.515;
  var MELD_GAP = 0.2;
  // v2.5 骰子：白瓷红/蓝点、圆角小骰（0.32）；两骰分居左右独立车道（中心 x = ±0.30）
  var DIE_SIZE = 0.32;
  var DIE_LANE = 0.30;
  var DIE_BOUND = DIE_SIZE * Math.sqrt(3) / 2;   // 立方体任意朝向的外接球半径 ≈ 0.2771
  var DICE_TRAY_R = 0.755;                       // 中央骰盘内半径（= trayRim 半径）
  var TABLE_SIZE = 17.8;
  var FELT_SIZE = 15.9;
  var SEAT_YAW = [0, Math.PI / 2, Math.PI, Math.PI * 1.5];
  var WIND_CHARS = ['东', '南', '西', '北'];
  var WIND_EN = ['EAST', 'SOUTH', 'WEST', 'NORTH'];

  /* ----------------------------- 工具 ----------------------------- */
  function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  var ease = {
    linear: function (t) { return t; },
    inOutCubic: function (t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
    outCubic: function (t) { return 1 - Math.pow(1 - t, 3); },
    outQuart: function (t) { return 1 - Math.pow(1 - t, 4); }
  };

  function roundedRectPath(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function roundedRectShape(w, h, r) {
    var s = new THREE.Shape();
    var x = -w / 2, y = -h / 2;
    r = Math.min(r, w / 2, h / 2);
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y);
    s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r);
    s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h);
    s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r);
    s.quadraticCurveTo(x, y, x + r, y);
    return s;
  }

  /* ----------------------------- Ticker ----------------------------- */
  function Ticker() {
    this.paused = false;
    this.speed = 1;
    this._sleepers = [];
    this._tweens = [];
    this._time = 0;
  }
  Ticker.prototype.sleep = function (seconds) {
    var self = this;
    return new Promise(function (resolve) {
      self._sleepers.push({ left: Math.max(0, seconds), resolve: resolve });
    });
  };
  Ticker.prototype.tween = function (duration, onUpdate, easing) {
    var self = this;
    return new Promise(function (resolve) {
      self._tweens.push({
        t: 0,
        dur: Math.max(0.0001, duration),
        onUpdate: onUpdate,
        ease: easing || ease.inOutCubic,
        resolve: resolve
      });
    });
  };
  Ticker.prototype.update = function (dtRaw) {
    var dt = Math.min(0.06, dtRaw) * this.speed;
    this._time += dt;
    if (this.paused || dt <= 0) return;
    var i, s, tw, p;
    // 顺序处理：后创建的补间后写入，避免同一属性的旧补间覆盖新补间
    if (this._sleepers.length) {
      var sleepers = this._sleepers;
      this._sleepers = [];
      for (i = 0; i < sleepers.length; i++) {
        s = sleepers[i];
        s.left -= dt;
        if (s.left <= 0) s.resolve(); else this._sleepers.push(s);
      }
    }
    if (this._tweens.length) {
      var tweens = this._tweens;
      this._tweens = [];
      for (i = 0; i < tweens.length; i++) {
        tw = tweens[i];
        tw.t += dt;
        p = clamp01(tw.t / tw.dur);
        try { tw.onUpdate(tw.ease(p), p); } catch (e) { console.error(e); }
        if (p >= 1) tw.resolve(); else this._tweens.push(tw);
      }
    }
  };
  Ticker.prototype.clear = function () {
    var ss = this._sleepers, ts = this._tweens;
    this._sleepers = [];
    this._tweens = [];
    ss.forEach(function (s) { s.resolve(); });
    ts.forEach(function (t) { t.resolve(); });
  };

  /* ----------------------------- 场景 ----------------------------- */
  function MahjongScene(canvas) {
    this.canvas = canvas;
    this.ticker = new Ticker();
    this.hand = [[], [], [], []];
    this.meldMeshes = [[], [], [], []];
    this.discardMeshes = [[], [], [], []];
    this.wallQueue = [];
    this.state = null;
    this.godView = true;
    this.revealAll = false;
    this.revealed = new Set();       // 四川：已和牌者亮牌
    this.activeSeat = null;
    this.winner = null;
    this.arrowVisible = true;
    this.instant = false;            // 回放快进 / 跳转：跳过补间
    this.pickEnabled = false;
    this.pickSeat = 0;
    this.pickAllowed = null;
    this.onTilePick = null;
    this.inspectEnabled = false;
    this.onTileInspect = null;
    this.onDiceUpdate = null;
    this.lastDice = null;
    this.breakPos = null;
    this.selSeat = null;
    this.selKind = null;
    this.transparentBg = /[?&]bg=transparent/.test(window.location.search);
    this._roundToken = 0;
    this._camAnim = null;
    this._last = performance.now();
    this._time = 0;
    this.onOrbitChange = null;
    var qs = new URLSearchParams(window.location.search);
    this.quality = qs.get('quality') || 'auto';   // auto | high | low
    this.downgraded = false;
    this.lastFps = 0;

    this._boot();
  }

  MahjongScene.prototype._boot = function () {
    var canvas = this.canvas;
    var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer = renderer;
    var gl = renderer.getContext();
    var dbg = gl.getExtension('WEBGL_debug_renderer_info');
    var gpuName = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : '';
    this.softwareGL = /swiftshader|llvmpipe|software/i.test(String(gpuName));
    var dpr = window.devicePixelRatio || 1;
    // 清晰度：手机 2x/3x 屏按原生像素渲染（最高 3x）；此前封顶 2x 会让 3x 屏的 3D 画面发软
    var maxDpr = Math.min(dpr, 3);
    if (this.quality === 'high') renderer.setPixelRatio(this.softwareGL ? 1 : maxDpr);
    else if (this.quality === 'low') renderer.setPixelRatio(0.7);
    else renderer.setPixelRatio(this.softwareGL ? 0.86 : maxDpr);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.shadowMap.enabled = this.quality !== 'low';
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x000000, 0);
    this.maxAniso = renderer.capabilities.getMaxAnisotropy();
    // 用户反馈「加了光影反而看不清牌」：停用写实光影，统一使用清晰易读的经典材质
    this.realistic = false;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x06120e, 0.012);
    if (this.realistic) {
      try {
        MJRealism.applyRendererSettings(renderer, {
          toneMapping: THREE.ACESFilmicToneMapping, exposure: 0.8,
          shadows: true, shadowMapType: THREE.PCFSoftShadowMap
        });
        this.envHandle = MJRealism.createEnvironment(renderer, this.scene);
      } catch (e) {
        console.warn('realism environment failed', e);
        this.realistic = false;
      }
    }
    var _s0 = this._stageSize();
    this.camera = new THREE.PerspectiveCamera(36, _s0.w / _s0.h, 0.1, 120);
    this.camera.position.set(0, 22.5, 20.2);

    var controls = new THREE.OrbitControls(this.camera, canvas);
    this.controls = controls;
    controls.target.set(0, 0.1, 1.75);
    controls.enableDamping = true;
    controls.dampingFactor = 0.075;
    controls.rotateSpeed = 0.52;
    controls.zoomSpeed = 0.75;
    controls.panSpeed = 0.72;
    controls.minDistance = 7;
    // 竖屏手机需要更远的机位才能把整张牌桌放进屏幕（旧上限 40 会把 390×844 卡在裁切位置）
    controls.maxDistance = 90;
    controls.minPolarAngle = 0.06;
    controls.maxPolarAngle = 1.44;
    controls.autoRotateSpeed = 1.15;
    controls.screenSpacePanning = false;
    var self = this;
    controls.addEventListener('start', function () {
      if (controls.autoRotate) {
        controls.autoRotate = false;
        if (self.onOrbitChange) self.onOrbitChange(false);
      }
      if (self._camAnim) self._camAnim = null;
    });
    controls.update();
    // 初始机位按窗口比例自适应（窄屏自动拉远，宽屏适当拉近）
    var initialView = this._viewSpec('wide');
    this.camera.position.set(initialView.pos[0], initialView.pos[1], initialView.pos[2]);
    controls.target.set(initialView.target[0], initialView.target[1], initialView.target[2]);
    controls.update();

    this._setupLights();
    this._buildTileAssets();   // 需要先建好朝向四元数
    this._buildTable();
    this._buildCompass();
    this._buildSeatLabels();
    this._buildMarkers();
    this._buildDice();
    this._buildDust();

    this.tilesGroup = new THREE.Group();
    this.scene.add(this.tilesGroup);

    this._loopBound = this._loop.bind(this);
    // v5.12：尺寸/比例稳定化。iOS 捏合缩放时 window.innerWidth/innerHeight 会随可视视口变化，
    // 但 #stage（canvas 的 CSS 盒子）没有变；旧代码拿 inner 尺寸更新 buffer → 宽高比不一致 → 牌桌变形。
    // 现在全部以 #stage 实际盒子为准，并用 ResizeObserver + visualViewport + 多次延迟兜底。
    this._onResizeBound = this._onResize.bind(this);
    window.addEventListener('resize', this._onResizeBound);
    window.addEventListener('orientationchange', function () {
      [0, 80, 240, 520, 1000, 1600].forEach(function (ms) { setTimeout(self._onResizeBound, ms); });
    });
    if (window.visualViewport) window.visualViewport.addEventListener('resize', this._onResizeBound);
    if (window.ResizeObserver && this.canvas && this.canvas.parentElement) {
      try { this._stageRO = new ResizeObserver(this._onResizeBound); this._stageRO.observe(this.canvas.parentElement); } catch (e) {}
    }
    window.addEventListener('pageshow', this._onResizeBound);
    this._bindPointer();
    this._onResize();
    this._last = performance.now();
    requestAnimationFrame(this._loopBound);
  };

  /* ----------------------------- 手牌点击拾取（上手模式） ----------------------------- */
  MahjongScene.prototype._bindPointer = function () {
    var self = this;
    var down = null;
    var c = this.canvas;
    c.addEventListener('pointerdown', function (e) {
      if (e.button === 0 || e.pointerType === 'touch') down = { x: e.clientX, y: e.clientY };
    });
    c.addEventListener('pointerup', function (e) {
      if ((!self.pickEnabled && !self.inspectEnabled) || !down) { down = null; return; }
      var dx = e.clientX - down.x, dy = e.clientY - down.y;
      down = null;
      if (Math.sqrt(dx * dx + dy * dy) > 7) return; // 拖动视角，不算点击
      if (self.inspectEnabled) {
        var info = self._pickInfoAt(e.clientX, e.clientY);
        if (info && self.onTileInspect) self.onTileInspect(info);
        return;
      }
      var kind = self._pickAt(e.clientX, e.clientY);
      if (kind == null) return;
      if (self.pickAllowed && self.pickAllowed.indexOf(kind) < 0) return;
      if (self.onTilePick) self.onTilePick(kind);
    });
    c.addEventListener('pointermove', function (e) {
      if (self.inspectEnabled) {
        var info = self._pickInfoAt(e.clientX, e.clientY);
        c.style.cursor = info && !info.hidden ? 'pointer' : 'grab';
        return;
      }
      if (!self.pickEnabled) return;
      var kind = self._pickAt(e.clientX, e.clientY);
      var ok = kind != null && (!self.pickAllowed || self.pickAllowed.indexOf(kind) >= 0);
      c.style.cursor = ok ? 'pointer' : 'grab';
    });
  };

  MahjongScene.prototype._pickAt = function (clientX, clientY) {
    var rect = this.canvas.getBoundingClientRect();
    var nx = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    var ny = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    if (!this._raycaster) this._raycaster = new THREE.Raycaster();
    this._raycaster.setFromCamera({ x: nx, y: ny }, this.camera);
    var arr = this.hand[this.pickSeat] || [];
    if (!arr.length) return null;
    var hits = this._raycaster.intersectObjects(arr, true);
    if (!hits.length) return null;
    var o = hits[0].object;
    while (o && !(o.userData && typeof o.userData.kind === 'number' && arr.indexOf(o) >= 0)) o = o.parent;
    if (!o) return null;
    return o.userData.kind;
  };

  MahjongScene.prototype.enableHandPick = function (seat, allowedKinds, onPick) {
    this.pickEnabled = true;
    this.pickSeat = seat;
    this.pickAllowed = allowedKinds || null;
    this.onTilePick = onPick || null;
    this.canvas.style.cursor = 'pointer';
  };

  MahjongScene.prototype.disableHandPick = function () {
    this.pickEnabled = false;
    this.onTilePick = null;
    this.pickAllowed = null;
    this.canvas.style.cursor = '';
  };

  /* ----------------------------- 任意牌点击查看（手牌 / 牌河 / 副露） ----------------------------- */
  MahjongScene.prototype._findTileZone = function (obj) {
    var o = obj;
    while (o && !(o.userData && typeof o.userData.kind === 'number')) o = o.parent;
    if (!o) return null;
    for (var p = 0; p < 4; p++) {
      if (this.hand[p].indexOf(o) >= 0) return { seat: p, zone: 'hand' };
      if (this.discardMeshes[p].indexOf(o) >= 0) return { seat: p, zone: 'discard' };
      if (this.meldMeshes[p].indexOf(o) >= 0) return { seat: p, zone: 'meld' };
    }
    return null;
  };

  MahjongScene.prototype._pickInfoAt = function (clientX, clientY) {
    var rect = this.canvas.getBoundingClientRect();
    var nx = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    var ny = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    if (!this._raycaster) this._raycaster = new THREE.Raycaster();
    this._raycaster.setFromCamera({ x: nx, y: ny }, this.camera);
    if (!this.tilesGroup) return null;
    var hits = this._raycaster.intersectObjects(this.tilesGroup.children, true);
    for (var h = 0; h < hits.length; h++) {
      var z = this._findTileZone(hits[h].object);
      if (!z) continue;
      var o = hits[h].object;
      while (o && !(o.userData && typeof o.userData.kind === 'number')) o = o.parent;
      if (!o) continue;
      var hidden = z.zone === 'hand' && !this._handFaceUp(z.seat);
      return {
        seat: z.seat, zone: z.zone,
        kind: hidden ? null : o.userData.kind,
        hidden: hidden
      };
    }
    return null;
  };

  MahjongScene.prototype.enableTileInspect = function (onPick) {
    this.inspectEnabled = true;
    this.onTileInspect = onPick || null;
    this.canvas.style.cursor = 'grab';
  };

  MahjongScene.prototype.disableTileInspect = function () {
    this.inspectEnabled = false;
    this.onTileInspect = null;
    this.canvas.style.cursor = '';
  };

  /* ----------------------------- 灯光 ----------------------------- */
  MahjongScene.prototype._setupLights = function () {
    var scene = this.scene;
    if (this.realistic) {
      try {
        var L = MJRealism.createLights(scene, {
          quality: 'high',
          shadowMapSize: (this.quality === 'high' || !this.softwareGL) ? 2048 : 1024,
          shadows: true
        });
        // 把预设往「深夜牌室」压一档：主光/环境光降低，保留高光与暖色重点光
        if (L.hemi) L.hemi.intensity = 0.28;
        if (L.key) L.key.intensity = 1.38;
        if (L.fill) L.fill.intensity = 0.20;
        if (L.rim) L.rim.intensity = 0.26;
        if (L.warm) L.warm.intensity = 0.36;
        this.lights = L;
        this.keyLight = L.key;
        return;
      } catch (e) {
        console.warn('realism lights failed, fallback', e);
        this.realistic = false;
      }
    }
    scene.add(new THREE.HemisphereLight(0xfff1d8, 0x0a2a22, 0.78));

    var key = new THREE.DirectionalLight(0xfff2dc, 1.28);
    key.position.set(6.5, 17, 11);
    key.castShadow = this.quality !== 'low';
    var sm = (this.quality === 'high' || !this.softwareGL) ? 2048 : 1024;
    key.shadow.mapSize.width = sm;
    key.shadow.mapSize.height = sm;
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 46;
    key.shadow.camera.left = -12;
    key.shadow.camera.right = 12;
    key.shadow.camera.top = 12;
    key.shadow.camera.bottom = -12;
    key.shadow.bias = -0.0006;
    key.shadow.radius = 3;
    scene.add(key);
    this.keyLight = key;

    var fill = new THREE.DirectionalLight(0x9fd8c8, 0.38);
    fill.position.set(-9, 8, -8);
    scene.add(fill);

    var warm = new THREE.PointLight(0xffd9a0, 0.55, 34, 2);
    warm.position.set(0, 8.5, -5.5);
    scene.add(warm);
  };

  /* ----------------------------- 程序化贴图 ----------------------------- */
  MahjongScene.prototype._canvasTex = function (w, h, draw) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    var ctx = c.getContext('2d');
    draw(ctx, w, h);
    var t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = this.maxAniso;
    return t;
  };

  MahjongScene.prototype._makeWoodTexture = function () {
    var self = this;
    var tex = self._canvasTex(1024, 1024, function (ctx, W, H) {
      var g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#2c1b13');
      g.addColorStop(0.45, '#1c110c');
      g.addColorStop(1, '#2e1c14');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      var seed = 20260917;
      function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
      var i, x, y;
      for (i = 0; i < 170; i++) {
        y = rnd() * H;
        ctx.strokeStyle = 'rgba(' + (54 + (rnd() * 46 | 0)) + ',' + (32 + (rnd() * 22 | 0)) + ',' + (18 + (rnd() * 14 | 0)) + ',' + (0.06 + rnd() * 0.16).toFixed(3) + ')';
        ctx.lineWidth = 0.6 + rnd() * 2.6;
        ctx.beginPath();
        for (x = 0; x <= W; x += 24) {
          var yy = y + Math.sin(x * 0.0075 + i * 1.7) * 9 + Math.sin(x * 0.023 + i) * 2.5;
          if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
        }
        ctx.stroke();
      }
      for (i = 0; i < 24; i++) {
        var cx = rnd() * W, cy = rnd() * H, rr = 6 + rnd() * 22;
        var rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, rr);
        rg.addColorStop(0, 'rgba(10,6,4,.32)');
        rg.addColorStop(1, 'rgba(10,6,4,0)');
        ctx.fillStyle = rg;
        ctx.fillRect(cx - rr, cy - rr, rr * 2, rr * 2);
      }
    });
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(0.06, 0.06);
    return tex;
  };

  MahjongScene.prototype._makeFeltTexture = function () {
    var self = this;
    return self._canvasTex(1024, 1024, function (ctx, W, H) {
      var g = ctx.createRadialGradient(W * 0.5, H * 0.46, 30, W * 0.5, H * 0.5, W * 0.72);
      g.addColorStop(0, '#1b735c');
      g.addColorStop(0.42, '#0f5545');
      g.addColorStop(0.82, '#0a4034');
      g.addColorStop(1, '#062b24');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

      var seed = 99173;
      function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
      var i;
      for (i = 0; i < 26000; i++) {
        var x = rnd() * W, y = rnd() * H;
        var light = rnd() > 0.5;
        ctx.fillStyle = light ? 'rgba(255,255,255,' + (0.006 + rnd() * 0.024).toFixed(3) + ')' : 'rgba(0,0,0,' + (0.01 + rnd() * 0.035).toFixed(3) + ')';
        var r = 0.4 + rnd() * 1.5;
        ctx.fillRect(x, y, r, r);
      }
      for (i = 0; i < 240; i++) {
        var fx = rnd() * W, fy = rnd() * H, len = 8 + rnd() * 26, ang = rnd() * Math.PI;
        ctx.strokeStyle = rnd() > 0.5 ? 'rgba(255,255,255,.022)' : 'rgba(0,0,0,.035)';
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.lineTo(fx + Math.cos(ang) * len, fy + Math.sin(ang) * len);
        ctx.stroke();
      }
      // vignette
      var vg = ctx.createRadialGradient(W * 0.5, H * 0.48, W * 0.26, W * 0.5, H * 0.5, W * 0.66);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,.34)');
      ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);

      // gold border
      ctx.save();
      ctx.strokeStyle = 'rgba(232,194,127,.46)';
      ctx.lineWidth = 4;
      roundedRectPath(ctx, 30, 30, W - 60, H - 60, 86);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(232,194,127,.2)';
      ctx.lineWidth = 1.6;
      roundedRectPath(ctx, 46, 46, W - 92, H - 92, 74);
      ctx.stroke();
      // corner ornaments
      ctx.strokeStyle = 'rgba(232,194,127,.4)';
      ctx.lineWidth = 2.4;
      [[30, 30, 1, 1], [W - 30, 30, -1, 1], [30, H - 30, 1, -1], [W - 30, H - 30, -1, -1]].forEach(function (c) {
        ctx.beginPath();
        ctx.moveTo(c[0] + c[2] * 64, c[1] + c[3] * 14);
        ctx.lineTo(c[0] + c[2] * 14, c[1] + c[3] * 14);
        ctx.lineTo(c[0] + c[2] * 14, c[1] + c[3] * 64);
        ctx.stroke();
      });
      // mid-edge diamonds
      ctx.fillStyle = 'rgba(232,194,127,.32)';
      [[W / 2, 24], [W / 2, H - 24], [24, H / 2], [W - 24, H / 2]].forEach(function (p) {
        ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(Math.PI / 4); ctx.fillRect(-6, -6, 12, 12); ctx.restore();
      });
      ctx.restore();
    });
  };

  /* ----------------------------- 牌桌 ----------------------------- */
  MahjongScene.prototype._buildTable = function () {
    var scene = this.scene;

    // soft halo below the table
    var haloTex = this._canvasTex(256, 256, function (ctx, W, H) {
      var g = ctx.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, W / 2);
      g.addColorStop(0, 'rgba(232,194,127,.32)');
      g.addColorStop(0.45, 'rgba(232,194,127,.12)');
      g.addColorStop(1, 'rgba(232,194,127,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    });
    var halo = new THREE.Mesh(
      new THREE.PlaneGeometry(44, 44),
      new THREE.MeshBasicMaterial({ map: haloTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.9 })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = -0.42;
    scene.add(halo);
    if (this.transparentBg) halo.visible = false;
    this.halo = halo;

    // wooden slab
    var woodTex, woodMat;
    if (this.realistic) {
      woodTex = MJRealism.makeWoodTexture({ size: 1024, anisotropy: this.maxAniso });
      woodTex.repeat.set(0.06, 0.06);
      woodMat = MJRealism.createTableMaterials({ woodTex: woodTex, feltTex: null }, {
        woodColor: 0xac8f6f, woodEnvMapIntensity: 0.5, woodRoughness: 0.42
      }).woodMat;
    } else {
      woodTex = this._makeWoodTexture();
      woodMat = new THREE.MeshStandardMaterial({ map: woodTex, color: 0xffffff, roughness: 0.46, metalness: 0.22 });
    }
    var slabShape = roundedRectShape(TABLE_SIZE, TABLE_SIZE, 1.9);
    var slabGeo = new THREE.ExtrudeGeometry(slabShape, {
      depth: 0.62, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 3, curveSegments: 18
    });
    var slab = new THREE.Mesh(slabGeo, woodMat);
    slab.rotation.x = -Math.PI / 2;
    slab.position.y = -0.7;
    slab.receiveShadow = true;
    scene.add(slab);
    this.slab = slab;
    this.woodMat = woodMat;

    // thin gold inlay ring on the rim
    var outerS = roundedRectShape(TABLE_SIZE - 0.56, TABLE_SIZE - 0.56, 1.6);
    outerS.holes.push(new THREE.Path(roundedRectShape(TABLE_SIZE - 0.66, TABLE_SIZE - 0.66, 1.55).getPoints(40)));
    var ringGeo = new THREE.ShapeGeometry(outerS, 28);
    var ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xc9a25d, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.008;
    scene.add(ring);
    this.ring = ring;

    // felt
    var feltTex, feltMat;
    if (this.realistic) {
      feltTex = MJRealism.makeFeltTexture({ size: 1024, anisotropy: this.maxAniso });
      feltMat = MJRealism.createTableMaterials({ woodTex: woodTex, feltTex: feltTex }, {
        feltColor: 0x7f9589, feltEnvMapIntensity: 0.16
      }).feltMat;
    } else {
      feltTex = this._makeFeltTexture();
      feltMat = new THREE.MeshStandardMaterial({ map: feltTex, roughness: 0.94, metalness: 0.0 });
    }
    var feltShape = roundedRectShape(FELT_SIZE, FELT_SIZE, 1.12);
    var feltGeo = new THREE.ShapeGeometry(feltShape, 28);
    var pos = feltGeo.attributes.position, uv = feltGeo.attributes.uv;
    for (var i = 0; i < pos.count; i++) {
      uv.setXY(i, pos.getX(i) / FELT_SIZE + 0.5, pos.getY(i) / FELT_SIZE + 0.5);
    }
    uv.needsUpdate = true;
    var felt = new THREE.Mesh(feltGeo, feltMat);
    felt.rotation.x = -Math.PI / 2;
    felt.position.y = FELT_Y;
    felt.receiveShadow = true;
    scene.add(felt);
    this.feltMesh = felt;
    this.feltMat = felt.material;
    this.feltTex = feltTex;
    this.woodTex = woodTex;

    // inner dark bevel around felt (slight frame shadow)
    var frameOuter = roundedRectShape(FELT_SIZE + 0.32, FELT_SIZE + 0.32, 1.24);
    frameOuter.holes.push(new THREE.Path(roundedRectShape(FELT_SIZE - 0.02, FELT_SIZE - 0.02, 1.1).getPoints(40)));
    var frameGeo = new THREE.ShapeGeometry(frameOuter, 28);
    var frame = new THREE.Mesh(frameGeo, new THREE.MeshBasicMaterial({ color: 0x120d09, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
    frame.rotation.x = -Math.PI / 2;
    frame.position.y = 0.012;
    scene.add(frame);

    // 写实模式：桌下织毯（直播透明背景时不要，避免挡住透明底）
    if (this.realistic && !this.transparentBg && /[?&]rug=1/.test(window.location.search)) {
      try {
        var rugTex = MJRealism.makeRugTexture({ size: 1024, anisotropy: this.maxAniso, repeat: [5, 5] });
        var rugMat = MJRealism.createRugMaterial(rugTex, { color: 0x4a5a52, envMapIntensity: 0.08 });
        var rug = new THREE.Mesh(new THREE.PlaneGeometry(64, 64), rugMat);
        rug.rotation.x = -Math.PI / 2;
        rug.position.y = -0.82;
        rug.receiveShadow = true;
        scene.add(rug);
        this.rug = rug;
      } catch (e) { console.warn('rug failed', e); }
    }
  };

  /* ----------------------------- 中央转盘（骰盘 + 四家定缺） ----------------------------- */
  MahjongScene.prototype._buildCompass = function () {
    var canvas = document.createElement('canvas');
    canvas.width = 1024; canvas.height = 1024;
    this.compass = { canvas: canvas, tex: null, mesh: null };
    this.dingques = [null, null, null, null];
    this._paintCompass();
    var tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = this.maxAniso;
    this.compass.tex = tex;
    var mesh = new THREE.Mesh(
      new THREE.CircleGeometry(1.42, 72),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.52, metalness: 0.18, emissive: 0x1a130a, emissiveIntensity: 0.35 })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.032;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    this.compass.mesh = mesh;

    // soft under-glow on felt
    var glowTex = this._canvasTex(256, 256, function (ctx, W, H) {
      var g = ctx.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2);
      g.addColorStop(0, 'rgba(232,194,127,.26)');
      g.addColorStop(0.6, 'rgba(232,194,127,.07)');
      g.addColorStop(1, 'rgba(232,194,127,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    });
    var glow = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 4.4),
      new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.85 })
    );
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = 0.028;
    this.scene.add(glow);

    // 转盘金边（托盘外沿）
    var rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.755, 0.022, 8, 72),
      new THREE.MeshStandardMaterial({ color: 0xe3b96b, emissive: 0x5a3d16, emissiveIntensity: 0.5, metalness: 0.7, roughness: 0.32 })
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.05;
    this.scene.add(rim);
    this.trayRim = rim;

    // 转盘上的旋转刻度环（掷骰时转动）
    var ringTex = this._canvasTex(512, 512, function (ctx, W, H) {
      var C = W / 2;
      ctx.clearRect(0, 0, W, H);
      ctx.save();
      ctx.translate(C, C);
      ctx.strokeStyle = 'rgba(246,217,159,.86)';
      ctx.shadowColor = 'rgba(246,217,159,.9)'; ctx.shadowBlur = 12;
      ctx.lineWidth = 6; ctx.lineCap = 'round';
      for (var i = 0; i < 36; i++) {
        if (i % 9 === 0) continue;
        var a0 = i / 36 * Math.PI * 2, a1 = a0 + 0.09;
        ctx.beginPath(); ctx.arc(0, 0, 227, a0, a1); ctx.stroke();
      }
      // four arrow heads toward center
      for (var k = 0; k < 4; k++) {
        ctx.save(); ctx.rotate(k * Math.PI / 2 + Math.PI / 4);
        ctx.beginPath(); ctx.moveTo(0, -247); ctx.lineTo(-14, -224); ctx.lineTo(14, -224); ctx.closePath();
        ctx.fillStyle = 'rgba(246,217,159,.9)'; ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    });
    var ring = new THREE.Mesh(
      new THREE.PlaneGeometry(1.62, 1.62),
      new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.052;
    ring.renderOrder = 3;
    this.scene.add(ring);
    this.turntableRing = ring;
  };

  // 重画转盘贴图：中间骰盘 + 四家方位；定缺后方位牌变成「东 缺万 / 南 缺条 …」徽标
  MahjongScene.prototype._paintCompass = function () {
    if (!this.compass || !this.compass.canvas) return;
    var canvas = this.compass.canvas;
    var ctx = canvas.getContext('2d');
    var W = canvas.width, H = canvas.height, C = W / 2;
    var dq = this.dingques || [null, null, null, null];
    ctx.clearRect(0, 0, W, H);
    // disc
    var g = ctx.createRadialGradient(C * 0.86, C * 0.8, 20, C, C, 470);
    g.addColorStop(0, '#1c4d3d');
    g.addColorStop(0.55, '#103a2f');
    g.addColorStop(1, '#08241d');
    ctx.beginPath(); ctx.arc(C, C, 470, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
    // outer rings
    ctx.strokeStyle = 'rgba(232,194,127,.82)'; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.arc(C, C, 462, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(232,194,127,.32)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(C, C, 430, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(232,194,127,.16)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(C, C, 392, 0, Math.PI * 2); ctx.stroke();
    // ticks
    for (var i = 0; i < 72; i++) {
      var a = i / 72 * Math.PI * 2;
      var r1 = 434, r2 = (i % 6 === 0) ? 452 : 444;
      ctx.strokeStyle = i % 6 === 0 ? 'rgba(232,194,127,.45)' : 'rgba(232,194,127,.2)';
      ctx.lineWidth = i % 6 === 0 ? 3 : 1.5;
      ctx.beginPath();
      ctx.moveTo(C + Math.cos(a) * r1, C + Math.sin(a) * r1);
      ctx.lineTo(C + Math.cos(a) * r2, C + Math.sin(a) * r2);
      ctx.stroke();
    }
    // inner dice tray
    ctx.beginPath(); ctx.arc(C, C, 250, 0, Math.PI * 2);
    var cg = ctx.createRadialGradient(C - 50, C - 60, 12, C, C, 250);
    cg.addColorStop(0, '#2a5140'); cg.addColorStop(0.62, '#143c30'); cg.addColorStop(1, '#0a251d');
    ctx.fillStyle = cg; ctx.fill();
    ctx.strokeStyle = 'rgba(232,194,127,.78)'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.arc(C, C, 250, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(232,194,127,.26)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(C, C, 230, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(232,194,127,.13)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(C, C, 208, 0, Math.PI * 2); ctx.stroke();
    // center emblem (dice cover it during opening)
    ctx.save();
    ctx.fillStyle = 'rgba(232,194,127,.92)';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(232,194,127,.55)'; ctx.shadowBlur = 18;
    // v2.5：中间「雀」字放大（112 → 156px），更醒目
    ctx.font = '700 156px "STKaiti","KaiTi","Kaiti SC","SimSun",serif';
    ctx.fillText('雀', C, C + 8);
    ctx.restore();
    // four wind characters around the dice tray（定缺徽标是叠在上面的 3D 平面，更大更清楚）
    // v2.5：东南西北往外圈靠（330 → 362px），字略收小以免压到 430 刻度环
    var RAD = 362;
    var dirs = [
      { x: C, y: C + RAD, rot: 0, wind: '东' },
      { x: C + RAD, y: C, rot: -Math.PI / 2, wind: '南' },
      { x: C, y: C - RAD, rot: Math.PI, wind: '西' },
      { x: C - RAD, y: C, rot: Math.PI / 2, wind: '北' }
    ];
    for (var d = 0; d < 4; d++) {
      var it = dirs[d];
      ctx.save();
      ctx.translate(it.x, it.y); ctx.rotate(it.rot);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#efd5a2';
      ctx.shadowColor = 'rgba(232,194,127,.7)'; ctx.shadowBlur = 24;
      ctx.font = '700 126px "STKaiti","KaiTi","Kaiti SC","SimSun",serif';
      ctx.fillText(it.wind, 0, 5);
      ctx.restore();
    }
  };

  // 四家定缺徽标：叠在转盘上的 3D 平面（东 缺万 / 南 缺条 / 西 缺筒 / 北 缺条），比贴在桌沿更醒目
  MahjongScene.prototype._buildDqBadges = function () {
    var self = this;
    this.dqBadges = [];
    for (var p = 0; p < 4; p++) {
      (function (p) {
        var canvas = document.createElement('canvas');
        canvas.width = 512; canvas.height = 176;
        var tex = new THREE.CanvasTexture(canvas);
        tex.encoding = THREE.sRGBEncoding;
        tex.anisotropy = self.maxAniso;
        var mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
        var mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.481), mat);
        var w = self.localToWorld(p, 0, 0.95);
        mesh.position.set(w[0], 0.062, w[1]);
        mesh.quaternion.copy(self.quatUp[0]);
        mesh.renderOrder = 4;
        mesh.visible = false;
        self.scene.add(mesh);
        self.dqBadges.push({ canvas: canvas, tex: tex, mesh: mesh });
      })(p);
    }
  };

  MahjongScene.prototype._paintDqBadge = function (p, suit) {
    var b = this.dqBadges && this.dqBadges[p];
    if (!b) return;
    var ctx = b.canvas.getContext('2d');
    var W = b.canvas.width, H = b.canvas.height;
    ctx.clearRect(0, 0, W, H);
    var cols = ['#f3b58f', '#a9e3bf', '#add4f0'];
    var sc = cols[suit] || '#e8c27f';
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 18;
    roundedRectPath(ctx, 8, 16, W - 16, H - 32, 46);
    ctx.fillStyle = 'rgba(4,14,11,.93)'; ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = sc; ctx.lineWidth = 7; ctx.globalAlpha = 0.82; ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
    ctx.fillStyle = '#efd5a2';
    ctx.font = '700 82px "STKaiti","KaiTi","Kaiti SC","SimSun",serif';
    ctx.fillText(WIND_CHARS[p], 92, H / 2 + 4);
    ctx.fillStyle = sc;
    ctx.font = '600 62px "STKaiti","KaiTi","Kaiti SC","Microsoft YaHei",serif';
    ctx.fillText('缺', 236, H / 2 + 6);
    ctx.font = '700 88px "STKaiti","KaiTi","Kaiti SC","SimSun",serif';
    ctx.fillText(['万', '条', '筒'][suit], 356, H / 2 + 4);
    ctx.restore();
    b.tex.needsUpdate = true;
  };

  MahjongScene.prototype._updateDqBadges = function () {
    if (!this.dqBadges) return;
    for (var p = 0; p < 4; p++) {
      var b = this.dqBadges[p];
      var s = this.dingques ? this.dingques[p] : null;
      if (s == null || s < 0 || s > 2) { b.mesh.visible = false; continue; }
      this._paintDqBadge(p, s);
      b.mesh.visible = true;
    }
  };

  MahjongScene.prototype._resetDingques = function () {
    this.dingques = [null, null, null, null];
    if (this.dqBadges) for (var i = 0; i < this.dqBadges.length; i++) this.dqBadges[i].mesh.visible = false;
    this._resetSeatLabels();
  };

  /* ----------------------------- 桌沿方位牌 ----------------------------- */
  MahjongScene.prototype._buildSeatLabels = function () {
    var self = this;
    this.seatLabels = [];
    for (var p = 0; p < 4; p++) {
      (function (p) {
        var canvas = document.createElement('canvas');
        canvas.width = 600; canvas.height = 112;
        self._paintSeatLabel(canvas, p, null);
        var tex = new THREE.CanvasTexture(canvas);
        tex.encoding = THREE.sRGBEncoding;
        tex.anisotropy = self.maxAniso;
        var mesh = new THREE.Mesh(
          new THREE.PlaneGeometry(2.7, 0.504),
          new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
        );
        var pos = self.localToWorld(p, 0, 8.42);
        mesh.position.set(pos[0], 0.05, pos[1]);
        mesh.quaternion.copy(self.quatUp[p]);
        mesh.renderOrder = 2;
        self.scene.add(mesh);
        self.seatLabels[p] = { canvas: canvas, tex: tex, mesh: mesh };
      })(p);
    }
  };

  // 重画座位牌：定缺后永久标出「缺 万/条/筒」，四家都能一眼看到
  MahjongScene.prototype._paintSeatLabel = function (canvas, p, dingque) {
    var ctx = canvas.getContext('2d');
    var W = canvas.width, H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    roundedRectPath(ctx, 4, 8, W - 8, H - 16, 34);
    ctx.fillStyle = 'rgba(5,15,12,.82)'; ctx.fill();
    ctx.strokeStyle = 'rgba(232,194,127,.42)'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#e8c27f';
    ctx.font = '700 66px "STKaiti","KaiTi","Kaiti SC","SimSun",serif';
    ctx.textAlign = 'left';
    ctx.fillText(WIND_CHARS[p], 46, H / 2 + 4);
    ctx.fillStyle = 'rgba(242,232,212,.82)';
    ctx.font = '600 30px "Microsoft YaHei",sans-serif';
    ctx.fillText(WIND_CHARS[p] + '家', 142, H / 2 + 1);
    ctx.fillStyle = 'rgba(232,194,127,.62)';
    ctx.font = '400 23px Georgia,serif';
    ctx.fillText(WIND_EN[p].split('').join('\u2009'), 248, H / 2 + 2);
    // 桌沿座位牌：定缺后显示「缺 万/条/筒」（用户要求放回桌边）
    if (dingque != null && dingque >= 0 && dingque <= 2) {
      var suitCols = ['#f3b58f', '#a9e3bf', '#add4f0'];
      var sc = suitCols[dingque];
      ctx.save();
      roundedRectPath(ctx, W - 184, H / 2 - 25, 150, 50, 25);
      ctx.fillStyle = 'rgba(4,14,11,.78)'; ctx.fill();
      ctx.strokeStyle = sc; ctx.lineWidth = 2.5; ctx.globalAlpha = 0.85; ctx.stroke();
      ctx.restore();
      ctx.globalAlpha = 1;
      ctx.fillStyle = sc;
      ctx.textAlign = 'center';
      ctx.font = '600 33px "STKaiti","KaiTi","Kaiti SC","Microsoft YaHei",serif';
      ctx.fillText('缺 ' + ['万', '条', '筒'][dingque], W - 109, H / 2 + 3);
    } else {
      // right side diamond dots (未定缺 / 推倒胡)
      ctx.fillStyle = 'rgba(232,194,127,.35)';
      for (var i = 0; i < 3; i++) {
        ctx.save(); ctx.translate(W - 76 - i * 26, H / 2); ctx.rotate(Math.PI / 4); ctx.fillRect(-5, -5, 10, 10); ctx.restore();
      }
    }
  };

  MahjongScene.prototype._resetSeatLabels = function () {
    if (!this.seatLabels) return;
    for (var p = 0; p < 4; p++) {
      var sl = this.seatLabels[p];
      if (!sl) continue;
      this._paintSeatLabel(sl.canvas, p, null);
      sl.tex.needsUpdate = true;
    }
  };

  MahjongScene.prototype.setSeatDingque = function (p, suit) {
    // 用户要求：定缺标记放回桌边座位牌（转盘中央不再叠徽标）
    if (!this.dingques) this.dingques = [null, null, null, null];
    this.dingques[p] = suit;
    if (this.dqBadges) for (var i = 0; i < this.dqBadges.length; i++) this.dqBadges[i].mesh.visible = false;
    var sl = this.seatLabels && this.seatLabels[p];
    if (sl) {
      this._paintSeatLabel(sl.canvas, p, suit);
      sl.tex.needsUpdate = true;
    }
  };

  /* ----------------------------- 指示器（箭头 + 光带） ----------------------------- */
  MahjongScene.prototype._buildMarkers = function () {
    var self = this;

    // hand-area glow frame
    var glowTex = this._canvasTex(1024, 224, function (ctx, W, H) {
      ctx.clearRect(0, 0, W, H);
      // soft fill
      var g = ctx.createLinearGradient(0, 0, W, 0);
      g.addColorStop(0, 'rgba(232,194,127,.02)');
      g.addColorStop(0.5, 'rgba(232,194,127,.20)');
      g.addColorStop(1, 'rgba(232,194,127,.02)');
      ctx.save();
      ctx.shadowColor = 'rgba(232,194,127,.9)';
      ctx.shadowBlur = 30;
      roundedRectPath(ctx, 40, 32, W - 80, H - 64, 46);
      ctx.fillStyle = g; ctx.fill();
      ctx.restore();
      // outer gold frame
      ctx.save();
      ctx.shadowColor = 'rgba(246,217,159,.95)';
      ctx.shadowBlur = 26;
      ctx.strokeStyle = 'rgba(250,228,186,.86)';
      ctx.lineWidth = 7;
      roundedRectPath(ctx, 40, 32, W - 80, H - 64, 46);
      ctx.stroke();
      ctx.restore();
      // inner hairline
      ctx.strokeStyle = 'rgba(255,240,208,.34)';
      ctx.lineWidth = 2;
      roundedRectPath(ctx, 58, 50, W - 116, H - 100, 34);
      ctx.stroke();
      // corner diamonds
      ctx.fillStyle = 'rgba(255,236,198,.85)';
      [[40, 32], [W - 40, 32], [40, H - 32], [W - 40, H - 32]].forEach(function (c) {
        ctx.save(); ctx.translate(c[0], c[1]); ctx.rotate(Math.PI / 4); ctx.fillRect(-7, -7, 14, 14); ctx.restore();
      });
    });
    this.turnGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(8.7, 1.9),
      new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, opacity: 0.62, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    this.turnGlow.visible = false;
    this.scene.add(this.turnGlow);

    // 教学：推荐打出的手牌外框（悬浮在牌面上方）
    var hintTex = this._canvasTex(256, 320, function (ctx, W, H) {
      ctx.clearRect(0, 0, W, H);
      ctx.save();
      ctx.shadowColor = 'rgba(255,215,140,.95)';
      ctx.shadowBlur = 24;
      roundedRectPath(ctx, 16, 16, W - 32, H - 32, 36);
      ctx.strokeStyle = 'rgba(255,228,170,.95)';
      ctx.lineWidth = 9;
      ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,246,220,.6)';
      ctx.lineWidth = 2.5;
      roundedRectPath(ctx, 30, 30, W - 60, H - 60, 26);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,228,170,.9)';
      [[16, 16], [W - 16, 16], [16, H - 16], [W - 16, H - 16]].forEach(function (c) {
        ctx.save(); ctx.translate(c[0], c[1]); ctx.rotate(Math.PI / 4); ctx.fillRect(-6, -6, 12, 12); ctx.restore();
      });
    });
    this.hintGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.72, 0.9),
      new THREE.MeshBasicMaterial({ map: hintTex, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    this.hintGlow.visible = false;
    this.hintGlow.renderOrder = 6;
    this.scene.add(this.hintGlow);

    // 点击查看：选中的手牌加青色外框（和教学金边区分开）
    var selTex = this._canvasTex(256, 320, function (ctx, W, H) {
      ctx.clearRect(0, 0, W, H);
      ctx.save();
      ctx.shadowColor = 'rgba(140,230,255,.95)';
      ctx.shadowBlur = 26;
      roundedRectPath(ctx, 16, 16, W - 32, H - 32, 36);
      ctx.strokeStyle = 'rgba(190,242,255,.97)';
      ctx.lineWidth = 10;
      ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = 'rgba(245,253,255,.72)';
      ctx.lineWidth = 2.5;
      roundedRectPath(ctx, 31, 31, W - 62, H - 62, 26);
      ctx.stroke();
      ctx.fillStyle = 'rgba(200,245,255,.95)';
      [[16, 16], [W - 16, 16], [16, H - 16], [W - 16, H - 16]].forEach(function (c) {
        ctx.save(); ctx.translate(c[0], c[1]); ctx.rotate(Math.PI / 4); ctx.fillRect(-6, -6, 12, 12); ctx.restore();
      });
    });
    this.selGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.74, 0.92),
      new THREE.MeshBasicMaterial({ map: selTex, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    this.selGlow.visible = false;
    this.selGlow.renderOrder = 7;
    this.scene.add(this.selGlow);

    // 掷骰后标出开牌墩（起牌方位）
    this.breakRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.036, 10, 44),
      new THREE.MeshBasicMaterial({ color: 0xffdc8f, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    this.breakRing.rotation.x = Math.PI / 2;
    this.breakRing.visible = false;
    this.breakRing.renderOrder = 5;
    this.scene.add(this.breakRing);

    // arrow
    this.arrowGroup = new THREE.Group();
    var goldMat = new THREE.MeshStandardMaterial({ color: 0xf4d9a2, emissive: 0xc99646, emissiveIntensity: 0.7, metalness: 0.55, roughness: 0.28 });
    var cone = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.4, 4, 1), goldMat);
    cone.rotation.x = Math.PI;
    cone.rotation.y = Math.PI / 4;
    cone.position.y = 0.08;
    this.arrowGroup.add(cone);
    var ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.018, 8, 40), goldMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -0.1;
    this.arrowGroup.add(ring);
    this.arrowGroup.visible = false;
    this.scene.add(this.arrowGroup);
    this.arrowBaseY = 2.42;
  };

  /* ----------------------------- 浮尘 ----------------------------- */
  MahjongScene.prototype._buildDust = function () {
    var N = 90;
    var geo = new THREE.BufferGeometry();
    var arr = new Float32Array(N * 3);
    for (var i = 0; i < N; i++) {
      var a = Math.random() * Math.PI * 2, r = 3 + Math.random() * 13;
      arr[i * 3] = Math.cos(a) * r;
      arr[i * 3 + 1] = 0.8 + Math.random() * 9;
      arr[i * 3 + 2] = Math.sin(a) * r;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    var mat = new THREE.PointsMaterial({
      color: 0xf0d6a0, size: 0.045, transparent: true, opacity: 0.34,
      depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true
    });
    this.dust = new THREE.Points(geo, mat);
    this.scene.add(this.dust);
  };

  /* ----------------------------- 开局骰子（六面 3D 方块 + 中央转盘） ----------------------------- */
  // v2.5 新版骰子：白瓷牌手感 + 圆角；1/4 红点、2/3/5/6 蓝点（按上传照片样式）
  MahjongScene.prototype._dieTexture = function (n) {
    if (!this._dieTexCache) this._dieTexCache = {};
    if (this._dieTexCache[n]) return this._dieTexCache[n];
    var c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    var ctx = c.getContext('2d');
    ctx.fillStyle = '#fbfbf7';
    ctx.fillRect(0, 0, 256, 256);
    // 白瓷面：左上亮、右下柔灰
    var bg = ctx.createRadialGradient(86, 70, 10, 128, 128, 220);
    bg.addColorStop(0, '#ffffff');
    bg.addColorStop(0.55, '#f9f8f2');
    bg.addColorStop(1, '#e8e7df');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, 256, 256);
    var pips = {
      1: [[128, 128]],
      2: [[84, 84], [172, 172]],
      3: [[84, 84], [128, 128], [172, 172]],
      4: [[84, 84], [172, 84], [84, 172], [172, 172]],
      5: [[84, 84], [172, 84], [128, 128], [84, 172], [172, 172]],
      6: [[84, 72], [172, 72], [84, 128], [172, 128], [84, 184], [172, 184]]
    };
    var red = (n === 1 || n === 4);
    var col = red ? '#d31c27' : '#1c3fb8';
    var colDark = red ? '#8e0c16' : '#0d246f';
    var colLight = red ? '#ff6a70' : '#6b8cf2';
    var rad = n === 1 ? 49 : (n === 4 ? 31 : 27);
    (pips[n] || pips[1]).forEach(function (p) {
      // 立体圆点：底影 → 深色边 → 主色 → 左上高光
      var pg = ctx.createRadialGradient(p[0] - rad * 0.32, p[1] - rad * 0.38, rad * 0.12, p[0], p[1], rad * 1.08);
      pg.addColorStop(0, colLight);
      pg.addColorStop(0.42, col);
      pg.addColorStop(1, colDark);
      ctx.beginPath(); ctx.arc(p[0], p[1], rad, 0, Math.PI * 2);
      ctx.fillStyle = pg; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(0,0,0,.22)'; ctx.stroke();
      ctx.beginPath(); ctx.arc(p[0] - rad * 0.3, p[1] - rad * 0.34, rad * 0.2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fill();
    });
    var tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = this.maxAniso;
    this._dieTexCache[n] = tex;
    return tex;
  };

  // 圆角骰子几何：分段 BoxGeometry → 把顶点「夹到内盒 + 外接球半径」，再按圆角法线写回
  MahjongScene.prototype._roundedDieGeometry = function (size, radius, seg) {
    var h = size / 2, inner = h - radius;
    var geo = new THREE.BoxGeometry(size, size, size, seg || 8, seg || 8, seg || 8);
    var pos = geo.attributes.position, nor = geo.attributes.normal;
    var origNor = [];
    for (var i = 0; i < nor.count; i++) origNor.push([nor.getX(i), nor.getY(i), nor.getZ(i)]);
    for (var v = 0; v < pos.count; v++) {
      var x = pos.getX(v), y = pos.getY(v), z = pos.getZ(v);
      var cx = Math.max(-inner, Math.min(inner, x));
      var cy = Math.max(-inner, Math.min(inner, y));
      var cz = Math.max(-inner, Math.min(inner, z));
      var dx = x - cx, dy = y - cy, dz = z - cz;
      var len = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (len > 1e-6) {
        var nx = dx / len, ny = dy / len, nz = dz / len;
        pos.setXYZ(v, cx + nx * radius, cy + ny * radius, cz + nz * radius);
        nor.setXYZ(v, nx, ny, nz);
      } else {
        var on = origNor[v];
        nor.setXYZ(v, on[0], on[1], on[2]);
      }
    }
    pos.needsUpdate = true; nor.needsUpdate = true;
    geo.computeBoundingSphere(); geo.computeBoundingBox();
    return geo;
  };

  MahjongScene.prototype._buildDice = function () {
    this.diceGroup = new THREE.Group();
    this.diceGroup.visible = false;
    this.scene.add(this.diceGroup);
    this.dice = [];
    this._diceRestY = 0.04 + DIE_SIZE / 2; // 托盘面上 + 半个骰子
    // 一个真正的六面骰：对面点数之和为 7（+X=1,-X=6,+Y=2,-Y=5,+Z=3,-Z=4）
    var faceOrder = [1, 6, 2, 5, 3, 4];
    for (var i = 0; i < 2; i++) {
      var geo = this._roundedDieGeometry(DIE_SIZE, DIE_SIZE * 0.17, 8);
      var mats = faceOrder.map(function (v) { return this._dieMat(v); }, this);
      var m = new THREE.Mesh(geo, mats);
      m.castShadow = true;
      m.receiveShadow = true;
      m.position.set(i === 0 ? -DIE_LANE : DIE_LANE, this._diceRestY + 1.0, i === 0 ? -0.02 : 0.02);
      m.quaternion.copy(this._dieTopQuat(2, i === 0 ? -0.2 : 0.2));
      this.diceGroup.add(m);
      this.dice.push(m);
    }
  };

  MahjongScene.prototype._dieMat = function (n) {
    if (!this._dieMatCache) this._dieMatCache = {};
    if (!this._dieMatCache[n]) {
      this._dieMatCache[n] = new THREE.MeshPhysicalMaterial({
        map: this._dieTexture(n), roughness: 0.24, metalness: 0.02,
        clearcoat: 0.7, clearcoatRoughness: 0.16, reflectivity: 0.5,
        emissive: 0xffffff, emissiveMap: this._dieTexture(n), emissiveIntensity: 0.045
      });
    }
    return this._dieMatCache[n];
  };

  // 让点数 v 朝上（+Y）的目标四元数；yaw 只绕竖轴转，不改变朝上的点数
  MahjongScene.prototype._dieTopQuat = function (v, yaw) {
    var rx = { 1: 0, 2: 0, 3: -Math.PI / 2, 4: Math.PI / 2, 5: Math.PI, 6: 0 }[v] || 0;
    var rz = { 1: Math.PI / 2, 2: 0, 3: 0, 4: 0, 5: 0, 6: -Math.PI / 2 }[v] || 0;
    var qf = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz, 'XYZ'));
    var qy = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw || 0);
    return qy.multiply(qf);
  };

  MahjongScene.prototype._rollDice = function (vals) {
    var self = this;
    var restY = this._diceRestY;
    var jobs = [];
    for (var i = 0; i < 2; i++) {
      (function (i) {
        var d = self.dice[i];
        var v = vals[i] || 1;
        // 左右两条独立车道：左骰只在 x<0、右骰只在 x>0；起点略靠外，落点 ±0.36
        var sign = i === 0 ? -1 : 1;
        var targetPos = new THREE.Vector3(sign * DIE_LANE, restY, sign * 0.02);
        var startPos = new THREE.Vector3(sign * (DIE_LANE + 0.006 + Math.random() * 0.018), 1.0 + Math.random() * 0.22, sign * (0.06 + Math.random() * 0.06));
        var q0 = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random() * 6.283, Math.random() * 6.283, Math.random() * 6.283));
        var qT = self._dieTopQuat(v, (Math.random() - 0.5) * 0.7 + (i === 0 ? -0.22 : 0.22));
        var axis = new THREE.Vector3(0.35 + Math.random() * 0.8, 0.45 + Math.random() * 0.6, -0.35 + Math.random() * 0.7).normalize();
        var turns = 2.6 + Math.random() * 1.2 + i * 0.5;
        var tmpQ = new THREE.Quaternion();
        var spinQ = new THREE.Quaternion();
        d.visible = true;
        d.position.copy(startPos);
        d.quaternion.copy(q0);
        d.scale.setScalar(1.04);
        jobs.push(self.ticker.tween(0.95 + i * 0.05, function (k) {
          var e = ease.outCubic(k);
          d.position.x = lerp(startPos.x, targetPos.x, e);
          d.position.z = lerp(startPos.z, targetPos.z, e);
          var y;
          if (k < 0.5) { var u = k / 0.5; y = lerp(startPos.y, restY, u * u); }
          else if (k < 0.72) { var u2 = (k - 0.5) / 0.22; y = restY + 0.21 * Math.sin(Math.PI * u2); }
          else if (k < 0.86) { var u3 = (k - 0.72) / 0.14; y = restY + 0.065 * Math.sin(Math.PI * u3); }
          else y = restY;
          d.position.y = y;
          tmpQ.copy(q0).slerp(qT, e);
          spinQ.setFromAxisAngle(axis, (1 - k) * Math.PI * 2 * turns);
          d.quaternion.copy(spinQ).multiply(tmpQ);
          d.scale.setScalar(1 + (1 - k) * 0.04);
          self._constrainDice();
        }, ease.linear).then(function () {
          d.position.copy(targetPos);
          d.quaternion.copy(qT);
          d.scale.setScalar(1);
          self._constrainDice();
        }));
      })(i);
    }
    this._constrainDice();   // 起飞前先收紧到盘内（起点可能略靠外）
    return Promise.all(jobs);
  };

  // 骰子防穿模约束（每帧）：① 两骰外接球不重叠；② 整颗骰子（含外接球）留在骰盘内；③ 左右分道不越中线
  MahjongScene.prototype._constrainDice = function () {
    if (!this.dice || this.dice.length < 2) return;
    var a = this.dice[0], b = this.dice[1];
    var bound = DIE_BOUND * 1.04;        // 飞行中最大 scale=1.04，留出余量
    var maxR = DICE_TRAY_R - bound - 0.003; // 圆心可活动的最大半径（再留 3mm 安全余量）
    function fit(d) {
      var r = Math.sqrt(d.position.x * d.position.x + d.position.z * d.position.z);
      if (r > maxR && r > 1e-6) { var s = maxR / r; d.position.x *= s; d.position.z *= s; }
    }
    fit(a); fit(b);
    var dx = b.position.x - a.position.x, dz = b.position.z - a.position.z;
    var dist = Math.sqrt(dx * dx + dz * dz);
    var minD = bound * 2;                // ≈ 0.720
    if (dist < minD) {
      var ux = dist > 1e-5 ? dx / dist : 1, uz = dist > 1e-5 ? dz / dist : 0;
      var push = (minD - dist) / 2 + 0.0005;
      a.position.x -= ux * push; a.position.z -= uz * push;
      b.position.x += ux * push; b.position.z += uz * push;
      fit(a); fit(b);
    }
    if (a.position.x > -0.29) a.position.x = -0.29;
    if (b.position.x < 0.29) b.position.x = 0.29;
  };

  MahjongScene.prototype._dicePhase = function (dice, token) {
    var self = this;
    if (!this.diceGroup || !dice || !dice.a || !dice.b) return Promise.resolve();
    // 镜头推近中央转盘（掷骰结束再拉回全景）
    var saved = { pos: this.camera.position.clone(), target: this.controls.target.clone() };
    this._diceCam = saved;
    this.controls.enabled = false;
    this._camAnim = null;
    var fromPos = saved.pos.clone(), fromTgt = saved.target.clone();
    var focusPos = new THREE.Vector3(0, 11.6, 12.6);
    var focusTgt = new THREE.Vector3(0, 0.3, 0.35);
    this.diceGroup.visible = true;
    if (this.onDiceUpdate) this.onDiceUpdate({ stage: 'roll1', vals: dice.a });
    return this.ticker.tween(0.5, function (k) {
      self.camera.position.lerpVectors(fromPos, focusPos, k);
      self.controls.target.lerpVectors(fromTgt, focusTgt, k);
      self.camera.lookAt(self.controls.target);
    }, ease.inOutCubic).then(function () {
      if (token !== self._roundToken) return;
      return self._rollDice(dice.a);
    }).then(function () {
      if (token !== self._roundToken) return;
      if (self.onDiceUpdate) self.onDiceUpdate({ stage: 'rolled1', vals: dice.a });
      return self.ticker.sleep(0.75);
    }).then(function () {
      if (token !== self._roundToken) return;
      if (self.onDiceUpdate) self.onDiceUpdate({ stage: 'roll2', vals: dice.b });
      return self._rollDice(dice.b);
    }).then(function () {
      if (token !== self._roundToken) return;
      if (self.breakRing && self.breakPos) {
        self.breakRing.position.set(self.breakPos.x, 0.58, self.breakPos.z);
        self.breakRing.visible = true;
      }
      if (self.onDiceUpdate) self.onDiceUpdate({ stage: 'rolled2', vals: dice.b });
      return self.ticker.sleep(1.15);
    }).then(function () {
      if (token !== self._roundToken) return;
      // 拉回全景（先回机位再发牌）
      var bPos = saved.pos, bTgt = saved.target;
      var cPos = self.camera.position.clone(), cTgt = self.controls.target.clone();
      return self.ticker.tween(0.62, function (k) {
        self.camera.position.lerpVectors(cPos, bPos, k);
        self.controls.target.lerpVectors(cTgt, bTgt, k);
        self.camera.lookAt(self.controls.target);
      }, ease.inOutCubic).then(function () {
        if (token !== self._roundToken) return;
        self._diceCam = null;
        self.controls.enabled = true;
        if (self.diceGroup) self.diceGroup.visible = false;
        if (self.onDiceUpdate) self.onDiceUpdate({ stage: 'deal' });
      });
    });
  };

  /* ----------------------------- 牌资产 ----------------------------- */
  MahjongScene.prototype._buildTileAssets = function () {
    var self = this;
    var maxAniso = this.maxAniso;

    // body geometry
    var bodyShape = roundedRectShape(TW - 0.02, TH - 0.02, 0.085);
    var bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
      depth: TT - 0.06, bevelEnabled: true, bevelThickness: 0.022, bevelSize: 0.022, bevelSegments: 1, curveSegments: 4
    });
    bodyGeo.translate(0, 0, -(TT - 0.06) / 2);
    this.bodyGeo = bodyGeo;
    this.bodyMat = this.realistic
      ? MJRealism.createTileBodyMaterial({ envMapIntensity: 0.55 })
      : new THREE.MeshStandardMaterial({ color: 0xf3ecd9, roughness: 0.38, metalness: 0.02 });

    // face plane geometry with remapped UVs
    var fw = TW - 0.075, fh = TH - 0.075;
    var faceShape = roundedRectShape(fw, fh, 0.07);
    var faceGeo = new THREE.ShapeGeometry(faceShape, 5);
    var pos = faceGeo.attributes.position, uv = faceGeo.attributes.uv;
    for (var i = 0; i < pos.count; i++) {
      uv.setXY(i, pos.getX(i) / fw + 0.5, pos.getY(i) / fh + 0.5);
    }
    uv.needsUpdate = true;
    this.faceGeo = faceGeo;

    // face textures / materials
    this.faceMats = [];
    // v2.7：高清牌面（用户第二次上传的高清图）——3D 牌面贴图升到 512×696，配合高分辨率牌面源
    var texW = 512, texH = 696;
    for (var k = 0; k < 34; k++) {
      (function (k) {
        var c = document.createElement('canvas');
        c.width = texW; c.height = texH;
        var ctx = c.getContext('2d');
        if (window.TileArt && typeof window.TileArt.drawFace === 'function') {
          window.TileArt.drawFace(ctx, k);
        } else {
          ctx.fillStyle = '#f5eedb'; ctx.fillRect(0, 0, texW, texH);
          ctx.fillStyle = '#222'; ctx.font = '700 ' + Math.round(texW * 0.47) + 'px "KaiTi",serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(String(k), texW / 2, texH / 2);
        }
        var tex = new THREE.CanvasTexture(c);
        tex.encoding = THREE.sRGBEncoding;
        tex.anisotropy = maxAniso;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        if (self.realistic) {
          self.faceMats.push(MJRealism.createTileFaceMaterial(tex, { envMapIntensity: 0.3 }));
        } else {
          self.faceMats.push(new THREE.MeshStandardMaterial({
            map: tex, roughness: 0.5, metalness: 0.0,
            emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.13
          }));
        }
      })(k);
    }
    // back
    var bc = document.createElement('canvas');
    bc.width = texW; bc.height = texH;
    var bctx = bc.getContext('2d');
    if (window.TileArt && typeof window.TileArt.drawBack === 'function') {
      window.TileArt.drawBack(bctx);
    } else {
      bctx.fillStyle = '#0f5a48'; bctx.fillRect(0, 0, texW, texH);
      bctx.strokeStyle = '#e8c27f'; bctx.lineWidth = 6; bctx.strokeRect(14, 14, texW - 28, texH - 28);
    }
    var backTex = new THREE.CanvasTexture(bc);
    backTex.encoding = THREE.sRGBEncoding;
    backTex.anisotropy = maxAniso;
    backTex.minFilter = THREE.LinearMipmapLinearFilter;
    backTex.magFilter = THREE.LinearFilter;
    this.backMat = this.realistic
      ? MJRealism.createTileBackMaterial(backTex, { envMapIntensity: 0.75 })
      : new THREE.MeshStandardMaterial({
        map: backTex, roughness: 0.42, metalness: 0.1,
        emissive: 0xffffff, emissiveMap: backTex, emissiveIntensity: 0.1
      });
    this.backGeo = faceGeo;

    // orientation quaternions
    this.quatUp = [];
    this.quatDown = [];
    for (var p = 0; p < 4; p++) {
      this.quatUp.push(new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, SEAT_YAW[p], 0, 'YXZ')));
      this.quatDown.push(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, SEAT_YAW[p], 0, 'YXZ')));
    }
  };

  MahjongScene.prototype._makeTile = function (kind) {
    var g = new THREE.Group();
    var body = new THREE.Mesh(this.bodyGeo, this.bodyMat);
    body.castShadow = true;
    body.receiveShadow = true;
    var face = new THREE.Mesh(this.faceGeo, this.faceMats[kind || 0]);
    face.position.z = TT / 2 + 0.004;
    var back = new THREE.Mesh(this.backGeo, this.backMat);
    back.rotation.y = Math.PI;
    back.position.z = -(TT / 2 + 0.004);
    g.add(body); g.add(face); g.add(back);
    g.userData = { kind: kind || 0, face: face, body: body };
    this.tilesGroup.add(g);
    return g;
  };

  MahjongScene.prototype._setKind = function (tile, kind) {
    if (!tile) return;
    tile.userData.kind = kind;
    tile.userData.face.material = this.faceMats[kind];
  };

  /* ----------------------------- 坐标与槽位 ----------------------------- */
  MahjongScene.prototype.localToWorld = function (p, lx, lz) {
    var a = SEAT_YAW[p];
    var c = Math.cos(a), s = Math.sin(a);
    return [lx * c + lz * s, -lx * s + lz * c];
  };

  MahjongScene.prototype.handPose = function (p, i, n) {
    var pitch = n >= 14 ? HAND_PITCH_WIDE : HAND_PITCH;
    var lx = (i - (n - 1) / 2) * pitch;
    var w = this.localToWorld(p, lx, HAND_Z);
    return { x: w[0], y: FLAT_Y, z: w[1], q: this.quatUp[p] };
  };

  MahjongScene.prototype.meldSlots = function (p, melds) {
    var total = 0, gaps = Math.max(0, melds.length - 1) * MELD_GAP;
    for (var i = 0; i < melds.length; i++) total += melds[i].tiles.length;
    var width = total * MELD_PITCH + gaps;
    var cursor = -width / 2 + MELD_PITCH / 2;
    var out = [];
    for (var m = 0; m < melds.length; m++) {
      var len = melds[m].tiles.length;
      for (var j = 0; j < len; j++) {
        var w = this.localToWorld(p, cursor, MELD_Z);
        // 暗杠：亮 1 张、盖 3 张（其余副露全部亮出）
        var q = (melds[m].an && j > 0) ? this.quatDown[p] : this.quatUp[p];
        out.push({ x: w[0], y: FLAT_Y, z: w[1], q: q });
        cursor += MELD_PITCH;
      }
      cursor += MELD_GAP;
    }
    return out;
  };

  MahjongScene.prototype.discardSlot = function (p, idx) {
    var row = Math.floor(idx / DISCARD_COL), col = idx % DISCARD_COL;
    var lx = (col - (DISCARD_COL - 1) / 2) * DISCARD_COL_PITCH;
    var lz = DISCARD_Z + row * DISCARD_ROW_PITCH;
    var w = this.localToWorld(p, lx, lz);
    return { x: w[0], y: FLAT_Y, z: w[1], q: this.quatUp[p] };
  };

  /* ----------------------------- 补间工具 ----------------------------- */
  MahjongScene.prototype._tweenTile = function (tile, to, opts) {
    opts = opts || {};
    if (this.instant) {
      tile.position.set(to.x, to.y, to.z);
      if (to.q) tile.quaternion.copy(to.q);
      return Promise.resolve();
    }
    var dur = opts.dur == null ? 0.4 : opts.dur;
    var arc = opts.arc == null ? 0.4 : opts.arc;
    var es = opts.ease || ease.inOutCubic;
    var fx = tile.position.x, fy = tile.position.y, fz = tile.position.z;
    var fq = tile.quaternion.clone();
    var tq = to.q || null;
    return this.ticker.tween(dur, function (k) {
      tile.position.set(
        lerp(fx, to.x, k),
        lerp(fy, to.y, k) + Math.sin(Math.PI * k) * arc,
        lerp(fz, to.z, k)
      );
      if (tq) tile.quaternion.copy(fq).slerp(tq, k);
    }, es);
  };

  /* ----------------------------- 开局 / 发牌 ----------------------------- */
  // 按骰子决定的「起牌方位 + 起数墩数」开牌：牌墙从开牌点起按逆时针连续取牌
  MahjongScene.prototype._buildWall = function (dice) {
    var total = (this.state && this.state.variant) ? 108 : 136; // 四川 108 张 / 推倒胡 136 张
    var sideCounts = total === 108 ? [14, 14, 13, 13] : [17, 17, 17, 17];
    var stacks = sideCounts[0] + sideCounts[1] + sideCounts[2] + sideCounts[3]; // 54 / 68
    var ring = [];
    for (var p = 0; p < 4; p++) {
      for (var i = 0; i < sideCounts[p]; i++) {
        var w = this.localToWorld(p, (i - (sideCounts[p] - 1) / 2) * WALL_PITCH, WALL_R);
        var bottom = this._makeTile(0);
        var top = this._makeTile(0);
        bottom.position.set(w[0], FELT_Y + TT / 2 + 0.002, w[1]);
        bottom.quaternion.copy(this.quatDown[p]);
        top.position.set(w[0], FELT_Y + TT + TT / 2 + 0.006, w[1]);
        top.quaternion.copy(this.quatDown[p]);
        ring.push({ p: p, i: i, bottom: bottom, top: top, x: w[0], z: w[1] });
      }
    }
    // 环序：0 号位左→右，1 号位下→上，2 号位右→左，3 号位上→下（逆时针）
    var sideStarts = [0, sideCounts[0], sideCounts[0] + sideCounts[1], sideCounts[0] + sideCounts[1] + sideCounts[2]];
    var seat = dice && dice.seat != null ? (((dice.seat | 0) % 4) + 4) % 4 : 0;
    var off = dice && dice.offset != null ? Math.floor(dice.offset) : 0;
    off = ((off % sideCounts[seat]) + sideCounts[seat]) % sideCounts[seat];
    var startIdx = sideStarts[seat] + off;
    var order = [];
    for (var k = 0; k < stacks; k++) order.push(ring[(startIdx + k) % stacks]);
    var dealStacks = 26; // 52 张起手牌 = 26 墩
    var dealTiles = [], queue = [];
    for (var r = 0; r < stacks; r++) {
      var target = r < dealStacks ? dealTiles : queue;
      target.push(order[r].top, order[r].bottom);
    }
    return { dealTiles: dealTiles, queue: queue, breakPos: { x: order[0].x, z: order[0].z } };
  };

  MahjongScene.prototype._handFaceUp = function (p) {
    return this.revealAll || this.godView || p === 0 || this.revealed.has(p);
  };

  MahjongScene.prototype.startRound = function (dealEv, state, opts) {
    var self = this;
    this._roundToken++;
    var token = this._roundToken;
    var dice = opts && opts.dice ? opts.dice : null;
    // 若上一局掷骰镜头尚未拉回（切局/退出/重开打断），先恢复原机位
    if (this._diceCam) {
      this.camera.position.copy(this._diceCam.pos);
      this.controls.target.copy(this._diceCam.target);
      this.camera.lookAt(this.controls.target);
      this.controls.enabled = true;
      this._diceCam = null;
    }
    this.ticker.clear();
    this.state = state;
    this.lastDice = dice;
    this.revealAll = false;
    this.revealed.clear();
    this.winner = null;
    this._glowBoost = false;
    this.activeSeat = null;
    this.hand = [[], [], [], []];
    this.meldMeshes = [[], [], [], []];
    this.discardMeshes = [[], [], [], []];
    this.wallQueue = [];
    if (this.diceGroup) this.diceGroup.visible = false;
    if (this.breakRing) this.breakRing.visible = false;
    this.clearSelectedTile();
    this._resetDingques();

    if (this.tilesGroup) {
      this.scene.remove(this.tilesGroup);
    }
    this.tilesGroup = new THREE.Group();
    this.scene.add(this.tilesGroup);

    var built = this._buildWall(dice);
    this.breakPos = built.breakPos;

    // 起手牌：从开牌点开始按逆时针、每家 4 张一轮发出；手牌按牌码排序（方便看听张）
    // v7.2：2 人血战（deal.hands 中 inactive 座位为空数组）只发 active 两家的 13 张，
    // 未发完的起手牌堆留在牌墙里 → 剩余 82 张；4 人时与原逻辑完全一致（52 张 / 墙 56 张）。
    var sortedKinds = [];
    for (var sp = 0; sp < 4; sp++) {
      sortedKinds.push((dealEv.hands[sp] || []).slice().sort(function (a, b) { return a - b; }));
    }
    var dealer = dealEv.dealer || 0;
    var activeSeats = [];
    for (var aj = 0; aj < 4; aj++) {
      var aseat = (dealer + aj) % 4;
      if (sortedKinds[aseat].length > 0) activeSeats.push(aseat);
    }
    if (!activeSeats.length) activeSeats = [dealer];
    var pending = [];
    var idx = 0;
    for (var wave = 0; wave < 13; wave++) {
      for (var j = 0; j < activeSeats.length; j++) {
        var seat = activeSeats[j];
        if (wave >= sortedKinds[seat].length) continue;
        var tile = built.dealTiles[idx++];
        if (!tile) break;
        this._setKind(tile, sortedKinds[seat][wave]);
        this.hand[seat].push(tile);
        pending.push({ tile: tile, p: seat, i: wave, wave: wave });
      }
    }
    // 牌墙 = 起手牌堆里还没发出的牌（4 人时空）+ 其余牌墙；2 人时 = 26 + 56 = 82 张
    this.wallQueue = built.dealTiles.slice(idx).concat(built.queue);

    // marker
    this.arrowVisible = true;
    this.turnGlow.visible = false;
    if (this.hintGlow) this.hintGlow.visible = false;
    this._setActiveSeat(dealEv.dealer, true);

    function finishDeal() {
      if (token !== self._roundToken) return;
      // ensure exact final pose
      for (var pp = 0; pp < 4; pp++) {
        var n = self.hand[pp].length;
        for (var ii = 0; ii < n; ii++) {
          var to = self.handPose(pp, ii, n);
          to.q = self._handFaceUp(pp) ? self.quatUp[pp] : self.quatDown[pp];
          var m = self.hand[pp][ii];
          m.position.set(to.x, to.y, to.z);
          m.quaternion.copy(to.q);
        }
      }
      if (self.breakRing) self.breakRing.visible = false;
      if (self.onDiceUpdate) self.onDiceUpdate({ stage: 'done' });
    }
    // 开局掷骰（两次）：先定起牌方位，再定起数墩数；回放/实时重建走 instant 直接开牌
    if (!this.instant && dice && dice.a && dice.b) {
      return this._dicePhase(dice, token).then(function () {
        if (token !== self._roundToken) return;
        return self._animateDeal(pending, token).then(finishDeal);
      });
    }
    return this._animateDeal(pending, token).then(finishDeal);
  };

  MahjongScene.prototype._animateDeal = function (pending, token) {
    var self = this;
    if (this.instant) {
      for (var q = 0; q < pending.length; q++) {
        var it = pending[q];
        var tt = this.handPose(it.p, it.i, 13);
        tt.q = this._handFaceUp(it.p) ? this.quatUp[it.p] : this.quatDown[it.p];
        it.tile.position.set(tt.x, tt.y, tt.z);
        it.tile.quaternion.copy(tt.q);
      }
      return Promise.resolve();
    }
    var promises = [];
    // 按「发牌轮次」分组：4 人时每轮 4 张，2 人时每轮 2 张（不能再用 i*4+j 取）
    var waves = [];
    for (var pi = 0; pi < pending.length; pi++) {
      var wv = pending[pi].wave != null ? pending[pi].wave : Math.floor(pi / 4);
      if (!waves[wv]) waves[wv] = [];
      waves[wv].push(pending[pi]);
    }
    function wave(i) {
      if (token !== self._roundToken || i >= waves.length) return Promise.resolve();
      var items = waves[i] || [];
      for (var j = 0; j < items.length; j++) {
        var item = items[j];
        var p = item.p;
        var to = self.handPose(p, item.i, 13);
        to.q = self._handFaceUp(p) ? self.quatUp[p] : self.quatDown[p];
        promises.push(self._tweenTile(item.tile, to, { dur: 0.46, arc: 0.85, ease: ease.inOutCubic }));
      }
      if (i < 12) {
        return self.ticker.sleep(0.034).then(function () { return wave(i + 1); });
      }
      return Promise.all(promises);
    }
    return wave(0).then(function () { return Promise.resolve(); });
  };

  /* ----------------------------- 事件处理 ----------------------------- */
  MahjongScene.prototype.handle = function (ev, state) {
    var self = this;
    this.state = state;
    var token = this._roundToken;
    var p;
    return Promise.resolve().then(function () { return self._dispatch(ev, state, token); }).then(function () {
      if (token !== self._roundToken) return;
      if (ev.type === 'draw' || ev.type === 'discard' || ev.type === 'claim' || ev.type === 'gang' || ev.type === 'dingque') {
        self._setActiveSeat(state.turn, false);
      }
    });
  };

  MahjongScene.prototype._dispatch = function (ev, state, token) {
    switch (ev.type) {
      case 'draw': return this._onDraw(ev, state, token);
      case 'discard': return this._onDiscard(ev, state, token);
      case 'claim': return this._onClaim(ev, state, token);
      case 'gang': return this._onGang(ev, state, token);
      case 'win': return this._onWin(ev, state, token);
      case 'drawGame': return this._onDrawGame(ev, state, token);
      case 'settle': return this._onSettle(ev, state, token);
      case 'huan': return this._onHuan(ev, state, token);
      case 'dingque':
        this.setSeatDingque(ev.player, ev.suit);
        return Promise.resolve();
      default: return Promise.resolve();
    }
  };

  // v7.2：换三张完成 → 4 家手牌同时交换。数量不变，按 state 重排牌面 / 位置；
  // 2 人血战里 inactive 座位 0 张手牌也安全（长度相等直接跳过/空循环）。
  MahjongScene.prototype._onHuan = function (ev, state, token) {
    for (var p = 0; p < 4; p++) this._syncTilesFromState(p, state);
    return Promise.resolve();
  };

  MahjongScene.prototype._relayoutHand = function (p, opts) {
    opts = opts || {};
    var arr = this.hand[p], n = arr.length;
    var up = this._handFaceUp(p);
    var tasks = [];
    for (var i = 0; i < n; i++) {
      var m = arr[i];
      if (opts.skip && opts.skip.indexOf(m) >= 0) continue;
      var to = this.handPose(p, i, n);
      to.q = up ? this.quatUp[p] : this.quatDown[p];
      tasks.push(this._tweenTile(m, to, { dur: opts.dur == null ? 0.22 : opts.dur, arc: opts.arc == null ? 0.04 : opts.arc, ease: ease.outCubic }));
    }
    return Promise.all(tasks);
  };

  /**
   * v7.1：按 state 重新同步某玩家的手牌/副露牌面与位置。
   * 修复「自动提牌」改变软副露后，3D 场景仍保留旧牌面/旧癞子的问题。
   */
  MahjongScene.prototype._syncTilesFromState = function (p, state) {
    var pl = state && state.players && state.players[p];
    if (!pl) return;
    var hand = this.hand[p] || [];
    var wantHand = (pl.hand || []).slice().sort(function (a, b) { return a - b; });
    if (hand.length === wantHand.length) {
      hand.sort(function (a, b) { return a.userData.kind - b.userData.kind; });
      for (var i = 0; i < hand.length; i++) this._setKind(hand[i], wantHand[i]);
      hand.sort(function (a, b) { return a.userData.kind - b.userData.kind; });
      var faceUp = this._handFaceUp(p);
      for (i = 0; i < hand.length; i++) {
        var hp = this.handPose(p, i, hand.length);
        hand[i].position.set(hp.x, hp.y, hp.z);
        hand[i].quaternion.copy(faceUp ? this.quatUp[p] : this.quatDown[p]);
      }
    }
    var flat = [];
    (pl.melds || []).forEach(function (m) { (m.tiles || []).forEach(function (t) { flat.push(t); }); });
    var mm = this.meldMeshes[p] || [];
    if (mm.length === flat.length) {
      for (i = 0; i < mm.length; i++) this._setKind(mm[i], flat[i]);
      var slots = this.meldSlots(p, pl.melds);
      for (i = 0; i < mm.length && i < slots.length; i++) {
        mm[i].position.set(slots[i].x, slots[i].y, slots[i].z);
        mm[i].quaternion.copy(slots[i].q);
      }
    }
  };

  MahjongScene.prototype._onDraw = function (ev, state, token) {
    var self = this;
    var p = ev.player;
    var tile = ev.replacement ? this.wallQueue.pop() : this.wallQueue.shift();
    if (!tile) return Promise.resolve();
    this._setKind(tile, ev.tile);
    this.hand[p].push(tile);
    // 每进一张牌都按「万→条→筒→字」+ 点数自动理牌，方便查看听张
    this.hand[p].sort(function (a, b) { return a.userData.kind - b.userData.kind; });
    var n = this.hand[p].length;
    var idx = this.hand[p].indexOf(tile);
    if (idx < 0) idx = n - 1;
    var to = this.handPose(p, idx, n);
    to.q = this._handFaceUp(p) ? this.quatUp[p] : this.quatDown[p];
    var fly = this._tweenTile(tile, to, { dur: 0.42, arc: 0.62, ease: ease.outCubic });
    var shift = this._relayoutHand(p, { skip: [tile], dur: 0.26, arc: 0.03 });
    return Promise.all([fly, shift]).then(function () {
      if (token !== self._roundToken) return;
      // 摸牌后自动提牌会改动软副露与手牌牌面：按 state 统一修正，避免旧癞子留在副露里
      if (ev.ti || ev.swapWild) self._syncTilesFromState(p, state);
    });
  };

  MahjongScene.prototype._onDiscard = function (ev, state, token) {
    var p = ev.player;
    var arr = this.hand[p];
    var idx = -1;
    for (var i = arr.length - 1; i >= 0; i--) {
      if (arr[i].userData.kind === ev.tile) { idx = i; break; }
    }
    if (idx < 0) idx = arr.length - 1;
    var tile = arr.splice(idx, 1)[0];
    if (!tile) return Promise.resolve();
    this.discardMeshes[p].push(tile);
    var dIdx = state.players[p].discards.length - 1;
    if (dIdx < 0) dIdx = this.discardMeshes[p].length - 1;
    var to = this.discardSlot(p, dIdx);
    var fly = this._tweenTile(tile, to, { dur: 0.42, arc: 0.7, ease: ease.outCubic });
    var shift = this._relayoutHand(p, { dur: 0.24, arc: 0.02 });
    return Promise.all([fly, shift]);
  };

  // v5.0：自动暗杠 / 补杠（从手牌移入副露；state 已更新，按 meldSlots 重新摆放所有副露）
  MahjongScene.prototype._onGang = function (ev, state, token) {
    var self = this;
    var p = ev.player, n = ev.gangKind === 'an' ? 4 : 1;
    var arr = this.hand[p], moved = [];
    for (var i = arr.length - 1; i >= 0 && moved.length < n; i--) {
      if (arr[i].userData.kind === ev.tile) moved.push(arr.splice(i, 1)[0]);
    }
    arr.sort(function (a, b) { return a.userData.kind - b.userData.kind; });
    for (var k = 0; k < moved.length; k++) this.meldMeshes[p].push(moved[k]);
    var slots = this.meldSlots(p, state.players[p].melds), meshes = this.meldMeshes[p], tasks = [];
    for (var j = 0; j < meshes.length && j < slots.length; j++) {
      tasks.push(this._tweenTile(meshes[j], slots[j], { dur: 0.46, arc: 0.5, ease: ease.outCubic }));
    }
    tasks.push(this._relayoutHand(p, { dur: 0.26, arc: 0.03 }));
    return Promise.all(tasks).then(function () {
      if (token !== self._roundToken) return;
      // 补杠可能触发自动提牌；暗杠按 state 重新确认亮/盖朝向
      self._syncTilesFromState(p, state);
    });
  };

  MahjongScene.prototype._onClaim = function (ev, state, token) {
    var self = this;
    var p = ev.player, from = ev.from;
    // take the last discard of `from`
    var taken = this.discardMeshes[from].pop();
    if (taken) this._setKind(taken, ev.tile);

    // figure out how many of each kind to take from the claimer's hand
    var need = {};
    ev.tiles.forEach(function (k) { need[k] = (need[k] || 0) + 1; });
    need[ev.tile] = (need[ev.tile] || 0) - 1;

    var moved = [];
    var arr = this.hand[p];
    Object.keys(need).forEach(function (key) {
      var k = +key, cnt = need[k];
      if (cnt <= 0) return;
      for (var i = arr.length - 1; i >= 0 && cnt > 0; i--) {
        if (arr[i].userData.kind === k) {
          moved.push(arr.splice(i, 1)[0]);
          cnt--;
        }
      }
    });
    arr.sort(function (a, b) { return a.userData.kind - b.userData.kind; });

    var newTiles = [];
    if (taken) newTiles.push(taken);
    for (var m = 0; m < moved.length; m++) newTiles.push(moved[m]);
    newTiles.sort(function (a, b) { return a.userData.kind - b.userData.kind; });
    for (var t = 0; t < newTiles.length; t++) this.meldMeshes[p].push(newTiles[t]);

    var slots = this.meldSlots(p, state.players[p].melds);
    var meshes = this.meldMeshes[p];
    var tasks = [];
    for (var j = 0; j < meshes.length && j < slots.length; j++) {
      tasks.push(this._tweenTile(meshes[j], slots[j], { dur: 0.46, arc: 0.52, ease: ease.outCubic }));
    }
    tasks.push(this._relayoutHand(p, { dur: 0.26, arc: 0.03 }));
    return Promise.all(tasks).then(function () {
      if (token !== self._roundToken) return;
      // 碰/杠后自动提牌会替换副露里的牌面；按 state 重新同步
      self._syncTilesFromState(p, state);
    });
  };

  // v7.2：提牌被抢胡 —— 回滚后提牌者手牌比 state 多一张“幺鸡”（被抢的真牌不进手牌）。
  // 从 3D 手牌里删掉一张 kind=9 的 mesh（移出场景），交给 _syncTilesFromState 重排。
  MahjongScene.prototype._dropOneHandMesh = function (p, kind) {
    var arr = this.hand[p] || [];
    var idx = -1;
    for (var i = arr.length - 1; i >= 0; i--) {
      if (arr[i].userData && arr[i].userData.kind === kind) { idx = i; break; }
    }
    if (idx < 0) return false;
    var mesh = arr.splice(idx, 1)[0];
    if (mesh.parent) mesh.parent.remove(mesh);
    mesh.visible = false;
    return true;
  };

  MahjongScene.prototype._onWin = function (ev, state, token) {
    var self = this;
    // v7.2：抢胡（提牌被抢）回滚：删掉提牌者手牌里多出来的一张幺鸡 mesh，再按 state 同步
    // 手牌与副露（软副露恢复为带幺鸡），并补上被抢真牌在提牌者牌河里的那张牌。
    if (ev.flags && ev.flags.tiRob && ev.from != null) {
      var robP = ev.from;
      this._dropOneHandMesh(robP, 9);
      this._syncTilesFromState(robP, state);
      var robPl = state && state.players && state.players[robP];
      var stDisc = (robPl && robPl.discards) || [];
      var haveDisc = (this.discardMeshes[robP] || []).length;
      if (stDisc.length > haveDisc) {
        var robTile = ev.tile != null ? ev.tile : stDisc[stDisc.length - 1];
        var dm = this._makeTile(robTile);
        var dslot = this.discardSlot(robP, stDisc.length - 1);
        dm.position.set(dslot.x, dslot.y, dslot.z);
        dm.quaternion.copy(this.quatUp[robP]);
        this.discardMeshes[robP].push(dm);
      }
    }
    this.winner = ev.player;
    if (state && state.variant) {
      // 四川：赢家亮牌（血战退出后手牌留在桌上；血流继续）
      this.revealed.add(ev.player);
      this.arrowVisible = false;
      this.arrowGroup.visible = false;
      this._showWinGlow(ev.player);
      return this._applyHandOrients(true);
    }
    this.revealAll = true;
    this.arrowVisible = false;
    this.arrowGroup.visible = false;
    this._showWinGlow(ev.player);
    return this._applyHandOrients(true);
  };

  MahjongScene.prototype._onDrawGame = function (ev, state, token) {
    this.arrowVisible = false;
    this.arrowGroup.visible = false;
    this.turnGlow.visible = false;
    return Promise.resolve();
  };

  MahjongScene.prototype._onSettle = function (ev, state, token) {
    this.revealAll = true;
    this.arrowVisible = false;
    this.arrowGroup.visible = false;
    this.turnGlow.visible = false;
    this._glowBoost = false;
    if (this.hintGlow) this.hintGlow.visible = false;
    this.clearSelectedTile();
    return this._applyHandOrients(true);
  };

  /* ----------------------------- 明暗牌 / 指示 ----------------------------- */
  MahjongScene.prototype._applyHandOrients = function (animate) {
    var tasks = [];
    for (var p = 0; p < 4; p++) {
      var n = this.hand[p].length;
      var up = this._handFaceUp(p);
      for (var i = 0; i < n; i++) {
        var m = this.hand[p][i];
        var to = this.handPose(p, i, n);
        to.q = up ? this.quatUp[p] : this.quatDown[p];
        if (animate) tasks.push(this._tweenTile(m, to, { dur: 0.34, arc: 0.3, ease: ease.inOutCubic }));
        else { m.position.set(to.x, to.y, to.z); m.quaternion.copy(to.q); }
      }
    }
    return Promise.all(tasks);
  };

  MahjongScene.prototype.setGodView = function (on) {
    this.godView = !!on;
    if (this.revealAll) return Promise.resolve();
    return this._applyHandOrients(true);
  };

  MahjongScene.prototype._setActiveSeat = function (p, instant) {
    if (p == null) {
      this.activeSeat = null;
      this.arrowGroup.visible = false;
      this.turnGlow.visible = false;
      return;
    }
    var aw = this.localToWorld(p, 1.9, 6.55);
    var gw = this.localToWorld(p, 0, 7.12);
    var changed = this.activeSeat !== p;
    this.activeSeat = p;
    this._glowBoost = false;
    // 只保留手牌区的金色高亮框；悬浮箭头不显示，避免遮挡牌面
    this.arrowVisible = false;
    this.arrowGroup.visible = false;
    this.turnGlow.visible = true;
    this.turnGlow.position.set(gw[0], 0.031, gw[1]);
    this.turnGlow.quaternion.copy(this.quatUp[p]);
    var target = new THREE.Vector3(aw[0], this.arrowBaseY, aw[1]);
    if (instant || this.instant || !changed || !this.arrowGroup.position.lengthSq) {
      this.arrowGroup.position.copy(target);
    } else {
      var from = this.arrowGroup.position.clone();
      this.ticker.tween(0.42, function (k) {
        var x = lerp(from.x, target.x, k), z = lerp(from.z, target.z, k);
        this.arrowGroup.position.set(x, this.arrowBaseY, z);
      }.bind(this), ease.inOutCubic);
    }
  };

  MahjongScene.prototype._showWinGlow = function (p) {
    var gw = this.localToWorld(p, 0, 7.12);
    this.turnGlow.visible = true;
    this.turnGlow.position.set(gw[0], 0.031, gw[1]);
    this.turnGlow.quaternion.copy(this.quatUp[p]);
    this._glowBoost = true;
  };

  // 公开别名：供 app / 回放 / 实时接入把高亮框移到指定座位
  MahjongScene.prototype.setActiveSeat = function (p, instant) {
    this._setActiveSeat(p, instant);
  };

  /* ----------------------------- 教学提示：推荐打出的那张牌加金边 ----------------------------- */
  MahjongScene.prototype.setHintTile = function (seat, kind) {
    if (!this.hintGlow) return;
    if (seat == null || kind == null) { this.hintGlow.visible = false; return; }
    var arr = this.hand[seat] || [];
    var idx = arr.findIndex ? arr.findIndex(function (t) { return t.userData.kind === kind; }) : -1;
    if (idx < 0) {
      for (var i = 0; i < arr.length; i++) if (arr[i].userData.kind === kind) { idx = i; break; }
    }
    if (idx < 0) { this.hintGlow.visible = false; return; }
    var to = this.handPose(seat, idx, arr.length);
    this.hintGlow.position.set(to.x, 0.33, to.z);
    this.hintGlow.quaternion.copy(this.quatUp[seat]);
    this.hintGlow.visible = true;
  };

  MahjongScene.prototype.clearHintTile = function () {
    if (this.hintGlow) this.hintGlow.visible = false;
  };

  /* ----------------------------- 点击查看：选中手牌青色外框 ----------------------------- */
  MahjongScene.prototype.setSelectedTile = function (seat, kind) {
    if (!this.selGlow) return;
    if (seat == null || kind == null) { this.selGlow.visible = false; this.selSeat = null; this.selKind = null; return; }
    var arr = this.hand[seat] || [];
    var idx = -1;
    for (var i = 0; i < arr.length; i++) if (arr[i].userData.kind === kind) { idx = i; break; }
    if (idx < 0) { this.selGlow.visible = false; return; }
    var to = this.handPose(seat, idx, arr.length);
    this.selGlow.position.set(to.x, 0.34, to.z);
    this.selGlow.quaternion.copy(this.quatUp[seat]);
    this.selGlow.visible = true;
    this.selSeat = seat;
    this.selKind = kind;
  };

  MahjongScene.prototype.clearSelectedTile = function () {
    if (this.selGlow) this.selGlow.visible = false;
    this.selSeat = null;
    this.selKind = null;
  };

  /* ----------------------------- 相机 ----------------------------- */
  // v5.12：稳定尺寸 —— 以 canvas 所在 #stage 的实际 CSS 盒子为准（捏合缩放时 innerWidth/Height 会变）。
  MahjongScene.prototype._stageSize = function () {
    var st = this.canvas && this.canvas.parentElement;
    var w = st ? st.clientWidth : 0, h = st ? st.clientHeight : 0;
    if (!w || !h) {
      w = document.documentElement.clientWidth || window.innerWidth || 1;
      h = document.documentElement.clientHeight || window.innerHeight || 1;
    }
    return { w: Math.max(1, w), h: Math.max(1, h) };
  };

  // v5.1：手机横屏（iPhone / Android 横拿）使用独立机位：放大牌桌并向右让出左侧分析栏
  // v5.12：用 matchMedia 判断（与 CSS 同一套布局视口；不随捏合缩放变化）。
  MahjongScene.prototype._isLandscapePhone = function () {
    try { return window.matchMedia('(orientation: landscape) and (max-height: 540px) and (max-width: 1000px)').matches; }
    catch (e) { var w = window.innerWidth, h = window.innerHeight; return w > h && h <= 540 && w <= 1000; }
  };

  MahjongScene.prototype._isPortraitPhone = function () {
    try { return window.matchMedia('(orientation: portrait) and (max-width: 600px)').matches; }
    catch (e) { var w = window.innerWidth, h = window.innerHeight; return h > w && w <= 600; }
  };

  MahjongScene.prototype._fitFactor = function () {
    var _sz = this._stageSize();
    var w = _sz.w, h = Math.max(1, _sz.h);
    var aspect = w / h;
    if (this._isLandscapePhone()) {
      // 横屏手机用电脑端 wide 机位：844/932 用 0.95，小机（≤667）略拉远避免牌桌压到左右面板
      return w >= 667 ? 0.95 : 0.95 + (667 - w) * 0.0011;
    }
    if (this._isPortraitPhone()) {
      // 竖屏手机：按宽高比把整张牌桌完整放进屏幕（390×844 → ~1.73；375×667 → ~1.42）
      // 旧公式会得到 3.3 但被 OrbitControls.maxDistance 卡在 1.37，结果左右桌角被裁掉。
      var pf = Math.max(1.38, Math.min(2.6, 0.80 / Math.max(0.4, aspect)));
      // 短屏（SE / 8 等）默认把「牌局分析」收成左下小胶囊，给牌桌留出高度；收起后按可用高度再拉远一点。
      if (document.body.classList.contains('analysis-collapsed')) {
        pf = Math.max(pf, Math.min(2.6, 575 / Math.max(1, h - 232)));
      }
      return pf;
    }
    // 宽屏可适当拉近；窄屏与手机（底部有分析面板）留出更多边距
    // iPad 竖屏 / 小窗 / 桌面：按稳定的 #stage 宽高取景（移动端旋转 / 缩放后也能保持一致）
    if (w <= 900) return Math.min(1.37, Math.max(1.46, 1.52 / Math.max(0.4, aspect)));
    return Math.min(1.37, Math.max(0.86, 1.52 / Math.max(0.4, aspect)));
  };

  MahjongScene.prototype._viewSpec = function (name) {
    var f = this._fitFactor();
    var base;
    if (name === 'wide') {
      // 窄屏（手机/小窗）底部有分析面板：机位略上移，给手牌腾出空间
      // v5.2：手机横屏不再用竖屏的"上移机位"，而是和电脑端同款 wide 机位（居中、缩放）
      base = (this._stageSize().w <= 900 && !this._isLandscapePhone())
        ? { pos: [0, 22.9, 21.4], target: [0, 0.1, 3.25] }
        : { pos: [0, 22.5, 20.2], target: [0, 0.1, 1.75] };
    }
    else if (name === 'east') base = { pos: [0, 13.9, 21.0], target: [0, 0.25, 1.6] };
    else if (name === 'top') base = { pos: [0, 35, 2.6], target: [0, 0, 0.7] };
    else base = { pos: [0, 22.5, 20.2], target: [0, 0.1, 1.75] };
    return {
      pos: [base.target[0] + (base.pos[0] - base.target[0]) * f, base.target[1] + (base.pos[1] - base.target[1]) * f, base.target[2] + (base.pos[2] - base.target[2]) * f],
      target: base.target.slice()
    };
  };

  MahjongScene.prototype._flyCamera = function (pos, target, dur) {
    this._camAnim = {
      start: performance.now(),
      dur: (dur == null ? 1.05 : dur) * 1000,
      fromPos: this.camera.position.clone(),
      toPos: new THREE.Vector3(pos[0], pos[1], pos[2]),
      fromTarget: this.controls.target.clone(),
      toTarget: new THREE.Vector3(target[0], target[1], target[2])
    };
    this.controls.enabled = false;
  };

  MahjongScene.prototype.setView = function (name) {
    this.currentView = name;
    this.controls.autoRotate = false;
    var v = this._viewSpec(name);
    this._flyCamera(v.pos, v.target, 1.1);
  };

  MahjongScene.prototype.flyToSeat = function (p) {
    this.controls.autoRotate = false;
    var f = this._fitFactor();
    var a = SEAT_YAW[p];
    function rot(x, z) { return [x * Math.cos(a) + z * Math.sin(a), -x * Math.sin(a) + z * Math.cos(a)]; }
    var bp = [0, 13.9, 21.0], bt = [0, 0.25, 1.6];
    var rp = rot(bp[0], bp[2]), rt = rot(bt[0], bt[2]);
    var pos = [rt[0] + (rp[0] - rt[0]) * f, bt[1] + (bp[1] - bt[1]) * f, rt[1] + (rp[1] - rt[1]) * f];
    this._flyCamera(pos, [rt[0], bt[1], rt[1]], 1.1);
  };

  MahjongScene.prototype.setOrbit = function (on) {
    this.controls.autoRotate = !!on;
    if (on) this._camAnim = null;
  };

  MahjongScene.prototype._onResize = function () {
    if (!this.renderer || !this.camera || !this.canvas) return;
    var sz = this._stageSize();
    var w = sz.w, h = sz.h;
    // 画布 buffer 永远按 #stage 的 CSS 盒子尺寸设置（不是 window.innerWidth/Height）：
    // 这样捏合缩放、Safari 地址栏伸缩、多次横竖屏切换都不会让 buffer 比例和 CSS 比例不一致。
    if (!this.downgraded) {
      var dpr = window.devicePixelRatio || 1;
      var maxDpr = Math.min(dpr, 3), pr;
      if (this.quality === 'high') pr = this.softwareGL ? 1 : maxDpr;
      else if (this.quality === 'low') pr = 0.7;
      else pr = this.softwareGL ? 0.86 : maxDpr;
      if (Math.abs(this.renderer.getPixelRatio() - pr) > 0.01) this.renderer.setPixelRatio(pr);
    }
    this.renderer.setSize(w, h, false);
    var aspect = w / Math.max(1, h);
    if (Math.abs(this.camera.aspect - aspect) > 0.0005) {
      this.camera.aspect = aspect;
      this.camera.updateProjectionMatrix();
    }
    // 横竖屏切换（手机 / iPad / 桌面都算）：布局类型变了就按当前视角重新取景
    var layout = this._isLandscapePhone() ? 'LP' : (this._isPortraitPhone() ? 'PP' : (w > h ? 'WL' : 'WP'));
    if (this._layoutKey && this._layoutKey !== layout) {
      var cv = this.currentView || 'wide';
      var spec = this._viewSpec(cv);
      this._layoutKey = layout;
      this._camAnim = null;
      this.camera.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
      this.controls.target.set(spec.target[0], spec.target[1], spec.target[2]);
      this.controls.update();
      this.controls.enabled = true;
    } else {
      this._layoutKey = layout;
    }
  };

  // v6.0：设置面板切换画质 / 省电：auto / high / low；重新计算像素比并重设 buffer
  MahjongScene.prototype.setQuality = function (q) {
    if (['auto', 'high', 'low'].indexOf(q) < 0) q = 'auto';
    this.quality = q;
    this.downgraded = false;
    this._dprFallback = false;
    this._onResize();
    return q;
  };

  /* ----------------------------- 自适应画质 ----------------------------- */
  MahjongScene.prototype._downgrade = function () {
    if (this.downgraded) return;
    this.downgraded = true;
    this.renderer.shadowMap.enabled = false;
    if (this.keyLight) this.keyLight.castShadow = false;
    this.scene.traverse(function (o) {
      if (o.material) {
        (Array.isArray(o.material) ? o.material : [o.material]).forEach(function (m) { m.needsUpdate = true; });
      }
    });
    if (this.softwareGL) this.renderer.setPixelRatio(0.72);
    else if (!this._dprFallback) {
      // 硬件 GPU 但帧率仍低：保留清晰度，只从原生 3x 回退到 2x（不再死守原生像素导致卡顿）
      this._dprFallback = true;
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    }
    this._onResize();
  };

  /* ----------------------------- 主循环 ----------------------------- */
  MahjongScene.prototype._loop = function () {
    requestAnimationFrame(this._loopBound);
    var now = performance.now();
    var dt = Math.min(0.08, (now - this._last) / 1000);
    this._last = now;
    this._time += dt;

    this.ticker.update(dt);

    // camera fly
    if (this._camAnim) {
      var ca = this._camAnim;
      var p = clamp01((now - ca.start) / ca.dur);
      var e = ease.inOutCubic(p);
      this.camera.position.lerpVectors(ca.fromPos, ca.toPos, e);
      this.controls.target.lerpVectors(ca.fromTarget, ca.toTarget, e);
      this.camera.lookAt(this.controls.target);
      if (p >= 1) {
        this._camAnim = null;
        this.controls.enabled = true;
      }
    }

    // arrow bob
    if (this.arrowGroup.visible) {
      this.arrowGroup.position.y = this.arrowBaseY + Math.sin(this._time * 2.3) * 0.09;
      this.arrowGroup.rotation.y = Math.sin(this._time * 0.9) * 0.16;
    }
    // glow pulse
    if (this.turnGlow.visible) {
      var base = this._glowBoost ? 0.9 : 0.64;
      this.turnGlow.material.opacity = base + Math.sin(this._time * 2.5) * 0.14;
    }
    // 开牌点脉冲（掷骰后、发牌前）
    if (this.breakRing && this.breakRing.visible) {
      var bs = 1 + Math.sin(this._time * 4.2) * 0.07;
      this.breakRing.scale.set(bs, bs, 1);
      this.breakRing.material.opacity = 0.64 + Math.sin(this._time * 4.2) * 0.22;
    }
    // 中央转盘：掷骰时转起来并提亮
    if (this.turntableRing) {
      var diceOn = !!(this.diceGroup && this.diceGroup.visible);
      if (diceOn && !this.ticker.paused) this.turntableRing.rotation.z += dt * 2.6;
      this.turntableRing.material.opacity = diceOn ? (0.62 + Math.sin(this._time * 5.2) * 0.22) : 0.4;
    }
    // dust drift
    if (this.dust) this.dust.rotation.y = this._time * 0.012;

    this.controls.update();
    this.renderer.render(this.scene, this.camera);

    // 自动画质：前 2.6 秒帧率过低则关闭阴影并降低内部分辨率（可用 ?quality=high 强制高画质）
    if (this.quality === 'auto') {
      if (!this._perf) this._perf = { frames: 0, t0: now, done: false };
      if (!this._perf.done) {
        this._perf.frames++;
        var elapsed = now - this._perf.t0;
        if (elapsed > 2600) {
          this._perf.done = true;
          this.lastFps = this._perf.frames / (elapsed / 1000);
          if (this.lastFps < 24) this._downgrade();
        }
      }
    }
  };

  window.MahjongScene = MahjongScene;
})();
