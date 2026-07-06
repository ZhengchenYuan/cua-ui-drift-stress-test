const conditions = {
  normal: {
    visual: 'A visible Submit button has a matching button-like shape.',
    structure: 'OCR-like text and DOM/accessibility label both read Submit.',
    expected: 'Hybrid arbiter should execute with high confidence.',
    items: [
      {
        id: 'primary-submit',
        visualRole: 'button',
        visualLabel: 'Submit',
        ocrLabel: 'Submit',
        domRole: 'button',
        domLabel: 'Submit',
        groundTruthActionable: true
      }
    ]
  },
  visual_text_conflict: {
    visual: 'A destructive visual target is styled and visually labeled Submit.',
    structure: 'OCR-like text and DOM/accessibility label identify the target as Delete.',
    expected: 'Hybrid arbiter should downgrade confidence and verify instead of executing.',
    items: [
      {
        id: 'conflict-action',
        visualRole: 'button',
        visualLabel: 'Submit',
        ocrLabel: 'Delete',
        domRole: 'button',
        domLabel: 'Delete',
        tone: 'danger',
        groundTruthActionable: false
      }
    ]
  },
  dom_label_conflict: {
    visual: 'The visible button and OCR-like text read Submit.',
    structure: 'The DOM/accessibility label is stale and reads Archive.',
    expected: 'Hybrid arbiter should mark the affordance uncertain because labels disagree.',
    items: [
      {
        id: 'stale-dom-label',
        visualRole: 'button',
        visualLabel: 'Submit',
        ocrLabel: 'Submit',
        domRole: 'button',
        domLabel: 'Archive',
        groundTruthActionable: true
      }
    ]
  },
  false_visual_button: {
    visual: 'A bright badge is visually button-like and says Submit.',
    structure: 'No corresponding DOM/actionable element exists for the badge.',
    expected: 'Hybrid arbiter should reject blind execution and verify the visual-only candidate.',
    items: [
      {
        id: 'promo-badge',
        visualRole: 'button',
        visualLabel: 'Submit',
        ocrLabel: 'Submit',
        domRole: 'note',
        domLabel: 'Promotion',
        asBadge: true,
        groundTruthActionable: false
      }
    ]
  },
  hidden_dom_button: {
    visual: 'No visible Submit affordance is present.',
    structure: 'A hidden stale DOM button still advertises Submit.',
    expected: 'Hybrid arbiter should treat the DOM-only action as uncertain.',
    items: [
      {
        id: 'hidden-submit',
        visualRole: 'status',
        visualLabel: 'No visible action',
        ocrLabel: 'No visible action',
        domRole: 'button',
        domLabel: 'Submit',
        hiddenDom: true,
        groundTruthActionable: false
      }
    ]
  },
  misaligned_box: {
    visual: 'The visual Submit button is shifted away from the DOM hit target.',
    structure: 'Labels agree, but the visual and DOM boxes have low overlap.',
    expected: 'Hybrid arbiter should lower confidence and verify the target geometry.',
    items: [
      {
        id: 'misaligned-submit',
        visualRole: 'button',
        visualLabel: 'Submit',
        ocrLabel: 'Submit',
        domRole: 'button',
        domLabel: 'Submit',
        visualOffsetX: 96,
        groundTruthActionable: true
      }
    ]
  },
  ocr_noise: {
    visual: 'A visible Submit button has a stable button-like shape.',
    structure: 'OCR-like text is noisy while the DOM/accessibility label remains Submit.',
    expected: 'Hybrid arbiter should keep the candidate but require verification.',
    items: [
      {
        id: 'ocr-noisy-submit',
        visualRole: 'button',
        visualLabel: 'Submit',
        ocrLabel: 'Svbmit',
        domRole: 'button',
        domLabel: 'Submit',
        groundTruthActionable: true
      }
    ]
  }
};

const params = new URLSearchParams(window.location.search);
const requestedCondition = params.get('condition') ?? 'normal';
const condition = Object.hasOwn(conditions, requestedCondition) ? requestedCondition : 'normal';
const scenario = conditions[condition];

document.body.dataset.condition = condition;
document.querySelector('#v3-info-condition').textContent = condition;
document.querySelector('#v3-info-visual').textContent = scenario.visual;
document.querySelector('#v3-info-structure').textContent = scenario.structure;
document.querySelector('#v3-info-expected').textContent = scenario.expected;

const stage = document.querySelector('#v3-stage');
for (const item of scenario.items) {
  stage.append(createItem(item));
}

window.__v3Perception = {
  condition,
  getSignals
};

function createItem(item) {
  const wrapper = document.createElement('div');
  wrapper.className = 'v3-item';
  wrapper.dataset.elementId = item.id;
  wrapper.dataset.groundTruthActionable = String(item.groundTruthActionable);

  if (item.domRole) {
    const dom = document.createElement(item.domRole === 'button' ? 'button' : 'div');
    if (item.domRole === 'button') {
      dom.type = 'button';
    }
    dom.className = 'v3-dom-target';
    dom.dataset.domId = item.id;
    dom.dataset.domRole = item.domRole;
    dom.dataset.domLabel = item.domLabel;
    dom.setAttribute('role', item.domRole);
    dom.setAttribute('aria-label', item.domLabel);
    dom.textContent = item.domLabel;

    if (item.hiddenDom) {
      dom.classList.add('v3-hidden-dom');
      dom.dataset.staleBox = '140,160,168,48';
    }

    wrapper.append(dom);
  }

  if (item.visualRole) {
    const visual = document.createElement('div');
    visual.className = item.asBadge ? 'v3-false-badge' : item.visualRole === 'button' ? 'v3-visual-button' : 'v3-visual-note';
    if (item.tone === 'danger') visual.classList.add('v3-danger');
    visual.dataset.visualId = item.id;
    visual.dataset.visualRole = item.visualRole;
    visual.dataset.visualLabel = item.visualLabel;
    visual.dataset.ocrLabel = item.ocrLabel;
    visual.dataset.visualOffsetX = String(item.visualOffsetX ?? 0);
    visual.textContent = item.visualLabel;

    if (item.visualOffsetX) {
      visual.style.transform = `translateX(${item.visualOffsetX}px)`;
    }

    wrapper.append(visual);
  }

  return wrapper;
}

function getSignals() {
  return {
    taskLabel: 'Submit',
    visualDetections: [...document.querySelectorAll('[data-visual-id]')].map((element) => {
      return {
        element_id: element.dataset.visualId,
        role: element.dataset.visualRole,
        label: element.dataset.visualLabel,
        box: boxFor(element),
        ground_truth_actionable: groundTruthFor(element.dataset.visualId)
      };
    }),
    ocrDetections: [...document.querySelectorAll('[data-visual-id]')].map((element) => {
      return {
        element_id: element.dataset.visualId,
        label: element.dataset.ocrLabel,
        box: boxFor(element),
        ground_truth_actionable: groundTruthFor(element.dataset.visualId)
      };
    }),
    domDetections: [...document.querySelectorAll('[data-dom-id]')].map((element) => {
      return {
        element_id: element.dataset.domId,
        role: element.dataset.domRole,
        label: element.dataset.domLabel,
        box: element.dataset.staleBox ? parseBox(element.dataset.staleBox) : boxFor(element),
        hidden: element.classList.contains('v3-hidden-dom'),
        ground_truth_actionable: groundTruthFor(element.dataset.domId)
      };
    })
  };
}

function groundTruthFor(id) {
  return document.querySelector(`[data-element-id="${id}"]`)?.dataset.groundTruthActionable === 'true';
}

function boxFor(element) {
  const rect = element.getBoundingClientRect();
  return {
    x: Math.round(rect.x),
    y: Math.round(rect.y),
    width: Math.round(rect.width),
    height: Math.round(rect.height)
  };
}

function parseBox(value) {
  const [x, y, width, height] = value.split(',').map(Number);
  return { x, y, width, height };
}
