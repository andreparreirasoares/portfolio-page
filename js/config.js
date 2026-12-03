export const CONFIG = {

  githubUser: 'andreparreirasoares',
  contactEmail: 'andre.parreirasoares@students.bfh.ch',

  // Anzahl Projekte pro Seite (Pagination im Browser)
  pageSize: 6,

  // Wie lange API-Antworten im Cache als neu gelten (Millisekunden)
  cacheTtlMs: 10 * 60 * 1000,

  // Für wie viele Repos die Sprach-Details nachgeladen werden (schont das API-Limit)
  languageRepoLimit: 12,
};


// Formel 1 (Bereich "Privates"): kostenlose Jolpica-F1-API (Nachfolger der Ergast-API), kein API-Key nötig.
// Limits laut Betreiber: 4 Anfragen/Sekunde und 500 Anfragen/Stunde.
export const F1 = {
  baseUrl: 'https://api.jolpi.ca/ergast/f1',
  cacheTtlMs: 30 * 60 * 1000, // Wertungen ändern sich nur nach einem Rennen
  officialUrl: 'https://www.formula1.com/en/results',
  pageSize: 10, // Zeilen pro Seite (Pagination in der Tabelle)
  formRaces: 5, // so viele letzte Rennen zeigt die Form-Spalte
};


// Skill-Level von 0 bis 100 (Balkendiagramm im Bereich "Skills") – ehrlich einschätzen!
export const SKILL_CATEGORIES = {
  frontend: { label: 'Frontend', color: '#2563eb' },
  backend: { label: 'Backend', color: '#eb2525' },
  tools: { label: 'Tools & Daten', color: '#10b981' },
  quality: { label: 'Qualität', color: '#f59e0b' },
};

export const SKILLS = [
  { name: 'HTML', level: 85, category: 'frontend' },
  { name: 'CSS', level: 85, category: 'frontend' },
  { name: 'JavaScript', level: 70, category: 'frontend' },
  { name: 'Java', level: 80, category: 'backend' },
  { name: 'C++', level: 65, category: 'backend' },
  { name: 'Python', level: 50, category: 'backend' },
  { name: 'Spring Boot', level: 70, category: 'backend' },
  { name: 'Git', level: 65, category: 'tools' },
  { name: 'REST-APIs', level: 60, category: 'tools' },
  { name: 'Accessibility', level: 55, category: 'quality' },
  { name: 'Testing', level: 45, category: 'quality' },
];

export const PLACEHOLDER_USER = 'DEIN-GITHUB-USERNAME';
