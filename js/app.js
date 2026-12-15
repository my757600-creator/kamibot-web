/* 카미봇 웹 코딩 - 화면 동작 */
(function () {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => document.querySelectorAll(s);
  const STORAGE_KEY = 'kamibot-web-project';
  const bot = new Kamibot();
  window.bot = bot; // 개발자 도구에서 테스트용
  const vision = new KBVision();
  window.kbVision = vision;

  /* ---------------- 알림 ---------------- */
  let toastTimer;
  function toast(msg, isError = false) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.toggle('error', isError);
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
  }

  /* ---------------- 오른쪽 클릭 [복제]: 아래 연결된 블록까지 함께 (스크래치 방식) ---------------- */
  function duplicateStack(block) {
    const ws = block.workspace;
    const state = Blockly.serialization.blocks.save(block, { addCoordinates: false, addNextBlocks: true, saveIds: false });
    Blockly.Events.setGroup(true);
    try {
      const copy = Blockly.serialization.blocks.append(state, ws);
      const from = block.getRelativeToSurfaceXY();
      const to = copy.getRelativeToSurfaceXY();
      copy.moveBy(from.x + 40 - to.x, from.y + 40 - to.y);
      copy.select();
    } finally {
      Blockly.Events.setGroup(false);
    }
  }
  const menuReg = Blockly.ContextMenuRegistry.registry;
  if (menuReg.getItem('blockDuplicate')) menuReg.unregister('blockDuplicate');
  menuReg.register({
    id: 'blockDuplicate',
    weight: 1,
    scopeType: Blockly.ContextMenuRegistry.ScopeType.BLOCK,
    displayText: () => '복제',
    preconditionFn: (scope) => {
      const b = scope.block;
      if (b.isInFlyout || !b.isDeletable() || !b.isMovable()) return 'hidden';
      return b.isDuplicatable() ? 'enabled' : 'disabled';
    },
    callback: (scope) => duplicateStack(scope.block),
  });

  /* ---------------- 블록 작업공간 ---------------- */
  const workspace = Blockly.inject('blocklyDiv', {
    toolbox: window.KB_TOOLBOX,
    media: 'lib/blockly/media/',
    renderer: 'zelos',
    grid: { spacing: 24, length: 3, colour: '#dde3ee', snap: true },
    zoom: { controls: true, wheel: true, startScale: 0.85, maxScale: 2, minScale: 0.4, scaleSpeed: 1.15 },
    trashcan: true,
    move: { scrollbars: true, drag: true, wheel: false },
  });

  const DEFAULT_PROJECT = {
    blocks: { languageVersion: 0, blocks: [{
      type: 'kb_start', x: 60, y: 60,
      next: { block: { type: 'kb_led8', fields: { C: '4' },
        next: { block: { type: 'kb_block_move', fields: { DIR: 'forward' },
          inputs: { N: { shadow: { type: 'math_number', fields: { NUM: 1 } } } },
          next: { block: { type: 'kb_beep' } } } } } },
    }] },
  };

  function loadProject(json) {
    workspace.clear();
    try { Blockly.serialization.workspaces.load(json, workspace); }
    catch (e) { console.error(e); toast('파일을 읽지 못했어요', true); }
  }

  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    loadProject(saved ? JSON.parse(saved) : DEFAULT_PROJECT);
  } catch (e) { loadProject(DEFAULT_PROJECT); }

  let saveTimer;
  workspace.addChangeListener((e) => {
    if (e.isUiEvent) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(Blockly.serialization.workspaces.save(workspace))); } catch (err) {}
      updateCode();
    }, 300);
  });

  /* ---------------- 실행 / 정지 ---------------- */
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  let running = false;

  async function run() {
    if (running) return;
    if (!bot.connected) {
      toast('먼저 [카미봇 연결] 버튼을 눌러 주세요', true);
      return;
    }
    const { code, threads } = KB_CODE.javascript(workspace);
    if (!threads) {
      toast('"▶ 시작하기를 클릭했을 때" 블록 아래에 블록을 붙여 주세요', true);
      return;
    }
    running = true;
    $('#btnRun').classList.add('running');
    bot.begin();
    const trap = async () => {
      if (bot.stopped) throw new Kamibot.StopError();
      await new Promise(r => setTimeout(r, 5));
    };
    const hl = async (id) => {
      if (bot.stopped) throw new Kamibot.StopError();
      workspace.highlightBlock(id);
    };
    const stopAll = async () => { await stop(); throw new Kamibot.StopError(); };
    try {
      const fn = new AsyncFunction('kb', 'kbv', '__trap', '__hl', '__stopAll', code);
      await fn(bot, vision, trap, hl, stopAll);
    } catch (e) {
      if (!(e instanceof Kamibot.StopError) && e.message !== 'STOP') {
        console.error(e, '\n' + code);
        toast('실행 오류: ' + e.message, true);
      }
    } finally {
      running = false;
      $('#btnRun').classList.remove('running');
      workspace.highlightBlock(null);
    }
  }

  async function stop() {
    await bot.stopAll();
    workspace.highlightBlock(null);
  }

  $('#btnRun').onclick = run;
  $('#btnStop').onclick = stop;

  /* ---------------- 연결 ----------------
   * 카미봇은 이름이 모두 "KamiBot Pi"로 같아서 이름으로는 구분이 안 됨.
   *  1) 목록에서 고르기 → 로봇이 무지개로 반짝 + 삐 → "이 로봇이 맞나요?"
   *  2) 아니면 놓아주고 다시 목록
   *  3) 노트북은 로봇을 기억하지 않음: 끊거나 페이지를 닫으면 연결 허락까지 지움
   *     (수업 중 갑자기 끊긴 경우에만, 같은 화면 안에서 [다시 연결] 가능)
   */
  const btnConnect = $('#btnConnect');
  if (!Kamibot.isSupported()) $('#unsupported').classList.remove('hidden');
  try { localStorage.removeItem('kamibot-web-mybot-id'); localStorage.removeItem('kamibot-web-mybot'); } catch (e) {}

  function setConnectLabel() {
    if (bot.connected) return;
    $('#connectLabel').textContent = bot.canReconnect() ? '다시 연결' : '카미봇 연결';
  }
  function resetConnectBtn() { btnConnect.classList.remove('busy'); setConnectLabel(); }

  async function doConnect(showAll) {
    btnConnect.classList.add('busy');
    try {
      // 수업 중 갑자기 끊긴 로봇: 같은 화면 안에서는 목록 없이 바로 다시 연결
      if (!showAll && bot.canReconnect()) {
        $('#connectLabel').textContent = '다시 연결 중…';
        await bot.reconnect();
        return;
      }
      $('#connectLabel').textContent = '목록에서 고르기…';
      await bot.connect({ showAll });
      askIsThisMine();
    } catch (e) {
      resetConnectBtn();
      if (e.name !== 'NotFoundError') toast((e.message || '연결 실패') + ' — 다시 눌러 보세요', true);
    }
  }

  // 클릭: 연결 / 연결된 상태면 끊기.  Shift+클릭: 주변 모든 기기 보기
  btnConnect.onclick = async (ev) => {
    if (btnConnect.classList.contains('busy')) return;
    if (bot.connected) {
      if (confirm('카미봇 연결을 끊을까요?')) await bot.disconnect(true);
      setConnectLabel();
      return;
    }
    doConnect(ev.shiftKey);
  };

  // 연결 직후: 반짝이며 "이 로봇이 맞나요?"
  function askIsThisMine() {
    $('#confirmModal').classList.remove('hidden');
    bot.findMe();
  }
  $('#cfRemember').onclick = () => $('#confirmModal').classList.add('hidden');
  $('#cfAgain').onclick = () => bot.findMe();
  $('#cfWrong').onclick = async () => {
    $('#confirmModal').classList.add('hidden');
    await bot.disconnect(true);           // 친구 로봇을 놓아주면 다시 목록에 나타남
    setConnectLabel();
    toast('친구 로봇을 놓아줬어요. 목록에서 다른 카미봇을 골라 보세요');
    setTimeout(() => doConnect(false), 600);
  };
  $('#btnFind').onclick = () => bot.findMe();

  bot.addEventListener('connect', (e) => {
    btnConnect.classList.remove('busy');
    btnConnect.classList.add('on');
    $('#connectLabel').textContent = e.detail.name + ' 연결됨';
    $('#battery').classList.remove('hidden');
    $('#btnFind').classList.remove('hidden');
  });
  bot.addEventListener('disconnect', () => {
    btnConnect.classList.remove('on', 'busy');
    setConnectLabel();
    $('#battery').classList.add('hidden');
    $('#btnFind').classList.add('hidden');
    if (bot.canReconnect()) toast('연결이 끊어졌어요. [다시 연결]을 누르면 바로 붙어요', true);
  });

  // 페이지를 닫거나 새로고침하면 로봇을 놓아주고 연결 허락도 지움
  window.addEventListener('pagehide', () => {
    const dev = bot.device;
    if (!dev) return;
    try { if (dev.gatt.connected) { bot.stopAll(); dev.gatt.disconnect(); } } catch (e) {}
    try { if (dev.forget) dev.forget(); } catch (e) {}
  });

  /* ---------------- 센서 표시 ---------------- */
  const COLOR_CSS = { 1: '#ff0000', 2: '#ff8a00', 3: '#ffe600', 4: '#00c853', 5: '#1e5bff', 6: '#3fd0ff', 7: '#8a2be2', 8: '#ffffff' };
  let sensorFrame = false;
  bot.addEventListener('sensor', () => {
    if (sensorFrame) return;
    sensorFrame = true;
    requestAnimationFrame(() => {
      sensorFrame = false;
      const s = bot.sensors;
      for (const k of ['battery', 'leftObject', 'rightObject', 'leftLine', 'centerLine', 'rightLine']) {
        const bar = $('#s-' + k);
        if (bar) bar.style.width = Math.min(100, (s[k] / 255) * 100) + '%';
        $('#v-' + k).textContent = s[k];
      }
      const c = Kamibot.COLORS.find(x => x.id === s.color);
      $('#v-color').textContent = c ? c.name : '없음';
      $('#colorChip').style.background = COLOR_CSS[s.color] || '#ddd';
      $('#v-rgb').textContent = `${s.red} / ${s.green} / ${s.blue}`;
      $('#battery b').textContent = s.battery;
    });
  });
  $('#chkDebug').onchange = (e) => { bot.debug = e.target.checked; };

  /* ---------------- 리모컨 ---------------- */
  const speedInput = $('#remoteSpeed');
  speedInput.oninput = () => { $('#remoteSpeedVal').textContent = speedInput.value; };

  async function remoteMove(dir) {
    if (!bot.connected) { toast('먼저 카미봇을 연결해 주세요', true); return; }
    if (running) return;
    bot.begin();
    const sp = Number(speedInput.value);
    const map = { forward: [sp, sp], backward: [-sp, -sp], left: [-sp * 0.6, sp * 0.6], right: [sp * 0.6, -sp * 0.6], stop: [0, 0] };
    const [l, r] = map[dir];
    try { await bot.wheels(l, r); } catch (e) {}
  }

  $$('.padbtn').forEach((btn) => {
    const dir = btn.dataset.move;
    const down = (e) => { e.preventDefault(); btn.classList.add('active'); remoteMove(dir); };
    const up = () => { if (!btn.classList.contains('active')) return; btn.classList.remove('active'); if (dir !== 'stop') remoteMove('stop'); };
    btn.addEventListener('pointerdown', down);
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointerleave', up);
    btn.addEventListener('pointercancel', up);
  });

  const KEY_MAP = { ArrowUp: 'forward', ArrowDown: 'backward', ArrowLeft: 'left', ArrowRight: 'right' };
  const isTyping = () => /INPUT|TEXTAREA/.test(document.activeElement.tagName) || document.querySelector('.blocklyWidgetDiv input');
  const pressed = new Set();
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { $$('.modal').forEach(m => m.classList.add('hidden')); stop(); return; }
    if (e.key === 'F5') { e.preventDefault(); run(); return; }
    if (!$('#tab-remote').classList.contains('active') || isTyping()) return;
    const dir = KEY_MAP[e.key];
    if (dir && !pressed.has(e.key)) { e.preventDefault(); pressed.add(e.key); remoteMove(dir); }
  });
  document.addEventListener('keyup', (e) => {
    if (KEY_MAP[e.key] && pressed.has(e.key)) { pressed.delete(e.key); if (!pressed.size) remoteMove('stop'); }
  });

  $$('[data-head]').forEach((b) => {
    b.onclick = async () => {
      if (!bot.connected) { toast('먼저 카미봇을 연결해 주세요', true); return; }
      bot.begin();
      const d = b.dataset.head;
      try { if (d === 'stop') await bot.headStop(); else await bot.headContinue(d); } catch (e) {}
    };
  });

  const sw = $('#swatches');
  [...Kamibot.COLORS, { id: 0, name: '끄기', rgb: [0, 0, 0] }].forEach((c) => {
    const el = document.createElement('button');
    el.className = 'swatch';
    el.style.background = c.id === 0 ? '#2b2f3a' : `rgb(${c.rgb.join(',')})`;
    el.style.color = c.id === 0 || c.id === 5 || c.id === 7 ? '#fff' : '#333';
    el.textContent = c.name;
    el.onclick = async () => {
      if (!bot.connected) { toast('먼저 카미봇을 연결해 주세요', true); return; }
      bot.begin();
      try { await bot.led(...c.rgb); } catch (e) {}
    };
    sw.appendChild(el);
  });

  $('#btnBeep').onclick = async () => { if (!bot.connected) return toast('먼저 카미봇을 연결해 주세요', true); bot.begin(); try { await bot.beep(0.2); } catch (e) {} };
  $('#btnMelody').onclick = async () => {
    if (!bot.connected) return toast('먼저 카미봇을 연결해 주세요', true);
    bot.begin();
    try { for (const n of [60, 62, 64, 65, 67]) await bot.note(n, 0.5); } catch (e) {}
  };

  /* ---------------- AI 카메라 ---------------- */
  vision.video = $('#camVideo');
  vision.canvas = $('#camCanvas');
  const camBox = $('#camBox');

  vision.addEventListener('status', (e) => { $('#camStatus').textContent = e.detail.text; });
  vision.addEventListener('start', (e) => {
    camBox.classList.remove('hidden');
    $$('.seg2').forEach(b => b.classList.toggle('active', b.dataset.cam === e.detail.mode));
  });
  vision.addEventListener('stop', () => {
    camBox.classList.add('hidden');
    $$('.seg2').forEach(b => b.classList.remove('active'));
    $('#camStatus').textContent = '카메라 꺼짐';
    $('#camRemote').value = 'off'; showLegend();
    remoteLast = '';
  });

  async function camStart(mode) {
    try { await vision.start(mode); }
    catch (e) {
      console.error(e);
      const msg = e.name === 'NotAllowedError' ? '카메라 사용을 허용해 주세요 (주소창 왼쪽 자물쇠 → 카메라 허용)'
        : e.name === 'NotFoundError' ? '카메라를 찾지 못했어요' : 'AI 카메라를 켜지 못했어요: ' + (e.message || e);
      toast(msg, true);
      $('#camStatus').textContent = msg;
      throw e;
    }
  }
  $$('[data-cam]').forEach(b => b.onclick = () => {
    if (b.dataset.cam === 'off') vision.stop(); else camStart(b.dataset.cam).catch(() => {});
  });
  $('#camClose').onclick = () => vision.stop();

  // 떠 있는 카메라 창 끌어서 옮기기
  (function dragBox() {
    const bar = camBox.querySelector('.cambar');
    let sx, sy, ox, oy, on = false;
    bar.addEventListener('pointerdown', (e) => {
      if (e.target.tagName === 'BUTTON') return;
      on = true; sx = e.clientX; sy = e.clientY;
      const r = camBox.getBoundingClientRect(); ox = r.left; oy = r.top;
      bar.setPointerCapture(e.pointerId);
    });
    bar.addEventListener('pointermove', (e) => {
      if (!on) return;
      camBox.style.left = Math.max(0, ox + e.clientX - sx) + 'px';
      camBox.style.top = Math.max(0, oy + e.clientY - sy) + 'px';
      camBox.style.bottom = 'auto';
    });
    bar.addEventListener('pointerup', () => { on = false; });
  })();

  const G_ICON = Object.fromEntries(KBVision.GESTURES.map(g => [g.id, g.icon]));
  vision.addEventListener('update', (e) => {
    const s = e.detail;
    $('#gIcon').textContent = s.handSeen ? (G_ICON[s.gesture] || '🖐') : '·';
    $('#gName').textContent = s.handSeen ? s.gestureName : '손이 안 보여요';
    $('#gFingers').textContent = s.handSeen ? s.fingers : '-';
    $('#gPos').textContent = s.handSeen ? `${s.handX}, ${s.handY}` : '-';
    const expr = !s.faceSeen ? '-' : [s.smile && '웃음', s.mouthOpen && '입 벌림', s.eyesClosed && '눈 감음'].filter(Boolean).join(', ') || '보통';
    $('#fIcon').textContent = !s.faceSeen ? '·' : s.smile ? '😀' : s.mouthOpen ? '😮' : s.eyesClosed ? '😌' : '🙂';
    $('#fSeen').textContent = s.faceSeen ? `보여요 (크기 ${s.faceSize})` : '안 보여요';
    $('#fExpr').textContent = expr;
    $('#fTilt').textContent = s.faceSeen ? s.tilt + '°' : '-';
    const parts = [];
    if (vision.mode.hand) parts.push(s.handSeen ? `${G_ICON[s.gesture] || '🖐'} ${s.gestureName} · 손가락 ${s.fingers}` : '손 없음');
    if (vision.mode.face) parts.push(s.faceSeen ? `🙂 ${expr}` : '얼굴 없음');
    $('#camLabel').textContent = parts.join('  |  ');
    $('#camFps').textContent = vision.fps ? vision.fps + 'fps' : '';
    remoteTick(s);
  });

  /* 카메라 리모컨: 코딩 없이 손동작·얼굴로 바로 조종 */
  let remoteLast = '', remoteLastAt = 0;
  function showLegend() {
    const m = $('#camRemote').value;
    $('#legendHand').classList.toggle('hidden', m === 'face');
    $('#legendFace').classList.toggle('hidden', m !== 'face');
  }
  $('#camRemote').onchange = async () => {
    const m = $('#camRemote').value;
    showLegend();
    remoteLast = '';
    if (m === 'off') { if (bot.connected) { bot.begin(); bot.stop().catch(() => {}); } return; }
    if (!bot.connected) toast('카미봇을 연결하면 움직여요');
    if (running) toast('블록 실행 중에는 리모컨이 쉬어요');
    const need = m === 'hand' ? 'hand' : 'face';
    if (!vision.running || !vision.mode[need]) {
      try { await camStart(vision.running ? 'both' : need); } catch (e) { $('#camRemote').value = 'off'; showLegend(); }
    }
  };

  function remoteTick(s) {
    const m = $('#camRemote').value;
    if (m === 'off' || running || !bot.connected) return;
    const sp = Number($('#remoteSpeed').value) || 200;
    let cmd = 'stop';
    if (m === 'hand') {
      if (!s.handSeen) cmd = 'stop';
      else if (s.gesture === 'Open_Palm') cmd = s.handX < 33 ? 'left' : s.handX > 67 ? 'right' : 'forward';
      else if (s.gesture === 'Victory') cmd = 'backward';
      else if (s.gesture === 'Thumb_Up') cmd = 'beep';
      else if (s.gesture === 'Closed_Fist') cmd = 'stop';
      else cmd = remoteLast === 'beep' ? 'stop' : (remoteLast || 'stop');
    } else {
      if (!s.faceSeen || s.eyesClosed) cmd = 'stop';
      else if (s.tilt < -12) cmd = 'left';
      else if (s.tilt > 12) cmd = 'right';
      else if (s.mouthOpen) cmd = 'forward';
      else cmd = 'stop';
      const smileKey = s.faceSeen && s.smile ? 'smile' : 'nosmile';
      if (smileKey !== remoteTick._smile) {
        remoteTick._smile = smileKey;
        bot.begin();
        bot.led(...(smileKey === 'smile' ? [0, 255, 0] : [255, 0, 0])).catch(() => {});
      }
    }
    const now = performance.now();
    if (cmd === remoteLast && now - remoteLastAt < 1500) return;  // 같은 명령은 1.5초마다만 다시 보냄
    if (cmd === 'beep' && remoteLast === 'beep') return;
    remoteLast = cmd; remoteLastAt = now;
    bot.begin();
    const map = { forward: [sp, sp], backward: [-sp, -sp], left: [-sp * 0.5, sp * 0.5], right: [sp * 0.5, -sp * 0.5], stop: [0, 0] };
    if (cmd === 'beep') { bot.wheels(0, 0).then(() => bot.beep(0.2)).catch(() => {}); return; }
    bot.wheels(...map[cmd]).catch(() => {});
  }

  /* 예제 */
  const N_ = (n) => ({ shadow: { type: 'math_number', fields: { NUM: n } } });
  const chain = (arr) => { for (let i = 0; i < arr.length - 1; i++) arr[i].next = { block: arr[i + 1] }; return arr[0]; };
  const ifBlock = (cond, doBlocks, elseIfs = []) => {
    const b = { type: 'controls_if', extraState: elseIfs.length ? { elseIfCount: elseIfs.length } : undefined,
      inputs: { IF0: { block: cond }, DO0: { block: chain(doBlocks) } } };
    elseIfs.forEach(([c, d], i) => { b.inputs['IF' + (i + 1)] = { block: c }; b.inputs['DO' + (i + 1)] = { block: chain(d) }; });
    if (!b.extraState) delete b.extraState;
    return b;
  };
  const gest = (g) => ({ type: 'kb_gesture_is', fields: { G: g } });
  const EXAMPLES = {
    hand: () => chain([
      { type: 'kb_start', x: 40, y: 40 },
      { type: 'kb_cam_start', fields: { MODE: 'hand' } },
      { type: 'kb_set_speed', inputs: { V: N_(150) } },
      { type: 'kb_forever', inputs: { DO: { block: ifBlock(gest('Open_Palm'), [{ type: 'kb_move_continue', fields: { DIR: 'forward' } }], [
        [gest('Victory'), [{ type: 'kb_move_continue', fields: { DIR: 'backward' } }]],
        [gest('Pointing_Up'), [{ type: 'kb_spin_continue', fields: { DIR: 'left' } }]],
        [gest('ILoveYou'), [{ type: 'kb_spin_continue', fields: { DIR: 'right' } }]],
        [gest('Closed_Fist'), [{ type: 'kb_stop' }]],
      ]) } } },
    ]),
    finger: () => chain([
      { type: 'kb_start', x: 40, y: 40 },
      { type: 'kb_cam_start', fields: { MODE: 'hand' } },
      { type: 'kb_forever', inputs: { DO: { block: ifBlock(gest('Thumb_Up'), [
        { type: 'kb_beep' },
        { type: 'kb_wait', inputs: { SEC: N_(2) } },
        { type: 'kb_block_move', fields: { DIR: 'forward' }, inputs: { N: { shadow: { type: 'math_number', fields: { NUM: 1 } }, block: { type: 'kb_fingers' } } } },
      ]) } } },
    ]),
    face: () => chain([
      { type: 'kb_start', x: 40, y: 40 },
      { type: 'kb_cam_start', fields: { MODE: 'face' } },
      { type: 'kb_forever', inputs: { DO: { block: ifBlock({ type: 'kb_face_is', fields: { F: 'smile' } }, [{ type: 'kb_led8', fields: { C: '4' } }], [
        [{ type: 'kb_face_is', fields: { F: 'mouth' } }, [{ type: 'kb_led8', fields: { C: '3' } }, { type: 'kb_beep' }]],
        [{ type: 'kb_face_tilt', fields: { D: 'left' } }, [{ type: 'kb_head_turn', fields: { DIR: 'left' }, inputs: { V: N_(30) } }]],
        [{ type: 'kb_face_tilt', fields: { D: 'right' } }, [{ type: 'kb_head_turn', fields: { DIR: 'right' }, inputs: { V: N_(30) } }]],
        [{ type: 'logic_negate', inputs: { BOOL: { block: { type: 'kb_face_seen' } } } }, [{ type: 'kb_led_off' }]],
      ]) } } },
    ]),
  };
  $$('[data-example]').forEach(b => b.onclick = () => {
    if (!confirm('지금 블록을 지우고 예제를 불러올까요?')) return;
    loadProject({ blocks: { languageVersion: 0, blocks: [EXAMPLES[b.dataset.example]()] } });
    toast('예제를 불러왔어요. ▶ 실행을 눌러 보세요');
  });

  /* ---------------- 코드 보기 ---------------- */
  let codeLang = 'python';
  function updateCode() {
    if (!$('#tab-code').classList.contains('active')) return;
    try {
      $('#codeView').textContent = codeLang === 'python' ? KB_CODE.python(workspace) : KB_CODE.javascriptView(workspace);
    } catch (e) { $('#codeView').textContent = '코드 만들기 오류: ' + e.message; }
  }
  $$('.seg').forEach((b) => b.onclick = () => {
    $$('.seg').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    codeLang = b.dataset.lang;
    updateCode();
  });
  $('#btnCopy').onclick = async () => {
    try { await navigator.clipboard.writeText($('#codeView').textContent); toast('코드를 복사했어요'); } catch (e) {}
  };

  /* ---------------- 패널 / 탭 ---------------- */
  $$('.tab').forEach((t) => t.onclick = () => {
    $$('.tab').forEach(x => x.classList.remove('active'));
    $$('.tabpage').forEach(x => x.classList.remove('active'));
    t.classList.add('active');
    $('#tab-' + t.dataset.tab).classList.add('active');
    updateCode();
  });
  $('#btnPanel').onclick = () => {
    $('#panel').classList.toggle('closed');
    setTimeout(() => Blockly.svgResize(workspace), 50);
  };
  if (window.innerWidth < 680) $('#panel').classList.add('closed');
  window.addEventListener('resize', () => Blockly.svgResize(workspace));

  /* ---------------- 파일 ---------------- */
  $('#btnNew').onclick = () => {
    if (!confirm('지금 만든 블록을 지우고 새로 시작할까요?')) return;
    loadProject(DEFAULT_PROJECT);
  };
  $('#btnSave').onclick = () => {
    const name = (prompt('파일 이름을 입력하세요', '카미봇작품') || '').trim();
    if (!name) return;
    const data = JSON.stringify(Blockly.serialization.workspaces.save(workspace), null, 1);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
    a.download = name.replace(/[\\/:*?"<>|]/g, '') + '.kamiweb.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  $('#btnOpen').onclick = () => $('#fileInput').click();
  $('#fileInput').onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try { loadProject(JSON.parse(await f.text())); toast('불러왔어요: ' + f.name); }
    catch (err) { toast('카미봇 웹 코딩 파일이 아니에요', true); }
    e.target.value = '';
  };

  updateCode();
})();
