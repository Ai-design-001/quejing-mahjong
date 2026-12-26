/* ============================================================
   雀境 · 程序化音效（Web Audio，无外部素材）
   所有声音都在本地合成：麻将牌碰撞、摸牌、吃碰杠、和牌提示。
   ============================================================ */
(function () {
  'use strict';

  var Sound = {
    ctx: null,
    enabled: false,
    _noiseBuf: null,

    unlock: function () {
      if (!this.ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        try { this.ctx = new AC(); } catch (e) { return; }
        this._makeNoise();
      }
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    },

    setEnabled: function (on) {
      this.enabled = !!on;
      if (on) this.unlock();
    },

    _makeNoise: function () {
      var ctx = this.ctx;
      var len = Math.floor(ctx.sampleRate * 0.12);
      var buf = ctx.createBuffer(1, len, ctx.sampleRate);
      var data = buf.getChannelData(0);
      for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this._noiseBuf = buf;
    },

    /* 一次短促的“咔嗒”牌声：噪声带通 + 低频体感 */
    clack: function (opt) {
      if (!this.enabled || !this.ctx) return;
      opt = opt || {};
      var ctx = this.ctx, t = ctx.currentTime + (opt.delay || 0);
      var vol = (opt.vol == null ? 0.06 : opt.vol);
      var pitch = (opt.pitch == null ? 1900 : opt.pitch);

      if (this._noiseBuf) {
        var src = ctx.createBufferSource();
        src.buffer = this._noiseBuf;
        src.playbackRate.value = 0.8 + Math.random() * 0.55;
        var bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = pitch * (0.88 + Math.random() * 0.24);
        bp.Q.value = 1.1;
        var g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);
        src.connect(bp); bp.connect(g); g.connect(ctx.destination);
        src.start(t); src.stop(t + 0.11);
      }

      var osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(150 + Math.random() * 40, t);
      osc.frequency.exponentialRampToValueAtTime(70, t + 0.055);
      var og = ctx.createGain();
      og.gain.setValueAtTime(0.0001, t);
      og.gain.exponentialRampToValueAtTime(vol * 0.8, t + 0.004);
      og.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
      osc.connect(og); og.connect(ctx.destination);
      osc.start(t); osc.stop(t + 0.1);
    },

    draw: function () { this.clack({ vol: 0.032, pitch: 2300 }); },
    discard: function () { this.clack({ vol: 0.06, pitch: 1750 }); },
    /* 新声音：吃 / 碰 / 杠 / 定缺 / 听牌 / 骰子 / 结算 / 幺鸡 */
    chi: function () {
      this.clack({ vol: 0.032, pitch: 2500 });
      this.clack({ vol: 0.03, pitch: 2900, delay: 0.055 });
    },
    peng: function () {
      this.clack({ vol: 0.065, pitch: 1850 });
      this.clack({ vol: 0.058, pitch: 1650, delay: 0.065 });
      this.clack({ vol: 0.042, pitch: 1450, delay: 0.13 });
    },
    gang: function () {
      for (var i = 0; i < 4; i++) this.clack({ vol: 0.065 - i * 0.006, pitch: 1750 - i * 130, delay: i * 0.062 });
      this._tone(120, 0.22, 0.06, 'triangle', 0.04, 68);
    },
    dingque: function () {
      this._tone(660, 0.28, 0.035, 'sine', 0.0, 880);
      this._tone(990, 0.34, 0.022, 'sine', 0.09, 1180);
    },
    tenpai: function () {
      this._tone(784, 0.32, 0.032, 'sine', 0.0);
      this._tone(988, 0.32, 0.03, 'sine', 0.085);
      this._tone(1318, 0.45, 0.028, 'sine', 0.17);
    },
    diceRoll: function () {
      for (var i = 0; i < 10; i++) this.clack({ vol: 0.018 + Math.random() * 0.016, pitch: 900 + Math.random() * 1100, delay: i * 0.065 + Math.random() * 0.025 });
    },
    diceLand: function () {
      this.clack({ vol: 0.055, pitch: 760 });
      this.clack({ vol: 0.045, pitch: 640, delay: 0.09 });
      this._tone(132, 0.16, 0.055, 'triangle', 0.0, 70);
      this._tone(112, 0.15, 0.045, 'triangle', 0.1, 65);
    },
    settle: function () {
      /* 结算：比 win 更“算分”的短促上行铃音 */
      var notes = [659.25, 783.99, 987.77, 1318.5];
      for (var i = 0; i < notes.length; i++) this._tone(notes[i], 0.22, 0.028, 'sine', i * 0.07);
      this._tone(2637, 0.3, 0.012, 'sine', 0.32);
    },
    joker: function () {
      this._tone(1175, 0.16, 0.022, 'sine', 0.0, 1568);
      this._tone(1760, 0.25, 0.018, 'sine', 0.09);
    },
    _tone: function (freq, dur, vol, type, delay, to) {
      if (!this.enabled || !this.ctx) return;
      var ctx = this.ctx, t = ctx.currentTime + (delay || 0);
      var o = ctx.createOscillator();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t);
      if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur * 0.85);
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol || 0.04, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(ctx.destination);
      o.start(t); o.stop(t + dur + 0.02);
    },
    claim: function () {
      this.clack({ vol: 0.055, pitch: 1900 });
      this.clack({ vol: 0.045, pitch: 1600, delay: 0.055 });
    },
    deal: function () {
      for (var i = 0; i < 7; i++) this.clack({ vol: 0.016 + Math.random() * 0.012, pitch: 2000 + Math.random() * 700, delay: i * 0.045 + Math.random() * 0.02 });
    },
    ui: function () { this.clack({ vol: 0.018, pitch: 2600 }); },

    win: function (big) {
      if (!this.enabled || !this.ctx) return;
      var ctx = this.ctx, t0 = ctx.currentTime + 0.03;
      var notes = big ? [523.25, 659.25, 783.99, 1046.5, 1318.5] : [523.25, 659.25, 783.99, 1046.5];
      for (var i = 0; i < notes.length; i++) {
        (function (f, i) {
          var t = t0 + i * 0.085;
          var o = ctx.createOscillator();
          o.type = 'sine';
          o.frequency.value = f;
          var o2 = ctx.createOscillator();
          o2.type = 'triangle';
          o2.frequency.value = f * 2;
          var g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(0.055, t + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
          var g2 = ctx.createGain();
          g2.gain.value = 0.25;
          o.connect(g); o2.connect(g2); g2.connect(g);
          g.connect(ctx.destination);
          o.start(t); o2.start(t); o.stop(t + 1.0); o2.stop(t + 1.0);
        })(notes[i], i);
      }
    },

    lose: function () {
      if (!this.enabled || !this.ctx) return;
      var ctx = this.ctx, t = ctx.currentTime + 0.03;
      var o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(392, t);
      o.frequency.exponentialRampToValueAtTime(261.63, t + 0.45);
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.04, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
      o.connect(g); g.connect(ctx.destination);
      o.start(t); o.stop(t + 0.75);
    }
  };

  window.Sound = Sound;
})();
