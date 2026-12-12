// Share only calculator values: no form fields or personal contact data.
(() => {
  const calculator = document.getElementById('calculator');
  const ranges = [...calculator.querySelectorAll('input[type="range"]')];
  const status = document.getElementById('calc-share-status');
  const fallback = document.getElementById('calc-share-fallback');
  const linkInput = document.getElementById('calc-share-url');
  const currentURL = new URL(location.href);

  function calculationURL() {
    // Drop unrelated query parameters; explicitly allow only known numeric controls.
    const url = new URL(location.pathname, location.origin);
    url.searchParams.set('calc', '1');
    ranges.forEach(input => url.searchParams.set('bk_' + input.id, input.value));
    url.hash = 'calculator';
    return url.href;
  }

  if (currentURL.searchParams.get('calc') === '1') {
    let restored = 0;
    ranges.forEach(input => {
      const raw = currentURL.searchParams.get('bk_' + input.id);
      // Ignore empty, non-numeric and out-of-range values in edited links.
      if (raw === null || raw.trim() === '') return;
      const value = Number(raw);
      if (!Number.isFinite(value) || value < Number(input.min) || value > Number(input.max)) return;
      input.value = String(value);
      input.dispatchEvent(new Event('input', {bubbles: true}));
      restored++;
    });
    if (restored) status.textContent = 'Параметры расчёта восстановлены из ссылки. Можно изменить их под свой проект.';
  }

  function invalidateShare() {
    status.textContent = '';
    fallback.hidden = true;
    linkInput.value = '';
  }
  calculator.addEventListener('input', event => {
    if (event.target.matches('input[type="range"], .number-input')) invalidateShare();
  });
  calculator.querySelectorAll('[data-plan]').forEach(button => button.addEventListener('click', invalidateShare));

  document.getElementById('share-calculation').addEventListener('click', async () => {
    const url = calculationURL();
    try {
      await navigator.clipboard.writeText(url);
      fallback.hidden = true;
      linkInput.value = '';
      status.textContent = 'Ссылка скопирована. Сохраните её или отправьте партнёру.';
    } catch {
      linkInput.value = url;
      fallback.hidden = false;
      status.textContent = 'Скопируйте ссылку из поля ниже.';
      linkInput.focus();
      linkInput.select();
    }
  });

  document.getElementById('download-calculation').addEventListener('click', () => {
    const lines = ['BIOKERA — расчёт кабинета', 'Дата: ' + new Date().toLocaleDateString('ru-RU'), '', 'Параметры:'];
    ranges.forEach(input => {
      lines.push(calculator.querySelector('label[for="' + input.id + '"]').textContent + ': ' + document.getElementById('out-' + input.id).textContent);
    });
    lines.push('', 'Результаты:');
    const results = {
      revenue: 'Выручка от услуг', singletotal: 'Разовые сеансы', subtotal: 'Абонементы',
      goodstotal: 'Валовая прибыль от товаров', costtotal: 'Постоянные и рекламные расходы',
      taxtotal: 'Налог по выбранной модели', profit: 'Расчётный результат за месяц',
      utilization: 'Загрузка оборудования', payback: 'Ориентир окупаемости'
    };
    Object.entries(results).forEach(([id, label]) => lines.push(label + ': ' + document.getElementById(id).textContent));
    lines.push(document.getElementById('capacitywarning').textContent);
    lines.push('', 'Как считается результат:', calculator.querySelector('.calc-footnote p').textContent);
    lines.push('', 'Открыть и изменить расчёт:', calculationURL());
    const url = URL.createObjectURL(new Blob([lines.join('\n')], {type: 'text/plain;charset=utf-8'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'BIOKERA-raschet.txt';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status.textContent = 'Расчёт сохранён: параметры, результаты и ссылка для возвращения к своим цифрам.';
  });
})();
