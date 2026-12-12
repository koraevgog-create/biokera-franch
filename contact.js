// Prepare an enquiry for the selected goal. The visitor sends it in their messenger.
(() => {
  const form = document.getElementById('leadform');
  const interest = document.getElementById('lead-interest');
  const formatGroup = document.getElementById('lead-format-group');
  const productGroup = document.getElementById('lead-product-group');
  const format = document.getElementById('lead-format');
  const product = document.getElementById('lead-product');
  const status = document.getElementById('formstatus');
  const actions = document.getElementById('lead-actions');
  const preview = document.getElementById('request-preview');
  const calculator = document.getElementById('calculator');
  const interests = {
    opening: 'Открытие кабинета с сопровождением',
    support: 'Открытие через соцконтракт',
    equipment: 'Оборудование и его продажа',
    partner: 'Хочу обсудить сотрудничество'
  };
  let includeCalculation = false;
  let request = '';

  function invalidate() {
    request = '';
    preview.value = '';
    actions.hidden = true;
    status.textContent = '';
    document.getElementById('telegramrequest').href = 'https://t.me/RustUst';
  }

  function updateGoal() {
    const equipment = interest.value === interests.equipment;
    const opening = [interests.opening, interests.support].includes(interest.value);
    formatGroup.hidden = !opening;
    productGroup.hidden = !equipment;
    // Hidden fields cannot accidentally leak a previous goal into the message.
    format.disabled = !opening;
    product.disabled = !equipment;
    document.getElementById('lead-quantity').disabled = !equipment;
    document.getElementById('lead-budget-field').hidden = !opening;
    form.elements.budget.disabled = !opening;
    document.getElementById('lead-city-label').textContent = equipment ? 'Город доставки' : opening ? 'Город открытия' : 'Ваш город';
    if (!opening) includeCalculation = false;
    document.getElementById('lead-calculation-note').hidden = !includeCalculation;
    invalidate();
  }

  function setFormat(value) {
    includeCalculation = false;
    document.getElementById('lead-calculation-note').hidden = true;
    format.value = value;
    form.querySelectorAll('[data-format]').forEach(button => {
      const selected = button.dataset.format === value;
      button.classList.toggle('selected', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
    invalidate();
  }

  form.querySelectorAll('[data-format]').forEach(button => button.addEventListener('click', () => setFormat(button.dataset.format)));
  interest.addEventListener('change', updateGoal);
  document.querySelectorAll('a[href="#contact"]').forEach(link => link.addEventListener('click', () => {
    const preset = calculator.querySelector('[data-plan].selected');
    const presetFormats = {mini: 'Мини-кабинет', standard: 'Стандартный кабинет', center: 'Оздоровительный центр'};
    const beds = Number(document.getElementById('bedcount').value);
    const customFormat = beds === 1 ? presetFormats.mini : beds === 2 ? presetFormats.standard : presetFormats.center;
    const formatName = link.dataset.formatChoice || (link.closest('#calculator') ? (preset ? presetFormats[preset.dataset.plan] : customFormat) : null);
    if (formatName) setFormat(formatName);
    if (link.dataset.interest) interest.value = link.dataset.interest;
    else if (formatName || link.closest('#calculator')) interest.value = interests.opening;
    if (link.dataset.product) product.value = link.dataset.product;
    includeCalculation = Boolean(link.closest('#calculator'));
    updateGoal();
  }));

  form.addEventListener('input', invalidate);
  form.addEventListener('change', invalidate);
  // A prepared message must not retain an outdated financial scenario.
  calculator.addEventListener('input', () => { if (includeCalculation) invalidate(); });
  calculator.querySelectorAll('[data-plan]').forEach(button => button.addEventListener('click', () => { if (includeCalculation) invalidate(); }));

  form.addEventListener('submit', event => {
    event.preventDefault();
    // Native required validation also rejects fields containing only spaces.
    const required = [...form.querySelectorAll('input[required]')];
    required.forEach(input => input.setCustomValidity(input.value.trim() ? '' : 'Заполните это поле.'));
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    const get = name => String(data.get(name) || '').trim();
    const equipment = interest.value === interests.equipment;
    const opening = [interests.opening, interests.support].includes(interest.value);
    const greetings = {
      [interests.opening]: 'Здравствуйте, Георгий! Хочу обсудить открытие кабинета BIOKERA.',
      [interests.support]: 'Здравствуйте, Георгий! Хочу обсудить открытие кабинета BIOKERA через соцконтракт.',
      [interests.equipment]: 'Здравствуйте, Георгий! Хочу подобрать и приобрести оборудование.',
      [interests.partner]: 'Здравствуйте, Георгий! Хочу обсудить сотрудничество с BIOKERA.'
    };
    const lines = [greetings[interest.value], 'Имя: ' + get('name'), (equipment ? 'Город доставки: ' : 'Город: ') + get('city'), 'Контакт: ' + get('contact'), 'Интерес: ' + get('interest')];
    if (opening) lines.push('Формат: ' + get('format'), 'Бюджет: ' + get('budget'));
    if (equipment) {
      lines.push('Оборудование: ' + get('product'));
      if (get('quantity')) lines.push('Количество: ' + get('quantity'));
      lines.push('Прошу сообщить комплектацию, стоимость и условия доставки.');
    }
    if (get('comment')) lines.push('Пожелания: ' + get('comment'));
    if (includeCalculation && opening) {
      lines.push('', 'Мой расчёт:');
      calculator.querySelectorAll('input[type="range"]').forEach(input => {
        lines.push(calculator.querySelector('label[for="' + input.id + '"]').textContent + ': ' + document.getElementById('out-' + input.id).textContent);
      });
      lines.push('Расчётный результат: ' + document.getElementById('profit').textContent);
      lines.push('Загрузка: ' + document.getElementById('utilization').textContent);
      lines.push(document.getElementById('capacitywarning').textContent);
    }
    request = lines.join('\n');
    preview.value = request;
    document.getElementById('telegramrequest').href = 'https://t.me/RustUst?text=' + encodeURIComponent(request);
    actions.hidden = false;
    status.textContent = 'Сообщение подготовлено. Откройте Telegram или скопируйте текст для MAX и отправьте его в чате.';
  });

  form.querySelectorAll('input[required]').forEach(input => input.addEventListener('input', () => input.setCustomValidity('')));
  async function copyMessage(forMax) {
    if (!request) return;
    try {
      await navigator.clipboard.writeText(request);
      status.textContent = forMax ? 'Текст скопирован. Откройте чат в MAX, вставьте и отправьте сообщение.' : 'Текст скопирован. Вставьте его в чат с Георгием и отправьте.';
    } catch {
      status.textContent = 'Выделите и скопируйте текст сообщения вручную или скачайте его.';
      preview.focus();
      preview.select();
    }
  }
  document.getElementById('copyrequest').addEventListener('click', () => copyMessage(false));
  document.getElementById('maxcopy').addEventListener('click', () => copyMessage(true));
  document.getElementById('downloadrequest').addEventListener('click', () => {
    if (!request) return;
    const url = URL.createObjectURL(new Blob([request], {type: 'text/plain;charset=utf-8'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'BIOKERA-zayavka.txt';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status.textContent = 'Текст сообщения сохранён. Отправьте его Георгию в Telegram или MAX.';
  });
  updateGoal();
})();
