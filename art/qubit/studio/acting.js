eyes.forEach(eye=>eye.children[1].visible=true)
const root=new T.Group()
root.name='Qubit Stage'
scene.add(root)
root.add(bot)
const group=(parent,name)=>{const g=new T.Group();g.name=name;parent.add(g);return g}
const mat=(color,r=.4,metal=.08)=>new T.MeshStandardMaterial({color,roughness:r,metalness:metal})
const onyx=mat(0x191927,.29,.27),milk=mat(0xffffff),blue=mat(0x404aba),paper=mat(0xfff4db),gold=mat(0xffb83d,.29,.25),silver=mat(0xc3cae5)
const sphere=new T.SphereGeometry(1,32,20)
function mesh(p,geo,m,x=0,y=0,z=0){
  const o=new T.Mesh(geo,m);o.position.set(x,y,z);p.add(o);return o
}
function ball(p,m,x,y,z,w,h,d){
  const o=mesh(p,sphere,m,x,y,z);o.scale.set(w,h,d);return o
}
function box(p,m,x,y,z,w,h,d,r=.02){
  return mesh(p,new RoundedBoxGeometry(w,h,d,4,r),m,x,y,z)
}
function line(p,m,points,r){
  const path=new T.CatmullRomCurve3(points.map(v=>new T.Vector3(...v)))
  const o=mesh(p,new T.TubeGeometry(path,24,r,10),m)
  for(const a of [points[0],points.at(-1)])ball(p,m,...a,r,r,r)
  return o
}
const rig=group(root,'GlassesPath')
const glasses=group(rig,'Spectacles')
glasses.position.z=-1.33
const book=group(root,'Book')
const brows=[],hands=[],rays=[]
for(const side of [-1,1]){
  const rim=group(glasses,'Frame')
  rim.position.set(side*.473,0,1.33)
  rim.rotation.y=side*.51
  mesh(rim,new T.TorusGeometry(.426,.038,16,72),onyx)
  ball(rim,gold,side*.43,.05,0,.052,.045,.045)
  line(rim,onyx,[[side*.43,.05,0],[side*.61,.07,-.18],[side*.94,.08,-.57]],.027)
  const b=group(bot,'Eyebrow')
  b.rotation.y=side*Math.PI/4
  line(b,onyx,[[-.287,0,0],[0,.047,0],[.287,0,0]],.045)
  brows.push(b)
  const hand=group(root,'Glove')
  hands.push(hand)
  ball(hand,milk,0,0,0,.196,.183,.134)
  for(let j=-1;j<=1;j++){
    const finger=ball(hand,milk,.115*j,.139-.026*Math.abs(j),.046,.077,.139-.019*Math.abs(j),.092)
    finger.rotation.z=-j*.18
  }
  ball(hand,milk,-side*.151,.003,.108,.088,.15,.092).rotation.z=side*.54
  ball(hand,silver,0,-.165,0,.16,.054,.123)
  ball(hand,milk,0,-.192,0,.171,.067,.135)
  const leaf=group(book,'Cover')
  leaf.rotation.z=side*.235
  leaf.rotation.y=-side*.31
  box(leaf,blue,side*.433,0,0,.89,.667,.091,.04)
  box(leaf,paper,side*.426,.044,-.066,.84,.651,.075)
  box(leaf,blue,side*.433,.01,-.123,.87,.641,.038)
  box(leaf,gold,side*.116,0,.049,.022,.59,.008)
  if(side>0){
    box(leaf,gold,.46,.046,.054,.186,.186,.013).rotation.z=Math.PI/4
    box(leaf,blue,.46,.046,.064,.108,.108,.012).rotation.z=Math.PI/4
    box(leaf,gold,.46,-.162,.054,.315,.019,.012)
  }
  const raysSide=group(root,'Exclamation')
  for(let j=-1;j<=1;j++)ball(raysSide,gold,side*j*.17,-j*.07,0,.035,j===0?.178:.115,.035).rotation.z=-side*(.42+.37*j)
  rays.push(raysSide)
}
line(glasses,onyx,[[-.114,.042,1.54],[0,.087,1.63],[.114,.042,1.54]],.031)
box(book,blue,0,-.017,.018,.116,.68,.11,.052)
box(book,gold,-.274,-.365,.015,.086,.206,.019).rotation.z=-.2
const floor=group(root,'Contact')
for(let j=1;j<=14;j++){
  const m=new T.MeshBasicMaterial({color:0x020413,transparent:true,opacity:.018,depthWrite:false})
  ball(floor,m,0,0,0,.055*j,.008*j,.001)
}
const clamp=x=>Math.max(0,Math.min(1,x))
function smooth(x){x=clamp(x);return x*x*(3-2*x)}
const show=(obj,v)=>obj.scale.setScalar(Math.max(.0001,v))
function act(m,t){
  const ramp=(a,b)=>smooth((t-a)/(b-a))
  const hold=(a,b,c,d)=>ramp(a,b)*(1-ramp(c,d))
  const pulse=(a,w)=>Math.abs(t-a)<w?Math.cos((t-a)*Math.PI/(2*w))**2:0
  const w=hold(0,.14,.83,1)
  const phase=2*Math.PI*t, wave=Math.sin(phase)
  const listen=m===0?w:0, think=m===1?w:0, focus=m===2?w:0
  const doubt=m===3?w:0, shock=m===4?w:0, joy=m===5?w:0
  const reading=m===1?hold(.32,.45,.69,.8):0
  const wear=m===1?hold(.04,.31,.755,.966):0
  const nod=listen*(pulse(.32,.095)+.6*pulse(.47,.068))
  const scan=Math.tanh(3*Math.sin(phase*2))
  const jump=(c,d)=>Math.max(0,1-((t-c)/d)**2)
  const lift=joy*(.39*jump(.335,.116)+.2*jump(.548,.084))
  const pop=shock*(pulse(.228,.105)+.25*pulse(.54,.079))
  const q=doubt*(.7+.3*Math.cos(phase*2))
  const look=.042*scan*(reading+focus)+.021*wave*listen
  bot.position.y=.043*wave+.105*reading-.086*joy*(pulse(.19,.052)+pulse(.455,.036)+.7*pulse(.636,.045))+lift+.15*pop
  pose(.04*wave*(listen+joy)+.043*scan*focus-.081*q,
    -.365+.132*nod+.275*reading+.146*focus+.078*doubt-.128*pop+.29*lift,
    -.047+.04*wave+.113*think-.25*q+.045*focus+.165*joy*Math.sin(phase*2))
  floor.position.set(0,-1.635,-2)
  show(floor,1-lift*.78-pop*.14)
  // Carry the frame edge-on around the right silhouette before turning it forward.
  const around=smooth(wear/.32)
  const front=smooth((wear-.26)/.37)
  const seat=smooth((wear-.52)/.48)
  root.position.x=-.14*around*(1-seat)
  const target=root.worldToLocal(bot.localToWorld(new T.Vector3(0,-.104,1.33)))
  rig.position.set(.56+.864*around-.06*front,-.32+.25*front,-1.92+1.41*around+2.42*front)
  rig.position.lerp(target,seat)
  rig.position.z+=.42*Math.sin(Math.PI*seat)
  rig.quaternion.setFromEuler(new T.Euler(0,-1.46,-.08)).slerp(bot.quaternion,seat)
  show(rig,m===1?(.48+.52*seat)*hold(.02,.072,.946,.994):0)
  book.position.set(-.035,-1.51+.553*reading,2.13)
  book.rotation.set(-.21,.021*scan,-.23*(1-reading)+.036*wave)
  show(book,reading)
  const reach=m===1?hold(.015,.061,.32,.39)+hold(.695,.753,.969,.997):0
  const blink=1-.93*(pulse(.064,.025)+pulse(.938,.025)+pulse(.617,.026)*(1-joy))
  eyes.forEach((eye,i)=>{
    const side=2*i-1
    eye.position.set(side*.393+look,-.085-.078*reading+side*.073*q,1.08*Math.SQRT2-.393-side*look)
    eye.rotation.z=side*(.112*focus+.12*q+.25*joy)
    eye.scale.x=1+.64*focus+.37*shock+.174*pop
    const open=1-.08*nod-.17*reading-.752*focus+q*(i?.105:-.478)+.325*shock+.274*pop
    eye.scale.y=open*blink
    show(eye.children[1],joy)
    const lens=eye.children[0]
    lens.scale.set(.242,.28*Math.max(.0001,1-joy),.13*Math.max(.0001,1-joy))
    lens.scale.x*=Math.max(.0001,1-joy)
    const brow=brows[i]
    brow.position.set(side*.456,.31+side*.145*q+.039*wave,1.08*Math.SQRT2-.456+.03)
    brow.rotation.z=-.21*q-side*.25
    show(brow,doubt)
    const hand=hands[i]
    const carry=reading
    const grip=i?reach:0
    const pivot=root.worldToLocal(glasses.localToWorld(new T.Vector3(.82,.01,1.12)))
    const gripPoint=pivot.add(new T.Vector3(.05,-.13,.14))
    hand.position.set(side*(i?.84:.817*carry),-1.35+.5*carry,2.34)
    if(i && (t<.32 || t>.753) && m===1)hand.position.copy(gripPoint)
    else {hand.position.lerp(gripPoint,grip);hand.position.x+=.43*Math.sin(Math.PI*grip)}
    hand.rotation.z=side*(-.54*carry+.64*grip)
    show(hand,.85*carry*(1-grip)+.92*grip)
    rays[i].position.set(side*(1.022+.31*pop),1.08+.31*pop,1.8)
    show(rays[i],shock*(pulse(.247,.105)+.52*pulse(.55,.088)))
  })
}
window.frame=(m,t)=>{
  act(m,t)
  renderer.render(scene,camera)
  return renderer.domElement.toDataURL()
}
window.exportModel=async()=>{
  const keys=['position','quaternion','scale']
  const nodes=[]
  root.traverse(o=>{
    if(o.isGroup||eyes.some(eye=>o===eye.children[0]))nodes.push(o)
    o.name=(o.name||'Part')+'_'+o.id
  })
  const times=[],data=nodes.map(()=>keys.map(()=>[]))
  for(let f=0;f<=1440;f++){
    act(Math.floor(f/240)%6,(f%240)/240)
    times.push(f/60)
    nodes.forEach((o,j)=>keys.forEach((k,i)=>data[j][i].push(...o[k].toArray())))
  }
  const tracks=[]
  nodes.forEach((o,j)=>keys.forEach((k,i)=>{
    const a=data[j][i],n=i===1?4:3
    if(a.every((v,p)=>v===a[p%n]))return
    const Track=i===1?T.QuaternionKeyframeTrack:T.VectorKeyframeTrack
    tracks.push(new Track(o.uuid+'.'+k,times,a))
  }))
  const clip=new T.AnimationClip('Qubit',24,tracks)
  const bytes=await new GLTFExporter().parseAsync(root,{binary:true,animations:[clip],trs:true})
  return new Promise(resolve=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.readAsDataURL(new Blob([bytes]))})
}
