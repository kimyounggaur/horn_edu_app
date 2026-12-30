import './style.css'
import './responsive.css'
import {
  createIcons, Box, Volume2, VolumeX, Keyboard, CircleHelp, Turtle, RotateCcw,
  Expand, Minimize, Minus, Plus, Focus, Rotate3d, Lightbulb, Music2, AudioLines,
  Square, LayoutGrid, X, Image as ImageIcon
} from 'lucide'
import {notes,groups,fingers,sol,name,sounding,keyChoice,keyNumber,shared,cue,asset} from './music.js'
import {staffSvg} from './staff.js'
import {createSound} from './sound.js'
import {createViewer} from './viewer.js'

const $ = id => document.getElementById(id)
const icons={Box,Volume2,VolumeX,Keyboard,CircleHelp,Turtle,RotateCcw,Expand,Minimize,
  Minus,Plus,Focus,Rotate3d,Lightbulb,Music2,AudioLines,Square,LayoutGrid,X,ImageIcon}
const icon = name => '<i data-icon="'+name+'"></i>'
const updateIcons = () => createIcons({icons,nameAttr:'data-icon',attrs:{'aria-hidden':true}})
const setPressed = (b,value)=>b.setAttribute('aria-pressed',String(value))
const prefs = {
  sound:true,slow:false,labels:true,reduced:matchMedia('(prefers-reduced-motion: reduce)').matches,
}
try {
  const saved=JSON.parse(localStorage.getItem('horn:settings:1'))
  for(const key in prefs) if(typeof saved?.[key]==='boolean')prefs[key]=saved[key]
} catch { /* localStorage may be disabled in a file preview. */ }
function save() {
  try { localStorage.setItem('horn:settings:1',JSON.stringify(prefs)) } catch {}
}
const pad=$('pad'), stage=$('stage'), modal=$('modal'), scene=$('scene')
const viewButtons=Array.from($('views').children)
const visited = ['D4','C5','Cs4']
let view='left', group=0, current=notes.D4, previous=notes.C4
let viewer, sequence=0, playing=false, pending=false, replayTimer, replayTarget, noticeTimer
function toast(text){
  clearTimeout(noticeTimer)
  $('toast').textContent=text
  $('toast').hidden=false
  noticeTimer=setTimeout(()=>$('toast').hidden=true,2500)
}
function updateListen(on){
  playing=on
  const btn=$('listen')
  btn.classList.toggle('playing',on)
  btn.innerHTML=icon(on?'Square':'AudioLines')+'<span>'+(on?'멈추기':'소리 듣기')+'</span>'
  btn.setAttribute('aria-label',on?'소리 멈추기':sol(current)+' '+name(current)+' 소리 듣기')
  createIcons({icons,nameAttr:'data-icon',root:btn,attrs:{'aria-hidden':true}})
}
const sound = createSound(updateListen,()=>toast('재생할 수 없어요. 소리 듣기를 다시 눌러 보세요.'))
function applyPrefs(){
  const toggle=$('audioToggle')
  setPressed(toggle,prefs.sound)
  toggle.innerHTML=icon(prefs.sound?'Volume2':'VolumeX')+'<span>'+(prefs.sound?'소리 켜짐':'소리 꺼짐')+'</span>'
  setPressed($('slow'),prefs.slow)
  $('slow').disabled=prefs.reduced || stage.dataset.mode==='poster'
  $('slow').title=prefs.reduced?'도움말에서 모션 줄이기를 해제해 주세요':'절반 속도로 보기'
  $('labelSwitch').checked=prefs.labels
  $('reduced').checked=prefs.reduced
  viewer?.labels(prefs.labels)
  document.body.classList.toggle('reduced',prefs.reduced)
  updateIcons()
}
function preview(el,angle,shape) {
  const file=angle==='thumb'?'thumb/'+shape:'poses/'+shape
  const img=el.querySelector('img')
  if(img.dataset.file!==file){
    img.src=asset(file+'.webp')
    img.dataset.file=file
  }
}
function showView(){
  stage.dataset.view=view
  const poster=$('poster')
  poster.className='crop '+view
  preview(poster,view,current.basic)
  viewButtons.forEach(button=>{
    preview(button,button.dataset.view,current.basic)
    setPressed(button,button.dataset.view===view)
  })
  $('cue').textContent=cue(current,previous,view)
}
function updateControls(){
  const tube=current.basic.includes('T')?'B♭관':'F관'
  document.body.dataset.tube=tube==='F관'?'F':'Bb'
  $('tube').lastElementChild.textContent=tube
  for(const [i,[k,finger]] of fingers.entries()){
    const down=current.basic.includes(k)
    const el=$('valves').children[i]
    el.classList.toggle('down',down)
    el.setAttribute('aria-label',finger+' '+k+' '+(down?'누름':'누르지 않음'))
    el.querySelector('small').textContent=down?'누름':''
    stage.querySelector('[data-marker="'+k+'"]').classList.toggle('pressed',down)
  }
  showView()
}
function updateNote(){
  const n=current
  $('sol').textContent=sol(n)
  $('pitchId').textContent=name(n)
  $('actual').textContent=sounding(n)
  $('flat').textContent=n.id.includes('s')?n.ko.split('·')[1]+' '+n.en.split('·')[1]+'　':''
  $('staff').innerHTML=staffSvg(n)
  $('shortcut').innerHTML='<kbd>'+groups[group].key+'</kbd><span>+</span><kbd>'+keyNumber(groups[group].notes.indexOf(n.id))+'</kbd>'
  $('listen').setAttribute('aria-label',sol(n)+' '+name(n)+' 소리 듣기')
  const related=$('related')
  related.replaceChildren()
  for(const m of shared(n)){
    const b=document.createElement('button')
    b.type='button'
    b.textContent=sol(m)+' '+name(m)
    b.onclick=()=>{
      const g=groups[group].notes.includes(m.id)?group:groups.findIndex(list=>list.notes.includes(m.id))
      pick(g,m.id)
      focusNote()
    }
    related.append(b)
  }
  if(!related.childElementCount) related.textContent='이 음역에선 한 음뿐이에요.'
  updateControls()
}
function updatePad(){
  const g=groups[group]
  const el=$('notes')
  Array.from($('groups').children).forEach((b,i)=>setPressed(b,group===i))
  $('range').textContent=group===2?'올림음 · 내림음':g.notes[0]+' – '+g.notes.at(-1)
  if(el.dataset.group!==String(group)){
    el.dataset.group=group
    el.replaceChildren()
    g.notes.forEach((id,i)=>{
      const n=notes[id], key=keyNumber(i)
      const b=document.createElement('button')
      b.type='button'
      b.dataset.note=id
      b.innerHTML='<em>'+key+'</em><strong>'+sol(n)+'</strong><span>'+name(n)+'</span>'
      b.setAttribute('aria-label',n.ko+' '+n.en+', '+g.key+' + '+key)
      b.setAttribute('aria-keyshortcuts',(group===0?'Control':g.key)+'+'+key)
      b.onclick=()=>pick(group,id)
      el.append(b)
    })
  }
  for(const b of el.children)setPressed(b,b.dataset.note===current.id)
}
function focusNote(){
  $('notes').querySelector('[aria-pressed=true]').focus({preventScroll:true})
}
function cancel(){
  sequence++
  clearTimeout(replayTimer)
  replayTarget=null
  pending=false
  sound.stop()
  stage.classList.remove('moving')
}
function moveToNote(ticket){
  const arrive=()=>{
    if(ticket!==sequence)return
    stage.classList.remove('moving')
    if(pending && prefs.sound) sound.play(current.id)
    pending=false
  }
  if(!viewer){arrive();return}
  const seconds=prefs.reduced?0:prefs.slow?1.24:.62
  stage.classList.toggle('moving',seconds>0)
  viewer.go(current.id,seconds,arrive)
}
function pick(g,id,listen=true){
  cancel()
  if(current.id!==id)previous=current
  current=notes[id]
  group=g
  visited[g]=id
  pending=listen && prefs.sound
  if(pending){sound.unlock();sound.preload(id)}
  updateNote()
  updatePad()
  moveToNote(sequence)
}
function replay(){
  // 다시 보기를 연달아 눌러도 처음 선택한 목적지를 잃지 않는다.
  const target=replayTarget ?? {note:current, g:group}
  cancel()
  const ticket=sequence
  replayTarget=target
  if(prefs.sound){sound.unlock();sound.preload(target.note.id);sound.preload(previous.id)}
  const first=previous
  const startGroup=groups[group].notes.includes(first.id)?group:groups.findIndex(g=>g.notes.includes(first.id))
  viewer?.show(first.id)
  current=first
  group=startGroup
  updateNote()
  updatePad()
  if(prefs.sound)sound.play(first.id)
  replayTimer=setTimeout(()=>{
    if(ticket!==sequence)return
    sound.stop()
    current=target.note
    group=target.g
    replayTarget=null
    pending=prefs.sound
    updateNote()
    updatePad()
    moveToNote(ticket)
  },prefs.slow?1150:750)
}
function listen(){
  if(playing){sound.stop();pending=false;return}
  pending=false
  sound.unlock()
  sound.play(current.id)
}
function switchView(button){
  view=button.dataset.view
  viewer?.setView(view)
  showView()
}
function fullscreen(expand){
  document.body.classList.toggle('expanded',expand)
  const b=$('expand')
  b.setAttribute('aria-label',expand?'작게 보기':'크게 보기')
  b.title=b.getAttribute('aria-label')
  b.innerHTML=icon(expand?'Minimize':'Expand')
  updateIcons()
}
function openDialog(type){
  const isHelp=type==='help'
  $('keyContent').hidden=isHelp
  $('helpContent').hidden=!isHelp
  $('dialogTitle').textContent=isHelp?'호른 연습하기':'단축키 안내'
  modal.showModal()
}
function keydown(e){
  if(modal.open || e.isComposing || e.target.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return
  if(e.key==='Escape' && document.body.classList.contains('expanded')){fullscreen(false);return}
  const inPad=pad.contains(e.target)
  const choice=keyChoice(e,group,inPad)
  if(choice){
    e.preventDefault()
    pick(choice.g,choice.id)
    if(inPad)focusNote()
    return
  }
  if(e.altKey || (e.shiftKey && e.key!=='+') || e.metaKey || e.ctrlKey || e.repeat)return
  if(e.target===scene && viewer){
    const delta={ArrowLeft:[-.13,0],ArrowRight:[.13,0],ArrowUp:[0,-.13],ArrowDown:[0,.13]}[e.key]
    if(delta){viewer.rotate(...delta);e.preventDefault();return}
    if(['=','+','-'].includes(e.key)){viewer.zoom(e.key==='-' ? 1/.85 : .85);e.preventDefault();return}
  }
  if(inPad && (e.key==='ArrowRight'||e.key==='ArrowLeft')){
    e.preventDefault()
    const list=groups[group].notes
    pick(group,list[(list.indexOf(current.id)+(e.key==='ArrowRight'?1:-1)+list.length)%list.length])
    focusNote()
  }
  if(e.code==='Space' && !e.target.closest('button')){e.preventDefault();listen()}
}
function asPoster(){
  viewer=null
  stage.dataset.mode='poster'
  $('sceneTitle').textContent='운지 보기'
  $('stageInfo').innerHTML=icon('ImageIcon')+'<span>그림 모드</span>'
  scene.tabIndex=-1
  applyPrefs()
}
async function start(){
  try{
    viewer=await createViewer(stage,asPoster)
    viewer.labels(prefs.labels)
    viewer.setView(view)
    viewer.show(current.id)
    requestAnimationFrame(()=>{
      if(!viewer)return
      stage.dataset.mode='ready'
      $('stageInfo').querySelector('span').textContent='드래그로 회전'
    })
  }catch(error){
    console.warn('3D를 표시할 수 없어 그림 모드로 전환합니다.',error)
    asPoster()
  }
}
for(const [key,finger] of fingers){
  const el=document.createElement('div')
  el.innerHTML='<b>'+key+'</b><span>'+finger+'</span><small></small>'
  $('valves').append(el)
}
groups.forEach((list,g)=>{
  const b=document.createElement('button')
  b.textContent=list.label
  b.onclick=()=>{if(group!==g)pick(g,visited[g],false)}
  $('groups').append(b)
})
for(const b of viewButtons)b.onclick=()=>switchView(b)
$('keys').onclick=()=>openDialog('keys')
$('help').onclick=()=>openDialog('help')
$('close').onclick=()=>modal.close()
$('licenses').href=asset('LICENSES.txt')
$('audioToggle').onclick=()=>{
  prefs.sound=!prefs.sound
  if(!prefs.sound){pending=false;sound.stop()} else sound.unlock()
  save();applyPrefs()
}
$('slow').onclick=()=>{prefs.slow=!prefs.slow;save();applyPrefs()}
$('labelSwitch').onchange=e=>{prefs.labels=e.target.checked;save();applyPrefs()}
$('reduced').onchange=e=>{prefs.reduced=e.target.checked;save();applyPrefs()}
$('listen').onclick=listen
$('repeat').onclick=replay
$('zoomIn').onclick=()=>viewer?.zoom(.83)
$('zoomOut').onclick=()=>viewer?.zoom(1/.83)
$('recenter').onclick=()=>viewer?.reset()
$('expand').onclick=()=>fullscreen(!document.body.classList.contains('expanded'))
document.addEventListener('keydown',keydown)
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){
    if(replayTarget){current=replayTarget.note;group=replayTarget.g}
    cancel()
    viewer?.show(current.id)
    updateNote()
    updatePad()
  }
})
updateNote()
updatePad()
applyPrefs()
start()
