// One complete cycle. The first and last samples have the same pose and velocity.
window.frame=(m,u)=>{
  const phase=u*2*Math.PI
  const wave=Math.sin(phase)
  const pulse=(center,width)=>{
    const x=Math.abs(u-center)/width
    return x>=1?0:Math.cos(x*Math.PI/2)**2
  }
  const blink=1-.94*pulse(.765,.027)
  const nod=pulse(.31,.09)+.53*pulse(.445,.065)
  const scan=Math.tanh(3*Math.sin(phase*2))
  const lift=pulse(.34,.105)+.47*pulse(.51,.084)
  const surprise=pulse(.275,.11)
  const doubt=pulse(.48,.23)
  const look=[.023*wave,.075+.042*scan,.063*scan,-.038*doubt,0,0][m]
  const pitch=[.108*nod,-.08-.034*wave,.145+.035*wave,.04-.055*doubt,.032-.13*surprise,.075+.12*lift][m]
  const roll=[-.047+.038*wave,.19+.088*wave,.019*wave,-.17-.149*doubt,.045*wave,.092*Math.cos(phase*2)][m]
  const yaw=[.028*wave,.078+.054*wave,.045*scan,-.085*doubt,0,.048*wave][m]
  bot.position.y=.033*wave+[0,0,0,0,.096*surprise,.141*lift-.035*pulse(.2,.06)][m]
  pose(yaw,pitch-.365,roll)
  eyes.forEach((eye,i)=>{
    const side=2*i-1
    const [lens,smile]=eye.children
    lens.visible=m!==5
    smile.visible=m===5
    eye.position.x=side*.393+look
    eye.position.z=1.08*Math.SQRT2-side*eye.position.x
    eye.position.y=-.085+[0,.105+.032*wave,-.045+.023*wave,side*(.064+.052*doubt),0,.033*lift][m]
    eye.rotation.z=[0,0,side*.12,side*.16,0,side*.25][m]
    eye.scale.y=[1-.09*nod,.73+.083*wave,.28+.045*wave,i?1+.13*doubt:.46-.19*doubt,1.08+.24*surprise,1+.19*lift][m]*(m===5?1:blink)
    eye.scale.x=[1,.94,1.21,1,1.24+.19*surprise,1][m]
  })
  renderer.render(scene,camera)
  return renderer.domElement.toDataURL()
}
