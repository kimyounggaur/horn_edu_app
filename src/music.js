import data from './notes.json' with {type: 'json'}

export const notes = Object.fromEntries(data.map(n => [n.id, n]))
export const groups = [
  {label: '낮은 음', key: 'Ctrl', notes: ['C4','D4','E4','F4','G4','A4','B4','C5']},
  {label: '높은 음', key: 'Shift', notes: ['C5','D5','E5','F5','G5','A5','B5','C6']},
  {label: '반음', key: 'Alt', notes: data.filter(n => n.id.includes('s')).map(n => n.id)},
]
export const fingers = [['T','엄지'],['1','검지'],['2','중지'],['3','약지']]
export const sol = n => n.ko.split('·')[0]
export const name = n => n.en.split('·')[0]
export const keyNumber = i => (i+1)%10
export function sounding(n) {
  const pitch = ['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'][n.sounding_midi % 12]
  return pitch + (Math.floor(n.sounding_midi / 12) - 1)
}
export function keyChoice(e, activeGroup, inPad) {
  if (e.isComposing || e.repeat || e.metaKey || e.defaultPrevented ||
      [e.ctrlKey,e.shiftKey,e.altKey].filter(Boolean).length>1) return null
  const g=e.ctrlKey?0:e.shiftKey?1:e.altKey?2:inPad?activeGroup:-1
  const code = /^(?:Digit|Numpad)([0-9])$/.exec(e.code)
  if (g<0 || !code) return null
  const id = groups[g].notes[(Number(code[1])+9)%10]
  return id ? {g,id} : null
}
export const shared = n => data.filter(m=>m.id!==n.id && m.basic===n.basic)
const instructions = {
  0:'손끝을 얹고 레버는 누르지 않아요.',
  1:'검지로 1번 레버를 눌러요.',
  2:'중지로 2번 레버를 눌러요.',
  12:'검지와 중지로 1번과 2번을 함께 눌러요.',
  23:'중지와 약지로 2번과 3번을 함께 눌러요.',
  T:'엄지로 T 레버만 눌러요.',
  T1:'엄지와 검지로 T와 1번을 함께 눌러요.',
  T2:'엄지와 중지로 T와 2번을 함께 눌러요.',
  T12:'엄지·검지·중지로 T와 1·2번을 눌러요.',
  T23:'엄지·중지·약지로 T와 2·3번을 눌러요.',
}
export function cue(note, previous, view) {
  if (view==='right') return '오른손은 손가락을 모아 벨 안에 가볍게 둬요.'
  if (previous && previous.id!==note.id && previous.basic===note.basic) {
    const direction = note.written_midi > previous.written_midi ? '높은' : '낮은'
    return '손은 그대로 두고 더 '+direction+' '+sol(note)+' 음을 내요.'
  }
  if (view==='thumb') return note.basic.includes('T')?'엄지로 T를 눌러 B♭관으로 바꿔요.':'엄지는 레버 위에 가볍게 얹어요. 지금은 F관이에요.'
  return instructions[note.basic]
}
export const asset = path => globalThis.__HORN_FILES__?.[path] ?? './assets/'+path
