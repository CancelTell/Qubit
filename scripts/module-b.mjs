import {readFileSync as read, writeFileSync as write, mkdirSync} from 'node:fs'
import {marked} from 'marked'
import {chromium} from 'playwright-core'

const ink='#171717', pale='#f4f4f4'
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
 let s=box(400,38,690,66,'Подготовить студентов к отбору и проверить навык на новой задаче|До 30.06.2027 принять решение о расширении пилота',ink,18,1)
 s+=line('M400 71V91M132 91H668')
 const goals=[
 ['Ц1  Подготовить данные|К1  2 площадки и вакансии|5 компаний к 28.02','З1  Настроить импорт|вакансий|Координатор (К1)','З2  Проверить портфолио|К2  40 из 50 к 07.03|Методист'],
 ['Ц2  Упростить отклик|К4 −15% к 07.03|К3 +10 п. п. к 30.03','З3  Сверить требования|с профилем студента|Аналитик (К3, К7)','З4  Подготовить отклик|и перейти к источнику|Студент (К4)'],
 ['Ц3  Закрепить навык|К8 ≥ 30 из 50 к 30.04|К6 без снижения к 29.05','З5  Назначить практику|и проверить решение|Методист (К5, К8)','З6  Сравнить результаты|по анкетам студентов|Аналитик (К3, К6)']]
 goals.forEach(([g,t,u],i)=>{
 const x=132+268*i
 s+=line(`M${x} 91V112M${x-119} 192V345H${x-103}M${x-119} 253H${x-103}`)
 s+=box(x,152,258,80,g,pale,16,1)+box(x+12,253,230,78,t)+box(x+12,345,230,78,u)
 })
 return svg(390,s)
}
function context(after){
 return svg(218,
 box(400,110,336,82,after?'Подобрать вакансию и подготовить|отклик с помощью Qubit':'Найти вакансию и подготовить|отклик самостоятельно',pale,17,1,0)+txt(550,139,'0',14,1)+
 txt(400,23,after?'Условия источников, критерии вакансии и выбор студента':'Условия вакансии и правила площадки',17,1)+line('M400 39V69','a')+
 txt(114,77,after?'Объявления и примеры|работ студента':'Объявления, резюме|и учебная работа')+line('M12 110H232','a')+
 txt(684,77,after?'Отклик у источника,|план практики':'Отклик на внешней|площадке')+line('M568 110H788','a')+
 line('M400 182V151','a')+txt(400,199,after?'Студент, служба Qubit, парсер и ИИ-помощник':'Студент, сайты вакансий и редактор резюме',16))
}
function event(x,y,type){
 return `<circle cx="${x}" cy="${y}" r="16" fill="white" stroke="${ink}" stroke-width="${type==='end'?4:1.6}"/>`
}
function gate(x,y){
 return line(`M${x} ${y-23}l23 23 -23 23 -23 -23z M${x-8} ${y-8}l16 16 M${x-8} ${y+8}l16 -16`)
}
function flow(a){
 const task=(x,y,w,t)=>box(x,y,w,64,t,a?pale:'white',16,0,9)
 return svg(330,
 event(23,54)+line('M39 54H60','a')+
 task(143,54,166,a?'Qubit загружает|вакансии':'Студент открывает|сайты вакансий')+
 line('M226 54H254','a')+
 task(339,54,170,a?'Парсер выделяет|условия, убирает|повторы':'Студент сравнивает|стаж и график')+
 line('M424 54H457','a')+
 task(544,54,174,a?'Кубит сопоставляет|требования и работы':'Студент сверяет|навыки с вакансией')+
 line('M631 54H700','a')+gate(723,54)+txt(655,105,'Подходит?',16,1)+
 line('M723 77V146H630','a')+txt(674,132,'Нет',15)+
 task(540,146,180,a?'Выбрать навык|для тренировки':'Продолжить поиск|позже')+
 line('M450 146H421','a')+event(405,146,'end')+
 line('M746 54H775V263H738','a')+txt(753,191,'Да',15)+
 task(644,263,188,a?'Кубит предлагает|пример и черновик':'Студент редактирует|резюме')+
 line('M550 263H523','a')+task(433,263,180,a?'Проверить отклик|и открыть сайт|вакансии':'Студент собирает|ссылки на работы')+
 line('M343 263H316','a')+task(224,263,184,'Студент отправляет|отклик на сайте')+
 line('M132 263H75','a')+event(59,263,'end')+
 txt(401,318,a?'Практикум доступен при любом исходе, в том числе до отправки отклика.':'Разбор навыков зависит от инициативы студента.',15))
}
function org(after){
 if(!after)return svg(193,
 box(187,35,350,55,'Руководитель площадки',ink,17,1)+box(613,35,350,55,'Руководитель компании',ink,17,1)+line('M187 63V102M613 63V102')+
 box(187,139,337,74,'Куратор и проектная команда|Защита общей работы',pale)+box(613,139,337,74,'Рекрутер и инженер|Отбор на позицию',pale)+line('M356 139H444','dash')+txt(400,117,'Отклик',14))
 return svg(354,
 box(400,30,360,52,'Руководитель площадки',ink,17,1)+line('M400 56V89')+
 box(400,120,348,62,'Руководитель службы Qubit|Решение по ходу пилота',pale,16,1)+
 line('M400 151V178M132 178H668M132 178V204M400 178V204M668 178V204')+
 box(132,244,251,80,'Набор и источники|Координатор|З1, З6')+
 box(400,244,251,80,'Методическая работа|Методист|З2, З5')+
 box(668,244,251,80,'Технологии и аналитика|Разработчик и аналитик|З3, З4, З6')+
 line('M132 284V313M400 284V313M668 284V313','dash')+
 box(400,331,786,36,'Студенты, кураторы учебных площадок. Работодатели участвуют по желанию',pale,16,1))
}
function practice(){
 return svg(122,
 event(20,61)+line('M36 61H72','a')+gate(95,61)+txt(49,16,'Отзыв есть?',14,1)+
 line('M95 38V28H157','a')+txt(127,16,'Да',14)+
 line('M95 84V94H157','a')+txt(127,109,'Нет',14)+
 box(252,28,190,49,'Учесть замечание|инженера',pale,15,0,9)+
 box(252,94,190,49,'Взять требование|из вакансии',pale,15,0,9)+
 line('M347 28H385V38','a')+line('M347 94H385V84','a')+gate(385,61)+
 line('M408 61H427','a')+box(492,61,130,68,'Студент|тренируется|с Кубитом',pale,15,0,9)+
 line('M557 61H578','a')+box(660,61,164,68,'Методист проверяет|навык на новой|задаче (К8)',pale,15,0,9)+
 line('M742 61H763','a')+event(779,61,'end'))
}
const diagrams={practice:practice(),tree:tree(),beforeContext:context(false),afterContext:context(true),beforeFlow:flow(false),afterFlow:flow(true),orgBefore:org(false),orgAfter:org(true)}
const file='docs/module-b.md'
const pages=read(file,'utf8').split(/^---\s*$/m)
if(pages.length!==10) throw Error('Проверьте нумерацию и ссылки на страницы')
mkdirSync('docs/diagrams',{recursive:true})
for(const [key,value] of Object.entries(diagrams))write('docs/diagrams/'+key+'.svg',value)
const html=pages.map((md,i)=>{
 const text=md.replace(/!\[.*?\]\(diagrams\/(\w+)\.svg\)/g,(_,name)=>diagrams[name].replaceAll('arrow',name+'arrow').replaceAll('open',name+'open'))
 return `<section><header>Qubit</header><article>${marked.parse(text)}</article><footer><span>Команда № 12 &nbsp; / &nbsp; Модуль Б. Проектирование</span><b>${i+1} / 10</b></footer></section>`
}).join('')
const browser=await chromium.launch({channel:'chrome'}).catch(()=>chromium.launch())
try{
 const page=await browser.newPage({offline:true})
 await page.emulateMedia({media:'print'})
 await page.setContent(`<!doctype html><html lang="ru"><meta charset="utf-8"><title>Команда № 12. Модуль Б. Проектирование Qubit</title><style>${read('scripts/module-b.css','utf8')}</style><body>${html}</body></html>`)
 const gaps=await page.evaluate(async()=>{
  await document.fonts.ready
  if(document.querySelectorAll('svg').length!==8)throw Error('Проверьте схемы')
  return Array.from(document.querySelectorAll('section'),s=>Math.floor(s.querySelector('footer').getBoundingClientRect().top-s.querySelector('article').getBoundingClientRect().bottom))
 })
 console.log('Запас до колонтитулов, px',gaps)
 if(Math.min(...gaps)<6)throw Error('Переполнение страницы')
 mkdirSync('dist',{recursive:true})
 await page.pdf({path:'dist/12-02.pdf',preferCSSPageSize:true,printBackground:true,tagged:true})
}finally{await browser.close()}
