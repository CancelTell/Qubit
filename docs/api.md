# HTTP API учебной сборки

Запустите [сервер](development.md). Базовый адрес `http://127.0.0.1:3000`. У этой сборки нет авторизации. Для проверки используйте только вымышленные данные. Исполняемый контракт находится в [contracts.ts](../apps/api/src/contracts.ts), контрольные примеры в [тестах](../apps/api/test/api.test.ts).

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

## Ограничения

Тело JSON до 32 КиБ. Поле vacancyId до 80 символов. От 0 до 20 примеров, каждый содержит skill до 64 символов, contribution и check до 500 символов каждый. Строки с одними пробелами и дополнительные поля недопустимы.

| HTTP | Поле code | Что сделать |
|---|---|---|
| 400 | INVALID_INPUT | Проверить поля и формат JSON |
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
| /health, /ready | GET, status, mode, ai. Готовность проверяет соединение с PostgreSQL |
| /api/v1/assistant/turn | conversationId и requestId по 1–80 символов из букв ASCII, цифр, дефиса и подчёркивания. message до 500 символов. Необязательные screen=home, locale=ru-RU, allowAI, preferences |
| /api/v1/assistant/cancel | requestId действующего сеанса |
| /api/v1/sql | solution. Возвращает passed для ограниченной выборки в изолированной SQLite |
| /api/v1/profile | Пустой объект, только текущий пользователь. Возвращает version и сохранённые settings или portfolio |
| /api/v1/preview | version, operation из settings, portfolio, delete и value для сохранения. Возвращает ticket на 60 секунд |
| /api/v1/confirm | Одноразовый ticket того же сеанса, режима и версии |

Пример запроса

```json
{"conversationId":"c1","requestId":"r1","message":"Найди стажировку SQL","screen":"home","locale":"ru-RU","allowAI":false}
```

Ответ содержит requestId, mode (local или ai), text, emotion, до трёх cards с type и id, actions, requiresConfirmation, filters и при вызове модели tool. Карточки открываются через опубликованные записи state. Модель не выполняет запись. Ошибки содержат error и requestId. Код 400 соответствует неверным полям, 403 отказу в доступе, 409 конфликту версии или повтору запроса, 413 превышению размера, 429 ограничению частоты. Диалог живёт до 30 минут бездействия.

[Запуск и обновление](qubit-run.md)
