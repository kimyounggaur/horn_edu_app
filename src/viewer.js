import * as THREE from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {createPlayer} from './player.js'
import {asset} from './music.js'

// 모델은 이미 연주자 기준으로 기울어져 있다. 좌표는 미터 단위.
const views = {
  left:  [[.0891548,.2906716,.3404539],[.0724321,.1234447,.006],1.33],
  thumb: [[-.0770587,.2889532,-.3765902],[.0505479,.1248876,-.012],1],
  right: [[-.0295995,-.1932943,.5009825],[-.0543986,-.2428925,.005],1.57],
  whole: [[-.9602905,.1335525,1.5338249],[-.0399956,-.0965213,0],.94],
}
const tips = {T:[.017,.050,-.007],1:[.019,.020,.009],2:[.019,-.004,.009],3:[.019,-.028,.009]}
const V=THREE.Vector3
export async function createViewer(element, fallback) {
  const canvas=element.querySelector('canvas')
  const context=canvas.getContext('webgl2',{antialias:true,alpha:true,powerPreference:'low-power'})
  if(!context) throw Error('WebGL 2')
  const renderer=new THREE.WebGLRenderer({canvas, context, alpha:true, antialias:true})
  renderer.setClearColor(0,0)
  renderer.toneMapping=THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure=.88
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const gltf=await loader.loadAsync(asset('horn.glb'))
  const scene=new THREE.Scene()
  scene.add(gltf.scene)
  const pm=new THREE.PMREMGenerator(renderer)
  const room=new RoomEnvironment()
  const reflection=pm.fromScene(room,.04)
  scene.environment=reflection.texture
  scene.environmentIntensity=.86
  room.dispose()
  pm.dispose()
  const keyLight=new THREE.DirectionalLight(0xffffff,1.45)
  scene.add(keyLight)
  const player=createPlayer(THREE,gltf)
  const camera=new THREE.PerspectiveCamera(20,1,.01,14)
  const controls=new OrbitControls(camera,canvas)
  controls.enablePan=false
  controls.rotateSpeed=.55
  controls.zoomSpeed=.72
  controls.minPolarAngle=.08
  controls.maxPolarAngle=Math.PI-.08
  let view='left', frame=0, last=0, done, active=true, first=true
  let width=1, height=1, fit=1, labels=true
  const tags=Object.entries(tips).map(([id,local])=>({
    id,lever:gltf.scene.getObjectByName('lever_'+id),local:new V(...local),
    tag:element.querySelector('[data-marker="'+id+'"]'),
  }))
  function project() {
    const [pos,target]=views[view]
    const facing=camera.position.clone().sub(controls.target).normalize()
      .dot(new V(...pos).sub(new V(...target)).normalize())>.4
    for(const {id,lever,local,tag} of tags){
      const show=labels && facing && ((view==='left' && id!=='T')||(view==='thumb' && id==='T'))
      if(!show){tag.hidden=true;continue}
      const point=lever.localToWorld(local.clone()).project(camera)
      const x=(1+point.x)*width/2, y=(1-point.y)*height/2
      tag.hidden=point.z>=1||point.z<=-1||x<14||x>width-14||y<14||y>height-14
      tag.style.transform='translate('+x.toFixed(1)+'px,'+y.toFixed(1)+'px) translate(-50%,-50%)'
    }
  }
  function draw(time) {
    frame=0
    if(!active)return
    if(player.moving) player.update(Math.max(0,(time-last)/1000))
    last=time
    keyLight.position.set(view==='thumb' ? .36 : -.45,.6,.8).applyQuaternion(camera.quaternion)
    renderer.render(scene,camera)
    project()
    if (player.moving) request()
    else if(done){
      const cb=done
      done=null
      cb()
    }
  }
  function request() {
    if(active && !frame) frame=requestAnimationFrame(draw)
  }
  function fitCamera(reset) {
    const [pos,target,aspect]=views[view]
    const newFit=Math.max(1,aspect/camera.aspect)
    if(reset){
      controls.target.set(...target)
      camera.position.set(...pos).sub(controls.target).multiplyScalar(newFit).add(controls.target)
      camera.up.set(0,1,0)
      camera.lookAt(controls.target)
    }else camera.position.sub(controls.target).multiplyScalar(newFit/fit).add(controls.target)
    fit=newFit
    const distance=new V(...pos).distanceTo(new V(...target))*fit
    controls.minDistance=distance*.48
    controls.maxDistance=distance*2.5
    controls.update()
    camera.updateProjectionMatrix()
    request()
  }
  function resize() {
    width=element.clientWidth
    height=element.clientHeight
    if(!width||!height)return
    camera.aspect=width/height
    renderer.setPixelRatio(Math.min(devicePixelRatio,2,Math.sqrt(1550000/(width*height))))
    renderer.setSize(width,height,false)
    fitCamera(first)
    first=false
  }
  function setView(next) {
    view=next
    player.glass(view==='right')
    fitCamera(true)
  }
  const observer=new ResizeObserver(resize)
  observer.observe(element)
  controls.addEventListener('change',request)
  resize()
  function lost() {
    active=false
    cancelAnimationFrame(frame)
    controls.dispose()
    observer.disconnect()
    fallback()
    done?.()
    done=null
  }
  canvas.addEventListener('webglcontextlost',lost,{once:true})
  return {
    setView,
    reset:()=>fitCamera(true),
    labels(enabled){labels=enabled;request()},
    zoom(factor){
      camera.position.sub(controls.target).multiplyScalar(factor).add(controls.target)
      controls.update()
      request()
    },
    rotate(x,y){
      const delta=new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target))
      delta.theta+=x
      delta.phi+=y
      camera.position.setFromSpherical(delta).add(controls.target)
      controls.update()
      request()
    },
    show(id){done=null;player.show(id);request()},
    go(id,seconds,callback) {
      done=callback
      if(seconds<=0 || (!player.moving && player.notes[id].fingerings[0].clip==='pose_'+player.shape)) player.show(id)
      else {player.go(id,0,seconds);last=performance.now()}
      request()
    },
  }
}
