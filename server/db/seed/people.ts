/* ==========================================================================
   SEED PEOPLE: fictional staff loaded into the database by `npm run db:reset`.
   Names are invented on purpose. Organisation roles only (admin, executive,
   programme_head, finance, staff); who leads which project is set per project.
   Later these come from Microsoft Entra ID instead.
   ========================================================================== */
import type { Person } from '../../../src/types/domain';

export const people: Person[] = [
  { id: 'u-ama', name: 'Dr. Ama Owusu', email: 'a.owusu@wascal.org', title: 'Head, Renewable Energy & Green Hydrogen', unit: 'Competence Centre', role: 'programme_head', country: 'BF' },
  { id: 'u-ramde', name: 'Prof. Emmanuel Wendsongré Ramdé', email: 'e.ramde@wascal.org', title: 'Executive Director', unit: 'HQ Accra', role: 'executive', country: 'GH' },
  { id: 'u-ibrahim', name: 'Prof. Ibrahim Sawadogo', email: 'i.sawadogo@wascal.org', title: 'Director of Research', unit: 'Competence Centre', role: 'executive', country: 'BF' },
  { id: 'u-fatou', name: 'Dr. Fatou Ndiaye', email: 'f.ndiaye@wascal.org', title: 'Senior Scientist, Climate-Smart Agriculture', unit: 'Competence Centre', role: 'staff', country: 'SN' },
  { id: 'u-kwame', name: 'Kwame Asante', email: 'k.asante@wascal.org', title: 'Grants & Finance Officer', unit: 'Finance', role: 'finance', country: 'GH' },
  { id: 'u-aissata', name: 'Dr. Aïssata Traoré', email: 'a.traore@wascal.org', title: 'Land Use Scientist', unit: 'Competence Centre', role: 'staff', country: 'ML' },
  { id: 'u-chinedu', name: 'Dr. Chinedu Okafor', email: 'c.okafor@wascal.org', title: 'Energy Systems Researcher', unit: 'Competence Centre', role: 'staff', country: 'NG' },
  { id: 'u-esi', name: 'Esi Boateng', email: 'e.boateng@wascal.org', title: 'Research Assistant', unit: 'HQ Accra', role: 'staff', country: 'GH' },
  { id: 'u-moussa', name: 'Moussa Diallo', email: 'm.diallo@wascal.org', title: 'GIS & Remote Sensing Analyst', unit: 'Competence Centre', role: 'staff', country: 'GN' },
  { id: 'u-adjoa', name: 'Prof. Adjoa Mensah', email: 'a.mensah@wascal.org', title: 'Director, Capacity Building', unit: 'HQ Accra', role: 'executive', country: 'GH' },
  { id: 'u-yao', name: 'Dr. Yao Kouassi', email: 'y.kouassi@wascal.org', title: 'Coordinator, IMP-EGH', unit: 'Graduate Programme', role: 'programme_head', country: 'CI' },
  { id: 'u-binta', name: 'Binta Jallow', email: 'b.jallow@wascal.org', title: 'Communications Officer', unit: 'HQ Accra', role: 'staff', country: 'GM' },
  { id: 'u-kossi', name: 'Kossi Agbeko', email: 'k.agbeko@wascal.org', title: 'Data Manager, WADI', unit: 'ICT', role: 'admin', country: 'TG' },
  { id: 'u-mariama', name: 'Dr. Mariama Sesay', email: 'm.sesay@wascal.org', title: 'Disaster Risk Scientist', unit: 'Competence Centre', role: 'staff', country: 'SL' },
  { id: 'u-joao', name: 'João Tavares', email: 'j.tavares@wascal.org', title: 'Marine Science Associate', unit: 'Graduate Programme', role: 'staff', country: 'CV' },
  // SECRETARIES: keep the tracker up to date for the directors they work for (`assists`)
  { id: 'u-grace', name: 'Grace Addo', email: 'g.addo@wascal.org', title: 'Executive Assistant, Directorate', unit: 'HQ Accra', role: 'assistant', country: 'GH', assists: ['u-ramde', 'u-ibrahim', 'u-adjoa'] },
  { id: 'u-awa', name: 'Awa Compaoré', email: 'a.compaore@wascal.org', title: 'Programme Secretary, Energy & Graduate Studies', unit: 'Competence Centre', role: 'assistant', country: 'BF', assists: ['u-ama', 'u-yao'] },
];

export const personById = (id: string) => people.find((p) => p.id === id);
