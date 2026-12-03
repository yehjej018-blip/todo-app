/**
 * Список задач.
 * Поведение по мотивам TodoMVC (github.com/tastejs/todomvc):
 * маршруты #/, #/active, #/completed, редактирование двойным кликом,
 * Enter сохраняет, Esc отменяет, пустой текст удаляет задачу.
 * Сверху: приоритеты, сроки, поиск, сортировка, перетаскивание,
 * отмена удаления и тёмная тема.
 */
(() => {
  'use strict';

  // ---------- Состояние ----------
  const state = {
    todos: TodoStorage.load(),
    filter: 'all',
    query: '',
    sort: localStorage.getItem('todo.sort') || 'manual',
  };

  const PRIORITY_LABEL = { low: 'Низкий', medium: 'Средний', high: 'Высокий' };
  const PRIORITY_WEIGHT = { high: 0, medium: 1, low: 2 };
  // Иконка Phosphor «calendar-blank» для срока задачи
  const CALENDAR_ICON = '<svg class="ph" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><rect x="40" y="40" width="176" height="176" rx="8" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="16"/><line x1="176" y1="24" x2="176" y2="56" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="16"/><line x1="80" y1="24" x2="80" y2="56" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="16"/><line x1="40" y1="88" x2="216" y2="88" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="16"/></svg>';
  const RING_LENGTH = 2 * Math.PI * 18; // длина окружности прогресса

  // ---------- DOM ----------
  const $ = (sel) => document.querySelector(sel);
  const el = {
    list: $('#todo-list'),
    template: $('#todo-template'),
    composer: $('#composer'),
    input: $('#new-todo'),
    due: $('#new-due'),
    search: $('#search'),
    sort: $('#sort'),
    toggleAll: $('#toggle-all'),
    listHead: $('#list-head'),
    empty: $('#empty'),
    emptyText: $('#empty-text'),
    footer: $('#footer'),
    footerLeft: $('#footer-left'),
    clearCompleted: $('#clear-completed'),
    countAll: $('#count-all'),
    countActive: $('#count-active'),
    countCompleted: $('#count-completed'),
    progressBar: $('#progress-bar'),
    progressPct: $('#progress-pct'),
    progressTitle: $('#progress-title'),
    progressSub: $('#progress-sub'),
    themeToggle: $('#theme-toggle'),
    today: $('#today'),
    toast: $('#toast'),
    toastText: $('#toast-text'),
    toastUndo: $('#toast-undo'),
    toastBar: $('#toast-bar'),
    pill: $('#filters-pill'),
    progress: $('.progress'),
  };

  // ---------- Утилиты ----------
  const uid = () =>
    (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

  const todayISO = () => {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 10);
  };

  function plural(n, one, few, many) {
    const mod10 = n % 10, mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) return one;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return few;
    return many;
  }

  const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Перезапуск CSS-анимации на элементе
  function restartAnimation(node, cls) {
    if (cls) {
      node.classList.remove(cls);
      void node.offsetWidth; // принудительный reflow, чтобы анимация стартовала заново
      node.classList.add(cls);
      return;
    }
    node.style.animation = 'none';
    void node.offsetWidth;
    node.style.animation = '';
  }

  // Плавное изменение числа (для процента выполнения)
  function animateNumber(node, from, to, suffix = '') {
    if (REDUCED || from === to) { node.textContent = to + suffix; return; }
    const start = performance.now();
    const duration = 500;
    const step = (now) => {
      const p = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      node.textContent = Math.round(from + (to - from) * eased) + suffix;
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // Анимация схлопывания задач перед удалением
  function animateOut(nodes) {
    return new Promise((resolve) => {
      if (REDUCED || !nodes.length) { resolve(); return; }
      nodes.forEach((li) => { li.style.height = li.offsetHeight + 'px'; });
      void nodes[0].offsetWidth;
      nodes.forEach((li, i) => {
        li.style.transitionDelay = `${Math.min(i * 40, 200)}ms`;
        li.classList.add('is-removing');
        li.style.height = '0px';
      });
      setTimeout(resolve, 320 + Math.min(nodes.length * 40, 200));
    });
  }

  function formatDue(iso) {
    const today = todayISO();
    const diff = Math.round((new Date(iso) - new Date(today)) / 86400000);
    if (diff === 0) return { text: 'Сегодня', cls: 'due--today' };
    if (diff === 1) return { text: 'Завтра', cls: '' };
    if (diff === -1) return { text: 'Вчера', cls: 'due--overdue' };
    const text = new Date(iso + 'T00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
    return { text: diff < 0 ? `Просрочено · ${text}` : text, cls: diff < 0 ? 'due--overdue' : '' };
  }

  // Подсветка совпадений поиска без innerHTML с пользовательским текстом
  function fillHighlighted(node, text, query) {
    node.textContent = '';
    if (!query) { node.textContent = text; return; }
    const lower = text.toLowerCase();
    const q = query.toLowerCase();
    let i = 0;
    let idx;
    while ((idx = lower.indexOf(q, i)) !== -1) {
      node.append(text.slice(i, idx));
      const mark = document.createElement('mark');
      mark.textContent = text.slice(idx, idx + q.length);
      node.append(mark);
      i = idx + q.length;
    }
    node.append(text.slice(i));
  }

  // ---------- Операции с задачами ----------
  function commit() {
    TodoStorage.save(state.todos);
    render();
  }

  function addTodo(title, priority, due) {
    state.todos.unshift({
      id: uid(),
      title,
      completed: false,
      priority,
      due: due || null,
      createdAt: Date.now(),
    });
    commit();
  }

  function updateTodo(id, patch) {
    const todo = state.todos.find((t) => t.id === id);
    if (!todo) return;
    Object.assign(todo, patch);
    commit();
  }

  let lastDeleted = null;
  let toastTimer = null;

  function removeTodos(ids, message) {
    const removed = [];
    state.todos = state.todos.filter((t, index) => {
      if (ids.includes(t.id)) { removed.push({ todo: t, index }); return false; }
      return true;
    });
    if (!removed.length) return;
    lastDeleted = removed;
    commit();
    showToast(message);
  }

  function undoDelete() {
    if (!lastDeleted) return;
    lastDeleted
      .sort((a, b) => a.index - b.index)
      .forEach(({ todo, index }) => state.todos.splice(Math.min(index, state.todos.length), 0, todo));
    lastDeleted = null;
    hideToast();
    commit();
  }

  function showToast(text) {
    el.toastText.textContent = text;
    el.toast.classList.remove('is-leaving');
    el.toast.hidden = false;
    restartAnimation(el.toast);
    restartAnimation(el.toastBar);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, 5000);
  }

  function hideToast() {
    lastDeleted = null;
    clearTimeout(toastTimer);
    if (el.toast.hidden) return;
    el.toast.classList.add('is-leaving');
    setTimeout(() => {
      if (el.toast.classList.contains('is-leaving')) el.toast.hidden = true;
    }, REDUCED ? 0 : 250);
  }

  // ---------- Выборка для отображения ----------
  function visibleTodos() {
    let items = state.todos.filter((t) => {
      if (state.filter === 'active' && t.completed) return false;
      if (state.filter === 'completed' && !t.completed) return false;
      if (state.query && !t.title.toLowerCase().includes(state.query.toLowerCase())) return false;
      return true;
    });

    if (state.sort === 'priority') {
      items = [...items].sort((a, b) => PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority]);
    } else if (state.sort === 'due') {
      items = [...items].sort((a, b) => (a.due || '9999') .localeCompare(b.due || '9999'));
    } else if (state.sort === 'created') {
      items = [...items].sort((a, b) => b.createdAt - a.createdAt);
    }
    return items;
  }

  const canDrag = () => state.sort === 'manual' && !state.query;

  // ---------- Отрисовка ----------
  function render() {
    const items = visibleTodos();
    const total = state.todos.length;
    const done = state.todos.filter((t) => t.completed).length;
    const active = total - done;

    // Список
    el.list.classList.toggle('no-drag', !canDrag());
    renderList(items);

    // Пустое состояние
    el.empty.hidden = items.length > 0;
    if (!items.length) {
      el.emptyText.textContent = state.query
        ? 'Ничего не найдено'
        : total === 0
          ? 'Пока пусто. Добавь первую задачу!'
          : state.filter === 'completed'
            ? 'Выполненных задач пока нет'
            : 'Все задачи выполнены. Красота!';
    }

    // Счётчики (с «подпрыгиванием» при изменении)
    setCount(el.countAll, total);
    setCount(el.countActive, active);
    setCount(el.countCompleted, done);
    el.listHead.hidden = total === 0;
    el.footer.hidden = total === 0;
    el.toggleAll.checked = total > 0 && active === 0;
    el.footerLeft.textContent = `${active} ${plural(active, 'задача осталась', 'задачи осталось', 'задач осталось')}`;
    el.clearCompleted.hidden = done === 0;

    // Прогресс
    const pct = total ? Math.round((done / total) * 100) : 0;
    el.progressBar.style.strokeDasharray = RING_LENGTH;
    el.progressBar.style.strokeDashoffset = RING_LENGTH * (1 - pct / 100);
    animateNumber(el.progressPct, prevPct, pct, '%');
    if (pct === 100 && prevPct !== 100 && !firstRender) restartAnimation(el.progress, 'is-complete');
    prevPct = pct;

    let title;
    if (total === 0) {
      title = 'Начнём?';
      el.progressSub.textContent = 'Добавь первую задачу';
    } else if (active === 0) {
      title = 'Всё сделано!';
      el.progressSub.textContent = `${done} из ${total} выполнено`;
    } else {
      title = pct >= 50 ? 'Отличный темп' : 'В процессе';
      el.progressSub.textContent = `${done} из ${total} выполнено`;
    }
    if (el.progressTitle.textContent !== title) {
      el.progressTitle.textContent = title;
      if (!firstRender) restartAnimation(el.progressTitle, 'swap');
    }

    // Активный фильтр
    document.querySelectorAll('.filters__link').forEach((a) => {
      const on = a.dataset.filter === state.filter;
      a.classList.toggle('is-active', on);
      a.setAttribute('aria-current', on ? 'page' : 'false');
    });
    movePill();
    firstRender = false;
  }

  let prevPct = 0;
  let firstRender = true;

  function setCount(node, value) {
    const text = String(value);
    if (node.textContent === text) return;
    node.textContent = text;
    if (!firstRender) restartAnimation(node, 'bump');
  }

  // Плашка активного фильтра переезжает под выбранную вкладку
  function movePill() {
    const active = document.querySelector('.filters__link.is-active');
    if (!active) return;
    el.pill.style.width = active.offsetWidth + 'px';
    el.pill.style.transform = `translateX(${active.offsetLeft}px)`;
  }
  window.addEventListener('resize', movePill);

  // ---------- Список с переиспользованием узлов и FLIP-анимацией ----------
  const nodes = new Map(); // id задачи -> <li>

  function renderList(items) {
    // First: запоминаем, где задачи стояли до изменения
    const before = new Map();
    nodes.forEach((li, id) => before.set(id, li.getBoundingClientRect().top));

    // Убираем узлы, которых больше не видно
    const keep = new Set(items.map((t) => t.id));
    nodes.forEach((li, id) => {
      if (!keep.has(id)) { li.remove(); nodes.delete(id); }
    });

    // Создаём новые, обновляем существующие, расставляем по порядку
    items.forEach((todo, i) => {
      let li = nodes.get(todo.id);
      if (!li) {
        li = el.template.content.firstElementChild.cloneNode(true);
        nodes.set(todo.id, li);
        if (!REDUCED) {
          li.classList.add('is-new');
          li.style.setProperty('--delay', firstRender ? `${Math.min(i * 50, 400)}ms` : '0ms');
          li.addEventListener('animationend', function done(e) {
            if (e.target !== li) return;
            li.classList.remove('is-new');
            li.removeEventListener('animationend', done);
          });
        }
      }
      updateItem(li, todo);
      // Двигаем узел, только если он не на своём месте (иначе слетает фокус)
      const current = el.list.children[i];
      if (current !== li) el.list.insertBefore(li, current || null);
    });

    if (REDUCED) return;

    // Last + Invert + Play: плавно переносим задачи на новые места.
    // transition отключаем только у тех, кого двигаем, чтобы не сбить
    // остальные плавные переходы (цвет, фон при отметке и т.д.)
    const touched = new Set();
    nodes.forEach((li) => {
      if (li.style.transform) { li.style.transition = 'none'; li.style.transform = ''; touched.add(li); }
    });
    nodes.forEach((li, id) => {
      if (!before.has(id)) return;
      const dy = before.get(id) - li.getBoundingClientRect().top;
      if (Math.abs(dy) < 1) return;
      li.style.transition = 'none';
      li.style.transform = `translateY(${dy}px)`;
      touched.add(li);
    });
    if (!touched.size) return;
    void el.list.offsetHeight;
    touched.forEach((li) => {
      li.style.transition = 'transform .45s cubic-bezier(.22, 1, .36, 1)';
      li.style.transform = '';
      setTimeout(() => { if (!li.style.transform) li.style.transition = ''; }, 460);
    });
  }

  function updateItem(li, todo) {
    li.dataset.id = todo.id;
    li.classList.toggle('is-done', todo.completed);

    const toggle = li.querySelector('.todo__toggle');
    if (toggle.checked !== todo.completed) toggle.checked = todo.completed;
    toggle.setAttribute('aria-label', `Отметить «${todo.title}»`);

    if (!li.classList.contains('is-editing')) {
      fillHighlighted(li.querySelector('.todo__label'), todo.title, state.query);
    }

    const meta = li.querySelector('.todo__meta');
    meta.textContent = '';
    if (todo.priority && todo.priority !== 'low') {
      const chip = document.createElement('span');
      chip.className = `chip chip--${todo.priority}`;
      chip.textContent = PRIORITY_LABEL[todo.priority];
      meta.append(chip);
    }
    if (todo.due) {
      const info = formatDue(todo.due);
      const due = document.createElement('span');
      due.className = `due ${info.cls}`;
      due.innerHTML = CALENDAR_ICON;
      due.append(info.text);
      meta.append(due);
    }
  }

  // ---------- Редактирование ----------
  function startEdit(li) {
    const todo = state.todos.find((t) => t.id === li.dataset.id);
    if (!todo) return;
    li.classList.add('is-editing');
    const input = li.querySelector('.todo__edit');
    input.value = todo.title;
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  }

  function finishEdit(li, save) {
    if (!li.classList.contains('is-editing')) return;
    li.classList.remove('is-editing');
    const id = li.dataset.id;
    if (!save) { render(); return; }
    li.querySelector('.todo__label').textContent = li.querySelector('.todo__edit').value.trim();
    const value = li.querySelector('.todo__edit').value.trim();
    if (value) updateTodo(id, { title: value });
    else animateOut([li]).then(() => removeTodos([id], 'Задача удалена'));
  }

  // ---------- События ----------
  el.composer.addEventListener('submit', (e) => {
    e.preventDefault();
    const title = el.input.value.trim();
    if (!title) return;
    const priority = el.composer.querySelector('input[name="priority"]:checked').value;
    addTodo(title, priority, el.due.value);
    el.input.value = '';
    el.due.value = '';
    el.input.focus();
  });

  // Делегирование событий на список
  el.list.addEventListener('change', (e) => {
    if (!e.target.classList.contains('todo__toggle')) return;
    const id = e.target.closest('.todo').dataset.id;
    updateTodo(id, { completed: e.target.checked });
  });

  el.list.addEventListener('click', (e) => {
    const li = e.target.closest('.todo');
    if (!li) return;
    if (e.target.closest('.todo__delete')) {
      const id = li.dataset.id;
      animateOut([li]).then(() => removeTodos([id], 'Задача удалена'));
    } else if (e.target.closest('.todo__edit-btn')) {
      startEdit(li);
    }
  });

  el.list.addEventListener('dblclick', (e) => {
    const text = e.target.closest('.todo__text');
    if (text) startEdit(text.closest('.todo'));
  });

  el.list.addEventListener('keydown', (e) => {
    if (!e.target.classList.contains('todo__edit')) return;
    const li = e.target.closest('.todo');
    if (e.key === 'Enter') finishEdit(li, true);
    if (e.key === 'Escape') finishEdit(li, false);
  });

  el.list.addEventListener('focusout', (e) => {
    if (e.target.classList.contains('todo__edit')) finishEdit(e.target.closest('.todo'), true);
  });

  el.toggleAll.addEventListener('change', () => {
    const value = el.toggleAll.checked;
    state.todos.forEach((t) => { t.completed = value; });
    commit();
  });

  el.clearCompleted.addEventListener('click', () => {
    const ids = state.todos.filter((t) => t.completed).map((t) => t.id);
    const visible = ids.map((id) => nodes.get(id)).filter(Boolean);
    animateOut(visible).then(() => removeTodos(ids, `${plural(ids.length, 'Удалена', 'Удалены', 'Удалено')} ${ids.length} ${plural(ids.length, 'задача', 'задачи', 'задач')}`));
  });

  el.search.addEventListener('input', () => {
    state.query = el.search.value.trim();
    render();
  });

  el.sort.value = state.sort;
  el.sort.addEventListener('change', () => {
    state.sort = el.sort.value;
    localStorage.setItem('todo.sort', state.sort);
    render();
  });

  el.toastUndo.addEventListener('click', undoDelete);

  el.themeToggle.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    localStorage.setItem('todo.theme', next);
  });

  // Горячие клавиши: "/" фокус на поле ввода, Ctrl/Cmd+Z отмена удаления
  document.addEventListener('keydown', (e) => {
    const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName);
    if (e.key === '/' && !typing) { e.preventDefault(); el.input.focus(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !typing && lastDeleted) {
      e.preventDefault();
      undoDelete();
    }
  });

  // Маршрутизация по хэшу, как в TodoMVC
  function applyRoute() {
    const hash = location.hash.replace('#/', '');
    state.filter = hash === 'active' || hash === 'completed' ? hash : 'all';
    render();
  }
  window.addEventListener('hashchange', applyRoute);

  // Синхронизация между вкладками
  window.addEventListener('storage', (e) => {
    if (e.key === 'todo.items.v1') { state.todos = TodoStorage.load(); render(); }
  });

  // ---------- Перетаскивание (мышь и палец, через Pointer Events) ----------
  let drag = null;

  el.list.addEventListener('pointerdown', (e) => {
    const handle = e.target.closest('.todo__handle');
    if (!handle || !canDrag()) return;
    const li = handle.closest('.todo');
    e.preventDefault();
    handle.setPointerCapture(e.pointerId);

    const items = [...el.list.children];
    drag = {
      li,
      handle,
      startY: e.clientY,
      items,
      rects: items.map((n) => n.getBoundingClientRect()),
      from: items.indexOf(li),
      to: items.indexOf(li),
    };
    li.classList.add('is-dragging');
    el.list.classList.add('is-sorting');
  });

  el.list.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dy = e.clientY - drag.startY;
    drag.li.style.transform = `translateY(${dy}px)`;

    const { rects, from } = drag;
    const center = rects[from].top + rects[from].height / 2 + dy;
    let to = from;
    rects.forEach((r, i) => {
      const mid = r.top + r.height / 2;
      if (i < from && center < mid) to = Math.min(to, i);
      if (i > from && center > mid) to = Math.max(to, i);
    });
    drag.to = to;

    const shift = rects[from].height + 6;
    drag.items.forEach((node, i) => {
      if (node === drag.li) return;
      let offset = 0;
      if (from < to && i > from && i <= to) offset = -shift;
      if (from > to && i >= to && i < from) offset = shift;
      node.style.transform = offset ? `translateY(${offset}px)` : '';
    });
  });

  function endDrag() {
    if (!drag) return;
    const { from, to, items } = drag;
    // Трансформации не сбрасываем: FLIP в render() плавно доведёт задачи до мест
    el.list.classList.remove('is-sorting');
    drag.li.classList.remove('is-dragging');

    if (from === to) {
      render();
    } else {
      // Переставляем в общем массиве, учитывая, что виден может быть не весь список
      const ids = items.map((n) => n.dataset.id);
      const [moved] = ids.splice(from, 1);
      ids.splice(to, 0, moved);
      const visibleSet = new Set(ids);
      const queue = ids.map((id) => state.todos.find((t) => t.id === id));
      state.todos = state.todos.map((t) => (visibleSet.has(t.id) ? queue.shift() : t));
      commit();
    }
    drag = null;
  }
  el.list.addEventListener('pointerup', endDrag);
  el.list.addEventListener('pointercancel', endDrag);

  // ---------- PWA: офлайн-режим и установка ----------
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch((err) => console.warn('SW не зарегистрирован:', err));
    });
  }

  // ---------- Старт ----------
  document.fonts && document.fonts.ready.then(movePill);
  el.today.textContent = new Date().toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
  applyRoute();
})();
