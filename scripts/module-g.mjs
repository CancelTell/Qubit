import {readFileSync, mkdirSync} from 'node:fs'
import {marked} from 'marked'
import {chromium} from 'playwright-core'

const folder = 'docs/module-g/'
const pages = readFileSync(folder+'report.md','utf8').trim().split(/\n---\n/)
if(pages.length!==23) throw Error('Сверьте содержание и разрывы страниц')
const html = pages.map((md,i)=>{
 const n=i+1
 const section=n===1?'Омск   /   2026':n<8?'Программа и методика испытаний':n<14?'Техническое задание':n<23?'Инструкция пользователя':'Основания'
 const body=marked.parse(md).replace(/src="(ui\d+.png)"/g,(_,name)=>'src="data:image/png;base64,'+readFileSync(folder+name).toString('base64')+'"')
 return `<section class="p${n} ${n===8||n===9?'title':''} ${n>=3&&n<=7?'test':''}"><header>Qubit${n>9&&n<14?'<small>'+(n-8)+'<br>QUBIT.12.04.ТЗ</small>':''}</header><article>${body}</article><footer>Команда № 12 &nbsp; / &nbsp; ${section}<span>${n} &nbsp; / &nbsp; 23</span></footer></section>`
}).join('')
const browser=await chromium.launch({channel:'chrome'})
try{
 const page=await browser.newPage()
 await page.setContent(`<!doctype html><html lang="ru"><meta charset="utf-8"><title>Qubit. Модуль Г. Документирование | Команда № 12</title><style>
 @page{size:A4;margin:0}*{box-sizing:border-box}body{margin:0;color:#171717;font-family:"Times New Roman",serif}
 section{width:210mm;height:296.8mm;position:relative;padding:0 16mm;break-after:page}
 section:last-child{break-after:auto}header{height:24mm;font:italic 22pt/23mm "Times New Roman";text-align:center}
 small{position:absolute;right:16mm;top:6mm;font:10pt/1.26 Arial}
 footer{position:absolute;bottom:8mm;width:178mm;border-top:1px solid #aaa;padding-top:3mm;font:9.5pt Arial;color:#444}span{float:right}
 article{font-size:12.3pt;line-height:1.24;display:flow-root}
 h1,h2,h3,p,table,ol,ul,pre{margin:0 0 .62em}h1{font-size:1.85em;font-weight:normal;line-height:1.07}
 h2,h3{font-size:1.2em;line-height:1.1;margin:.9em 0 .36em}h3{font-size:1.07em}
 table{width:100%;border-collapse:collapse;font-size:.925em;line-height:1.19}
 th,td{padding:var(--pad, .55em) .48em;border-bottom:1px solid #c8c8c8;text-align:left;vertical-align:top}
 th{border-top:1.3px solid #333;border-bottom:1px solid #777;background:#f4f4f4}
 td:first-child{width:23%;font-weight:bold}td:first-child,th:first-child{padding-left:.2em}
 .test td:first-child{width:12%}.test td:nth-child(2){width:39%}.test td:last-child{width:49%}
 .p1 td:first-child,.p22 td:first-child{width:31%}.p1 td:last-child{width:14%}.p23 td:first-child{width:28%}
 ol,ul{padding-left:1.3em}li{margin-bottom:.38em}a{color:inherit;text-underline-offset:2px}
 img{width:100%;border:1px solid #ddd;display:block;margin:auto}
 .p14 img{height:44mm;width:auto;border:0}.p14 img[alt="Начало работы"]{height:39mm}
 .p17 img,.p18 img{width:78%}
 pre{background:#f5f5f5;padding:.75em;font: .84em/1.32 Menlo,monospace}
 .subtitle{font-size:1.28em;font-style:italic;margin:-.5em 0 1.5em}
 .title article{height:239mm;display:flex;flex-direction:column;justify-content:space-between;text-align:center;line-height:1.45}
 .title h1{margin:0}.sign{display:flex;justify-content:space-between;text-align:left}.approval{text-align:right}
 .p1 header{height:33mm;font-size:30pt;line-height:32mm}
 </style>${html}</html>`)
 console.log(await page.evaluate(async()=>{
  await document.fonts.ready
  return [...document.querySelectorAll('article')].map((a,i)=>{
   const limit=a.parentElement.querySelector('footer').getBoundingClientRect().top-10
   let size=12.6
   if(!a.closest('.title')) for(;size>9;size-=.1){
    a.style.fontSize=size+'pt'
    a.style.setProperty('--pad',Math.max(.32,.68-(12.6-size)*.19)+'em')
    if(a.getBoundingClientRect().bottom<=limit)break
   }
   if(a.scrollWidth>a.clientWidth+1||size<9.5) throw Error('Проверить лист '+(i+1))
   return [i+1,size.toFixed(1),Math.round(limit-a.getBoundingClientRect().bottom)]
  })
 }))
 mkdirSync('dist',{recursive:true})
 await page.pdf({path:'dist/12-04.pdf',preferCSSPageSize:true,printBackground:true,tagged:true,outline:true})
}finally{await browser.close()}
