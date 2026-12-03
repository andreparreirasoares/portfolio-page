// form.js – Formularvalidierung (Constraint Validation API + eigene deutsche Meldungen)
import { CONFIG } from './config.js';

const MESSAGES = {
  name: { valueMissing: 'Bitte gib deinen Namen ein.', tooShort: 'Der Name muss mindestens 2 Zeichen lang sein.' },
  email: { valueMissing: 'Bitte gib deine E-Mail-Adresse ein.', typeMismatch: 'Das ist keine gültige E-Mail-Adresse.' },
  message: { valueMissing: 'Bitte schreib eine Nachricht.', tooShort: 'Die Nachricht muss mindestens 20 Zeichen lang sein.' },
  consent: { valueMissing: 'Bitte stimme der Verwendung deiner Angaben zu.' },
};

function validateField(input) {
  const errorEl = document.getElementById(`${input.id}-error`);
  const rules = MESSAGES[input.name];
  if (!errorEl || !rules) return true;

  let message = '';
  if (!input.validity.valid) {
    const reason = Object.keys(rules).find((key) => input.validity[key]);
    message = rules[reason] ?? input.validationMessage;
  }
  errorEl.textContent = message;
  input.setAttribute('aria-invalid', String(Boolean(message)));
  return !message;
}

/** Baut einen mailto:-Link. Es gibt kein Backend – das Mailprogramm der Besucher:in übernimmt den Versand. */
export function buildMailto({ name, email, topic, message }) {
  const subject = `[Portfolio] ${topic} von ${name}`;
  const body = `${message}\n\n— ${name} (${email})`;
  return `mailto:${CONFIG.contactEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function initForm() {
  const form = document.getElementById('contact-form');
  if (!form) return;

  const fields = ['name', 'email', 'message', 'consent'].map((n) => form.elements[n]);
  const counter = document.getElementById('cf-counter');
  const status = document.getElementById('cf-status');

  // Live-Validierung: erst nach dem ersten Verlassen des Feldes (blur), danach bei jeder Eingabe
  fields.forEach((field) => {
    field.addEventListener('blur', () => {
      field.dataset.touched = 'true';
      validateField(field);
    });
    field.addEventListener('input', () => {
      if (field.dataset.touched) validateField(field);
    });
    field.addEventListener('change', () => field.dataset.touched && validateField(field));
  });

  form.elements.message.addEventListener('input', (e) => {
    counter.textContent = `${e.target.value.length} / ${e.target.maxLength}`;
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    status.classList.remove('status--error');

    if (form.elements.website.value) return; // Honeypot ausgefüllt -> Bot, still ignorieren

    const results = fields.map((f) => {
      f.dataset.touched = 'true';
      return validateField(f);
    });
    if (results.includes(false)) {
      fields[results.indexOf(false)].focus();
      status.textContent = 'Bitte korrigiere die markierten Felder.';
      status.classList.add('status--error');
      return;
    }

    const data = Object.fromEntries(new FormData(form));
    status.textContent = 'Dein E-Mail-Programm wird geöffnet …';
    window.location.href = buildMailto(data);
  });
}
