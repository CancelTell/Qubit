import {readFileSync as read, writeFileSync as write, mkdirSync} from 'node:fs'
import {marked} from 'marked'
import {chromium} from 'playwright-core'

const ink='#1c3749', pale='#eaf2f4', green='#155c58'
function svg(h,content) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 ${h}" style="display:block;width:100%;font-family:Arial,sans-serif">
  <defs><marker id="arrow" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto"><path d="M0 0L6 3L0 6Z" fill="${ink}"/></marker>
  <marker id="open" markerWidth="9" markerHeight="9" refX="8" refY="4" orient="auto"><path d="M1 0L8 4L1 8" fill="none" stroke="${ink}"/></marker></defs>${content}</svg>`
}
function txt(x,y,s,size=16,bold=0,color=ink){
 const a=s.split('|')
 return a.map((v,i)=>`<text x="${x}" y="${y+(i-(a.length-1)/2)*(size+3)+size*.34}" text-anchor="middle" font-size="${size}" font-weight="${bold?700:400}" fill="${color}">${v}</text>`).join('')
}
function line(d,kind=''){
 return `<path d="${d}" fill="none" stroke="${ink}" stroke-width="1.65" ${kind==='msg'||kind==='dash'?'stroke-dasharray="7 5"':''} ${kind==='msg'?'marker-end="url(#open)"':kind==='a'?'marker-end="url(#arrow)"':''}/>`
}
function box(x,y,w,h,t,fill='white',size=16,b=0,r=3){
 return `<rect x="${x-w/2}" y="${y-h/2}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${ink}" stroke-width="1.35"/>`+txt(x,y,t,size,b,fill===ink?'white':ink)
}
function tree(){
 let s=box(400,38,690,66,'К 30.06.2027 · К3 +10 п. п. · К4 −15% или лучше|К6 без снижения · К7 без автоматических отказов',ink,18,1)
 s+=line('M400 71V91M132 91H668')
 const goals=[
 ['Ц1 · Подготовить набор|2 площадки, 5 компаний|40 примеров к 07.03','З1 · Согласовать позиции|и условия с HR|К1 · Координатор','З2 · Ввести карточку|личного вклада|К2 · Методист'],
 ['Ц2 · Улучшить отбор|К3 +10 п. п. и К4 −15%|к 30.03','З3 · Связать требования|с примерами студента|К3 · Разработчик','З4 · Ввести проверку|сотрудником компании|К4, К7 · HR и инженер'],
 ['Ц3 · Проверить результат|К5 ≥ 80% к 30.03|К6 без снижения к 29.05','З5 · Возвращать отзыв|и упражнение|К5 · Методист','З6 · Сверить выходы|и подвести итоги|К6 · Аналитик']]
 goals.forEach(([g,t,u],i)=>{
 const x=132+268*i
 s+=line(`M${x} 91V112M${x-119} 192V345H${x-103}M${x-119} 253H${x-103}`)
 s+=box(x,152,258,80,g,pale,16,1)+box(x+12,253,230,78,t)+box(x+12,345,230,78,u)
 })
 return svg(390,s)
}
function context(after){
 return svg(218,
 box(400,110,336,82,after?'Сопоставить пример работы|с требованиями и дать отзыв':'Оценить кандидата по резюме|и принять решение',pale,17,1,0)+txt(550,139,'0',14,1)+
 txt(400,23,after?'Критерии вакансии, правила доступа, срок ответа':'Требования вакансии и порядок отбора',17,1)+line('M400 39V69','a')+
 txt(114,77,after?'Отклик и пример|работы студента':'Резюме и описание|проекта')+line('M12 110H232','a')+
 txt(684,77,after?'Решение, отзыв,|запись в журнале':'Приглашение|или отказ')+line('M568 110H788','a')+
 line('M400 182V151','a')+txt(400,199,after?'Студент, HR, инженер, служба Qubit и ИИ-помощник':'Студент, HR, инженер, почта и анкета',16))
}
function event(x,y,type){
 const c=(r,w)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="white" stroke="${ink}" stroke-width="${w}"/>`
 return c(16,type==='end'?4:1.6)+(type==='wait'?c(13,1.3):'')+(['wait','message'].includes(type)?line(`M${x-9} ${y-6}h18v12h-18z l9 7 9 -7`):'')
}
function gate(x,y){
 return line(`M${x} ${y-23}l23 23 -23 23 -23 -23z M${x-8} ${y-8}l16 16 M${x-8} ${y+8}l16 -16`)
}
function msg(x,y,to){
 return `<circle cx="${x}" cy="${y}" r="4" fill="white" stroke="${ink}" stroke-width="1.5"/>`+line(`M${x} ${y}V${to}`,'msg')
}
function flow(a){
 const task=(x,y,w,t,h=60)=>box(x,y,w,h,t,a?pale:'white',15,0,10)
 return svg(431,
 line('M4 5H796V132H4ZM37 5V132M4 171H796V427H4ZM37 171V427')+
 '<g transform="translate(21 69) rotate(-90)">'+txt(0,0,'Студент',15,1)+'</g><g transform="translate(21 299) rotate(-90)">'+txt(0,0,'ИТ-компания',15,1)+'</g>'+
 event(64,65)+line('M80 65H98','a')+task(165,65,134,a?'Сверить навыки|с Кубитом':'Прочитать|объявление')+
 line('M232 65H254','a')+task(331,65,154,a?'Выбрать пример|и отправить отклик':'Приложить резюме|и отправить отклик')+
 line('M408 65H580','a')+event(596,65,'wait')+txt(596,33,'Ответ',14)+line('M612 65H626','a')+task(686,65,120,a?'Выбрать|следующий шаг':'Прочитать|ответ')+line('M746 65H754','a')+event(770,65,'end')+
 msg(331,99,194)+txt(245,151,a?'Карточка и отклик':'Резюме',14,1)+
 event(331,210,'message')+line('M315 210H225','a')+
 task(143,210,164,a?'HR сверяет разметку|Кубита с заявкой':'HR читает резюме')+
 line('M143 240V307','a')+task(143,337,164,a?'Инженер проверяет|работу по критериям':'Инженер уточняет|вклад кандидата')+
 line('M225 337H262','a')+gate(285,337)+txt(228,283,'Пригласить?',14,1)+
 line('M285 314V265H342','a')+txt(314,250,'Да',14)+line('M285 360V395H342','a')+txt(314,382,'Нет',14)+
 task(412,265,140,a?'Составить вопрос|для интервью':'Назначить|интервью',52)+task(412,395,140,a?'Указать причину|и упражнение':'Оформить отказ',52)+
 line('M482 265H508V314','a')+line('M482 395H508V360','a')+gate(508,337)+line('M531 337H548','a')+
 task(632,337,168,a?'HR отправляет|решение и отзыв':'HR отправляет|ответ')+line('M716 337H751','a')+event(767,337,'end')+
 msg(596,303,81)+txt(674,151,a?'Решение и отзыв':'Решение',14,1))
}
function org(after){
 if(!after)return svg(193,
 box(187,35,350,55,'Руководитель площадки',ink,17,1)+box(613,35,350,55,'Руководитель компании',ink,17,1)+line('M187 63V102M613 63V102')+
 box(187,139,337,74,'Куратор и проектная команда|Защита общей работы',pale)+box(613,139,337,74,'Рекрутер и инженер|Отбор на позицию',pale)+line('M356 139H444','dash')+txt(400,117,'Отклик',14))
 return svg(354,
 box(400,30,360,52,'Руководитель площадки',ink,17,1)+line('M400 56V89')+
 box(400,120,348,62,'Руководитель службы Qubit|Решение по ходу пилота',pale,16,1)+
 line('M400 151V178M132 178H668M132 178V204M400 178V204M668 178V204')+
 box(132,244,251,80,'Работа с партнёрами|Координатор|З1, З6')+
 box(400,244,251,80,'Методическая работа|Методист|З2, З5')+
 box(668,244,251,80,'Технологии и аналитика|Разработчик и аналитик|З3, З4, З6')+
 line('M132 284V313M400 284V313M668 284V313','dash')+
 box(400,331,786,36,'Внешние участники · кураторы площадок, студенты, HR и инженеры компаний',pale,16,1))
}
const diagrams={tree:tree(),beforeContext:context(false),afterContext:context(true),beforeFlow:flow(false),afterFlow:flow(true),orgBefore:org(false),orgAfter:org(true)}
const file='docs/module-b.md'
const pages=read(file,'utf8').split(/^---\s*$/m)
if(pages.length!==10) throw Error('Проверьте нумерацию и ссылки на страницы')
mkdirSync('docs/diagrams',{recursive:true})
for(const [key,value] of Object.entries(diagrams))write('docs/diagrams/'+key+'.svg',value)
const html=pages.map((md,i)=>{
 const text=md.replace(/!\[.*?\]\(diagrams\/(\w+)\.svg\)/g,(_,name)=>diagrams[name].replaceAll('arrow',name+'arrow').replaceAll('open',name+'open'))
 return `<section><header><b>IT-Vector &nbsp; / &nbsp; Qubit</b><span>Цифровая трансформация &nbsp; · &nbsp; Омская область</span></header><article>${marked.parse(text)}</article><footer><span>Команда № 12 &nbsp; · &nbsp; Модуль Б. Проектирование</span><b>${i+1} / 10</b></footer></section>`
}).join('')
const browser=await chromium.launch({channel:'chrome'}).catch(()=>chromium.launch())
try{
 const page=await browser.newPage({offline:true})
 await page.emulateMedia({media:'print'})
 await page.setContent(`<!doctype html><html lang="ru"><meta charset="utf-8"><title>Команда № 12. Модуль Б. Проектирование Qubit</title><style>${read('scripts/module-b.css','utf8')}</style><body>${html}</body></html>`)
 const gaps=await page.evaluate(async()=>{
  await document.fonts.ready
  if(document.querySelectorAll('svg').length!==7)throw Error('Проверьте схемы')
  return Array.from(document.querySelectorAll('section'),s=>Math.floor(s.querySelector('footer').getBoundingClientRect().top-s.querySelector('article').getBoundingClientRect().bottom))
 })
 console.log('Запас до колонтитулов, px',gaps)
 if(Math.min(...gaps)<6)throw Error('Переполнение страницы')
 mkdirSync('dist',{recursive:true})
 await page.pdf({path:'dist/12-02.pdf',preferCSSPageSize:true,printBackground:true,tagged:true})
}finally{await browser.close()}
