/*
 * 카미봇 AI 카메라 - 손동작 / 얼굴 인식 (구글 MediaPipe)
 *  - 모든 인식은 학생 노트북 브라우저 안에서만 실행 (영상은 어디에도 보내지 않음)
 *  - 손: 동작 7가지 + 펼친 손가락 수 + 손 위치
 *  - 얼굴: 보이는지, 위치·크기, 웃음/입 벌림/눈 감음, 고개 기울기
 */
(function (global) {
  'use strict';

  const MP_VERSION = '1.4.0';
  const CDN = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}`;
  const LOCAL = new URL('lib/mediapipe', document.baseURI).href;
  const MODELS = {
    hand: 'https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task',
    face: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
  };

  const GESTURES = [
    { id: 'Closed_Fist', name: '주먹', icon: '✊' },
    { id: 'Open_Palm', name: '손바닥', icon: '✋' },
    { id: 'Pointing_Up', name: '검지 위로', icon: '☝️' },
    { id: 'Thumb_Up', name: '엄지 위로', icon: '👍' },
    { id: 'Thumb_Down', name: '엄지 아래로', icon: '👎' },
    { id: 'Victory', name: '브이', icon: '✌️' },
    { id: 'ILoveYou', name: '사랑해', icon: '🤟' },
  ];

  // 손 뼈대 연결선 (그리기용)
  const HAND_LINKS = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12],
    [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];

  const d2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  class KBVision extends EventTarget {
    constructor() {
      super();
      this.mp = null;
      this.fileset = null;
      this.hand = null;      // GestureRecognizer
      this.face = null;      // FaceLandmarker
      this.video = null;
      this.canvas = null;
      this.stream = null;
      this.running = false;
      this.mode = { hand: true, face: true };
      this.lastTime = -1;
      this.frame = 0;
      this.fps = 0;
      this.state = KBVision.emptyState();
    }

    static emptyState() {
      return {
        handSeen: false, gesture: 'None', gestureName: '없음', gestureScore: 0,
        fingers: 0, handX: 50, handY: 50, handSide: '',
        faceSeen: false, faceX: 50, faceY: 50, faceSize: 0,
        smile: false, mouthOpen: false, eyesClosed: false, tilt: 0,
        smileScore: 0, mouthScore: 0, blinkScore: 0,
      };
    }

    static get GESTURES() { return GESTURES; }

    _emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }

    async _loadLib() {
      if (this.mp) return;
      try {
        this.mp = await import(`${CDN}/vision_bundle.mjs`);
        this.fileset = await this.mp.FilesetResolver.forVisionTasks(`${CDN}/wasm`);
      } catch (e) {
        console.warn('CDN 실패, 내 사이트 파일 사용', e);
        this.mp = await import(`${LOCAL}/vision_bundle.mjs`);
        this.fileset = await this.mp.FilesetResolver.forVisionTasks(`${LOCAL}/wasm`);
      }
    }

    async _create(Cls, opts) {
      try {
        return await Cls.createFromOptions(this.fileset, { ...opts, baseOptions: { ...opts.baseOptions, delegate: 'GPU' } });
      } catch (e) {
        console.warn('GPU 실패, CPU 사용', e);
        return await Cls.createFromOptions(this.fileset, { ...opts, baseOptions: { ...opts.baseOptions, delegate: 'CPU' } });
      }
    }

    /** 인식 모델 준비. what: {hand:true, face:true} */
    async loadModels(what = this.mode) {
      this._emit('status', { text: 'AI 준비 중… (처음엔 10~20초 걸려요)' });
      await this._loadLib();
      if (what.hand && !this.hand) {
        this._emit('status', { text: '손 인식 모델 받는 중…' });
        this.hand = await this._create(this.mp.GestureRecognizer, {
          baseOptions: { modelAssetPath: MODELS.hand },
          runningMode: 'VIDEO', numHands: 1,
        });
      }
      if (what.face && !this.face) {
        this._emit('status', { text: '얼굴 인식 모델 받는 중…' });
        this.face = await this._create(this.mp.FaceLandmarker, {
          baseOptions: { modelAssetPath: MODELS.face },
          runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true,
        });
      }
    }

    /** 카메라 켜기. mode: 'hand' | 'face' | 'both' */
    async start(mode = 'both', video, canvas) {
      this.mode = { hand: mode !== 'face', face: mode !== 'hand' };
      if (video) this.video = video;
      if (canvas) this.canvas = canvas;
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('이 브라우저는 카메라를 쓸 수 없어요');
      if (!this.stream) {
        this._emit('status', { text: '카메라 켜는 중… (허용을 눌러 주세요)' });
        this.stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: 'user' }, audio: false });
        this.video.srcObject = this.stream;
        await this.video.play();
      }
      await this.loadModels(this.mode);
      if (!this.running) {
        this.running = true;
        this._loop();
      }
      this._emit('start', { mode });
      this._emit('status', { text: '인식 중' });
    }

    stop() {
      this.running = false;
      if (this.stream) { this.stream.getTracks().forEach(t => t.stop()); this.stream = null; }
      if (this.video) this.video.srcObject = null;
      this.state = KBVision.emptyState();
      if (this.canvas) this.canvas.getContext('2d').clearRect(0, 0, this.canvas.width, this.canvas.height);
      this._emit('update', this.state);
      this._emit('stop', {});
    }

    _loop() {
      if (!this.running) return;
      const v = this.video;
      if (v.readyState >= 2 && v.currentTime !== this.lastTime) {
        this.lastTime = v.currentTime;
        const ts = performance.now();
        this.frame++;
        // 저사양 노트북 배려: 둘 다 켜면 손·얼굴을 번갈아 인식
        const both = this.mode.hand && this.mode.face;
        let handRes = null, faceRes = null;
        try {
          if (this.mode.hand && this.hand && (!both || this.frame % 2 === 0)) handRes = this.hand.recognizeForVideo(v, ts);
          if (this.mode.face && this.face && (!both || this.frame % 2 === 1)) faceRes = this.face.detectForVideo(v, ts);
        } catch (e) { console.warn(e); }
        if (handRes) this._readHand(handRes);
        if (faceRes) this._readFace(faceRes);
        if (!this.mode.hand) Object.assign(this.state, { handSeen: false, gesture: 'None', gestureName: '없음', fingers: 0 });
        if (!this.mode.face) Object.assign(this.state, { faceSeen: false });
        this._draw(handRes, faceRes);
        const now = performance.now();
        this._fpsT = this._fpsT || now; this._fpsN = (this._fpsN || 0) + 1;
        if (now - this._fpsT > 1000) { this.fps = this._fpsN; this._fpsN = 0; this._fpsT = now; }
        this._emit('update', this.state);
      }
      requestAnimationFrame(() => this._loop());
    }

    _readHand(r) {
      const s = this.state;
      const lm = r.landmarks && r.landmarks[0];
      if (!lm) {
        Object.assign(s, { handSeen: false, gesture: 'None', gestureName: '없음', gestureScore: 0, fingers: 0 });
        this._handLm = null;
        return;
      }
      this._handLm = lm;
      s.handSeen = true;
      const g = r.gestures && r.gestures[0] && r.gestures[0][0];
      if (g && g.categoryName !== 'None' && g.score > 0.5) {
        const info = GESTURES.find(x => x.id === g.categoryName);
        s.gesture = g.categoryName; s.gestureName = info ? info.name : g.categoryName; s.gestureScore = Math.round(g.score * 100);
      } else {
        s.gesture = 'None'; s.gestureName = '없음'; s.gestureScore = 0;
      }
      // 펼친 손가락 수
      let n = 0;
      for (const [tip, pip] of [[8, 6], [12, 10], [16, 14], [20, 18]]) {
        if (d2(lm[tip], lm[0]) > d2(lm[pip], lm[0]) * 1.1) n++;
      }
      if (d2(lm[4], lm[17]) > d2(lm[3], lm[17]) * 1.05 && d2(lm[4], lm[5]) > d2(lm[3], lm[5]) * 0.9 && d2(lm[4], lm[9]) > d2(lm[5], lm[9]) * 0.9) n++;
      s.fingers = n;
      // 손 위치 (거울처럼: 화면 왼쪽 0 ~ 오른쪽 100)
      const c = lm[9];
      s.handX = Math.round((1 - c.x) * 100);
      s.handY = Math.round(c.y * 100);
      const h = r.handedness && r.handedness[0] && r.handedness[0][0];
      s.handSide = h ? (h.categoryName === 'Left' ? '오른손' : '왼손') : '';
    }

    _readFace(r) {
      const s = this.state;
      const lm = r.faceLandmarks && r.faceLandmarks[0];
      if (!lm) { Object.assign(s, { faceSeen: false, smile: false, mouthOpen: false, eyesClosed: false, tilt: 0 }); this._faceLm = null; return; }
      this._faceLm = lm;
      s.faceSeen = true;
      let minX = 1, maxX = 0, minY = 1, maxY = 0;
      for (const p of lm) { if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x; if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y; }
      s.faceX = Math.round((1 - (minX + maxX) / 2) * 100);
      s.faceY = Math.round(((minY + maxY) / 2) * 100);
      s.faceSize = Math.round((maxX - minX) * 100);
      // 고개 기울기: 두 눈 바깥 끝(33, 263)을 잇는 선의 각도. 거울 기준 오른쪽으로 기울면 +
      const a = lm[33], b = lm[263];
      s.tilt = Math.round(-Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI);
      const bs = {};
      const cats = r.faceBlendshapes && r.faceBlendshapes[0] && r.faceBlendshapes[0].categories;
      if (cats) for (const c of cats) bs[c.categoryName] = c.score;
      s.smileScore = Math.round((((bs.mouthSmileLeft || 0) + (bs.mouthSmileRight || 0)) / 2) * 100);
      s.mouthScore = Math.round((bs.jawOpen || 0) * 100);
      s.blinkScore = Math.round((((bs.eyeBlinkLeft || 0) + (bs.eyeBlinkRight || 0)) / 2) * 100);
      s.smile = s.smileScore > 50;
      s.mouthOpen = s.mouthScore > 35;
      s.eyesClosed = s.blinkScore > 50;
    }

    _draw() {
      const cv = this.canvas, v = this.video;
      if (!cv) return;
      if (cv.width !== v.videoWidth) { cv.width = v.videoWidth || 640; cv.height = v.videoHeight || 480; }
      const ctx = cv.getContext('2d');
      ctx.clearRect(0, 0, cv.width, cv.height);
      const W = cv.width, H = cv.height;
      if (this.mode.hand && this._handLm && this.state.handSeen) {
        const lm = this._handLm;
        ctx.strokeStyle = '#2f6bff'; ctx.lineWidth = 4;
        ctx.beginPath();
        for (const [i, j] of HAND_LINKS) { ctx.moveTo(lm[i].x * W, lm[i].y * H); ctx.lineTo(lm[j].x * W, lm[j].y * H); }
        ctx.stroke();
        ctx.fillStyle = '#ffd34d';
        for (const p of lm) { ctx.beginPath(); ctx.arc(p.x * W, p.y * H, 5, 0, Math.PI * 2); ctx.fill(); }
      }
      if (this.mode.face && this._faceLm && this.state.faceSeen) {
        const lm = this._faceLm;
        let minX = 1, maxX = 0, minY = 1, maxY = 0;
        for (const p of lm) { if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x; if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y; }
        ctx.strokeStyle = this.state.smile ? '#20b26b' : '#ff6680'; ctx.lineWidth = 4;
        ctx.strokeRect(minX * W, minY * H, (maxX - minX) * W, (maxY - minY) * H);
        ctx.fillStyle = '#ffffffcc';
        for (let i = 0; i < lm.length; i += 6) ctx.fillRect(lm[i].x * W - 1, lm[i].y * H - 1, 2, 2);
      }
    }

    /* ---------- 블록에서 쓰는 값 ---------- */
    isGesture(id) { return this.state.handSeen && this.state.gesture === id; }
    handSeen() { return this.state.handSeen; }
    fingers() { return this.state.handSeen ? this.state.fingers : 0; }
    handPos(axis) { return axis === 'y' ? this.state.handY : this.state.handX; }
    gestureName() { return this.state.handSeen ? this.state.gestureName : '없음'; }
    faceSeen() { return this.state.faceSeen; }
    facePos(k) { return k === 'y' ? this.state.faceY : k === 'size' ? this.state.faceSize : this.state.faceX; }
    faceIs(k) { const s = this.state; return s.faceSeen && (k === 'smile' ? s.smile : k === 'mouth' ? s.mouthOpen : s.eyesClosed); }
    faceTilt(dir) { const t = this.state.tilt; return this.state.faceSeen && (dir === 'left' ? t < -12 : t > 12); }
    tilt() { return this.state.faceSeen ? this.state.tilt : 0; }
  }

  global.KBVision = KBVision;
})(window);
