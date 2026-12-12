/* 카미봇 웹 코딩 - 화면 동작 */
(function () {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => document.querySelectorAll(s);
  const STORAGE_KEY = 'kamibot-web-project';
  const bot = new Kamibot();
  window.bot = bot; // 개발자 도구에서 테스트용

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
      const fn = new AsyncFunction('kb', '__trap', '__hl', '__stopAll', code);
      await fn(bot, trap, hl, stopAll);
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

  /* ---------------- 연결 ---------------- */
  const btnConnect = $('#btnConnect');
  if (!Kamibot.isSupported()) $('#unsupported').classList.remove('hidden');

  btnConnect.onclick = async (ev) => {
    if (bot.connected) { await bot.disconnect(); return; }
    btnConnect.classList.add('busy');
    $('#connectLabel').textContent = '찾는 중…';
    try {
      // Shift 를 누르고 클릭하면 주변 모든 블루투스 기기 표시
      await bot.connect(ev.shiftKey);
    } catch (e) {
      btnConnect.classList.remove('busy');
      $('#connectLabel').textContent = '카미봇 연결';
      if (e.name !== 'NotFoundError') toast(e.message || '연결 실패', true);
    }
  };

  bot.addEventListener('connect', (e) => {
    btnConnect.classList.remove('busy');
    btnConnect.classList.add('on');
    $('#connectLabel').textContent = e.detail.name + ' 연결됨';
    $('#battery').classList.remove('hidden');
    toast('카미봇이 연결되었어요!');
  });
  bot.addEventListener('disconnect', () => {
    btnConnect.classList.remove('on', 'busy');
    $('#connectLabel').textContent = '카미봇 연결';
    $('#battery').classList.add('hidden');
    toast('연결이 끊어졌어요');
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
    if (e.key === 'Escape') { stop(); return; }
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

  window.addEventListener('beforeunload', () => { if (bot.connected) bot.stopAll(); });
  updateCode();
})();
