import type { Entite } from '../types';
import { formatPhoneFr } from './domain';

function escapeVCardValue(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

export function buildContactVCard(entite: Entite): string {
  const nom = (entite.nom || '').trim();
  const prenom = (entite.prenom || '').trim();
  const fullName =
    (entite.nom_complet || '').trim() ||
    [prenom, nom].filter(Boolean).join(' ').trim() ||
    'Contact';

  const nNom = nom || (!prenom ? fullName : '');
  const nPrenom = prenom;

  const lines: string[] = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `N:${escapeVCardValue(nNom)};${escapeVCardValue(nPrenom)};;;`,
    `FN:${escapeVCardValue(fullName)}`,
  ];

  const fonction = (entite.fonction || '').trim();
  if (fonction) {
    lines.push(`TITLE:${escapeVCardValue(fonction)}`);
  }

  const batiments = (entite.batiments || []).filter((b) => b.nom?.trim());
  if (batiments.length > 0) {
    lines.push(`ORG:${escapeVCardValue(batiments[0].nom.trim())}`);
    if (batiments.length > 1) {
      const note = `Bâtiments : ${batiments.map((b) => b.nom.trim()).join(', ')}`;
      lines.push(`NOTE:${escapeVCardValue(note)}`);
    }
  }

  const rawPhone = (entite.telephone || '').trim();
  if (rawPhone) {
    const cleanPhone = rawPhone.startsWith('+')
      ? `+${rawPhone.slice(1).replace(/\D+/g, '')}`
      : formatPhoneFr(rawPhone).replace(/\s+/g, '');
    if (/\d/.test(cleanPhone)) {
      const isMobile = /^(?:0[67]|\+33[67])/.test(cleanPhone);
      lines.push(`TEL;TYPE=${isMobile ? 'CELL' : 'WORK'},VOICE:${cleanPhone}`);
    }
  }

  const email = (entite.email || '').trim();
  if (email) {
    lines.push(`EMAIL;TYPE=INTERNET,WORK:${escapeVCardValue(email)}`);
  }

  lines.push('END:VCARD');
  return `${lines.join('\r\n')}\r\n`;
}

export function downloadContactVCard(entite: Entite): void {
  const vcf = buildContactVCard(entite);
  const blob = new Blob([vcf], { type: 'text/vcard;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const safeBase = (entite.nom_complet || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const filename = `${safeBase || 'contact'}.vcf`;

  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  // Délai avant révocation pour éviter l'échec du téléchargement sur Android Chrome
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}
