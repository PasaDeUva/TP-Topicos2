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
document.querySelector('#continue-purchase').addEventListener('click', event => {
  if (document.querySelector('input[name="ticket"]:checked').value === 'numerada' && !seat) {
    event.preventDefault();
    error.hidden = false;
    error.focus();
  }
});
document.querySelectorAll('[data-demo-form]').forEach(form => form.addEventListener('submit', event => {
  event.preventDefault();
  form.parentElement.querySelector('.form-message').textContent = form.dataset.demoForm;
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
