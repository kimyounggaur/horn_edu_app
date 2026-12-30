// 호른 GLB 를 three.js 로 움직이는 예. 어느 운지에서 어느 운지로든 이어서 움직인다.
//   const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('horn_hands_web.glb');
//   const player = createPlayer(THREE, gltf);
//   player.show('C4');           바로 보이기(그 음의 기본 운지)
//   player.go('A4');             이어서 움직이기(0.62초)
//   player.go('A4', 1);          그 음의 둘째 운지. 차례는 player.notes.A4.fingerings 와 같다
//   player.go('T12');            손 모양 이름으로도 된다
//   player.glass(true);          벨을 비치게 해 오른손 보이기
//   player.update(지난시간_초);  화면을 그릴 때마다 부른다
export function createPlayer(THREE, gltf) {
  const KEYS = ['T', '1', '2', '3']; // 엄지 레버, 1번(검지), 2번(중지), 3번(약지)
  const { notes } = gltf.parser.json.extras; // 음마다 계이름과 운지
  const node = name => gltf.scene.getObjectByName(name);
  const hand = [];
  node('hand_L_mesh').traverse(m => { if (m.morphTargetInfluences) hand.push(m); });

  // 누르는 동작 넷에서 그 손가락과 그 레버가 지나는 길만 꺼내 둔다. 넷은 서로 건드리지 않아 마음대로 섞을 수 있다
  const press = Object.fromEntries(KEYS.map(k => {
    const clip = gltf.animations.find(c => c.name === `press_${k}`);
    const parts = clip.tracks.filter(t => /\.(quaternion|position)$/.test(t.name) && t.times.length > 1).map(t => {
      const { nodeName, propertyName } = THREE.PropertyBinding.parseTrackName(t.name);
      return { object: node(nodeName), property: propertyName, curve: t.createInterpolant() };
    });
    return [k, { parts, length: clip.duration }];
  }));
  const timeOf = a => (a <= 0 ? 0 : a >= 1 ? 1 : 0.5 - Math.sin(Math.asin(1 - 2 * a) / 3)); // 누른 정도 → 동작 안의 때
  const tones = Object.fromEntries(KEYS.map(k => [k, Object.fromEntries(['silver', 'F', 'Bb'].map(c => [c, node(`lever_${k}_${c}`)]))]));

  let now = [0, 0, 0, 0]; // 레버마다 누른 정도 0~1
  let move = null;
  let shape = '0';

  function pose() {
    KEYS.forEach((k, i) => {
      const t = timeOf(now[i]) * press[k].length;
      for (const { object, property, curve } of press[k].parts) object[property].fromArray(curve.evaluate(t));
      for (const m of hand) m.morphTargetInfluences[i] = now[i]; // 살이 눌리고 접히는 모양
      const tone = now[i] < 0.5 ? 'silver' : now[0] >= 0.5 ? 'Bb' : 'F'; // 안 누름, F관(파랑), B♭관(주황)
      for (const [c, o] of Object.entries(tones[k])) o?.scale.setScalar(c === tone ? 1 : 0);
    });
  }
  const shapeOf = (id, which) => (notes[id] ? notes[id].fingerings[which].clip.slice('pose_'.length) : id);
  const amounts = s => KEYS.map(k => (s.includes(k) ? 1 : 0));

  return {
    notes,
    show(id, which = 0) { shape = shapeOf(id, which); now = amounts(shape); move = null; pose(); },
    go(id, which = 0, seconds = 0.62) { shape = shapeOf(id, which); move = { from: now, to: amounts(shape), seconds, t: 0 }; },
    update(dt) {
      if (!move) return;
      move.t = Math.min(1, move.t + dt / move.seconds);
      const s = move.t * move.t * (3 - 2 * move.t); // 부드럽게 시작하고 멈춘다
      now = move.from.map((a, i) => a + (move.to[i] - a) * s);
      if (move.t === 1) { now = move.to; move = null; }
      pose();
    },
    glass(on) { node('bell').scale.setScalar(on ? 0 : 1); node('bell_glass').scale.setScalar(on ? 1 : 0); },
    get shape() { return shape; },
    get moving() { return move !== null; },
  };
}
