import {DatabaseSync} from 'node:sqlite'
// Только проверенные общедоступные выдержки. Индекс целиком заменяется при старте.
const articles=[
 ['Регистрация заявка аккаунт','Для регистрации студента задайте логин и пароль от 12 до 128 символов. После создания аккаунта вход выполняется сразу. Кубит и календарь доступны и гостям.','apps/module-d/README.txt'],
 ['Импорт CSV шаблон','В разделе партнёра скачайте шаблон. Сохраняйте заголовки, разделитель и формат дат. Проверьте строки перед отправкой на модерацию.','docs/module-d/calendar/csv.md'],
 ['Неопределённые сроки даты','Смотрите исходный срок в карточке. Расчётные даты нужны для фильтров. Перед поездкой уточните дату у организатора.','docs/module-d.md'],
 ['Вклад пример проект','Опишите свою задачу, действие и результат. Добавьте способ повторить проверку. Пример работы сам по себе не подтверждает навык.','docs/product.md']
]
const db=new DatabaseSync(':memory:')
db.exec('CREATE VIRTUAL TABLE help USING fts5(title,body,source UNINDEXED)')
for(const row of articles)db.prepare('INSERT INTO help VALUES(?,?,?)').run(...row)
export function lookup(message){
 const words=message.toLowerCase().match(/[а-яёa-z0-9]{3,}/g)?.filter(x=>!['как','что','почему','для','такое','мне','это'].includes(x))
 if(!words?.length)return null
 const q=words.slice(0,8).map(x=>x.slice(0,5)+'*').join(' OR ')
 const a=db.prepare('SELECT * FROM help WHERE help MATCH ? ORDER BY rank LIMIT 1').get(q)
 if(!a)return null
 return {text:a.body+' Источник Qubit · 16.12.2026 · https://github.com/CancelTell/Qubit/blob/7e76d90/'+a.source,emotion:'focused',cards:[],actions:[],requiresConfirmation:false}
}
