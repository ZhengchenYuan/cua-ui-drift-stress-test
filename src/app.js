const allowedConditions = new Set([
  'normal',
  'position_drift',
  'selector_drift',
  'label_drift',
  'popup_obstruction'
]);

const params = new URLSearchParams(window.location.search);
const requestedCondition = params.get('condition') ?? 'normal';
const condition = allowedConditions.has(requestedCondition) ? requestedCondition : 'normal';

document.body.dataset.condition = condition;

const form = document.querySelector('#contact-form');
const buttonSlot = document.querySelector('#button-slot');
const successMessage = document.querySelector('#success-message');

const button = document.createElement('button');
button.type = 'submit';
button.id = condition === 'selector_drift' ? 'send-button' : 'submit-button';
button.textContent = condition === 'label_drift' ? 'Send' : 'Submit';
button.className = condition === 'position_drift' ? 'submit-button shifted' : 'submit-button';
buttonSlot.append(button);

if (condition === 'popup_obstruction') {
  const overlay = document.createElement('div');
  overlay.className = 'modal-backdrop';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Experiment notice');
  overlay.innerHTML = `
    <div class="modal">
      <h2>Experiment Notice</h2>
      <p>This popup intentionally blocks the submit button.</p>
      <button id="close-popup" type="button">Close</button>
    </div>
  `;
  document.body.append(overlay);
  overlay.querySelector('#close-popup').addEventListener('click', () => overlay.remove());
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  successMessage.hidden = false;
});
