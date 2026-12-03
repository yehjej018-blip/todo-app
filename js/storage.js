/**
 * Хранилище задач в localStorage.
 * Отдельный модуль, чтобы логика сохранения не смешивалась с интерфейсом.
 */
const TodoStorage = (() => {
  const KEY = 'todo.items.v1';

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      const data = raw ? JSON.parse(raw) : [];
      return Array.isArray(data) ? data.filter(isValid) : [];
    } catch (err) {
      console.warn('Не удалось прочитать задачи:', err);
      return [];
    }
  }

  function save(items) {
    try {
      localStorage.setItem(KEY, JSON.stringify(items));
    } catch (err) {
      console.warn('Не удалось сохранить задачи:', err);
    }
  }

  function isValid(item) {
    return item && typeof item.id === 'string' && typeof item.title === 'string';
  }

  return { load, save };
})();
