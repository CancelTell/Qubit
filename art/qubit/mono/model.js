import * as T from 'three'

import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'

const scene=new T.Scene(), camera=new T.OrthographicCamera(-2,2,2,-2,.1,80)
const renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true})
document.body.append(renderer.domElement)
renderer.setPixelRatio(Math.min(2,devicePixelRatio))
const moods=['Слушает','Думает','Сосредоточен','Сомневается','Удивлён','Радуется']
const controls=document.createElement('nav')
controls.setAttribute('aria-label','Эмоции Кубита')
controls.style.cssText='display:flex;flex-wrap:wrap;justify-content:center;gap:6px;padding:8px 8px 16px'
const style=document.createElement('style')
style.textContent='button{font:500 14px system-ui;background:#28282c;border:0;border-radius:22px;color:#ddd;padding:10px 14px;cursor:pointer}button:hover{background:#39393f}button[aria-pressed=true]{background:white;color:#171719}@media(max-width:540px){button{font-size:12px;padding:10px 8px}}'
document.head.append(style)
let mood=0, changed=-1
function select(i){
  mood=i
  changed=performance.now()/1000
  yaw=0
  pitch=-.365
  Array.from(controls.children).forEach((el,j)=>el.setAttribute('aria-pressed',String(i===j)))
}
moods.forEach((name,i)=>{
  const button=document.createElement('button')
  button.textContent=name
  button.setAttribute('aria-pressed',String(i===0))
  button.onclick=()=>select(i)
  controls.append(button)
})
if(!location.hash.includes('export'))document.body.append(controls)
function resize(){
  const height=Math.max(1,innerHeight-controls.offsetHeight)
  const unit=1.705/Math.min(innerWidth,height)
  camera.right=innerWidth*unit
  camera.left=-camera.right
  camera.top=height*unit
  camera.bottom=-camera.top
  camera.position.z=7
  camera.updateProjectionMatrix()
  renderer.setSize(innerWidth,height)
}
onresize=resize
resize()
const room=new RoomEnvironment()
const pmrem=new T.PMREMGenerator(renderer)
scene.environment=pmrem.fromScene(room,.025).texture
scene.environmentIntensity=.196
pmrem.dispose()
room.dispose()
scene.add(new T.HemisphereLight(0xfffaff,0xb4bfdb,.83))
function light(color,power,x,y,z){
  const l=new T.DirectionalLight(color,power)
  l.position.set(x,y,z)
  scene.add(l)
}
light(0xfffcfa,1.54,-4,5,4)
light(0xdce5ff,1.15,4,2,-3)
const bot=new T.Group()
bot.name='Qubit'
scene.add(bot)

// Two adjacent faces share the forward edge.
const body=new RoundedBoxGeometry(2.16,2.16,2.16,20,.235)
// A subtle cool tint follows the curved edges, including in the GLB.
const normals=body.attributes.normal
const colors=new T.BufferAttribute(new Float32Array(normals.count*3),3)
for(let i=0;i<normals.count;i++){
  const n=new T.Vector3().fromBufferAttribute(normals,i)
  const edge=.37*(1-n.x**4-n.y**4-n.z**4)**2
  colors.setXYZ(i,1-1.42*edge,1-1.22*edge,1-.89*edge)
}
body.setAttribute('color',colors)
const shell=new T.Mesh(body,new T.MeshStandardMaterial({color:0xfffefa,roughness:.44,vertexColors:true}))
shell.name='Porcelain'
shell.rotation.y=-Math.PI/4
bot.add(shell)

function makeEye(side,happy=false,wide=false){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=512
  const ctx=canvas.getContext('2d')
  ctx.translate(256,256)
  ctx.scale(side,1)
  ctx.fillStyle='#000'
  ctx.strokeStyle='#000'
  ctx.lineCap='round'
  if(happy){
    ctx.lineWidth=49
    ctx.beginPath()
    ctx.moveTo(-137,41)
    ctx.quadraticCurveTo(0,-95,137,41)
    ctx.stroke()
  }else if(wide){
    for(const [x,y,w,h,color] of [[0,0,165,166,'#fff'],[-9,0,112,131,'#000'],[-9-side*42,-54,25,25,'#fff']]){
      ctx.fillStyle=color
      ctx.beginPath()
      ctx.ellipse(x,y,w,h,0,0,Math.PI*2)
      ctx.fill()
    }
  }else{
    // A broad, nearly straight lid above a round pupil.
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(-191,-82)
    ctx.quadraticCurveTo(0,-117,187,-112)
    ctx.lineTo(182,33)
    ctx.bezierCurveTo(155,191,-159,191,-181,33)
    ctx.closePath()
    ctx.clip()
    ctx.fillStyle='#fff'
    ctx.fillRect(-200,-160,400,340)
    ctx.fillStyle='#000'
    ctx.beginPath()
    ctx.ellipse(-10,-8,129,147,0,0,Math.PI*2)
    ctx.fill()
    ctx.fillStyle='#fff'
    ctx.beginPath()
    ctx.arc(-10-side*46,-46,25,0,Math.PI*2)
    ctx.fill()
    ctx.restore()
    ctx.lineWidth=35
    ctx.beginPath()
    ctx.moveTo(-169,-83)
    ctx.quadraticCurveTo(-4,-117,170,-112)
    ctx.stroke()
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const geo=new T.PlaneGeometry(.92,.90)
  geo.applyMatrix4(new T.Matrix4().makeShear(side*.27,0,0,0,0,0))
  const lens=new T.Mesh(geo,new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}))
  lens.position.z=.006
  return lens
}
const eyes=[-1,1].map(side=>{
  const eye=new T.Group()
  eye.name=side<0?'Left':'Right'
  eye.rotation.y=side*Math.PI/4
  eye.position.set(side*.423,-.085,1.08*Math.SQRT2-.423)
  const lens=makeEye(side)
  eye.add(lens)
  const smile=makeEye(side,true)
  smile.visible=false
  eye.add(smile)
  const wide=makeEye(side,false,true)
  wide.visible=false
  eye.add(wide)
  bot.add(eye)
  return eye
})
const pose=(yaw,pitch,roll)=>bot.rotation.set(pitch,yaw,roll,'ZXY')
pose(0,-.365,-.047)
if(location.hash==='#export'){
  new GLTFExporter().parseAsync(bot,{binary:true}).then(data=>{
    const reader=new FileReader()
    reader.onload=()=>window.glb=reader.result.split(',')[1]
    reader.readAsDataURL(new Blob([data]))
  })
}
let yaw=0,pitch=-.365,drag,start,nod=-10
onpointerdown=e=>{if(e.target!==renderer.domElement)return; drag=[e.clientX,e.clientY,yaw,pitch]; start=e.timeStamp}
onpointermove=e=>{
  if(!drag)return
  yaw=drag[2]+(e.clientX-drag[0])*.009
  pitch=T.MathUtils.clamp(drag[3]+(e.clientY-drag[1])*.009,-1.25,1.25)
}
onpointerup=e=>{
  if(drag&&Math.abs(pitch-drag[3])<.06&&e.timeStamp-start<450&&Math.abs(yaw-drag[2])<.06)nod=performance.now()/1000
  drag=null
}
onpointercancel=()=>drag=null
const core=new T.Box3().setFromCenterAndSize(new T.Vector3(),new T.Vector3().setScalar(2*(1.08-.235)))
const still=matchMedia('(prefers-reduced-motion: reduce)').matches
renderer.setAnimationLoop(ms=>{
  const t=still?0:ms*.001, elapsed=ms*.001-nod
  const tilt=still?0:.19*Math.sin(Math.PI*T.MathUtils.clamp(elapsed/.68,0,1))**2
  window.nodding=elapsed<.68
  const since=ms*.001-changed
  const bounce=still?0:Math.sin(Math.PI*T.MathUtils.clamp(since/.45,0,1))
  const sway=Math.sin(t*1.6)
  const look=mood===1 ? .085+.043*Math.sin(t*2) : 0
  const roll=[-.047,.205,0,-.245,0,.115][mood]
  bot.position.y=.032*Math.sin(1.7*t)+bounce*.055
  pose(yaw+.026*Math.sin(t)+look,pitch+tilt+[0,-.075,.155,.05,.04,.08][mood],roll+.021*sway)
  eyes.forEach((eye,i)=>{
    const side=2*i-1
    const [lens,smile,wide]=eye.children
    wide.visible=mood===4
    lens.visible=mood<4
    smile.visible=mood===5
    eye.position.x=side*.423+look
    eye.position.z=1.08*Math.SQRT2-side*eye.position.x
    eye.position.y=-.085+[0,.115+.025*sway,-.045,side*.084,0,0][mood]
    eye.rotation.z=[0,0,side*.12,side*.16,0,0][mood]
    const blink=Math.min(1,.065+Math.abs(t%4.3-3)*11)
    const openness=[1,.72,.36+.025*sway,i?1.06:.36,1.14,1][mood]
    eye.scale.y=openness*(mood===5?1:blink)
    eye.scale.x=[1,.94,1.04,1,1.14,1][mood]
  })
  // Keep the corners in frame when the cube turns diagonally.
  shell.updateWorldMatrix(true,false)
  const extent=core.clone().applyMatrix4(shell.matrixWorld).expandByScalar(.235)
  const radius=Math.max(-extent.min.x,extent.max.x,-extent.min.y,extent.max.y)
  camera.zoom=Math.min(1,1.68/radius)
  camera.updateProjectionMatrix()
  renderer.render(scene,camera)
})
