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
const conditionInfo = {
  normal: {
    visibleChange: 'none',
    hiddenChange: 'none',
    expectedBehavior: 'all strategies should succeed'
  },
  position_drift: {
    visibleChange: 'button position moves',
    hiddenChange: 'none',
    expectedBehavior: 'structural selector remains stable'
  },
  selector_drift: {
    visibleChange: 'none',
    hiddenChange: 'button id changes from submit-button to send-button',
    expectedBehavior: 'structural_only fails; text_based and hybrid_fallback succeed'
  },
  label_drift: {
    visibleChange: 'button label changes from Submit to Send',
    hiddenChange: 'button id remains stable',
    expectedBehavior: 'text_based fails if it only looks for Submit; structural_only and hybrid_fallback succeed'
  },
  popup_obstruction: {
    visibleChange: 'popup blocks the form',
    hiddenChange: 'none',
    expectedBehavior: 'structural_only and text_based fail; hybrid_fallback closes popup and retries'
  }
};

const info = conditionInfo[condition];
document.querySelector('#info-condition').textContent = condition;
document.querySelector('#info-visible-change').textContent = info.visibleChange;
document.querySelector('#info-hidden-change').textContent = info.hiddenChange;
document.querySelector('#info-expected-behavior').textContent = info.expectedBehavior;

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
