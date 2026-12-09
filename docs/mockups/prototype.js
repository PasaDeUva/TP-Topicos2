const ticketOptions = document.querySelectorAll('input[name="ticket"]');
const seatPicker = document.querySelector('#seat-picker');
const error = document.querySelector('#selection-error');
let seat = '';

function updateTicket() {
  const checked = document.querySelector('input[name="ticket"]:checked');
  const numbered = checked && checked.value === 'numerado';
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

// Selección dinámica de evento hacia #detalle / #compra / #confirmacion
function selectEventIntoDetail({ title, date, location, venue }) {
  if (!title) return;
  const titleEl = document.querySelector('#detail-title');
  const dateEl = document.querySelector('#detail-date');
  const locEl = document.querySelector('#detail-location');
  const venueEl = document.querySelector('#detail-venue');
  const posterEl = document.querySelector('#detail-poster-text');
  const sumEv = document.querySelector('#summary-event');
  const sumMeta = document.querySelector('#summary-meta');
  const confEv = document.querySelector('#confirmed-event');
  if (titleEl) titleEl.textContent = title;
  if (dateEl && date) dateEl.textContent = date;
  if (locEl && location) locEl.textContent = location;
  if (venueEl && venue) venueEl.textContent = venue;
  if (posterEl) posterEl.textContent = title.toUpperCase();
  if (sumEv) sumEv.textContent = title;
  if (sumMeta && date && location && venue) sumMeta.innerHTML = `${date}<br>${location} · ${venue}`;
  if (confEv) confEv.textContent = title.toUpperCase();
}

document.querySelectorAll('#catalog-grid .event-card, #recommended-list .rec-card').forEach(card => {
  card.addEventListener('click', () => {
    const title = card.querySelector('h3')?.textContent?.trim();
    const meta = card.querySelector('.card-meta')?.textContent?.trim() || 'Próxima fecha';
    const placeLine = card.querySelector('p')?.textContent?.trim() || '';
    const [location, venue] = placeLine.split(' · ');
    selectEventIntoDetail({ title, date: meta, location: location || 'Argentina', venue: venue || placeLine });
  });
});

let pendingReturnToDetail = false;
document.querySelector('#continue-purchase').addEventListener('click', event => {
  const checked = document.querySelector('input[name="ticket"]:checked');
  if (checked && checked.value === 'numerado' && !seat) {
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

// Errores simulados en #compra (ADR-0005 / ADR-0006 / ADR-0008)
const purchaseError = document.querySelector('#purchase-error');
if (purchaseError) {
  document.querySelector('#sim-409')?.addEventListener('click', () => {
    purchaseError.textContent = '409 Conflict: El asiento o cupo ya no está disponible. Volvé al evento para elegir otro.';
    purchaseError.hidden = false;
  });
  document.querySelector('#sim-503')?.addEventListener('click', () => {
    purchaseError.textContent = '503 Service Unavailable: No se pudo verificar el inventario con Eventos. Intentá nuevamente.';
    purchaseError.hidden = false;
  });
  document.querySelector('#confirm-purchase-btn')?.addEventListener('click', () => {
    purchaseError.hidden = true;
  });
}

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
    } else {
      window.location.hash = '#cuenta';
    }
  }
}));

// Editor de eventos (#editar)
const eventTypeSelect = document.querySelector('#event-type');
if (eventTypeSelect) {
  eventTypeSelect.addEventListener('change', event => {
    const numbered = event.target.value === 'numerado';
    document.querySelector('#general-fields').hidden = numbered;
    document.querySelector('#numbered-info').hidden = !numbered;
  });
}

document.querySelector('#new-event-btn')?.addEventListener('click', () => {
  const title = document.querySelector('#editor-title');
  const form = document.querySelector('#event-editor-form');
  if (title) title.textContent = 'Crear evento';
  if (form) form.reset();
  if (document.querySelector('#general-fields')) document.querySelector('#general-fields').hidden = false;
  if (document.querySelector('#numbered-info')) document.querySelector('#numbered-info').hidden = true;
});

document.querySelectorAll('[data-edit-event]').forEach(link => {
  link.addEventListener('click', () => {
    const title = document.querySelector('#editor-title');
    if (title) title.textContent = 'Editar evento';
    const row = link.closest('tr');
    const name = row?.querySelector('strong')?.textContent?.trim() || '';
    if (document.querySelector('#ev-name')) document.querySelector('#ev-name').value = name;
    if (document.querySelector('#ev-venue')) document.querySelector('#ev-venue').value = 'Centro Cultural del Puerto';
    if (document.querySelector('#ev-city')) document.querySelector('#ev-city').value = 'Córdoba';
    if (document.querySelector('#ev-province')) document.querySelector('#ev-province').value = 'Córdoba';
  });
});

document.querySelectorAll('[data-toggle-event]').forEach(btn => {
  btn.addEventListener('click', () => {
    const status = btn.closest('tr').querySelector('.status');
    const deactivate = status.textContent === 'Activo';
    status.textContent = deactivate ? 'Inactivo' : 'Activo';
    status.classList.toggle('pending', deactivate);
    btn.textContent = deactivate ? 'Reactivar' : 'Dar de baja';
  });
});

document.querySelectorAll('[data-toggle-status]').forEach(button => button.addEventListener('click', () => {
  const status = button.closest('tr').querySelector('.status');
  const enable = status.textContent !== 'Habilitado';
  status.textContent = enable ? 'Habilitado' : 'Deshabilitado';
  status.classList.toggle('pending', !enable);
  button.textContent = enable ? 'Deshabilitar' : 'Habilitar';
}));

// Etapa II: filtros de catálogo con validación de rango <= 1 año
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

    if (from && to) {
      const diffDays = (new Date(to) - new Date(from)) / (1000 * 60 * 60 * 24);
      if (diffDays < 0 || diffDays > 366) {
        emptyMsg.textContent = diffDays < 0
          ? 'La fecha "Desde" no puede ser posterior a "Hasta".'
          : 'El intervalo de búsqueda no puede superar un año.';
        emptyMsg.hidden = false;
        cards.forEach(c => { c.hidden = true; });
        countLabel.textContent = 'Rango de fechas inválido';
        return;
      }
    }

    emptyMsg.textContent = 'No encontramos eventos para los filtros seleccionados. Probá ampliar el rango de fechas o limpiar los filtros.';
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

  document.querySelector('#pref-no-history')?.addEventListener('click', () => {
    prefsForm.reset();
    sortRecommendations({ text: '', place: '', from: '', to: '', modality: '' });
    recMode.textContent = 'Criterio: Próximos eventos disponibles';
    prefMessage.textContent = 'Cliente sin historial ni preferencias: se muestran los próximos eventos disponibles.';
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

    const loading = document.createElement('div');
    loading.className = 'chat-message chat-assistant';
    loading.innerHTML = '<span class="chat-sender">Asistente</span><p>Consultando catálogo...</p>';
    thread.appendChild(loading);
    thread.scrollTop = thread.scrollHeight;

    window.setTimeout(() => {
      loading.remove();
      const lower = text.toLowerCase();
      if (currentRole === 'guest' && (lower.includes('recomend') || lower.includes('historial') || lower.includes('para mí') || lower.includes('para mi'))) {
        appendAssistantEvent('Para recomendaciones personalizadas según tus preferencias o historial, iniciá sesión como cliente.', null);
      } else if (lower.includes('rosario') || lower.includes('escena')) {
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
    }, 300);
  });
}

// Etapa II: selector de modo de visualización según rol logueado y vista #cuenta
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
    '#cuenta': ['cliente', 'organizador', 'admin'],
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
  const accountDetails = {
    cliente: { email: 'cliente@ejemplo.com', id: 'acc-7f2a-4c19-8b01', roles: ['cliente: activo'] },
    organizador: { email: 'puerto@ejemplo.com', id: 'org-8812-4a01', roles: ['organizador: habilitado'] },
    admin: { email: 'admin@ejemplo.com', id: 'adm-1001-9f30', roles: ['administrador: activo'] },
  };

  function applyRoleView(role) {
    navItems.forEach(item => {
      const allowed = (item.dataset.roles || '').split(',');
      item.hidden = !allowed.includes(role);
    });
    if (accountLink) {
      accountLink.innerHTML = `${accountLabels[role] || 'Ingresar'} <span aria-hidden="true">↗</span>`;
      accountLink.setAttribute('href', role === 'guest' ? '#acceso' : '#cuenta');
    }
    const info = accountDetails[role];
    if (info) {
      document.querySelector('#account-email').textContent = info.email;
      document.querySelector('#account-id').textContent = info.id;
      document.querySelector('#account-roles').innerHTML = info.roles.map(r => `<span class="status">${r}</span>`).join('');
      document.querySelector('#account-back').setAttribute('href', defaultHashByRole[role] || '#catalogo');
      document.querySelector('#account-role-msg').textContent = '';
    }
    const currentHash = window.location.hash || '#catalogo';
    const allowedRolesForHash = screenByRole[currentHash];
    if (allowedRolesForHash && !allowedRolesForHash.includes(role)) {
      window.location.hash = defaultHashByRole[role] || '#catalogo';
    }
    document.dispatchEvent(new CustomEvent('demo-role-change', { detail: { role } }));
  }

  document.querySelector('#logout-btn')?.addEventListener('click', () => {
    roleSelect.value = 'guest';
    applyRoleView('guest');
    window.location.hash = '#catalogo';
  });

  document.querySelector('#request-role-btn')?.addEventListener('click', () => {
    const rolesEl = document.querySelector('#account-roles');
    const msgEl = document.querySelector('#account-role-msg');
    if (roleSelect.value === 'cliente') {
      if (!rolesEl.textContent.includes('organizador')) {
        rolesEl.insertAdjacentHTML('beforeend', '<span class="status pending">organizador: pendiente</span>');
      }
      msgEl.textContent = 'Solicitud de rol organizador enviada (simulación). Queda pendiente de aprobación.';
    } else {
      msgEl.textContent = 'Solicitud de rol adicional registrada (simulación).';
    }
  });

  roleSelect.addEventListener('change', () => applyRoleView(roleSelect.value));
  applyRoleView(roleSelect.value);
}
