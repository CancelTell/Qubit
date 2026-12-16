globalThis.QubitSettings=(()=>{
 const tabs=['jobs','internships','portfolio','practice','events','companies']
 const options={theme:['system','dark','light'],scale:[100,110,120,130],contrast:[false,true],compact:[false,true],still:[false,true],pause:[false,true],first:tabs,start:['home',...tabs],short:[false,true],region:['','Омск'],hours:[0,10,20,30,40],skill:['','SQL','JavaScript','Python','Тестирование']}
 const normalize=v=>{
   const out={schema:1}
   for(const [k,values] of Object.entries(options))out[k]=values.includes(v?.[k])?v[k]:values[0]
   for(const key of ['hidden','favorites'])out[key]=tabs.filter(t=>v?.[key]?.includes?.(t))
   return out
 }
 function parse(t,current){
   let p={...current}
   if(/темн|темнее/.test(t))p.theme='dark'
   if(/светл/.test(t))p.theme='light'
   if(/системн.*тем/.test(t))p.theme='system'
   if(/увелич.*(текст|шрифт)|крупнее/.test(t))p.scale=Math.min(130,p.scale+10)
   if(/компакт/.test(t))p.compact=true
   if(/контраст/.test(t))p.contrast=true
   if(/короче|кратко/.test(t))p.short=true
   if(/выключи.*анимац|без движения/.test(t))p.still=true
   if(/перв/.test(t)&&/практик|стажир|ваканс/.test(t))p.first=/практик/.test(t)?'practice':/стажир/.test(t)?'internships':'jobs'
   return JSON.stringify(p)===JSON.stringify(current)?null:p
 }
 return {options,tabs,normalize,parse}
})()
