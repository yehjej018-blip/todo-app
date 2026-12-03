# Список задач (To-Do)

[![Tests](https://github.com/yehjej018-blip/todo-app/actions/workflows/tests.yml/badge.svg)](https://github.com/yehjej018-blip/todo-app/actions/workflows/tests.yml)
[![Deploy](https://github.com/yehjej018-blip/todo-app/actions/workflows/deploy.yml/badge.svg)](https://yehjej018-blip.github.io/todo-app/)
![PWA](https://img.shields.io/badge/PWA-офлайн-0fa89a)
![Vanilla JS](https://img.shields.io/badge/vanilla-JS-f7df1e)

Веб-приложение для ведения списка дел. Чистый HTML, CSS и JavaScript, без фреймворков и сборки. Данные хранятся в `localStorage`, поэтому после перезагрузки страницы ничего не теряется.

**Демо:** https://yehjej018-blip.github.io/todo-app/ (можно установить на телефон как приложение)

<p align="center"><img src="screenshots/demo.gif" alt="Демонстрация работы" width="340"></p>

## Возможности

**Базовое (по ТЗ)**
- добавление задачи (кнопка или Enter)
- отметка «выполнено» и снятие отметки
- удаление задачи
- сохранение в `localStorage`

**Сверху**
- редактирование: двойной клик по тексту или кнопка с карандашом; Enter сохраняет, Esc отменяет, пустой текст удаляет задачу
- приоритет (низкий, средний, высокий) и срок с подсветкой «сегодня» и «просрочено»
- фильтры «Все / Активные / Готово» с адресами `#/`, `#/active`, `#/completed`
- поиск с подсветкой совпадений
- сортировка: свой порядок, по приоритету, по сроку, сначала новые
- перетаскивание задач мышью и пальцем (Pointer Events)
- «Отметить все» и «Удалить выполненные»
- отмена удаления (кнопка в уведомлении или Ctrl+Z)
- прогресс выполнения
- светлая и тёмная тема (по умолчанию как в системе, выбор запоминается)
- синхронизация между открытыми вкладками
- плавные анимации: появление и схлопывание задач, перестановка (FLIP), рисование галочки и зачёркивания, переезжающая вкладка фильтра, счётчики, смена темы; при `prefers-reduced-motion` анимации отключаются
- иконки [Phosphor Icons](https://phosphoricons.com) (MIT)
- адаптивная вёрстка, доступность (aria-атрибуты, фокус с клавиатуры, `prefers-reduced-motion`)
- горячая клавиша `/` для быстрого ввода

**PWA**
- устанавливается на телефон и компьютер как приложение (манифест, иконки, ярлыки «Активные» и «Выполненные»)
- работает без интернета: Service Worker кэширует оболочку приложения (stale-while-revalidate)

| Светлая тема | Тёмная тема | Телефон |
|---|---|---|
| ![Светлая тема](screenshots/light.png) | ![Тёмная тема](screenshots/dark.png) | ![Мобильная версия](screenshots/mobile.png) |

## Запуск

Сборка не нужна. Склонировать репозиторий и открыть `index.html` в браузере:

```bash
git clone https://github.com/yehjej018-blip/todo-app.git
cd todo-app
# просто открыть index.html, или поднять локальный сервер:
python3 -m http.server 8000
```

## Тесты

36 end-to-end тестов на [Playwright](https://playwright.dev): добавление, отметка, фильтры, поиск, редактирование, удаление и отмена, сортировка, хранение, тема, офлайн-режим, отсутствие ошибок в консоли. Гоняются в двух профилях: десктопный Chrome и Pixel 7. В GitHub Actions запускаются на каждый push.

```bash
npm install
npx playwright install chromium
npm test
```

## Структура

```
todo-app/
├── index.html            разметка и шаблон задачи (<template>)
├── manifest.webmanifest  манифест PWA
├── sw.js                 Service Worker, офлайн-режим
├── icons/                иконки приложения
├── css/
│   └── style.css     стили, тема через CSS-переменные
├── js/
│   ├── storage.js    чтение и запись в localStorage
│   └── app.js        состояние, отрисовка, события
├── tests/
│   └── todo.spec.js  e2e-тесты Playwright
├── .github/workflows/
│   ├── tests.yml     тесты на каждый push
│   └── deploy.yml    автодеплой на GitHub Pages
└── screenshots/      скриншоты и демо для README
```

## Как устроено

- **Состояние** хранится в одном объекте `state` (задачи, фильтр, поиск, сортировка). Любое изменение идёт через `commit()`: сохранить в `localStorage` и перерисовать.
- **Отрисовка** через `<template>` и `cloneNode`, пользовательский текст вставляется только через `textContent`, так что XSS через название задачи невозможен.
- **События** навешаны делегированием на список, а не на каждую задачу.
- **Маршрутизация** по хэшу, как в [TodoMVC](https://github.com/tastejs/todomvc), откуда взято поведение редактирования и фильтров.
- **Список не перерисовывается целиком**: узлы задач переиспользуются по `id`, а перемещения анимируются техникой FLIP (запомнить позиции, применить изменения, плавно довести до новых мест).
- **Перетаскивание** написано на Pointer Events, поэтому работает и на телефоне (HTML5 Drag and Drop на тач-экранах не работает).

Формат задачи в `localStorage` (ключ `todo.items.v1`):

```json
{
  "id": "c1f5...",
  "title": "Сделать тестовое",
  "completed": false,
  "priority": "high",
  "due": "2026-12-04",
  "createdAt": 1764691200000
}
```

## Публикация на GitHub Pages

Деплой автоматический через GitHub Actions. Один раз включить: Settings → Pages → Source: `GitHub Actions`. После этого каждый push в `main` публикует сайт на `https://yehjej018-blip.github.io/todo-app/`.

## Лицензия

MIT
