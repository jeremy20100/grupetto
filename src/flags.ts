// Codes pays UCI/CIO → ISO 3166-1 alpha-2, pour les drapeaux officiels (images Flagpedia / flagcdn.com)
const IOC: Record<string, string> = {
  NED: 'nl', GER: 'de', SUI: 'ch', DEN: 'dk', BEL: 'be', FRA: 'fr', ITA: 'it', ESP: 'es', POR: 'pt', GBR: 'gb', IRL: 'ie',
  AUS: 'au', NZL: 'nz', USA: 'us', CAN: 'ca', COL: 'co', ECU: 'ec', VEN: 've', CHI: 'cl', URU: 'uy', NOR: 'no', AUT: 'at',
  CZE: 'cz', SVK: 'sk', CRO: 'hr', SLO: 'si', ERI: 'er', RSA: 'za', EST: 'ee', UZB: 'uz', KAZ: 'kz', MLT: 'mt', RUS: 'ru',
  POL: 'pl', LUX: 'lu', LAT: 'lv', LTU: 'lt', MEX: 'mx', ARG: 'ar', JPN: 'jp', SWE: 'se', FIN: 'fi', HUN: 'hu', ISR: 'il',
  BUL: 'bg', ROU: 'ro', UKR: 'ua', ALB: 'al', ETH: 'et', RWA: 'rw', CRC: 'cr', BRA: 'br', CHN: 'cn', KOR: 'kr', TUR: 'tr',
};
export const flagUrl = (nat?: string | null) => {
  const iso = nat ? IOC[nat.toUpperCase()] : undefined;
  return iso ? `https://flagcdn.com/w40/${iso}.png` : null;
};
// Code équipe en 3 lettres : celui de la base, sinon dérivé du nom
export const teamCode = (team: string, code?: string | null) => {
  if (code) return code.toUpperCase();
  if (!team || team === '—') return '—';
  const words = team.replace(/[^A-Za-zÀ-ÿ0-9 ]/g, ' ').split(/\s+/).filter((w) => w && !/^(team|pro|cycling|the)$/i.test(w));
  const s = words.length >= 3 ? words.slice(0, 3).map((w) => w[0]).join('') : (words.join('')).slice(0, 3);
  return s.toUpperCase();
};
