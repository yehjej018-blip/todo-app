// @ts-check
const { test, expect } = require('@playwright/test');

const labels = (page) => page.locator('.todo__label');

async function addTodo(page, text, priority) {
  if (priority) await page.locator(`input[name="priority"][value="${priority}"]`).check({ force: true });
  await page.fill('#new-todo', text);
  await page.press('#new-todo', 'Enter');
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test.describe('Добавление', () => {
  test('добавляет задачу и очищает поле', async ({ page }) => {
    await addTodo(page, 'Купить хлеб');
    await expect(labels(page)).toHaveText(['Купить хлеб']);
    await expect(page.locator('#new-todo')).toHaveValue('');
  });

  test('не добавляет пустую задачу', async ({ page }) => {
    await addTodo(page, '   ');
    await expect(page.locator('.todo')).toHaveCount(0);
    await expect(page.locator('#empty')).toBeVisible();
  });

  test('показывает приоритет', async ({ page }) => {
    await addTodo(page, 'Срочное', 'high');
    await expect(page.locator('.todo .chip--high')).toHaveText(/Высокий/);
  });
});

test.describe('Отметка и фильтры', () => {
  test.beforeEach(async ({ page }) => {
    for (const t of ['Первая', 'Вторая', 'Третья']) await addTodo(page, t);
  });

  test('отмечает задачу выполненной и обновляет счётчики', async ({ page }) => {
    await page.locator('.todo').filter({ hasText: 'Вторая' }).locator('.check').click();
    await expect(page.locator('.todo').filter({ hasText: 'Вторая' })).toHaveClass(/is-done/);
    await expect(page.locator('#count-active')).toHaveText('2');
    await expect(page.locator('#count-completed')).toHaveText('1');
  });

  test('фильтрует по маршрутам #/active и #/completed', async ({ page }) => {
    await page.locator('.todo').filter({ hasText: 'Первая' }).locator('.check').click();
    await page.click('a[href="#/active"]');
    await expect(labels(page)).toHaveCount(2);
    await expect(page).toHaveURL(/#\/active$/);
    await page.click('a[href="#/completed"]');
    await expect(labels(page)).toHaveText(['Первая']);
  });

  test('ищет по тексту', async ({ page }) => {
    await page.fill('#search', 'тре');
    await expect(labels(page)).toHaveText(['Третья']);
  });

  test('«Отметить все» отмечает все задачи', async ({ page }) => {
    await page.locator('#toggle-all').check();
    await expect(page.locator('#count-active')).toHaveText('0');
    await expect(page.locator('.progress__text strong')).toHaveText('Всё сделано!');
  });
});

test.describe('Редактирование и удаление', () => {
  test('редактирует двойным кликом, Enter сохраняет', async ({ page }) => {
    await addTodo(page, 'Старый текст');
    await labels(page).first().dblclick();
    const edit = page.locator('.todo__edit');
    await edit.fill('Новый текст');
    await edit.press('Enter');
    await expect(labels(page)).toHaveText(['Новый текст']);
  });

  test('Esc отменяет редактирование', async ({ page }) => {
    await addTodo(page, 'Не трогать');
    await labels(page).first().dblclick();
    await page.locator('.todo__edit').fill('Что-то другое');
    await page.locator('.todo__edit').press('Escape');
    await expect(labels(page)).toHaveText(['Не трогать']);
  });

  test('удаляет и восстанавливает через «Отменить»', async ({ page }) => {
    await addTodo(page, 'Удалить меня');
    await page.locator('.todo').hover();
    await page.locator('.todo__delete').click();
    await expect(page.locator('.todo')).toHaveCount(0);
    await page.click('#toast-undo');
    await expect(labels(page)).toHaveText(['Удалить меня']);
  });

  test('удаляет все выполненные', async ({ page }) => {
    await addTodo(page, 'A');
    await addTodo(page, 'B');
    await page.locator('.todo').filter({ hasText: 'A' }).locator('.check').click();
    await page.click('#clear-completed');
    await expect(labels(page)).toHaveText(['B']);
  });
});

test.describe('Сортировка, хранение, тема', () => {
  test('сортирует по приоритету', async ({ page }) => {
    await addTodo(page, 'Низкий', 'low');
    await addTodo(page, 'Высокий', 'high');
    await addTodo(page, 'Средний', 'medium');
    await page.selectOption('#sort', 'priority');
    await expect(labels(page)).toHaveText(['Высокий', 'Средний', 'Низкий']);
  });

  test('сохраняет задачи после перезагрузки', async ({ page }) => {
    await addTodo(page, 'Не потеряется');
    await page.reload();
    await expect(labels(page)).toHaveText(['Не потеряется']);
  });

  test('переключает и запоминает тёмную тему', async ({ page }) => {
    await page.click('#theme-toggle');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });

  test('горячая клавиша / ставит фокус в поле ввода', async ({ page, isMobile }) => {
    test.skip(isMobile, 'на телефоне нет клавиатуры');
    await page.locator('body').click({ position: { x: 5, y: 5 } });
    await page.keyboard.press('/');
    await expect(page.locator('#new-todo')).toBeFocused();
  });
});

test.describe('PWA', () => {
  test('регистрирует service worker и открывается офлайн', async ({ page, context }) => {
    await page.waitForFunction(async () => {
      const reg = await navigator.serviceWorker.getRegistration();
      return !!reg && !!reg.active;
    });
    await page.reload(); // теперь страницу контролирует SW
    await context.setOffline(true);
    await page.reload();
    await expect(page.locator('h1')).toBeVisible();
    await addTodo(page, 'Офлайн задача');
    await expect(labels(page)).toHaveText(['Офлайн задача']);
    await context.setOffline(false);
  });

  test('манифест подключён и корректен', async ({ page, request }) => {
    const href = await page.locator('link[rel="manifest"]').getAttribute('href');
    const res = await request.get('/' + href);
    expect(res.ok()).toBeTruthy();
    const manifest = await res.json();
    expect(manifest.display).toBe('standalone');
    expect(manifest.icons.some((i) => i.sizes === '512x512')).toBeTruthy();
  });

  test('нет ошибок в консоли', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.reload();
    await addTodo(page, 'Проверка');
    expect(errors).toEqual([]);
  });
});
