/* WASCAL member countries (+ Germany for partners), with English and French names. */
import type { CountryCode } from '@/types/domain';

export const countries: Record<CountryCode, { en: string; fr: string }> = {
  BJ: { en: 'Benin', fr: 'Bénin' },
  BF: { en: 'Burkina Faso', fr: 'Burkina Faso' },
  CV: { en: 'Cabo Verde', fr: 'Cap-Vert' },
  CI: { en: "Côte d'Ivoire", fr: "Côte d'Ivoire" },
  GM: { en: 'The Gambia', fr: 'Gambie' },
  GH: { en: 'Ghana', fr: 'Ghana' },
  GN: { en: 'Guinea', fr: 'Guinée' },
  ML: { en: 'Mali', fr: 'Mali' },
  NE: { en: 'Niger', fr: 'Niger' },
  NG: { en: 'Nigeria', fr: 'Nigéria' },
  SN: { en: 'Senegal', fr: 'Sénégal' },
  SL: { en: 'Sierra Leone', fr: 'Sierra Leone' },
  TG: { en: 'Togo', fr: 'Togo' },
  DE: { en: 'Germany', fr: 'Allemagne' },
};
