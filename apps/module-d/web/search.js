globalThis.QubitSearch = (()=>{
  const fields={skill:['SQL','JavaScript','Python','Тестирование','NoSQL'],format:['Удалённо','Гибрид','В офисе'],section:['jobs','internships'],audience:['школь','студ','взрос']}
  // The client owns the cursor. Only primitive search criteria and public identifiers travel with a turn.
  function context(input) {
    if(!['event','company','vacancy'].includes(input?.type))return {}
    const f=input.filters||{}, filters={}
    for(const k of ['skill','format','section','audience'])if(fields[k].includes(f[k]))filters[k]=f[k]
    for(const k of ['strictFormat','noExperience','noHybrid','educational'])if(f[k]===true)filters[k]=true
    if(Number.isInteger(f.hours)&&f.hours>=0&&f.hours<=99)filters.hours=f.hours
    if(f.region==='омск')filters.region=f.region
    if(['аналитик','разработ'].includes(f.direction))filters.direction=f.direction
    for(const k of ['from','to'])if(typeof f[k]==='string'&&/^\d{4}-\d\d-\d\d$/.test(f[k]))filters[k]=f[k]
    if(typeof f.term==='string')filters.term=f.term.slice(0,100)
    const last=Array.isArray(input.last)?input.last.slice(0,3)
      .filter(c=>c?.type===input.type&&typeof c.id==='string'&&/^[A-Za-z0-9_-]{1,90}$/.test(c.id))
      .map(({type,id})=>({type,id})):[]
    return {type:input.type,filters,last,offset:Number.isInteger(input.offset)&&input.offset>=0&&input.offset<=3000?input.offset:0}
  }
  function conditions(x,includePay=true){return [x.format==='Не указан'?'Формат не указан':x.format,x.hours?x.hours+' ч/нед.':x.schedule||'график не указан',...(includePay&&x.salary?[x.salary]:[]),...(includePay&&x.example&&x.pay?[x.pay.toLocaleString('ru-RU')+' ₽/мес. до вычета налогов']:[]),x.experience==null?'стаж не указан':x.experience?'стаж от '+x.experience+' г.':'без опыта'].join(' · ')}
  return {fields,conditions,context}
})()
