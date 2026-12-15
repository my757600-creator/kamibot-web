/*
 * 카미봇 블록 정의 + 코드 생성기
 *  - 자바스크립트: 실제 실행용 (await kb.xxx())
 *  - 파이썬: 학생 보기용 (코드 이해용)
 */
(function () {
  'use strict';
  const JS = javascript.javascriptGenerator;
  const JO = javascript.Order;
  const PY = python.pythonGenerator;
  const PO = python.Order;

  const C = {
    start: '#FFAB19', map: '#4C97FF', line: '#00A86B', move: '#3373CC',
    head: '#9966FF', led: '#FF6680', draw: '#0FBD8C', sound: '#CF63CF', sensor: '#5CB1D6', cam: '#0E9F9A',
  };

  const DIR_LR = [['왼쪽', 'left'], ['오른쪽', 'right']];
  const COLOR8 = Kamibot.COLORS.map(c => [c.name, String(c.id)]);
  const NOTES = [['도', '0'], ['도#', '1'], ['레', '2'], ['레#', '3'], ['미', '4'], ['파', '5'],
    ['파#', '6'], ['솔', '7'], ['솔#', '8'], ['라', '9'], ['라#', '10'], ['시', '11']];

  const num = (name) => ({ type: 'input_value', name, check: 'Number' });

  // 한글 변수·함수 이름을 그대로 쓰기 (기본은 %EC%B6... 처럼 깨짐)
  Blockly.Names.prototype.safeName = function (name) {
    if (!name) return 'unnamed';
    let s = name.replace(/\s+/g, '_').replace(/[^\wㄱ-ㆎ가-힣]/g, '_');
    if (/^[0-9]/.test(s)) s = '_' + s;
    return s;
  };

  Blockly.defineBlocksWithJsonArray([
    /* ---------- 시작 ---------- */
    { type: 'kb_start', message0: '▶ 시작하기를 클릭했을 때', nextStatement: null, colour: C.start,
      tooltip: '실행 버튼을 누르면 이 아래 블록이 실행됩니다.' },
    { type: 'kb_wait', message0: '%1 초 기다리기', args0: [num('SEC')], previousStatement: null, nextStatement: null, colour: C.start },
    { type: 'kb_forever', message0: '무한 반복하기 %1 %2', args0: [{ type: 'input_dummy' }, { type: 'input_statement', name: 'DO' }],
      previousStatement: null, colour: C.start },
    { type: 'kb_wait_until', message0: '%1 까지 기다리기', args0: [{ type: 'input_value', name: 'COND', check: 'Boolean' }],
      previousStatement: null, nextStatement: null, colour: C.start },
    { type: 'kb_stop_all', message0: '모두 멈추기', previousStatement: null, colour: C.start },
    { type: 'kb_init', message0: '카미봇 상태 초기화', previousStatement: null, nextStatement: null, colour: C.start },

    /* ---------- 맵보드(칸) ---------- */
    { type: 'kb_block_move', message0: '맵보드 | %1 %2 칸 이동하기',
      args0: [{ type: 'field_dropdown', name: 'DIR', options: [['앞으로', 'forward'], ['뒤로', 'backward']] }, num('N')],
      previousStatement: null, nextStatement: null, colour: C.map },
    { type: 'kb_block_turn', message0: '맵보드 | %1 으로 %2 번 회전하기',
      args0: [{ type: 'field_dropdown', name: 'DIR', options: DIR_LR }, num('N')],
      previousStatement: null, nextStatement: null, colour: C.map },
    { type: 'kb_block_back', message0: '맵보드 | 뒤로 돌기', previousStatement: null, nextStatement: null, colour: C.map },

    /* ---------- 라인 ---------- */
    { type: 'kb_line_trace', message0: '선 따라가기 %1',
      args0: [{ type: 'field_dropdown', name: 'ON', options: [['켜기', 'true'], ['끄기', 'false']] }],
      previousStatement: null, nextStatement: null, colour: C.line },
    { type: 'kb_line_move', message0: '라인 | 앞으로 %1 칸 이동하기', args0: [num('N')],
      previousStatement: null, nextStatement: null, colour: C.line },
    { type: 'kb_line_turn', message0: '라인 | %1 으로 %2 번 회전하기',
      args0: [{ type: 'field_dropdown', name: 'DIR', options: DIR_LR }, num('N')],
      previousStatement: null, nextStatement: null, colour: C.line },
    { type: 'kb_line_back', message0: '라인 | 뒤로 돌기', previousStatement: null, nextStatement: null, colour: C.line },

    /* ---------- 이동 ---------- */
    { type: 'kb_set_speed', message0: '이동 속도를 %1 (으)로 정하기', args0: [num('V')],
      previousStatement: null, nextStatement: null, colour: C.move, tooltip: '-255 ~ 255 (기본 200)' },
    { type: 'kb_move_unit', message0: '%1 %2 %3 이동하기',
      args0: [{ type: 'field_dropdown', name: 'DIR', options: [['앞으로', 'forward'], ['뒤로', 'backward']] }, num('V'),
        { type: 'field_dropdown', name: 'UNIT', options: [['cm', 'cm'], ['초', 'second']] }],
      previousStatement: null, nextStatement: null, colour: C.move },
    { type: 'kb_turn_unit', message0: '제자리에서 %1 으로 %2 %3 회전하기',
      args0: [{ type: 'field_dropdown', name: 'DIR', options: DIR_LR }, num('V'),
        { type: 'field_dropdown', name: 'UNIT', options: [['도', 'degree'], ['초', 'second']] }],
      previousStatement: null, nextStatement: null, colour: C.move },
    { type: 'kb_move_continue', message0: '계속 %1 이동하기',
      args0: [{ type: 'field_dropdown', name: 'DIR', options: [['앞으로', 'forward'], ['뒤로', 'backward']] }],
      previousStatement: null, nextStatement: null, colour: C.move },
    { type: 'kb_spin_continue', message0: '제자리에서 계속 %1 으로 회전하기',
      args0: [{ type: 'field_dropdown', name: 'DIR', options: DIR_LR }],
      previousStatement: null, nextStatement: null, colour: C.move },
    { type: 'kb_wheels', message0: '바퀴 속도 왼쪽 %1 오른쪽 %2 (으)로 정하기', args0: [num('L'), num('R')],
      inputsInline: true, previousStatement: null, nextStatement: null, colour: C.move, tooltip: '-255 ~ 255, 음수는 뒤로' },
    { type: 'kb_stop', message0: '이동 멈추기', previousStatement: null, nextStatement: null, colour: C.move },
    { type: 'kb_get_speed', message0: '이동 속도', output: 'Number', colour: C.move },

    /* ---------- 머리 ---------- */
    { type: 'kb_head_speed', message0: '머리 회전 속도를 %1 (으)로 정하기', args0: [num('V')],
      previousStatement: null, nextStatement: null, colour: C.head, tooltip: '1 ~ 10 (기본 9)' },
    { type: 'kb_head_to', message0: '머리를 %1 도 위치로 돌리기', args0: [num('V')],
      previousStatement: null, nextStatement: null, colour: C.head },
    { type: 'kb_head_turn', message0: '머리를 %1 으로 %2 도 돌리기',
      args0: [{ type: 'field_dropdown', name: 'DIR', options: DIR_LR }, num('V')],
      previousStatement: null, nextStatement: null, colour: C.head },
    { type: 'kb_head_continue', message0: '머리를 계속 %1 으로 돌리기',
      args0: [{ type: 'field_dropdown', name: 'DIR', options: DIR_LR }],
      previousStatement: null, nextStatement: null, colour: C.head },
    { type: 'kb_head_stop', message0: '머리 멈추기', previousStatement: null, nextStatement: null, colour: C.head },

    /* ---------- LED ---------- */
    { type: 'kb_led8', message0: 'LED를 %1 으로 켜기',
      args0: [{ type: 'field_dropdown', name: 'C', options: COLOR8 }],
      previousStatement: null, nextStatement: null, colour: C.led },
    { type: 'kb_led_rgb', message0: 'LED 빨강 %1 초록 %2 파랑 %3 으로 켜기', args0: [num('R'), num('G'), num('B')],
      inputsInline: true, previousStatement: null, nextStatement: null, colour: C.led, tooltip: '각 0 ~ 255' },
    { type: 'kb_led_off', message0: 'LED 끄기', previousStatement: null, nextStatement: null, colour: C.led },

    /* ---------- 그리기 ---------- */
    { type: 'kb_draw', message0: '%1 그리기',
      args0: [{ type: 'field_dropdown', name: 'S', options: [['삼각형', 'triangle'], ['사각형', 'square'], ['원', 'circle'], ['별', 'star']] }],
      previousStatement: null, nextStatement: null, colour: C.draw },

    /* ---------- 소리 ---------- */
    { type: 'kb_beep', message0: '삐 소리 내기', previousStatement: null, nextStatement: null, colour: C.sound },
    { type: 'kb_beep_sec', message0: '삐 소리 %1 초 내기', args0: [num('SEC')], previousStatement: null, nextStatement: null, colour: C.sound },
    { type: 'kb_note', message0: '%1 옥타브 %2 음을 %3 박자 연주하기',
      args0: [{ type: 'field_dropdown', name: 'OCT', options: [['2', '2'], ['3', '3'], ['4', '4'], ['5', '5']] },
        { type: 'field_dropdown', name: 'NOTE', options: NOTES }, num('BEAT')],
      inputsInline: true, previousStatement: null, nextStatement: null, colour: C.sound },
    { type: 'kb_rest', message0: '%1 박자 쉬기', args0: [num('BEAT')], previousStatement: null, nextStatement: null, colour: C.sound },
    { type: 'kb_bpm', message0: '연주 빠르기를 %1 BPM으로 정하기', args0: [num('V')], previousStatement: null, nextStatement: null, colour: C.sound },
    { type: 'kb_sound_off', message0: '소리 끄기', previousStatement: null, nextStatement: null, colour: C.sound },

    /* ---------- 센서 ---------- */
    { type: 'kb_obstacle', message0: '%1 에 장애물이 있는가?',
      args0: [{ type: 'field_dropdown', name: 'W', options: [['앞', 'front'], ['왼쪽', 'left'], ['오른쪽', 'right']] }],
      output: 'Boolean', colour: C.sensor },
    { type: 'kb_color_is', message0: '색 센서가 %1 인가?',
      args0: [{ type: 'field_dropdown', name: 'C', options: COLOR8 }], output: 'Boolean', colour: C.sensor },
    { type: 'kb_proximity', message0: '%1 근접 센서 값',
      args0: [{ type: 'field_dropdown', name: 'W', options: DIR_LR }], output: 'Number', colour: C.sensor },
    { type: 'kb_floor', message0: '%1 바닥 센서 값',
      args0: [{ type: 'field_dropdown', name: 'W', options: [['왼쪽', 'left'], ['가운데', 'center'], ['오른쪽', 'right']] }],
      output: 'Number', colour: C.sensor },
    { type: 'kb_color_value', message0: '색 센서 %1 값',
      args0: [{ type: 'field_dropdown', name: 'CH', options: [['빨강(R)', 'r'], ['초록(G)', 'g'], ['파랑(B)', 'b']] }],
      output: 'Number', colour: C.sensor },
    { type: 'kb_battery', message0: '배터리 값', output: 'Number', colour: C.sensor },

    /* ---------- AI 카메라 (손·얼굴 인식) ---------- */
    { type: 'kb_cam_start', message0: '📷 카메라 켜고 %1 인식 시작하기',
      args0: [{ type: 'field_dropdown', name: 'MODE', options: [['손+얼굴', 'both'], ['손', 'hand'], ['얼굴', 'face']] }],
      previousStatement: null, nextStatement: null, colour: C.cam, tooltip: '처음엔 AI 준비에 10~20초 걸려요' },
    { type: 'kb_cam_stop', message0: '📷 카메라 끄기', previousStatement: null, nextStatement: null, colour: C.cam },
    { type: 'kb_gesture_is', message0: '손동작이 %1 인가?',
      args0: [{ type: 'field_dropdown', name: 'G', options: KBVision.GESTURES.map(g => [g.icon + ' ' + g.name, g.id]) }],
      output: 'Boolean', colour: C.cam },
    { type: 'kb_hand_seen', message0: '✋ 손이 보이는가?', output: 'Boolean', colour: C.cam },
    { type: 'kb_fingers', message0: '펼친 손가락 수', output: 'Number', colour: C.cam, tooltip: '0 ~ 5' },
    { type: 'kb_hand_pos', message0: '손의 %1 위치',
      args0: [{ type: 'field_dropdown', name: 'A', options: [['좌우(x)', 'x'], ['위아래(y)', 'y']] }],
      output: 'Number', colour: C.cam, tooltip: '화면 왼쪽·위 0 ~ 오른쪽·아래 100' },
    { type: 'kb_gesture_name', message0: '손동작 이름', output: 'String', colour: C.cam },
    { type: 'kb_face_seen', message0: '🙂 얼굴이 보이는가?', output: 'Boolean', colour: C.cam },
    { type: 'kb_face_is', message0: '얼굴 표정이 %1 인가?',
      args0: [{ type: 'field_dropdown', name: 'F', options: [['😀 웃음', 'smile'], ['😮 입 벌림', 'mouth'], ['😌 눈 감음', 'eyes']] }],
      output: 'Boolean', colour: C.cam },
    { type: 'kb_face_tilt', message0: '고개를 %1 으로 기울였는가?',
      args0: [{ type: 'field_dropdown', name: 'D', options: DIR_LR }], output: 'Boolean', colour: C.cam },
    { type: 'kb_face_pos', message0: '얼굴 %1 값',
      args0: [{ type: 'field_dropdown', name: 'K', options: [['좌우(x)', 'x'], ['위아래(y)', 'y'], ['크기(가까움)', 'size'], ['기울기(도)', 'tilt']] }],
      output: 'Number', colour: C.cam },
  ]);

  // 시작 블록 모양을 모자(hat) 모양으로
  Blockly.Blocks['kb_start'].init = (function (orig) {
    return function () { orig.call(this); this.hat = 'cap'; };
  })(Blockly.Blocks['kb_start'].init);

  /* ===================== 자바스크립트 (실행용) ===================== */
  const v = (b, n, d = '0') => JS.valueToCode(b, n, JO.NONE) || d;
  const q = (s) => JSON.stringify(s);
  const J = JS.forBlock;

  J['kb_start'] = () => '';
  J['kb_wait'] = (b) => `await kb.wait(${v(b, 'SEC')});\n`;
  J['kb_forever'] = (b) => {
    let body = JS.statementToCode(b, 'DO');
    body = JS.addLoopTrap(body, b);
    return `while (true) {\n${body}}\n`;
  };
  J['kb_wait_until'] = (b) => `while (!(${v(b, 'COND', 'false')})) { await __trap(); }\n`;
  J['kb_stop_all'] = () => `await __stopAll();\n`;
  J['kb_init'] = () => `await kb.initState();\n`;

  J['kb_block_move'] = (b) => `await kb.blockMove(${q(b.getFieldValue('DIR'))}, ${v(b, 'N', '1')});\n`;
  J['kb_block_turn'] = (b) => `await kb.blockMove(${q(b.getFieldValue('DIR'))}, ${v(b, 'N', '1')});\n`;
  J['kb_block_back'] = () => `await kb.blockMove("back", 1);\n`;

  J['kb_line_trace'] = (b) => `await kb.lineTrace(${b.getFieldValue('ON')});\n`;
  J['kb_line_move'] = (b) => `await kb.lineMove("forward", ${v(b, 'N', '1')});\n`;
  J['kb_line_turn'] = (b) => `await kb.lineMove(${q(b.getFieldValue('DIR'))}, ${v(b, 'N', '1')});\n`;
  J['kb_line_back'] = () => `await kb.lineMove("back", 1);\n`;

  J['kb_set_speed'] = (b) => `kb.setSpeed(${v(b, 'V', '200')});\n`;
  J['kb_move_unit'] = (b) => `await kb.moveUnit(${q(b.getFieldValue('DIR'))}, ${v(b, 'V')}, ${q(b.getFieldValue('UNIT'))});\n`;
  J['kb_turn_unit'] = (b) => `await kb.turnUnit(${q(b.getFieldValue('DIR'))}, ${v(b, 'V')}, ${q(b.getFieldValue('UNIT'))});\n`;
  J['kb_move_continue'] = (b) => `await kb.moveContinue(${q(b.getFieldValue('DIR'))});\n`;
  J['kb_spin_continue'] = (b) => `await kb.spinContinue(${q(b.getFieldValue('DIR'))});\n`;
  J['kb_wheels'] = (b) => `await kb.wheels(${v(b, 'L')}, ${v(b, 'R')});\n`;
  J['kb_stop'] = () => `await kb.stop();\n`;
  J['kb_get_speed'] = () => ['kb.getSpeed()', JO.FUNCTION_CALL];

  J['kb_head_speed'] = (b) => `kb.setHeadSpeed(${v(b, 'V', '9')});\n`;
  J['kb_head_to'] = (b) => `await kb.headTo(${v(b, 'V')});\n`;
  J['kb_head_turn'] = (b) => `await kb.headTurn(${q(b.getFieldValue('DIR'))}, ${v(b, 'V')});\n`;
  J['kb_head_continue'] = (b) => `await kb.headContinue(${q(b.getFieldValue('DIR'))});\n`;
  J['kb_head_stop'] = () => `await kb.headStop();\n`;

  J['kb_led8'] = (b) => {
    const c = Kamibot.COLORS.find(x => String(x.id) === b.getFieldValue('C'));
    return `await kb.led(${c.rgb.join(', ')});\n`;
  };
  J['kb_led_rgb'] = (b) => `await kb.led(${v(b, 'R')}, ${v(b, 'G')}, ${v(b, 'B')});\n`;
  J['kb_led_off'] = () => `await kb.led(0, 0, 0);\n`;

  J['kb_draw'] = (b) => `await kb.draw(${q(b.getFieldValue('S'))});\n`;

  J['kb_beep'] = () => `await kb.beep(0.1);\n`;
  J['kb_beep_sec'] = (b) => `await kb.beep(${v(b, 'SEC', '1')});\n`;
  J['kb_note'] = (b) => {
    const note = 12 * (Number(b.getFieldValue('OCT')) + 1) + Number(b.getFieldValue('NOTE'));
    return `await kb.note(${Math.min(83, note)}, ${v(b, 'BEAT', '1')});\n`;
  };
  J['kb_rest'] = (b) => `await kb.rest(${v(b, 'BEAT', '1')});\n`;
  J['kb_bpm'] = (b) => `kb.setBpm(${v(b, 'V', '60')});\n`;
  J['kb_sound_off'] = () => `await kb.soundOff();\n`;

  J['kb_obstacle'] = (b) => [`kb.isObstacle(${q(b.getFieldValue('W'))})`, JO.FUNCTION_CALL];
  J['kb_color_is'] = (b) => [`kb.colorIs(${b.getFieldValue('C')})`, JO.FUNCTION_CALL];
  J['kb_proximity'] = (b) => [`kb.proximity(${q(b.getFieldValue('W'))})`, JO.FUNCTION_CALL];
  J['kb_floor'] = (b) => [`kb.floor(${q(b.getFieldValue('W'))})`, JO.FUNCTION_CALL];
  J['kb_color_value'] = (b) => [`kb.colorValue(${q(b.getFieldValue('CH'))})`, JO.FUNCTION_CALL];
  J['kb_battery'] = () => ['kb.battery()', JO.FUNCTION_CALL];

  J['kb_cam_start'] = (b) => `await kbv.start(${q(b.getFieldValue('MODE'))});\n`;
  J['kb_cam_stop'] = () => `kbv.stop();\n`;
  J['kb_gesture_is'] = (b) => [`kbv.isGesture(${q(b.getFieldValue('G'))})`, JO.FUNCTION_CALL];
  J['kb_hand_seen'] = () => ['kbv.handSeen()', JO.FUNCTION_CALL];
  J['kb_fingers'] = () => ['kbv.fingers()', JO.FUNCTION_CALL];
  J['kb_hand_pos'] = (b) => [`kbv.handPos(${q(b.getFieldValue('A'))})`, JO.FUNCTION_CALL];
  J['kb_gesture_name'] = () => ['kbv.gestureName()', JO.FUNCTION_CALL];
  J['kb_face_seen'] = () => ['kbv.faceSeen()', JO.FUNCTION_CALL];
  J['kb_face_is'] = (b) => [`kbv.faceIs(${q(b.getFieldValue('F'))})`, JO.FUNCTION_CALL];
  J['kb_face_tilt'] = (b) => [`kbv.faceTilt(${q(b.getFieldValue('D'))})`, JO.FUNCTION_CALL];
  J['kb_face_pos'] = (b) => {
    const k = b.getFieldValue('K');
    return [k === 'tilt' ? 'kbv.tilt()' : `kbv.facePos(${q(k)})`, JO.FUNCTION_CALL];
  };

  // 함수(프로시저)를 async 로: 호출 앞에 await
  const origCallNo = J['procedures_callnoreturn'];
  J['procedures_callnoreturn'] = function (b, g) { return 'await ' + origCallNo.call(this, b, g); };
  const origCallRet = J['procedures_callreturn'];
  J['procedures_callreturn'] = function (b, g) {
    const r = origCallRet.call(this, b, g);
    return ['(await ' + r[0] + ')', JO.ATOMIC];
  };

  /* ===================== 파이썬 (보기용) ===================== */
  const pv = (b, n, d = '0') => PY.valueToCode(b, n, PO.NONE) || d;
  const P = PY.forBlock;
  const pq = (s) => `'${s}'`;

  P['kb_start'] = () => '# ▶ 시작하기를 클릭했을 때\n';
  P['kb_wait'] = (b) => `bot.wait(${pv(b, 'SEC')})\n`;
  P['kb_forever'] = (b) => `while True:\n${PY.statementToCode(b, 'DO') || PY.INDENT + 'pass\n'}`;
  P['kb_wait_until'] = (b) => `while not (${pv(b, 'COND', 'False')}):\n${PY.INDENT}pass\n`;
  P['kb_stop_all'] = () => `bot.stop_all()\n`;
  P['kb_init'] = () => `bot.init_state()\n`;

  P['kb_block_move'] = (b) => `bot.block_move(${pq(b.getFieldValue('DIR'))}, ${pv(b, 'N', '1')})\n`;
  P['kb_block_turn'] = (b) => `bot.block_turn(${pq(b.getFieldValue('DIR'))}, ${pv(b, 'N', '1')})\n`;
  P['kb_block_back'] = () => `bot.block_back()\n`;
  P['kb_line_trace'] = (b) => `bot.line_trace(${b.getFieldValue('ON') === 'true' ? 'True' : 'False'})\n`;
  P['kb_line_move'] = (b) => `bot.line_move(${pv(b, 'N', '1')})\n`;
  P['kb_line_turn'] = (b) => `bot.line_turn(${pq(b.getFieldValue('DIR'))}, ${pv(b, 'N', '1')})\n`;
  P['kb_line_back'] = () => `bot.line_back()\n`;

  P['kb_set_speed'] = (b) => `bot.speed = ${pv(b, 'V', '200')}\n`;
  P['kb_move_unit'] = (b) => `bot.move(${pq(b.getFieldValue('DIR'))}, ${pv(b, 'V')}, ${pq(b.getFieldValue('UNIT'))})\n`;
  P['kb_turn_unit'] = (b) => `bot.turn(${pq(b.getFieldValue('DIR'))}, ${pv(b, 'V')}, ${pq(b.getFieldValue('UNIT'))})\n`;
  P['kb_move_continue'] = (b) => `bot.move_forever(${pq(b.getFieldValue('DIR'))})\n`;
  P['kb_spin_continue'] = (b) => `bot.spin_forever(${pq(b.getFieldValue('DIR'))})\n`;
  P['kb_wheels'] = (b) => `bot.wheels(${pv(b, 'L')}, ${pv(b, 'R')})\n`;
  P['kb_stop'] = () => `bot.stop()\n`;
  P['kb_get_speed'] = () => ['bot.speed', PO.MEMBER];

  P['kb_head_speed'] = (b) => `bot.head_speed = ${pv(b, 'V', '9')}\n`;
  P['kb_head_to'] = (b) => `bot.head_to(${pv(b, 'V')})\n`;
  P['kb_head_turn'] = (b) => `bot.head_turn(${pq(b.getFieldValue('DIR'))}, ${pv(b, 'V')})\n`;
  P['kb_head_continue'] = (b) => `bot.head_forever(${pq(b.getFieldValue('DIR'))})\n`;
  P['kb_head_stop'] = () => `bot.head_stop()\n`;

  P['kb_led8'] = (b) => {
    const c = Kamibot.COLORS.find(x => String(x.id) === b.getFieldValue('C'));
    return `bot.led(${c.rgb.join(', ')})  # ${c.name}\n`;
  };
  P['kb_led_rgb'] = (b) => `bot.led(${pv(b, 'R')}, ${pv(b, 'G')}, ${pv(b, 'B')})\n`;
  P['kb_led_off'] = () => `bot.led(0, 0, 0)\n`;
  P['kb_draw'] = (b) => `bot.draw(${pq(b.getFieldValue('S'))})\n`;

  P['kb_beep'] = () => `bot.beep()\n`;
  P['kb_beep_sec'] = (b) => `bot.beep(${pv(b, 'SEC', '1')})\n`;
  P['kb_note'] = (b) => {
    const name = NOTES.find(n => n[1] === b.getFieldValue('NOTE'))[0];
    return `bot.note('${name}${b.getFieldValue('OCT')}', ${pv(b, 'BEAT', '1')})\n`;
  };
  P['kb_rest'] = (b) => `bot.rest(${pv(b, 'BEAT', '1')})\n`;
  P['kb_bpm'] = (b) => `bot.bpm = ${pv(b, 'V', '60')}\n`;
  P['kb_sound_off'] = () => `bot.sound_off()\n`;

  P['kb_obstacle'] = (b) => [`bot.is_obstacle(${pq(b.getFieldValue('W'))})`, PO.FUNCTION_CALL];
  P['kb_color_is'] = (b) => {
    const c = Kamibot.COLORS.find(x => String(x.id) === b.getFieldValue('C'));
    return [`bot.color == '${c.name}'`, PO.RELATIONAL];
  };
  P['kb_proximity'] = (b) => [`bot.proximity(${pq(b.getFieldValue('W'))})`, PO.FUNCTION_CALL];
  P['kb_floor'] = (b) => [`bot.floor(${pq(b.getFieldValue('W'))})`, PO.FUNCTION_CALL];
  P['kb_color_value'] = (b) => [`bot.color_${b.getFieldValue('CH')}`, PO.MEMBER];
  P['kb_battery'] = () => ['bot.battery', PO.MEMBER];

  P['kb_cam_start'] = (b) => `cam.start('${b.getFieldValue('MODE')}')\n`;
  P['kb_cam_stop'] = () => `cam.stop()\n`;
  P['kb_gesture_is'] = (b) => {
    const g = KBVision.GESTURES.find(x => x.id === b.getFieldValue('G'));
    return [`cam.gesture == '${g.name}'`, PO.RELATIONAL];
  };
  P['kb_hand_seen'] = () => ['cam.hand_seen', PO.MEMBER];
  P['kb_fingers'] = () => ['cam.fingers', PO.MEMBER];
  P['kb_hand_pos'] = (b) => [`cam.hand_${b.getFieldValue('A')}`, PO.MEMBER];
  P['kb_gesture_name'] = () => ['cam.gesture', PO.MEMBER];
  P['kb_face_seen'] = () => ['cam.face_seen', PO.MEMBER];
  P['kb_face_is'] = (b) => [`cam.${{ smile: 'is_smiling', mouth: 'is_mouth_open', eyes: 'is_eyes_closed' }[b.getFieldValue('F')]}`, PO.MEMBER];
  P['kb_face_tilt'] = (b) => [`cam.tilt_${b.getFieldValue('D')}`, PO.MEMBER];
  P['kb_face_pos'] = (b) => [`cam.face_${b.getFieldValue('K')}`, PO.MEMBER];

  /* ===================== 도구 상자 ===================== */
  const N = (n) => ({ shadow: { type: 'math_number', fields: { NUM: n } } });
  const blk = (type, inputs) => (inputs ? { kind: 'block', type, inputs } : { kind: 'block', type });

  window.KB_TOOLBOX = {
    kind: 'categoryToolbox',
    contents: [
      { kind: 'category', name: '시작', colour: C.start, contents: [
        blk('kb_start'), blk('kb_wait', { SEC: N(1) }), blk('kb_forever'),
        { kind: 'block', type: 'controls_repeat_ext', inputs: { TIMES: N(4) } },
        blk('controls_if'), { kind: 'block', type: 'controls_if', extraState: { hasElse: true } },
        blk('kb_wait_until'), blk('controls_whileUntil'), blk('kb_init'), blk('kb_stop_all'),
      ] },
      { kind: 'category', name: '맵보드', colour: C.map, contents: [
        { kind: 'label', text: '맵보드 한 칸씩 움직여요' },
        blk('kb_block_move', { N: N(1) }), blk('kb_block_turn', { N: N(1) }), blk('kb_block_back'),
      ] },
      { kind: 'category', name: '라인', colour: C.line, contents: [
        { kind: 'label', text: '검은 선을 따라 움직여요' },
        blk('kb_line_trace'), blk('kb_line_move', { N: N(1) }), blk('kb_line_turn', { N: N(1) }), blk('kb_line_back'),
      ] },
      { kind: 'category', name: '이동', colour: C.move, contents: [
        blk('kb_set_speed', { V: N(200) }), blk('kb_move_unit', { V: N(10) }), blk('kb_turn_unit', { V: N(90) }),
        blk('kb_move_continue'), blk('kb_spin_continue'), blk('kb_wheels', { L: N(150), R: N(150) }),
        blk('kb_stop'), blk('kb_get_speed'),
      ] },
      { kind: 'category', name: '머리', colour: C.head, contents: [
        blk('kb_head_speed', { V: N(9) }), blk('kb_head_to', { V: N(0) }), blk('kb_head_turn', { V: N(90) }),
        blk('kb_head_continue'), blk('kb_head_stop'),
      ] },
      { kind: 'category', name: 'LED', colour: C.led, contents: [
        blk('kb_led8'), blk('kb_led_rgb', { R: N(255), G: N(0), B: N(0) }), blk('kb_led_off'),
      ] },
      { kind: 'category', name: '그리기', colour: C.draw, contents: [
        { kind: 'label', text: '펜을 꽂고 도형을 그려요' }, blk('kb_draw'),
      ] },
      { kind: 'category', name: '소리', colour: C.sound, contents: [
        blk('kb_beep'), blk('kb_beep_sec', { SEC: N(1) }), blk('kb_note', { BEAT: N(1) }),
        blk('kb_rest', { BEAT: N(1) }), blk('kb_bpm', { V: N(60) }), blk('kb_sound_off'),
      ] },
      { kind: 'category', name: '센서', colour: C.sensor, contents: [
        blk('kb_obstacle'), blk('kb_color_is'), blk('kb_proximity'), blk('kb_floor'),
        blk('kb_color_value'), blk('kb_battery'),
      ] },
      { kind: 'category', name: 'AI 카메라', colour: C.cam, contents: [
        { kind: 'label', text: '노트북 카메라로 손동작·얼굴을 알아봐요' },
        blk('kb_cam_start'), blk('kb_cam_stop'),
        { kind: 'label', text: '손 인식' },
        blk('kb_gesture_is'), blk('kb_hand_seen'), blk('kb_fingers'), blk('kb_hand_pos'), blk('kb_gesture_name'),
        { kind: 'label', text: '얼굴 인식' },
        blk('kb_face_seen'), blk('kb_face_is'), blk('kb_face_tilt'), blk('kb_face_pos'),
      ] },
      { kind: 'sep' },
      { kind: 'category', name: '판단', categorystyle: 'logic_category', contents: [
        blk('logic_compare'), blk('logic_operation'), blk('logic_negate'), blk('logic_boolean'),
      ] },
      { kind: 'category', name: '연산', categorystyle: 'math_category', contents: [
        blk('math_number'), blk('math_arithmetic', { A: N(1), B: N(1) }),
        { kind: 'block', type: 'math_random_int', inputs: { FROM: N(1), TO: N(10) } },
        blk('math_round'), blk('math_modulo', { DIVIDEND: N(10), DIVISOR: N(3) }), blk('text'), blk('text_join'),
      ] },
      { kind: 'category', name: '변수', categorystyle: 'variable_category', custom: 'VARIABLE' },
      { kind: 'category', name: '함수', categorystyle: 'procedure_category', custom: 'PROCEDURE' },
    ],
  };

  /* ===================== 코드 만들기 ===================== */
  window.KB_CODE = {
    // 실행용 자바스크립트: 시작 블록마다 하나의 흐름(스레드)
    javascript(ws) {
      JS.STATEMENT_PREFIX = 'await __hl(%1);\n';
      JS.INFINITE_LOOP_TRAP = 'await __trap();\n';
      JS.init(ws);
      const threads = [];
      for (const b of ws.getTopBlocks(true)) {
        if (!b.isEnabled()) continue;
        if (b.type === 'kb_start') threads.push(JS.blockToCode(b));
        else if (b.type.startsWith('procedures_def')) JS.blockToCode(b);
      }
      const body = threads.length
        ? 'await Promise.all([\n' + threads.map(t => '(async () => {\n' + t + '})()').join(',\n') + '\n]);\n'
        : '';
      const names = KB_CODE._procNames(ws); // 사용자 함수 이름 (async 로 바꿈)
      let code = JS.finish(body);
      code = code.replace(/^function ([^\s(]+)\(/gm, (m, name) =>
        (names.has(name) ? 'async function ' : 'function ') + name + '(');
      JS.STATEMENT_PREFIX = null;
      JS.INFINITE_LOOP_TRAP = null;
      return { code, threads: threads.length };
    },

    _procNames(ws) {
      const set = new Set();
      const [a, b] = Blockly.Procedures.allProcedures(ws);
      for (const p of [...a, ...b]) set.add(JS.getProcedureName ? JS.getProcedureName(p[0]) : p[0]);
      return set;
    },

    // 보기용 파이썬
    python(ws) {
      let code = PY.workspaceToCode(ws);
      const head = 'from kamibot import Kamibot\nbot = Kamibot()\n' + (code.includes('cam.') ? 'from kamibot import AICamera\ncam = AICamera()\n' : '');
      return head + '\n' + code;
    },

    // 보기용 자바스크립트 (하이라이트 코드 없이)
    javascriptView(ws) {
      const { code } = this.javascript(ws);
      return code.replace(/^\s*await __hl\('.*?'\);\n/gm, '').replace(/^\s*await __trap\(\);\n/gm, '');
    },
  };
})();
