/* Demo PAST PROJECTS (archive): invented examples of WASCAL projects from
   before the tracker. Real ones come in through the import on the Past
   projects page. */
export const pastProjects = [
  {
    id: 'pp-1', role: 'lead', wascalShareEUR: 9_800_000, grantNumber: 'BMBF 01LG1201A', kind: 'capacity',
    code: 'WRAP-GSP1', title: 'Graduate Studies Programme, first phase', programmeId: 'pr-gsp', funderIds: ['f-bmftr'],
    start: '2012-01-01', end: '2016-12-31', budgetEUR: 9_800_000, countries: ['BF', 'GH', 'NE', 'SN', 'TG', 'ML', 'NG', 'BJ', 'CI', 'GM'],
    partners: ['University of Lomé', 'Université Abdou Moumouni'], leadName: 'Graduate Studies Directorate',
    summary: 'Ten doctoral and master programmes on climate change at partner universities across West Africa.',
    results: '172 PhD and master graduates; 10 programmes accredited at partner universities.', confidential: false,
    links: [{ label: 'Final report', url: 'https://wascal.sharepoint.com/sites/archive/GSP1-final-report.pdf' }],
  },
  {
    id: 'pp-2', role: 'lead', wascalShareEUR: 4_100_000, grantNumber: 'BMBF 01LG1202B', kind: 'research',
    code: 'WASCAL-CR1', title: 'Core Research Programme on land use and climate', programmeId: 'pr-land', funderIds: ['f-bmftr'],
    start: '2013-06-01', end: '2017-05-31', budgetEUR: 6_200_000, countries: ['BF', 'GH', 'BJ'],
    partners: ['University of Bonn', 'KNUST'], leadName: 'Dr. Kwabena Mensah',
    summary: 'Observation network and field studies on how land use changes local climate and yields.',
    results: 'Three observatories set up (Dano, Vea, Dassari); 48 journal articles.', confidential: false,
    links: [{ label: 'Observatory data portal', url: 'https://wascal.sharepoint.com/sites/archive/CR1' }],
  },
  {
    id: 'pp-3', role: 'partner', wascalShareEUR: 380_000, grantNumber: 'WB-P158421', kind: 'research',
    code: 'EWS-NIGER', title: 'Flood early warning pilot for the Niger basin', programmeId: 'pr-ews', funderIds: ['f-wb'],
    start: '2016-03-01', end: '2019-02-28', budgetEUR: 1_450_000, countries: ['NE', 'ML'],
    partners: ['Niger Basin Authority'], leadName: 'Dr. Aïssata Maïga',
    summary: 'Forecast-based flood warnings for 40 riverside communities.', results: 'Warnings reached 120,000 people in the 2018 flood season.',
    confidential: false, links: [],
  },
  {
    id: 'pp-4', role: 'partner', wascalShareEUR: 610_000, grantNumber: 'GIZ 81234567', kind: 'capacity',
    code: 'CSA-SCALE', title: 'Scaling climate-smart agriculture with farmer field schools', programmeId: 'pr-csa', funderIds: ['f-giz'],
    start: '2018-01-01', end: '2021-12-31', budgetEUR: 2_300_000, countries: ['GH', 'TG', 'BJ'],
    partners: ['Ministry of Food and Agriculture, Ghana'], leadName: 'Esi Boateng',
    summary: 'Drought-tolerant varieties and seasonal advisories through 300 farmer field schools.', results: '18,000 farmers trained; yields up 22% on average.',
    confidential: false, links: [{ label: 'Final report', url: 'https://wascal.sharepoint.com/sites/archive/CSA-SCALE-final.pdf' }],
  },
  {
    id: 'pp-5', role: 'lead', wascalShareEUR: 2_350_000, grantNumber: 'BMBF 03SF0606', kind: 'research',
    code: 'H2-ATLAS', title: 'West African Green Hydrogen Potential Atlas', programmeId: 'pr-h2', funderIds: ['f-bmftr'],
    start: '2020-09-01', end: '2023-08-31', budgetEUR: 3_100_000, countries: ['BF', 'GH', 'NG', 'NE', 'ML', 'SN', 'TG', 'BJ', 'CI', 'GM', 'GN', 'SL', 'CV', 'DE'],
    partners: ['Forschungszentrum Jülich'], leadName: 'Dr. Ama Owusu',
    summary: 'Map of where green hydrogen can be made cheaply across ECOWAS.', results: 'Atlas published; basis for the PV2H and NIGERIA4H2 projects.',
    confidential: false, links: [{ label: 'Atlas', url: 'https://wascal.sharepoint.com/sites/archive/H2-atlas' }],
  },
  {
    id: 'pp-6', role: 'subcontractor', wascalShareEUR: 480_000, grantNumber: 'ECW/2021/CF-07', kind: 'advisory',
    code: 'ECOWAS-ADV', title: 'Advisory to ECOWAS on climate finance readiness', programmeId: 'pr-cicles', funderIds: ['f-ecowas'],
    start: '2021-02-01', end: '2022-06-30', budgetEUR: 480_000, countries: ['GH', 'NG', 'SN'],
    partners: [], leadName: 'Prof. Ibrahim Sawadogo',
    summary: 'Confidential advisory on member states’ readiness for climate finance.', results: 'Report delivered to the ECOWAS Commission.',
    confidential: true, links: [],
  },
];
