# Обучающий ролик iki

Актуальна версия 2 (`web/index2.html`, `web/engine2.js`, `tools/timeline2.py`, `tools/audio2.py`, снимки `web/shots2*`). Собирается так же, как первая, с `VVER=2`. Версия 1 оставлена для истории.

Ролик 9:16 о том, что такое iki и как им пользоваться, в двух версиях: русской (68 с) и английской (63 с). Собран по формуле «Искра», ТЗ лежит в `TZ.md`. Готовые MP4 в git не кладутся.

Каждая сцена — HTML-страница, и каждый кадр вычисляется функцией времени `seek(t)` в `web/engine.js`. Из одного кода получается любой кадр, поэтому правка — это изменение одной строки таблицы событий и повторный рендер одной сцены.

## Сборка

```bash
npm i                                     # three.js и шрифты
pip install piper-tts                     # голос; модели Piper (sherpa-onnx tts-models на GitHub) положить в voices/
python3 tools/tts.py ruslan-medium 0.95 vo/ruslan-medium/01.wav "текст"   # каждая строка из vo/lines.tsv
python3 tools/timeline.py ru              # тайминг от голоса → web/timeline.js, timeline.json
node tools/stills.cjs st 1.0 15.9         # стоп-кадры для проверки
node tools/render.cjs 1,2,3,4,5,6,7,8,9,10,11,12,13   # по mp4 на сцену в out/scenes
python3 tools/audio.py vo/ruslan-medium out/sfx.json timeline.json out/mix.wav
```

Склейка: concat `-c copy` по `out/scenes`, звук добавляется отдельно с `-c:v copy` и `loudnorm=I=-14:TP=-1.5`.

Английская версия:
- голос `en_US-ryan-high`, строки в `vo/lines_en.tsv`;
- `python3 tools/timeline.py en`;
- `VLANG=en` перед `stills.cjs` и `render.cjs`;
- выход — в `out-en/`.

## Где что

- `web/engine.js`:
  - таблицы событий — поза телефона, экраны, курсор, подсветки, заголовки, звуки;
  - сцены;
  - тексты на двух языках через `T(ru, en)`.
- `web/shots`, `web/shots-en`:
  - настоящие экраны приложения ×3 на синтетических пользователях;
  - в демо-снимках вырезана строка демо-кнопок.
- `tools/timeline.py` — фразы субтитров по паузам в голосе.
- `tools/audio.py` — синтез музыки 104 BPM и звуков событий, ducking под голос.

## Правила проекта, которые действуют и здесь

- Ни слова о методике и расчёте.
- Без обещаний результата.
- Голос — нейтральный синтез, голос партнёра не клонируется.
- Только синтетические данные.
