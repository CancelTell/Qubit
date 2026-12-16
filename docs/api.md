# HTTP API учебной сборки

Запустите [сервер](development.md). Базовый адрес `http://127.0.0.1:3000`. Каталог и сравнение открыты. Для портфолио, черновиков и практики нужна сессия. Для проверки используйте только вымышленные данные. Исполняемый контракт находится в [contracts.ts](../apps/api/src/contracts.ts), контрольные примеры в [тестах](../apps/api/test/api.test.ts).

| Метод и путь | Результат |
|---|---|
| GET /health | 200 и поле status со значением ok. Показывает доступность процесса |
| GET /api/v1/vacancies | 200, source равен demo, массив items из трёх позиций. Ссылки example.org условные |
| POST /api/v1/matches | 200, совпадения и следующий шаг. Без сохранения портфолио и отправки отклика |

## Пример со стажировкой по базам данных

```sh
curl -sS http://127.0.0.1:3000/api/v1/vacancies
curl -sS http://127.0.0.1:3000/api/v1/matches \
  -H 'Content-Type: application/json' \
  -d '{"vacancyId":"demo-sql","examples":[{"skill":"SQL","contribution":"Нашёл дубли в реестре","check":"Сверил 10 уникальных номеров"}]}'
```

```json
{
  "source": "demo",
  "vacancyId": "demo-sql",
  "required": [{"skill":"SQL","exampleIndex":0}],
  "desired": [{"skill":"Docker","exampleIndex":null}],
  "next": {"action":"review_examples","skill":null}
}
```

Индекс 0 указывает на первый элемент examples. У Docker нет примера, но это пожелание. Если отправить пустой массив examples, сервер предложит add_example для SQL. При наличии примеров для всех обязательных требований сервер предлагает review_examples. Оценку компетенции в процентах из этих полей получить нельзя.

### Пустой профиль

При `POST /api/v1/matches` с `{"vacancyId":"demo-sql","examples":[]}` индексы обоих примеров равны `null`. Поле `next` содержит `{"action":"add_example","skill":"SQL"}`. Список работ нового владельца равен `[]`.

## Личная часть HTTP API

Перед `npm run dev` задайте `QUBIT_PILOT_USERS` как JSON-словарь вымышленных имён и учебных паролей в локальном окружении. Для прогона подойдут `{"anna":"alpha-123456","ivan":"bravo-123456"}`. По умолчанию словарь пуст. Сессии Fastify хранятся в памяти процесса, действуют до часа и отзываются при выходе или перезапуске. HTTP-клиент сохраняет cookie `qubit` с атрибутами HttpOnly и SameSite=Strict для `/api/v1`. Сервер слушает только loopback. Журнал запросов отключён.

Ниже пути относительно `/api/v1`. Вместо W и D подставьте идентификаторы из ответов. Тело передавайте как JSON, для операций без тела опустите Content-Type.

| Запрос | Пример тела | Ожидаемый результат |
|---|---|---|
| POST /session | `{"login":"anna","password":"alpha-123456"}` | `{"ok":true}` и новая cookie |
| GET /portfolio | — | `[]` при первом входе |
| POST /portfolio | `{"project":"Архив","skill":"SQL","contribution":"Удалены повторы","check":"Сверить 10 номеров","share":true}` | Работа W, версия 1 |
| GET /portfolio/W | — | Работа владельца |
| POST /drafts | `{"vacancyId":"demo-sql","selected":["W"]}` | Черновик D хранит копию работы и событие prepared |
| GET /drafts/D | — | `sent=false` до подтверждения |
| POST /drafts/D/events | `{"kind":"opened"}` | Открытие исходной площадки |
| POST /drafts/D/events | `{"kind":"sent"}` | Подтверждение отправки самим студентом |
| POST /practice | `{"vacancyId":"demo-sql"}` | Задание по требованию и новый контрольный набор |
| POST /practice | `{"vacancyId":"demo-sql","feedback":"Проверь SQL на дублях"}` | Основание feedback |
| PUT /portfolio/W | `{"project":"Архив","skill":"SQL","contribution":"Нашла повторы","check":"Сверить номера","share":false}` | Версия 2, дальнейший подбор запрещён |
| DELETE /portfolio/W | — | `{"ok":true}`, уже созданный черновик независим |
| DELETE /session | — | `{"ok":true}`, прежняя cookie больше не работает |

После `sent` разрешены `invited`, `interview`, `rejected`, `job` и `internship`. Автоматической отправки на площадки нет. Владелец берётся только из сессии, `share` разрешает включение в черновик и не открывает доступ другим пользователям.

`npm run openapi` валидирует и записывает OpenAPI 3.0.3 в `dist/openapi.json`. [Проверка контракта](../apps/api/test/openapi.test.ts) сопоставляет схему с ответами, [сценарий двух владельцев](../apps/api/test/journey.test.ts) проверяет отзыв доступа и изоляцию.

## Ограничения

Тело JSON до 32 КиБ. Поле vacancyId до 80 символов. От 0 до 20 примеров, каждый содержит skill до 64 символов, contribution и check до 500 символов каждый. Строки с одними пробелами и дополнительные поля недопустимы.

| HTTP | Поле code | Что сделать |
|---|---|---|
| 400 | INVALID_INPUT | Проверить поля и формат JSON |
| 401 | SESSION_REQUIRED | Проверить вход и срок сессии |
| 403 | SHARING_DISABLED | Исключить закрытую работу из черновика |
| 404 | NOT_FOUND | Проверить идентификатор и текущую учётную запись |
| 409 | CONFIRM_SEND_FIRST | Подтвердить фактическую отправку |
| 404 | VACANCY_NOT_FOUND | Заново запросить каталог и выбрать существующий id |
| 413 | BODY_TOO_LARGE | Уменьшить общий размер тела |
| 415 | UNSUPPORTED_MEDIA_TYPE | Использовать application/json |
| 500 | INTERNAL_ERROR | Воспроизвести на вымышленных данных и сообщить команде |

Новые необязательные поля ответа можно добавлять в v1. Удаление полей, смена типа или смысла требует отдельной версии и плана перехода.

## Сервер приложения Qubit

Команда `npm run qubit` запускает HTTP-сервер модуля Д. Его API используется в веб-интерфейсе и нативных сборках. Учебный Fastify выше запускается отдельно. Каталоги и идентификаторы раздельные.

Все запросы ниже кроме health и ready используют POST и application/json.
Первый запрос /api/state с пустым объектом открывает гостевой сеанс. В браузере сохраняется HttpOnly cookie qd с SameSite=Strict, в production также Secure. У разрешённых нативных origins вместо cookie используется заголовок X-Qubit-Session и последующий Authorization Bearer. Токен хранится в памяти процесса клиента. /api/login заменяет сеанс, /api/logout закрывает его, /api/v1/revoke отзывает сеансы пользователя.

| Путь | Поля и результат |
|---|---|
| /health, /ready | GET, status, mode, ai. В конфигурации с PostgreSQL готовность дополнительно проверяет соединение с БД |
| /api/v1/assistant/turn | conversationId и requestId по 1–80 символов из букв ASCII, цифр, дефиса и подчёркивания. message до 500 символов. Необязательные screen=home, locale=ru-RU, allowAI, preferences, context и recent |
| /api/v1/assistant/cancel | requestId действующего сеанса |
| /api/v1/sql | solution. Возвращает passed для ограниченной выборки в изолированной SQLite |
| /api/v1/profile | Пустой объект, только текущий пользователь. Возвращает version и сохранённые settings или portfolio |
| /api/v1/preview | version, operation из settings, portfolio, delete и value для сохранения. Возвращает ticket на 60 секунд |
| /api/v1/confirm | Одноразовый ticket того же сеанса, режима и версии |

Пример запроса

```json
{"conversationId":"c1","requestId":"r1","message":"Найди стажировку SQL","screen":"home","locale":"ru-RU","allowAI":false}
```

Ответ содержит requestId, mode (local или ai), text, emotion, до трёх cards с type и id, actions, requiresConfirmation, filters и context. Значение context нужно передать со следующим запросом для сохранения фильтров и ссылок на последние три результата. Отсутствие context начинает новый поиск. Карточки открываются через опубликованные записи state. Модель не выполняет запись. Ошибки содержат error и requestId. Код 400 соответствует неверным полям, 403 отказу в доступе, 409 конфликту версии или повтору запроса, 413 превышению размера, 429 ограничению частоты. Сервер использует requestId для защиты от повторов. Он не хранит текст диалога между запросами. Рабочий контекст находится на устройстве до 30 минут бездействия.

Поле `allowAI=true` доступно только владельцу `admin`. Другие пользователи получат 403. В поле `recent` разрешено до трёх объектов `{"question":"...","answer":"..."}`, до 300 и 350 символов соответственно. Общая длина тела запроса к помощнику ограничена 8192 кодовыми единицами UTF-16. При отсутствии согласия поле recent опустите. Параметры CLI задаёт сервис. При отсутствии ответа Sol вернётся `mode=local`.

[Запуск и обновление](qubit-run.md)
