# Деплой на Render (бесплатно, ~5 минут)

Это даёт постоянный публичный URL, который работает с любого устройства и
любой сети (мобильный интернет включительно) — так же, как у KaraFun.

## 1. Залить код на GitHub

```bash
cd C:\Users\karab\qr-remote-demo
git init
git add .
git commit -m "QR remote control demo"
```

Создайте пустой репозиторий на https://github.com/new (например `qr-remote-demo`,
можно приватный), затем:

```bash
git remote add origin https://github.com/<ваш-логин>/qr-remote-demo.git
git branch -M main
git push -u origin main
```

## 2. Создать Web Service на Render

1. Зайдите на https://render.com и зарегистрируйтесь (можно через GitHub — тогда
   репозиторий сразу будет виден).
2. **New +** → **Web Service** → выберите репозиторий `qr-remote-demo`.
3. Render сам подхватит настройки из `render.yaml`:
   - Build command: `npm install`
   - Start command: `node server.js`
   - План: **Free**
4. Нажмите **Create Web Service**. Деплой займёт 1–2 минуты.

## 3. Готово

Render выдаст постоянный адрес вида `https://qr-remote-demo-xxxx.onrender.com`.

Сервер сам подставит его в QR — ничего вручную настраивать не нужно
(`server.js` читает `RENDER_EXTERNAL_URL`, который Render передаёт
автоматически).

Откройте `https://qr-remote-demo-xxxx.onrender.com/host.html` на компьютере —
и отсканируйте QR любым телефоном, хоть на мобильном интернете, хоть в другом
городе.

## Нюанс бесплатного плана

Free-инстанс на Render засыпает после ~15 минут простоя и просыпается около
30–50 секунд при первом запросе. Для реального продакшена — платный план
($7/мес) без засыпания. Для теста/демо этого более чем достаточно.

## Альтернатива: Railway

Тот же процесс: https://railway.app → New Project → Deploy from GitHub repo.
Railway передаёт публичный домен через `RAILWAY_PUBLIC_DOMAIN` — если будете
использовать Railway вместо Render, добавьте это чтение в `getLanUrl()`
в `server.js`, либо просто вручную задайте переменную окружения
`PUBLIC_BASE_URL=https://<ваш-домен>.up.railway.app` в настройках сервиса.
