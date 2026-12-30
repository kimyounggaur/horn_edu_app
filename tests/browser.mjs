import { chromium } from 'playwright'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { groups, notes, name, sounding, keyNumber } from '../src/music.js'

const webroot=resolve('dist')
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.webp':'image/webp','.glb':'model/gltf-binary','.woff2':'font/woff2','.wav':'audio/wav'}
const server=createServer(async (req,res)=>{
  const path=resolve(webroot,'.'+(req.url==='/'?'/index.html':req.url))
  if(!path.startsWith(webroot+sep))return res.writeHead(404).end()
  try{
    const data=await readFile(path)
    res.writeHead(200,{'Content-Type':types[extname(path)]||'application/octet-stream'})
    res.end(data)
  }catch{res.writeHead(404).end()}
})
const offline=pathToFileURL(resolve('offline/호른 운지법 배우기.html')).href
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--ignore-gpu-blocklist','--mute-audio']})
const errors=[]
const options={viewport:{width:390,height:844},hasTouch:true,isMobile:true}
const check=async (p,url,mode)=>{
  p.setDefaultTimeout(18000)
  p.on('pageerror',e=>errors.push(e.message))
  p.on('response',r=>{if (r.status()>=400) errors.push(r.url().slice(0,90))})
  await p.goto(url)
  await p.waitForSelector('#stage[data-mode="'+mode+'"]')
  await p.evaluate(()=>document.fonts.ready)
}
const read=async (p,selector)=>p.locator(selector).textContent()
const settled=async p=>p.waitForFunction(()=>!document.querySelector('#stage').classList.contains('moving'))
try{
  await new Promise(r=>server.listen(0,'127.0.0.1',r))
  const http='http://127.0.0.1:'+server.address().port+'/'
  const p=await browser.newPage(options)
  await p.context().setOffline(true)
  await check(p,offline,'ready')
  assert.equal(await read(p,'#pitchId'),'D4')
  assert.equal(await p.locator('#listen.playing').count(),0)
  await p.locator('#listen').tap()
  await p.waitForSelector('#listen.playing')
  await p.locator('#listen').tap()
  await p.locator('#slow').tap()
  const tag=p.locator('[data-marker="1"]')
  const before=await tag.getAttribute('style')
  await p.locator('[data-note=C4]').tap()
  await p.waitForSelector('#stage.moving')
  await settled(p)
  assert.notEqual(await tag.getAttribute('style'),before)
  await p.waitForSelector('#listen.playing')
  await p.locator('#audioToggle').tap()
  assert.equal(await p.locator('#listen.playing').count(),0)
  await p.locator('#related button').first().tap()
  await settled(p)
  assert.equal(await read(p,'#pitchId'),'E4')
  assert.match(await read(p,'#cue'),/그대로/)
  await p.locator('#slow').tap()
  await p.evaluate(()=>{
    for(const note of ['D4','F4','G4','B4','A4'])document.querySelector('[data-note="'+note+'"]').click()
  })
  await settled(p)
  assert.equal(await read(p,'#tube'),'B♭관')
  assert.equal(await p.locator('#valves .down').count(),3)
  await p.locator('#repeat').tap()
  await p.waitForFunction(()=>document.querySelector('#pitchId').textContent==='A4' && !document.querySelector('#stage.moving'))
  for(const v of ['thumb','right','whole','left']){
    await p.locator('button[data-view="'+v+'"]').tap()
    assert.equal(await p.locator('#stage').getAttribute('data-view'),v)
  }
  await p.locator('#expand').tap()
  await p.waitForSelector('body.expanded')
  await p.locator('#zoomIn').tap()
  await p.locator('#recenter').tap()
  await p.keyboard.press('Escape')
  assert.equal(await p.locator('body.expanded').count(),0)
  await p.locator('#help').tap()
  await p.locator('#reduced').check()
  await p.locator('#close').tap()
  await p.keyboard.press('Alt+0')
  await settled(p)
  assert.equal(await read(p,'#pitchId'),'A♯5')
  assert.ok(await p.locator('#slow').isDisabled())
  assert.ok(await p.locator('#compare').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight))
  console.log('PASS  Offline 3D, lever movement, playback, same fingering, rapid inputs, replay, views and reduced motion')
  await p.close()

  const q=await browser.newPage({viewport:{width:1366,height:768}})
  await check(q,http,'ready')
  await q.locator('#audioToggle').click()
  await q.locator('#keys').click()
  await q.keyboard.press('Shift+6')
  assert.equal(await read(q,'#pitchId'),'D4')
  await q.keyboard.press('Escape')
  await q.locator('#groups button').first().click()
  await q.keyboard.press('6')
  await settled(q)
  assert.equal(await read(q,'#pitchId'),'A4')
  await q.keyboard.press('ArrowRight')
  await settled(q)
  assert.equal(await read(q,'#pitchId'),'B4')
  console.log('PASS  Static web build, dialog keyboard isolation and unmodified keys')
  await q.close()

  const r=await browser.newPage(options)
  await r.addInitScript(()=>{
    const get=HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext=function(kind,...args){return kind==='webgl2'?null:get.call(this,kind,...args)}
  })
  await check(r,http,'poster')
  await r.locator('#audioToggle').tap()
  const distinct=new Set()
  for(const {key,notes:list} of groups){
    for(const [i,id] of list.entries()){
      const n=notes[id]
      await r.keyboard.press((key==='Ctrl'?'Control':key)+'+'+keyNumber(i))
      assert.equal(await read(r,'#pitchId'),name(n))
      assert.equal(await read(r,'#actual'),sounding(n))
      assert.equal(await r.locator('[data-note][aria-pressed=true]').getAttribute('data-note'),id)
      assert.equal(await r.locator('#poster img').getAttribute('data-file'),'poses/'+n.basic)
      distinct.add(id)
    }
  }
  assert.equal(distinct.size,25)
  await r.locator('button[data-view=thumb]').tap()
  await r.locator('#poster img').evaluate(im=>im.decode())
  for(const [width,height] of [[320,568],[375,667],[390,844],[430,932],[768,1024],[1024,768],[1440,900]]){
    await r.setViewportSize({width,height})
    const overflow=await r.evaluate(()=>[document.documentElement,...document.querySelectorAll('button,.panel,.pitch,#views,#guidance')].filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.id||el.tagName))
    assert.deepEqual(overflow,[],width+'px overflow')
  }
  assert.deepEqual(errors,[])
  console.log('PASS  Poster fallback, all 26 shortcut combinations, 25 distinct notes and seven viewport sizes')
}finally{
  server.close()
  await browser.close()
}
