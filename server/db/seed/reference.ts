/* ==========================================================================
   SEED REFERENCE DATA: funders and programmes (with their heads).
   New funders are also created automatically when someone types a new name.
   ========================================================================== */
import type { Funder, Programme } from '../../../src/types/domain';

export const funders: Funder[] = [
  { id: 'f-bmftr', name: 'German Federal Ministry of Research, Technology and Space', short: 'BMFTR' },
  { id: 'f-cs4rra', name: 'CS4RRA Joint Call', short: 'CS4RRA' },
  { id: 'f-ecowas', name: 'ECOWAS Commission', short: 'ECOWAS' },
  { id: 'f-giz', name: 'Deutsche Gesellschaft für Internationale Zusammenarbeit', short: 'GIZ' },
  { id: 'f-wb', name: 'World Bank', short: 'World Bank' },
];

export const programmes: Programme[] = [
  { id: 'pr-land', name: 'Land Use Systems & Nature-Based Solutions', short: 'Land Use', headIds: [], kind: 'research' },
  { id: 'pr-ews', name: 'Risks, Early Warning & Anticipatory Action', short: 'Early Warning', headIds: [], kind: 'research' },
  { id: 'pr-csa', name: 'Climate-Smart Agriculture & Food Security', short: 'Agriculture', headIds: [], kind: 'research' },
  { id: 'pr-h2', name: 'Renewable Energy & Green Hydrogen', short: 'Energy & H₂', headIds: ['u-ama'], kind: 'research' },
  { id: 'pr-gsp', name: 'Graduate Studies Programme', short: 'Graduate', headIds: ['u-yao'], kind: 'graduate' },
  { id: 'pr-cicles', name: 'Climate & Environmental Services (CICLES)', short: 'CICLES', headIds: [], kind: 'service' },
  { id: 'pr-events', name: 'Events & Calls', short: 'Events', headIds: [], kind: 'event' },
];
