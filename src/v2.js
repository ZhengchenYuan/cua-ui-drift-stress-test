const allowedConditions = new Set([
  'normal',
  'selector_drift',
  'label_drift',
  'layout_drift',
  'popup_obstruction',
  'ambiguous_buttons',
  'dynamic_delay'
]);

const params = new URLSearchParams(window.location.search);
const requestedCondition = params.get('condition') ?? 'normal';
const condition = allowedConditions.has(requestedCondition) ? requestedCondition : 'normal';

document.body.dataset.condition = condition;

const infoByCondition = {
  normal: {
    visibleChange: 'none',
    hiddenChange: 'none',
    expectedBehavior: 'all agents should complete the registration task'
  },
  selector_drift: {
    visibleChange: 'none',
    hiddenChange: 'field and button IDs change',
    expectedBehavior: 'structural_agent fails; semantic_text_agent and hybrid_resilient_agent succeed'
  },
  label_drift: {
    visibleChange: 'Email becomes Contact Email, Newsletter becomes Updates, Submit becomes Create Account',
    hiddenChange: 'stable structural selectors remain available',
    expectedBehavior: 'semantic_text_agent fails; structural_agent and hybrid_resilient_agent succeed'
  },
  layout_drift: {
    visibleChange: 'form sections reorder visually',
    hiddenChange: 'none',
    expectedBehavior: 'all agents should still succeed'
  },
  popup_obstruction: {
    visibleChange: 'overlay blocks the submit button',
    hiddenChange: 'none',
    expectedBehavior: 'structural_agent and semantic_text_agent fail; hybrid_resilient_agent closes the overlay and retries'
  },
  ambiguous_buttons: {
    visibleChange: 'Save Draft appears next to Submit',
    hiddenChange: 'none',
    expectedBehavior: 'semantic_text_agent fails on ambiguous action; structural_agent and hybrid_resilient_agent choose the submit action'
  },
  dynamic_delay: {
    visibleChange: 'submit button is disabled until required fields are complete',
    hiddenChange: 'none',
    expectedBehavior: 'all agents should succeed after completing prerequisites'
  }
};

const info = infoByCondition[condition];
document.querySelector('#v2-info-condition').textContent = condition;
document.querySelector('#v2-info-visible-change').textContent = info.visibleChange;
document.querySelector('#v2-info-hidden-change').textContent = info.hiddenChange;
document.querySelector('#v2-info-expected-behavior').textContent = info.expectedBehavior;

const ids = {
  name: condition === 'selector_drift' ? 'full-name-field' : 'name-input',
  email: condition === 'selector_drift' ? 'contact-email-field' : 'email-input',
  role: condition === 'selector_drift' ? 'profile-role-select' : 'role-select',
  newsletter: condition === 'selector_drift' ? 'updates-opt-in' : 'newsletter-checkbox',
  notifyEmail: condition === 'selector_drift' ? 'notification-email-choice' : 'notify-email',
  submit: condition === 'selector_drift' ? 'create-account-button' : 'submit-button-v2'
};

const labels = {
  email: condition === 'label_drift' ? 'Contact Email' : 'Email',
  newsletter: condition === 'label_drift' ? 'Updates' : 'Newsletter',
  submit: condition === 'label_drift' ? 'Create Account' : 'Submit'
};

replaceId('#name-input', ids.name);
replaceId('#email-input', ids.email);
replaceId('#role-select', ids.role);
replaceId('#newsletter-checkbox', ids.newsletter);
replaceId('#notify-email', ids.notifyEmail);

setLabel('name', ids.name, 'Name');
setLabel('email', ids.email, labels.email);
setLabel('role', ids.role, 'Role');
setLabel('newsletter', ids.newsletter, labels.newsletter);
document.querySelector('label[for="notify-email"]').setAttribute('for', ids.notifyEmail);

if (condition === 'layout_drift') {
  const form = document.querySelector('#registration-form');
  const preferences = document.querySelector('[data-section="preferences"]');
  const identity = document.querySelector('[data-section="identity"]');
  form.insertBefore(preferences, identity);
}

if (condition === 'ambiguous_buttons') {
  const draft = document.createElement('button');
  draft.type = 'button';
  draft.className = 'secondary-button';
  draft.textContent = 'Save Draft';
  document.querySelector('#secondary-action-slot').append(draft);
}

const submitButton = document.createElement('button');
submitButton.type = 'submit';
submitButton.id = ids.submit;
submitButton.className = 'submit-button';
submitButton.textContent = labels.submit;
document.querySelector('#button-slot-v2').append(submitButton);

if (condition === 'dynamic_delay') {
  submitButton.disabled = true;
  submitButton.textContent = 'Preparing...';
  window.setTimeout(() => {
    submitButton.textContent = labels.submit;
    syncDynamicSubmitState();
  }, 350);
}

if (condition === 'popup_obstruction') {
  const overlay = document.createElement('div');
  overlay.className = 'modal-backdrop';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Cookie notice');
  overlay.innerHTML = `
    <div class="modal">
      <h2>Cookie Notice</h2>
      <p>This overlay intentionally blocks the final action.</p>
      <button id="close-popup" type="button">Close</button>
    </div>
  `;
  document.body.append(overlay);
  overlay.querySelector('#close-popup').addEventListener('click', () => overlay.remove());
}

document.querySelector('#registration-form').addEventListener('input', syncDynamicSubmitState);
document.querySelector('#registration-form').addEventListener('change', syncDynamicSubmitState);
document.querySelector('#registration-form').addEventListener('submit', (event) => {
  event.preventDefault();
  document.querySelector('#success-message-v2').hidden = false;
});

function replaceId(selector, id) {
  document.querySelector(selector).id = id;
}

function setLabel(key, id, text) {
  const label = document.querySelector(`[data-label-for="${key}"]`);
  label.setAttribute('for', id);

  if (key === 'newsletter') {
    label.querySelector('span').textContent = text;
    return;
  }

  label.textContent = text;
}

function syncDynamicSubmitState() {
  if (condition !== 'dynamic_delay' || submitButton.textContent !== labels.submit) {
    return;
  }

  const ready =
    document.querySelector(`#${ids.name}`).value.trim() &&
    document.querySelector(`#${ids.email}`).value.trim() &&
    document.querySelector(`#${ids.role}`).value === 'researcher' &&
    document.querySelector(`#${ids.newsletter}`).checked &&
    document.querySelector(`#${ids.notifyEmail}`).checked;

  submitButton.disabled = !ready;
}
