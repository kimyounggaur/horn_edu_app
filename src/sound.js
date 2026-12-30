import {asset} from './music.js'

// iOS에서도 첫 터치 이벤트 안에서 오디오를 활성화한다.
// 다음 음이 선택되면 이미 디코딩 중인 이전 음도 취소한다.
export function createSound(onPlay, onError) {
  let context, current, sequence=0
  const buffers = new Map()
  function unlock() {
    if (!context) {
      const AudioType=window.AudioContext || window.webkitAudioContext
      if (!AudioType) return
      try {context=new AudioType()} catch {return}
    }
    if (context.state!=='running') context.resume().catch(()=>{})
  }
  function stop() {
    sequence++
    if (current?.gain) {
      const t=context.currentTime
      const {src,gain}=current
      gain.gain.cancelScheduledValues(t)
      gain.gain.setTargetAtTime(0,t,.007)
      src.stop(t+.038)
    } else if (current) current.pause()
    current=null
    onPlay(false)
  }
  function preload(id) {
    if (!context) return
    let task=buffers.get(id)
    if (!task) {
      task=fetch(asset('notes/'+id+'.wav')).then(r=>{
        if (!r.ok) throw Error(r.status)
        return r.arrayBuffer()
      }).then(buf=>context.decodeAudioData(buf))
      buffers.set(id,task)
      task.catch(()=>buffers.delete(id))
    }
    return task
  }
  async function play(id) {
    stop()
    const ticket=sequence
    const done=()=>{if(ticket===sequence){current=null;onPlay(false)}}
    try {
      if (context && context.state==='running') {
        const buffer=await preload(id)
        if (ticket!==sequence) return
        const src=context.createBufferSource()
        const gain=context.createGain()
        src.buffer=buffer
        gain.gain.value=.86
        src.connect(gain).connect(context.destination)
        src.onended=done
        current={src,gain}
        src.start()
      } else {
        const a=new Audio(asset('notes/'+id+'.wav'))
        a.onended=done
        a.volume=.86
        current=a
        await a.play()
      }
      if (ticket===sequence) onPlay(true)
    } catch {
      if(ticket===sequence){done();onError()}
    }
  }
  return {unlock,play,stop,preload}
}
