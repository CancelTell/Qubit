Кубит для веб-приложения

Откройте index.html в браузере для просмотра. Кнопки переключают маленького Кубита внизу.
Для сайта скопируйте qubit.js и папку assets рядом с ним в public/qubit.
Добавьте в HTML

<script defer src="/qubit/qubit.js"></script>
<qubit-agent id="agent" state="listening" style="width: 96px"></qubit-agent>

Меняйте состояние из приложения после загрузки страницы

const agent = document.getElementById('agent')
agent.setAttribute('state', 'thinking')

listening   Слушает
thinking    Думает
focused     Сосредоточен
unsure      Сомневается
surprised   Удивлён
happy       Радуется

Все циклы повторяются до смены состояния. После короткой реакции приложение само
возвращает listening. Для статичной позы задайте атрибут paused, для возобновления
удалите его. При системном ограничении движения автоматически выбирается PNG.

Без компонента достаточно <img src="/qubit/assets/thinking.webp" width="96" alt="Кубит думает">
В таком случае выбор PNG при ограничении движения реализуйте на стороне приложения.
WebP с прозрачностью, 640 × 640, 60 кадров в секунду, цикл 4 секунды.
Внешние библиотеки, сеть и WebGL для воспроизведения не нужны.
