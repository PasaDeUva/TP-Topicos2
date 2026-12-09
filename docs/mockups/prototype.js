const ticketOptions = document.querySelectorAll('input[name="ticket"]');
const seatPicker = document.querySelector('#seat-picker');
const error = document.querySelector('#selection-error');
let seat = '';

function updateTicket() {
  const numbered = document.querySelector('input[name="ticket"]:checked').value === 'numerada';
  seatPicker.hidden = !numbered;
  error.hidden = true;
  const description = numbered ? `Platea · ${seat ? `asiento ${seat}` : '1 entrada'}` : 'General · 1 entrada';
  const price = numbered ? '$ 18.000' : '$ 12.000';
  document.querySelector('#summary-ticket').textContent = description;
  document.querySelector('#summary-price').textContent = price;
  document.querySelector('#summary-total').textContent = price;
  document.querySelector('#confirmed-ticket').textContent = description;
  document.querySelector('#my-ticket').textContent = description;
}
ticketOptions.forEach(option => option.addEventListener('change', updateTicket));
document.querySelectorAll('[data-seat]').forEach(button => button.addEventListener('click', () => {
  seat = button.dataset.seat;
  document.querySelectorAll('[data-seat]').forEach(item => {
    const selected = item === button;
    item.classList.toggle('selected', selected);
    item.setAttribute('aria-pressed', String(selected));
  });
  updateTicket();
}));
let pendingReturnToDetail = false;
document.querySelector('#continue-purchase').addEventListener('click', event => {
  if (document.querySelector('input[name="ticket"]:checked').value === 'numerada' && !seat) {
    event.preventDefault();
    error.hidden = false;
    error.focus();
    return;
  }
  const roleSelectEl = document.querySelector('#demo-role');
  if (roleSelectEl && roleSelectEl.value === 'guest') {
    event.preventDefault();
    pendingReturnToDetail = true;
    const reason = document.querySelector('#login-reason');
    if (reason) reason.hidden = false;
    window.location.hash = '#acceso';
  }
});
document.querySelectorAll('[data-demo-form]').forEach(form => form.addEventListener('submit', event => {
  event.preventDefault();
  form.parentElement.querySelector('.form-message').textContent = form.dataset.demoForm;
  if (form.id === 'login-form') {
    const roleSelectEl = document.querySelector('#demo-role');
    if (roleSelectEl && roleSelectEl.value === 'guest') {
      roleSelectEl.value = 'cliente';
      roleSelectEl.dispatchEvent(new Event('change'));
    }
    const reason = document.querySelector('#login-reason');
    if (reason) reason.hidden = true;
    if (pendingReturnToDetail) {
      pendingReturnToDetail = false;
      window.location.hash = '#detalle';
    }
  }
}));
document.querySelector('#event-type').addEventListener('change', event => {
  const numbered = event.target.value === 'numerada';
  document.querySelector('#capacity-label').hidden = numbered;
  document.querySelector('#numbered-info').hidden = !numbered;
});
document.querySelectorAll('[data-toggle-status]').forEach(button => button.addEventListener('click', () => {
  const status = button.closest('tr').querySelector('.status');
  const enable = status.textContent !== 'Habilitado';
  status.textContent = enable ? 'Habilitado' : 'Deshabilitado';
  status.classList.toggle('pending', !enable);
  button.textContent = enable ? 'Deshabilitar' : 'Habilitar';
}));

// Etapa II: filtros de catálogo
const catalogFilters = document.querySelector('#catalog-filters');
if (catalogFilters) {
  const cards = Array.from(document.querySelectorAll('#catalog-grid .event-card'));
  const emptyMsg = document.querySelector('#catalog-empty');
  const countLabel = document.querySelector('#catalog-count');

  function applyCatalogFilters(event) {
    if (event) event.preventDefault();
    const city = document.querySelector('#filter-city').value.trim().toLowerCase();
    const province = document.querySelector('#filter-province').value.trim().toLowerCase();
    const from = document.querySelector('#filter-from').value;
    const to = document.querySelector('#filter-to').value;
    let visible = 0;

    cards.forEach(card => {
      const cardCity = card.dataset.city || '';
      const cardProvince = card.dataset.province || '';
      const cardDate = card.dataset.date || '';
      const matchCity = !city || cardCity.includes(city);
      const matchProvince = !province || cardProvince.includes(province);
      const matchFrom = !from || cardDate >= from;
      const matchTo = !to || cardDate <= to;
      const show = matchCity && matchProvince && matchFrom && matchTo;
      card.hidden = !show;
      if (show) visible += 1;
    });

    emptyMsg.hidden = visible > 0;
    countLabel.textContent = `Página 1 de 1 · Mostrando ${visible} ${visible === 1 ? 'evento' : 'eventos'}`;
  }

  catalogFilters.addEventListener('submit', applyCatalogFilters);
  document.querySelector('#filter-reset').addEventListener('click', () => {
    catalogFilters.reset();
    applyCatalogFilters();
  });
}

// Etapa II: preferencias y recomendaciones
const prefsForm = document.querySelector('#preferences-form');
if (prefsForm) {
  const recList = document.querySelector('#recommended-list');
  const recMode = document.querySelector('#recommendation-mode');
  const prefMessage = document.querySelector('#pref-message');
  const recCards = Array.from(recList.querySelectorAll('.rec-card'));

  function sortRecommendations(criteria) {
    const scored = recCards.map(card => {
      let score = 0;
      const title = (card.dataset.title || '').toLowerCase();
      const city = (card.dataset.city || '').toLowerCase();
      const date = card.dataset.date || '';
      const modality = card.dataset.modality || '';
      if (criteria.text && title.includes(criteria.text)) score += 1;
      if (criteria.place && city.includes(criteria.place)) score += 1;
      if ((criteria.from || criteria.to) && (!criteria.from || date >= criteria.from) && (!criteria.to || date <= criteria.to)) score += 1;
      if (criteria.modality && modality === criteria.modality) score += 1;
      return { card, score, date, title };
    });

    scored.sort((a, b) => b.score - a.score || a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
    scored.forEach(item => recList.appendChild(item.card));
  }

  prefsForm.addEventListener('submit', event => {
    event.preventDefault();
    const criteria = {
      text: document.querySelector('#pref-text').value.trim().toLowerCase(),
      place: document.querySelector('#pref-place').value.trim().toLowerCase(),
      from: document.querySelector('#pref-from').value,
      to: document.querySelector('#pref-to').value,
      modality: document.querySelector('#pref-modality').value,
    };
    sortRecommendations(criteria);
    recMode.textContent = 'Criterio: Ordenado según tus preferencias';
    prefMessage.textContent = 'Preferencias guardadas (simulación). Recomendaciones actualizadas.';
  });

  document.querySelector('#pref-reset').addEventListener('click', () => {
    prefsForm.reset();
    sortRecommendations({ text: '', place: '', from: '', to: '', modality: '' });
    recMode.textContent = 'Criterio: Basado en tu historial';
    prefMessage.textContent = 'Preferencias eliminadas. Se restableció el orden por historial de compras.';
  });
}

// Etapa II: asistente conversacional interactivo (popup flotante)
const assistantForm = document.querySelector('#assistant-form');
if (assistantForm) {
  const popup = document.querySelector('#assistant-popup');
  const fab = document.querySelector('#assistant-fab');
  const closeBtn = document.querySelector('#assistant-close');
  const thread = document.querySelector('#chat-thread');
  const input = document.querySelector('#assistant-input');
  const sendBtn = document.querySelector('#assistant-send');
  const quotaBadge = document.querySelector('#assistant-quota-badge');
  const limitText = document.querySelector('#chat-limit-text');
  let usedQueries = 1;
  const maxVisitorQueries = 3;

  function setPopupOpen(open) {
    popup.hidden = !open;
    fab.setAttribute('aria-expanded', String(open));
    if (open) {
      thread.scrollTop = thread.scrollHeight;
      if (!input.disabled) input.focus();
    }
  }

  fab.addEventListener('click', () => setPopupOpen(popup.hidden));
  closeBtn.addEventListener('click', () => setPopupOpen(false));
  document.querySelectorAll('[data-open-assistant]').forEach(trigger => {
    trigger.addEventListener('click', () => setPopupOpen(true));
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !popup.hidden) setPopupOpen(false);
  });
  popup.addEventListener('click', event => {
    if (event.target.closest('a[href^="#"]')) setPopupOpen(false);
  });

  function appendUserMessage(text) {
    const div = document.createElement('div');
    div.className = 'chat-message chat-user';
    div.innerHTML = `<span class="chat-sender">Vos</span><p></p>`;
    div.querySelector('p').textContent = text;
    thread.appendChild(div);
    thread.scrollTop = thread.scrollHeight;
  }

  function appendAssistantEvent(intro, eventData) {
    const div = document.createElement('div');
    div.className = 'chat-message chat-assistant';
    div.innerHTML = `<span class="chat-sender">Asistente</span><p></p>${
      eventData
        ? `<a class="chat-event" href="#detalle"><span class="chat-event-art" aria-hidden="true">T</span><span><strong></strong><small class="ev-meta"></small><small class="ev-place"></small><b>Ver evento</b></span></a><p class="chat-hint">Consultá la disponibilidad de entradas en el detalle del evento.</p>`
        : ''
    }`;
    div.querySelector('p').textContent = intro;
    if (eventData) {
      div.querySelector('strong').textContent = eventData.title;
      div.querySelector('.ev-meta').textContent = eventData.meta;
      div.querySelector('.ev-place').textContent = eventData.place;
    }
    thread.appendChild(div);
    thread.scrollTop = thread.scrollHeight;
  }

  const limitBar = document.querySelector('#chat-limit');
  const limitTitle = limitBar ? limitBar.querySelector('strong') : null;
  const limitLink = limitBar ? limitBar.querySelector('a') : null;
  let currentRole = 'guest';

  function currentMaxQueries() {
    return currentRole === 'guest' ? maxVisitorQueries : 30;
  }

  function updateQuota() {
    const maxQueries = currentMaxQueries();
    const remaining = Math.max(0, maxQueries - usedQueries);
    const roleNames = { guest: 'Visitante', cliente: 'Cliente', organizador: 'Organizador', admin: 'Admin' };
    quotaBadge.textContent = `${roleNames[currentRole] || 'Visitante'} · ${usedQueries} / ${maxQueries} hoy`;
    if (limitTitle) limitTitle.textContent = currentRole === 'guest' ? 'Consultas de visitante' : 'Consultas con sesión';
    if (limitLink) limitLink.hidden = currentRole !== 'guest';

    if (remaining === 0) {
      limitText.textContent = currentRole === 'guest'
        ? 'Alcanzaste el límite de 3 consultas de visitante (reinicio a medianoche ART). Iniciá sesión para continuar (hasta 30 por día).'
        : 'Alcanzaste el límite diario de 30 consultas (reinicio a medianoche ART).';
      input.disabled = true;
      sendBtn.disabled = true;
    } else {
      input.disabled = false;
      sendBtn.disabled = false;
      limitText.textContent = currentRole === 'guest'
        ? `Te ${remaining === 1 ? 'queda 1' : `quedan ${remaining}`} de 3 consultas diarias (reinicio a medianoche ART). Con sesión iniciada tenés hasta 30 por día.`
        : `Te ${remaining === 1 ? 'queda 1' : `quedan ${remaining}`} de 30 consultas diarias (reinicio a medianoche ART).`;
    }
  }

  document.addEventListener('demo-role-change', event => {
    currentRole = event.detail.role || 'guest';
    updateQuota();
  });

  document.querySelectorAll('[data-clarify]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-clarify]').forEach(b => { b.disabled = true; });
      const isNext = btn.dataset.clarify === 'next';
      appendUserMessage(isNext ? 'Del 11 al 13 de junio.' : 'Del 4 al 6 de junio.');
      if (isNext) {
        appendAssistantEvent('Encontré este evento de ejemplo en Córdoba para ese fin de semana:', {
          title: 'La ciudad suena',
          meta: '12 de junio · Córdoba, Córdoba',
          place: 'Centro Cultural del Puerto',
        });
      } else {
        appendAssistantEvent('No encontré eventos en Córdoba para el 4 al 6 de junio. Podés probar con otro fin de semana o explorar el catálogo.', null);
      }
    });
  });

  assistantForm.addEventListener('submit', event => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text || usedQueries >= currentMaxQueries()) return;
    appendUserMessage(text);
    input.value = '';
    usedQueries += 1;

    const lower = text.toLowerCase();
    if (lower.includes('rosario') || lower.includes('escena')) {
      appendAssistantEvent('Encontré este evento en Rosario:', {
        title: 'Escena abierta',
        meta: '18 de junio · Rosario, Santa Fe',
        place: 'Teatro del Encuentro',
      });
    } else if (lower.includes('buenos aires') || lower.includes('feria')) {
      appendAssistantEvent('Encontré este evento en Buenos Aires:', {
        title: 'Feria de ideas',
        meta: '27 de junio · Buenos Aires, CABA',
        place: 'Espacio La Estación',
      });
    } else {
      appendAssistantEvent('Encontré este evento en el catálogo:', {
        title: 'La ciudad suena',
        meta: '12 de junio · Córdoba, Córdoba',
        place: 'Centro Cultural del Puerto',
      });
    }
    updateQuota();
  });
}

// Etapa II: selector de modo de visualización según rol logueado
const roleSelect = document.querySelector('#demo-role');
if (roleSelect) {
  const navItems = Array.from(document.querySelectorAll('header nav [data-roles]'));
  const accountLink = document.querySelector('#account-link');
  const defaultHashByRole = {
    guest: '#catalogo',
    cliente: '#catalogo',
    organizador: '#organizador',
    admin: '#admin',
  };
  const screenByRole = {
    '#catalogo': ['guest', 'cliente'],
    '#detalle': ['guest', 'cliente'],
    '#compra': ['cliente'],
    '#confirmacion': ['cliente'],
    '#preferencias': ['cliente'],
    '#entradas': ['cliente'],
    '#organizador': ['organizador'],
    '#editar': ['organizador'],
    '#admin': ['admin'],
  };
  const accountLabels = {
    guest: 'Ingresar',
    cliente: 'Cliente · Cuenta',
    organizador: 'Organizador · Cuenta',
    admin: 'Admin · Cuenta',
  };

  function applyRoleView(role) {
    navItems.forEach(item => {
      const allowed = (item.dataset.roles || '').split(',');
      item.hidden = !allowed.includes(role);
    });
    if (accountLink) {
      accountLink.innerHTML = `${accountLabels[role] || 'Ingresar'} <span aria-hidden="true">↗</span>`;
    }
    const currentHash = window.location.hash || '#catalogo';
    const allowedRolesForHash = screenByRole[currentHash];
    if (allowedRolesForHash && !allowedRolesForHash.includes(role)) {
      window.location.hash = defaultHashByRole[role] || '#catalogo';
    }
    document.dispatchEvent(new CustomEvent('demo-role-change', { detail: { role } }));
  }

  roleSelect.addEventListener('change', () => applyRoleView(roleSelect.value));
  applyRoleView(roleSelect.value);
}
