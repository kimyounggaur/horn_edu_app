import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import data from '../src/notes.json' with { type: 'json' }
import { asset, cue, fingers, groups, keyChoice, keyNumber, name, notes, shared, sol, sounding } from '../src/music.js'
import { staffSvg } from '../src/staff.js'

const low = 'C4 D4 E4 F4 G4 A4 B4 C5'.split(' ')
const high = 'C5 D5 E5 F5 G5 A5 B5 C6'.split(' ')
const sharps = 'Cs4 Ds4 Fs4 Gs4 As4 Cs5 Ds5 Fs5 Gs5 As5'.split(' ')
const files = path => readFileSync(new URL(asset(path), new URL('../public/', import.meta.url)))

test('C4~C6의 기보음, 계이름, 실음과 더블 호른 기본 운지', () => {
  const written = 'C Cs D Ds E F Fs G Gs A As B'.split(' ')
  const syllables = '도 도♯ 레 레♯ 미 파 파♯ 솔 솔♯ 라 라♯ 시'.split(' ')
  const concert = 'F3 F♯3 G3 A♭3 A3 B♭3 B3 C4 C♯4 D4 E♭4 E4 F4 F♯4 G4 A♭4 A4 B♭4 B4 C5 C♯5 D5 E♭5 E5 F5'.split(' ')
  const basic = '0 12 1 2 0 1 2 0 23 T12 T1 T2 T T23 T12 T1 T2 T T2 T T23 T12 T1 T2 T'.split(' ')
  assert.equal(data.length, 25)
  assert.equal(Object.keys(notes).length, 25)
  data.forEach((n, i) => {
    const id = written[i % 12] + (4 + Math.floor(i / 12))
    assert.equal(n.id, id)
    assert.equal(notes[id], n)
    assert.equal(n.written_midi, i + 60, id)
    assert.equal(n.sounding_midi, i + 53, id)
    assert.equal(n.basic, basic[i], id)
    assert.equal(sounding(n), concert[i], id)
    assert.equal(name(n), id.replace('s', '♯'))
    assert.equal(sol(n), syllables[i % 12])
    if (sharps.includes(id)) {
      assert.match(n.ko, /♯·.♭$/)
      assert.match(n.en, /♯[45]·[A-G]♭[45]$/)
    }
  })
})

test('단축키 26개와 음역 선택 후 숫자키가 같은 음을 선택한다', () => {
  assert.deepEqual(groups.map(g => g.key), ['Ctrl', 'Shift', 'Alt'])
  assert.deepEqual(groups.map(g => g.notes), [low, high, sharps])
  const modifiers = ['ctrlKey', 'shiftKey', 'altKey']
  for (const [g, ids] of [low, high, sharps].entries()) {
    ids.forEach((id, i) => {
      const digit = '1234567890'[i]
      assert.equal(keyNumber(i), Number(digit))
      for (const prefix of ['Digit', 'Numpad']) {
        const code = prefix + digit
        assert.deepEqual(keyChoice({ code, [modifiers[g]]: true }, (g + 1) % 3, false), { g, id })
        assert.deepEqual(keyChoice({ code }, g, true), { g, id })
      }
    })
  }
})

test('한글 조합, 반복 입력, 복합 단축키와 패드 밖 숫자는 무시한다', () => {
  for (const key of ['isComposing', 'repeat', 'metaKey', 'defaultPrevented', 'ctrlKey', 'altKey']) {
    assert.equal(keyChoice({ code: 'Digit1', shiftKey: true, [key]: true }, 0, true), null, key)
  }
  assert.equal(keyChoice({ code: 'Digit1' }, 0, false), null)
  for (const code of ['Digit9', 'Digit0', 'Digit10', 'KeyA', 'Space']) {
    assert.equal(keyChoice({ code, ctrlKey: true }, 2, true), null)
  }
})

test('같은 운지 비교, 손가락 안내와 엄지 전환', () => {
  assert.deepEqual(fingers, [['T','엄지'], ['1','검지'], ['2','중지'], ['3','약지']])
  assert.deepEqual(shared(notes.C4).map(n => n.id), ['E4', 'G4'])
  assert.deepEqual(shared(notes.D4).map(n => n.id), ['F4'])
  assert.match(cue(notes.E4, notes.C4), /높은 미/)
  assert.match(cue(notes.C4, notes.G4), /낮은 도/)
  for (const n of data) {
    assert.deepEqual(shared(n), data.filter(m => n !== m && n.basic === m.basic))
    assert.match(cue(n, null, 'thumb'), n.basic.includes('T') ? /B♭관/ : /F관/)
    assert.match(cue(n, null, 'right'), /벨/)
    const text = cue(n, null, 'left')
    assert.ok(text, n.id)
    for (const [key, finger] of fingers) assert.equal(text.includes(finger), n.basic.includes(key), n.id)
  }
})

test('오선의 음표 높이, 기둥 방향, 덧줄과 올림표', () => {
  const naturals = [...low, ...high.slice(1)]
  for (const n of data) {
    const svg = staffSvg(n)
    const natural = n.id.replace('s', '')
    const y = 330 - 18 * naturals.indexOf(natural)
    assert.ok(svg.includes(`aria-label="높은음자리표 기보음 ${name(n)}"`))
    assert.ok(svg.includes(`<g transform="translate(460 ${y})"`), n.id)
    assert.equal(svg.includes('translate(-482 -330)'), sharps.includes(n.id), n.id)
    assert.equal(svg.includes('M22 -4V-126'), n.written_midi < 71, n.id)
    const lines = [...svg.matchAll(/M416 (\d+)h88/g)].map(match => Number(match[1]))
    const expected = { C4: [330], A5: [114], B5: [114], C6: [114, 78] }
    assert.deepEqual(lines, expected[natural] ?? [], n.id)
  }
})

test('GLB 기본·대체 운지가 악보와 일치하고 손가락과 레버가 함께 움직인다', () => {
  const glb = files('horn.glb')
  assert.equal(glb.toString('ascii', 0, 4), 'glTF')
  assert.equal(glb.readUInt32LE(4), 2)
  assert.equal(glb.readUInt32LE(8), glb.length)
  assert.equal(glb.toString('ascii', 16, 20), 'JSON')
  const model = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)))
  const clips = new Map(model.animations.map(clip => [clip.name, clip]))
  for (const n of data) {
    const m = model.extras.notes[n.id]
    assert.equal(m.midi, n.written_midi)
    assert.equal(m.solfege, n.ko)
    assert.deepEqual(m.fingerings[0], { kind: 'basic', clip: 'pose_' + n.basic })
    const alternates = m.fingerings.filter(f => f.kind === 'alternate')
    assert.deepEqual(alternates.map(f => f.clip), n.alts.map(a => 'pose_' + a))
    for (const { clip } of m.fingerings) assert.ok(clips.has(clip), clip)
  }
  for (const [key] of fingers) {
    const { channels } = clips.get('press_' + key)
    const rotations = channels.filter(c => c.target.path === 'rotation').map(c => model.nodes[c.target.node].name)
    assert.ok(rotations.includes('lever_' + key), key)
    assert.ok(rotations.some(name => name.endsWith('_L')), key)
  }
  assert.ok(clips.has('bell_see_through'))
})

test('기본 운지별 대체 이미지와 라이선스가 포함된다', () => {
  const shapes = new Set(data.map(n => n.basic))
  assert.equal(shapes.size, 10)
  for (const shape of shapes) {
    for (const dir of ['poses', 'thumb']) {
      const image = files(`${dir}/${shape}.webp`)
      assert.equal(image.toString('ascii', 0, 4), 'RIFF')
      assert.equal(image.readUInt32LE(4) + 8, image.length)
      assert.equal(image.toString('ascii', 8, 12), 'WEBP')
    }
  }
  assert.match(files('LICENSES.txt').toString(), /Apache License/)
})

// 음의 안정된 구간에서 파형이 처음 반복되는 시차를 찾아 실음을 검증한다.
function measurePitch(samples, rate) {
  let last = 0
  for (let lag = 60; lag <= 330; lag++) {
    let energy = 0, error = 0
    for (let i = 24000; i < 32000; i++) {
      const a = samples[i], b = samples[i + lag]
      energy += a * a + b * b
      error += (a - b) ** 2
    }
    const similarity = 1 - error / energy
    if (last > .95 && similarity < last) return rate / (lag - 1)
    last = similarity
  }
  return NaN
}

test('25개 WAV 파일이 올바른 PCM이며 기보음보다 완전5도 낮은 소리를 낸다', () => {
  for (const n of data) {
    const wav = files(`notes/${n.id}.wav`)
    assert.equal(wav.toString('ascii', 0, 4), 'RIFF')
    assert.equal(wav.readUInt32LE(4) + 8, wav.length)
    assert.equal(wav.toString('ascii', 8, 16), 'WAVEfmt ')
    assert.equal(wav.readUInt16LE(20), 1)
    assert.equal(wav.readUInt16LE(22), 1)
    assert.equal(wav.readUInt16LE(34), 16)
    assert.equal(wav.toString('ascii', 36, 40), 'data')
    assert.equal(wav.readUInt32LE(40) + 44, wav.length)
    const rate = wav.readUInt32LE(24)
    assert.equal(rate, 48000)
    const pcm = new Int16Array(wav.buffer, wav.byteOffset + 44, (wav.length - 44) / 2)
    const actual = measurePitch(pcm, rate)
    const expected = 440 * 2 ** ((n.sounding_midi - 69) / 12)
    // 고음에서 한 샘플의 시차 오차를 허용하되 반음 차이는 잡아낸다.
    assert.ok(Math.abs(1200 * Math.log2(actual / expected)) < 25, `${n.id}: ${actual} Hz`)
  }
})
