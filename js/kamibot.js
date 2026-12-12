/*
 * 카미봇 웹 블루투스 드라이버
 * KamiBlock 3.0 (v1.15.15)의 통신 규칙을 웹 블루투스(Web Bluetooth)로 옮긴 것.
 * 패킷: 20바이트, [0]=0x41 'A', [1]=0x14 길이, [2..4]=0x01, [5]=모드, [6]=명령, ..., [14]=ACK 번호, [19]=0x5A
 * 로봇 응답: [4]=0x04 이면 명령 완료(ACK), [14]=보낸 ACK 번호
 */
(function (global) {
  'use strict';

  const UUID = {
    service1: '6e400000-b5a3-f393-e0a9-e50e24dcca9e',
    service2: '6e400001-b5a3-f393-e0a9-e50e24dcca9e',
    rx: '6e400003-b5a3-f393-e0a9-e50e24dcca9e', // 로봇 → PC (알림)
    tx: '6e400002-b5a3-f393-e0a9-e50e24dcca9e', // PC → 로봇 (쓰기)
  };

  const DEFAULT_SPEED = 200;     // KamiBlock 기본 이동 속도 0xC8
  const DEFAULT_HEAD_SPEED = 9;  // KamiBlock 기본 머리 속도
  const DETECT_OBJECT = 10;      // 장애물 감지 기준값

  class StopError extends Error {
    constructor() { super('STOP'); this.name = 'StopError'; }
  }

  function clamp(v, min, max) {
    v = Number(v);
    if (isNaN(v)) v = 0;
    return Math.min(max, Math.max(min, v));
  }
  function lo(v) { return Math.floor(v) & 0xff; }
  function hi(v) { return (Math.floor(v) >> 8) & 0xff; }
  function hex(arr) { return Array.from(arr, b => ('0' + b.toString(16)).slice(-2)).join(' '); }

  class Kamibot extends EventTarget {
    constructor() {
      super();
      this.device = null;
      this.server = null;
      this.txChar = null;
      this.rxChar = null;
      this.connected = false;
      this.stopped = false;
      this.debug = false;

      this.speed = DEFAULT_SPEED;
      this.headSpeed = DEFAULT_HEAD_SPEED;
      this.headTorque = 1;
      this.bpm = 60;
      this.leftWheelSpeed = 0;
      this.rightWheelSpeed = 0;
      this.fw = { rf: null, motor: null };

      this.sensors = {
        battery: 0, leftObject: 0, rightObject: 0,
        leftLine: 0, centerLine: 0, rightLine: 0,
        color: 0, red: 0, green: 0, blue: 0, topDegree: 0,
      };

      this._writeChain = Promise.resolve();
      this._acks = new Map(); // idx -> {resolve, reject, timer}
      this._ackIdx = 0;
      this._onNotify = this._onNotify.bind(this);
      this._onDisconnected = this._onDisconnected.bind(this);
    }

    static isSupported() {
      return !!(navigator.bluetooth && navigator.bluetooth.requestDevice);
    }

    /* ---------------- 연결 ---------------- */
    /**
     * 연결
     * @param {object} o
     *   o.showAll   : 주변 모든 블루투스 기기 표시
     */
    async connect(o = {}) {
      if (!Kamibot.isSupported()) {
        throw new Error('이 브라우저는 블루투스를 지원하지 않습니다. 크롬 또는 엣지(웨일)로 접속하세요.');
      }
      const optional = [UUID.service1, UUID.service2];
      let opts;
      if (o.showAll) {
        opts = { acceptAllDevices: true, optionalServices: optional };
      } else {
        opts = {
          filters: [
            { services: [UUID.service1] },
            { namePrefix: 'K' },
            { namePrefix: 'k' },
            { namePrefix: 'd' },
            { namePrefix: '1' },
          ],
          optionalServices: optional,
        };
      }
      const device = await navigator.bluetooth.requestDevice(opts);
      if (this.device && this.device !== device) {
        this.device.removeEventListener('gattserverdisconnected', this._onDisconnected);
      }
      this.device = device;
      this.device.addEventListener('gattserverdisconnected', this._onDisconnected);
      await this._setup();
      return this.device.name;
    }

    /** 이 브라우저가 로봇 고유 번호를 기억했다가 목록 없이 바로 연결할 수 있는지 */
    static canRemember() { return !!(navigator.bluetooth && navigator.bluetooth.getDevices); }

    /**
     * 기억해 둔 로봇(고유 번호 id)에 목록 없이 바로 연결.
     * 이름이 모두 "KamiBot Pi"로 같아도 id는 로봇마다 다름.
     * 로봇이 꺼져 있거나 다른 노트북에 이미 연결돼 있으면 false
     */
    async connectRemembered(id, timeoutMs = 6000) {
      if (!Kamibot.canRemember() || !id) return false;
      const list = await navigator.bluetooth.getDevices();
      const dev = list.find(d => d.id === id);
      if (!dev) return false;
      if (dev.watchAdvertisements) {
        try {
          await new Promise((resolve, reject) => {
            const ac = new AbortController();
            const t = setTimeout(() => { ac.abort(); reject(new Error('timeout')); }, timeoutMs);
            dev.addEventListener('advertisementreceived', () => { clearTimeout(t); ac.abort(); resolve(); }, { once: true });
            dev.watchAdvertisements({ signal: ac.signal }).catch(e => { clearTimeout(t); reject(e); });
          });
        } catch (e) { return false; }
      }
      if (this.device && this.device !== dev) this.device.removeEventListener('gattserverdisconnected', this._onDisconnected);
      this.device = dev;
      this.device.addEventListener('gattserverdisconnected', this._onDisconnected);
      try { await this._setup(); } catch (e) { return false; }
      return true;
    }

    /** 끊긴 로봇에 목록 없이 바로 다시 연결 (같은 페이지에서 한 번 연결했던 로봇) */
    canReconnect() { return !!(this.device && !this.connected); }

    async reconnect() {
      if (!this.device) throw new Error('다시 연결할 카미봇이 없습니다');
      await this._setup();
      return this.device.name;
    }

    async _setup() {
      this._emit('status', { text: '연결 중…' });
      let lastErr;
      for (let i = 0; i < 3; i++) {           // 교실처럼 기기가 많으면 첫 시도가 실패할 때가 있어 3번까지
        try {
          this.server = await this.device.gatt.connect();
          break;
        } catch (e) { lastErr = e; await this._sleep(700); }
      }
      if (!this.server || !this.device.gatt.connected) throw lastErr || new Error('연결 실패');
      let service;
      try {
        service = await this.server.getPrimaryService(UUID.service1);
      } catch (e) {
        service = await this.server.getPrimaryService(UUID.service2);
      }
      this.txChar = await service.getCharacteristic(UUID.tx);
      this.rxChar = await service.getCharacteristic(UUID.rx);
      this.rxChar.removeEventListener('characteristicvaluechanged', this._onNotify);
      await this.rxChar.startNotifications();
      this.rxChar.addEventListener('characteristicvaluechanged', this._onNotify);

      this.connected = true;
      this.stopped = false;
      this._writeChain = Promise.resolve();
      this._emit('connect', { name: this.device.name || '카미봇' });

      // KamiBlock 접속 순서: 연결 LED → 펌웨어 확인 → 센서 알림 켜기
      await this._sleep(300);
      await this.led(255, 0, 0);
      await this._sleep(400);
      await this._send(this._msg(0x09)); // 펌웨어 버전 요청 (응답이 오면 알림 켜기)
      await this._sleep(600);
      await this.enableNotification();   // 응답이 없어도 한 번 더 켜기
    }

    /** 내 로봇 찾기: LED 무지개 반짝 + 삐 소리 (교실에서 어느 로봇인지 확인) */
    async findMe() {
      if (!this.connected) return;
      this.stopped = false;
      const colors = [[255, 0, 0], [255, 255, 0], [0, 255, 0], [0, 255, 255], [0, 0, 255], [255, 0, 255]];
      try {
        this._send(this._msg(0x0D, 0x00, 72, 3, 0, 0)); // 짧은 높은 삐
        for (let k = 0; k < 2; k++) {
          for (const c of colors) { await this.led(...c); await this._sleep(120); }
        }
        this._send(this._msg(0x0D, 0x00, 76, 3, 0, 0));
        for (let k = 0; k < 3; k++) {
          await this.led(255, 255, 255); await this._sleep(150);
          await this.led(0, 0, 0); await this._sleep(150);
        }
        await this.led(0, 255, 0);
      } catch (e) {}
    }

    async disconnect(forget = false) {
      try { await this.stopAll(); } catch (e) {}
      const dev = this.device;
      if (dev && dev.gatt.connected) dev.gatt.disconnect();
      this._onDisconnected();
      if (forget && dev) {
        dev.removeEventListener('gattserverdisconnected', this._onDisconnected);
        this.device = null;
      }
    }

    _onDisconnected() {
      if (!this.connected) return;
      this.connected = false;
      this.txChar = null;
      this.rxChar = null;
      this._rejectAllAcks(new Error('연결이 끊어졌습니다'));
      this._emit('disconnect', {});
    }

    /* ---------------- 패킷 ---------------- */
    _msg(mode, cmd = 0, ...data) {
      const buf = new Uint8Array(20);
      buf[0] = 0x41; buf[1] = 0x14; buf[2] = 0x01; buf[3] = 0x01; buf[4] = 0x01;
      buf[5] = mode & 0xff; buf[6] = cmd & 0xff;
      for (let i = 0; i < data.length && 7 + i < 19; i++) buf[7 + i] = Math.floor(data[i]) & 0xff;
      buf[19] = 0x5A;
      return buf;
    }

    _send(buf) {
      if (!this.connected || !this.txChar) return Promise.resolve();
      if (this.debug) console.log('[TX]', hex(buf));
      const ch = this.txChar;
      this._writeChain = this._writeChain
        .catch(() => {})
        .then(() => (ch.writeValueWithResponse ? ch.writeValueWithResponse(buf) : ch.writeValue(buf)))
        .catch(e => console.warn('BLE 쓰기 실패', e));
      return this._writeChain;
    }

    _onNotify(ev) {
      const dv = ev.target.value;
      const d = new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength);
      if (this.debug) console.log('[RX]', hex(d));
      if (d.length < 18) return;
      if (d[4] === 0x05) {
        this.sensors.topDegree = d[5] * 256 + d[6];
        if (d[5] === 0x09) {
          this.fw.rf = d[13];
          this.fw.motor = d[14];
          setTimeout(() => this.enableNotification(), 100);
        }
      }
      const s = this.sensors;
      s.battery = d[7];
      s.leftObject = d[8];
      s.rightObject = d[9];
      s.rightLine = d[10];
      s.centerLine = d[11];
      s.leftLine = d[12];
      s.color = d[13];
      s.red = d[15];
      s.green = d[16];
      s.blue = d[17];
      if (d[4] === 0x04) this._resolveAck(d[14]);
      this._emit('sensor', s);
    }

    /* ---------------- ACK(명령 완료) 대기 ---------------- */
    _nextAck() {
      for (let n = 0; n < 256; n++) {
        const i = (this._ackIdx + n) % 256;
        if (!this._acks.has(i)) { this._ackIdx = (i + 1) % 256; return i; }
      }
      return 0;
    }

    async _sendWait(buf, timeoutMs) {
      this._checkStop();
      if (!this.connected) { await this._sleep(100); return; }
      const idx = this._nextAck();
      buf[14] = idx;
      const p = new Promise((resolve, reject) => {
        const timer = setTimeout(() => { this._acks.delete(idx); resolve('timeout'); }, timeoutMs);
        this._acks.set(idx, { resolve, reject, timer });
      });
      await this._send(buf);
      await p;
      this._checkStop();
    }

    _resolveAck(idx) {
      const a = this._acks.get(idx);
      if (!a) return;
      clearTimeout(a.timer);
      this._acks.delete(idx);
      a.resolve('ack');
    }

    _rejectAllAcks(err) {
      for (const [, a] of this._acks) { clearTimeout(a.timer); a.reject(err); }
      this._acks.clear();
    }

    _checkStop() { if (this.stopped) throw new StopError(); }

    _sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

    _emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }

    /* ---------------- 실행 제어 ---------------- */
    begin() { this.stopped = false; }

    async stopAll() {
      this.stopped = true;
      this._rejectAllAcks(new StopError());
      await this._send(this._msg(0x11));
    }

    async wait(sec) {
      const end = Date.now() + clamp(sec, 0, 36000) * 1000;
      while (Date.now() < end) {
        this._checkStop();
        await this._sleep(Math.min(50, end - Date.now()));
      }
      this._checkStop();
    }

    async enableNotification() { return this._send(this._msg(0x0A, 0x00)); }
    async initState() { this._checkStop(); return this._send(this._msg(0x22, 0x01)); }

    /* ---------------- 맵보드(칸) 이동 ---------------- */
    async blockMove(dir, count = 1) {
      // dir: forward 0x01, right 0x02, left 0x03, backward 0x04, back(뒤로돌기) 0x05
      const cmd = { forward: 0x01, right: 0x02, left: 0x03, backward: 0x04, back: 0x05 }[dir];
      const n = dir === 'back' ? 1 : clamp(Math.round(count), 1, 255);
      await this._sendWait(this._msg(0x01, cmd, n, DEFAULT_SPEED), 4000 + n * 4000);
    }

    /* ---------------- 라인 이동 ---------------- */
    async lineTrace(on) {
      this._checkStop();
      await this._send(this._msg(0x12, 0x00, on ? Math.abs(this.speed) : 0, 0));
    }

    async lineMove(type, count = 1) {
      // forward 0x01, right 0x02, left 0x03, back 0x04
      const cmd = { forward: 0x01, right: 0x02, left: 0x03, back: 0x04 }[type];
      const n = type === 'back' ? 1 : clamp(Math.round(count), 1, 255);
      await this._sendWait(this._msg(0x0E, cmd, n, 0), 5000 + n * 6000);
    }

    /* ---------------- 일반 이동 ---------------- */
    setSpeed(v) { this.speed = clamp(Math.round(v), -255, 255); }
    getSpeed() { return this.speed; }

    async moveContinue(dir) {
      this._checkStop();
      const sp = Math.abs(this.speed);
      let f = dir === 'forward';
      if (this.speed < 0) f = !f;
      const d = f ? 0 : 1;
      await this._send(this._msg(0x02, 0x00, d, sp, d, sp));
    }

    async spinContinue(dir) {
      this._checkStop();
      const sp = Math.abs(this.speed);
      // 버퍼: [7]=오른쪽 방향, [8]=오른쪽 속도, [9]=왼쪽 방향, [10]=왼쪽 속도 (0 앞, 1 뒤, 2 정지)
      if (dir === 'left') await this._send(this._msg(0x02, 0x00, 0, sp, 1, sp));
      else await this._send(this._msg(0x02, 0x00, 1, sp, 0, sp));
    }

    async stop() {
      await this._send(this._msg(0x02, 0x00, 2, 0, 2, 0));
    }

    async moveUnit(dir, value, unit) {
      // unit: cm, second
      let v = clamp(value, 0, 9999);
      let f = dir === 'forward';
      if (this.speed < 0) f = !f;
      const sp = Math.abs(this.speed) || DEFAULT_SPEED;
      let cmd;
      if (unit === 'cm') cmd = f ? 0x01 : 0x04;
      else cmd = f ? 0x05 : 0x08;
      const t = unit === 'cm' ? 4000 + v * 400 : 3000 + v * 1200;
      await this._sendWait(this._msg(0x0C, cmd, lo(v), hi(v), sp, 0), t);
    }

    async turnUnit(dir, value, unit) {
      // unit: degree, second
      const v = clamp(value, 0, 9999);
      const sp = Math.abs(this.speed) || DEFAULT_SPEED;
      let cmd;
      if (unit === 'degree') cmd = dir === 'left' ? 0x03 : 0x02;
      else cmd = dir === 'left' ? 0x07 : 0x06;
      const t = unit === 'degree' ? 4000 + v * 40 : 3000 + v * 1200;
      await this._sendWait(this._msg(0x0C, cmd, lo(v), hi(v), sp, 0), t);
    }

    async wheels(left, right) {
      this._checkStop();
      const l = clamp(Math.round(left), -255, 255);
      const r = clamp(Math.round(right), -255, 255);
      this.leftWheelSpeed = l; this.rightWheelSpeed = r;
      const dir = v => (v > 0 ? 0 : v < 0 ? 1 : 2);
      await this._send(this._msg(0x02, 0x00, dir(r), Math.abs(r), dir(l), Math.abs(l)));
    }

    /* ---------------- 머리 ---------------- */
    setHeadSpeed(v) { this.headSpeed = clamp(Math.round(v), 1, 10); }

    _servo(mode, d0, d1, d2, d3) {
      const b = this._msg(0x04, mode, d0, d1, d2, d3);
      b[11] = this.headTorque;
      return b;
    }

    async headContinue(dir) {
      this._checkStop();
      await this._send(this._servo(0x00, 0xFF, 0xFF, dir === 'left' ? 0x02 : 0x01, this.headSpeed));
    }

    async headTurn(dir, deg) {
      const v = clamp(Math.round(deg), 0, 3600);
      await this._sendWait(this._servo(0x00, lo(v), hi(v), dir === 'left' ? 0x02 : 0x01, this.headSpeed), 3000 + v * 30);
    }

    async headTo(deg) {
      const v = clamp(Math.round(deg), 0, 3600);
      await this._sendWait(this._servo(0x00, lo(v), hi(v), 0x03, this.headSpeed), 3000 + 360 * 30);
    }

    async headStop() {
      await this._send(this._servo(0x00, 0, 0, 0x04, this.headSpeed));
    }

    /* ---------------- LED ---------------- */
    async led(r, g, b) {
      this._checkStop();
      await this._send(this._msg(0x03, 0x00, clamp(r, 0, 255), clamp(g, 0, 255), clamp(b, 0, 255)));
    }

    /* ---------------- 그리기 ---------------- */
    async draw(shape) {
      const map = { triangle: [0x01, 0x07], square: [0x02, 0x07], star: [0x06, 0x07], circle: [0x07, 0x05] };
      const [mode, len] = map[shape];
      await this._sendWait(this._msg(0x0B, mode, len), 60000);
    }

    /* ---------------- 소리 ---------------- */
    setBpm(v) { this.bpm = clamp(Math.round(v), 1, 255); }

    async _tone(note, tenths) {
      const t = clamp(Math.round(tenths), 0, 65535);
      await this._sendWait(this._msg(0x0D, 0x00, clamp(note, 0, 83), lo(t), hi(t), 0), 2000 + t * 100);
    }

    async beep(sec = 0.1) { await this._tone(12 * 5 + 4, clamp(sec, 0, 6553.5) * 10); }

    async note(note, beat) {
      const sec = clamp(beat, 0, 6553.5) * (60 / (this.bpm || 60));
      await this._tone(note, sec * 10);
    }

    async rest(beat) { await this.wait(clamp(beat, 0, 255) * (60 / (this.bpm || 60))); }

    async soundOff() { await this._send(this._msg(0x0D, 0x00, 64, 0, 0, 0)); }

    /* ---------------- 센서 ---------------- */
    isObstacle(where) {
      const s = this.sensors;
      if (where === 'left') return s.leftObject > DETECT_OBJECT;
      if (where === 'right') return s.rightObject > DETECT_OBJECT;
      return s.leftObject > DETECT_OBJECT && s.rightObject > DETECT_OBJECT;
    }
    proximity(where) { return where === 'left' ? this.sensors.leftObject : this.sensors.rightObject; }
    floor(where) {
      const s = this.sensors;
      return where === 'left' ? s.leftLine : where === 'right' ? s.rightLine : s.centerLine;
    }
    colorIs(index) { return this.sensors.color === Number(index); }
    colorValue(ch) { return this.sensors[{ r: 'red', g: 'green', b: 'blue' }[ch]]; }
    battery() { return this.sensors.battery; }
  }

  Kamibot.StopError = StopError;
  Kamibot.COLORS = [
    { id: 1, name: '빨강', rgb: [255, 0, 0] },
    { id: 2, name: '주황', rgb: [255, 112, 0] },
    { id: 3, name: '노랑', rgb: [255, 255, 0] },
    { id: 4, name: '초록', rgb: [0, 255, 0] },
    { id: 5, name: '파랑', rgb: [0, 0, 255] },
    { id: 6, name: '하늘', rgb: [0, 255, 255] },
    { id: 7, name: '보라', rgb: [120, 0, 255] },
    { id: 8, name: '흰색', rgb: [255, 255, 255] },
  ];
  global.Kamibot = Kamibot;
})(window);
