globalThis.QubitSettings=(()=>{
 const tabs=['jobs','internships','responses','portfolio','practice','events','companies']
 const options={theme:['light','dark'],scale:[100,110,120,130],pause:[false,true],first:tabs,start:['home',...tabs],short:[false,true]}
 const criteria={skill:['','SQL','JavaScript','Python','Тестирование'],region:['','Омск'],hours:[0,10,20,30,40]}
 const filters=p=>Object.fromEntries(Object.entries(criteria).map(([k,a])=>[k,a.includes(p?.[k])?p[k]:a[0]]))
 // Keep the original profile format while separating search defaults from presentation.
 const normalize=v=>{
   const out={schema:1,...filters(v)}
   for(const [k,values] of Object.entries(options))out[k]=values.includes(v?.[k])?v[k]:values[0]
   for(const key of ['hidden','favorites'])out[key]=tabs.filter(t=>v?.[key]?.includes?.(t))
   return out
 }
 function updateSearch(context,previous,current){
   if(context?.type!=='vacancy')return context
   const before=filters(previous), next=filters(current)
   const changed=Object.keys(next).filter(k=>before[k]!==next[k])
   if(!changed.length)return context
   const values={...context.filters}
   for(const k of changed){
     if(!next[k])delete values[k]
     else values[k]=k==='region'?next[k].toLowerCase():next[k]
   }
   return {...context,filters:values,offset:0}
 }
 function matches(job,{skill,region,hours}){
   return (!skill || [job.skill,...(job.skills||[])].some(value=>value?.toLowerCase()===skill.toLowerCase())) &&
     (!region || job.region?.toLowerCase().includes(region.toLowerCase())) &&
     (!hours || (job.hours!=null && job.hours<=hours))
 }
 function parse(t,current){
   let p={...current}
   if(/т[её]мн\S*\s+тем/.test(t))p.theme='dark'
   if(/светл\S*\s+тем/.test(t))p.theme='light'
   if(/увелич.*(текст|шрифт)|крупнее/.test(t))p.scale=Math.min(130,p.scale+10)
   if(/^(?:отвечай|делай ответы|пиши) (?:короче|кратко)[.!]?$/.test(t))p.short=true
   if(/^(?:поставь|покажи|сделай|перемести|включи|перенеси)/.test(t)&&/перв/.test(t)&&/практик|стажир|ваканс/.test(t))p.first=/практик/.test(t)?'practice':/стажир/.test(t)?'internships':'jobs'
   return JSON.stringify(p)===JSON.stringify(current)?null:p
 }
 return {options,criteria,filters,matches,updateSearch,tabs,normalize,parse}
})()
