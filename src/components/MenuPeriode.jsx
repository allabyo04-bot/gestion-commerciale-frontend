import { selectStyle } from "./Shared.jsx";

// Menu « Période » commun à tous les états : un choix remplit les dates « Du » et « Au » (dates locales de l'ordinateur).
export const jourLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const PERIODES = [
  ["Aujourd'hui", () => { const n = new Date(); return [jourLocal(n), jourLocal(n)]; }],
  ["Hier", () => { const h = new Date(Date.now() - 86400000); return [jourLocal(h), jourLocal(h)]; }],
  ["Semaine en cours", () => { const n = new Date(); const d = new Date(n.getFullYear(), n.getMonth(), n.getDate() - ((n.getDay() + 6) % 7)); return [jourLocal(d), jourLocal(n)]; }],
  ["Semaine précédente", () => { const n = new Date(); const d = new Date(n.getFullYear(), n.getMonth(), n.getDate() - ((n.getDay() + 6) % 7) - 7); return [jourLocal(d), jourLocal(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 6))]; }],
  ["7 derniers jours", () => [jourLocal(new Date(Date.now() - 6 * 86400000)), jourLocal(new Date())]],
  ["30 derniers jours", () => [jourLocal(new Date(Date.now() - 29 * 86400000)), jourLocal(new Date())]],
  ["Mois en cours", () => { const n = new Date(); return [jourLocal(new Date(n.getFullYear(), n.getMonth(), 1)), jourLocal(n)]; }],
  ["Mois dernier", () => { const n = new Date(); return [jourLocal(new Date(n.getFullYear(), n.getMonth() - 1, 1)), jourLocal(new Date(n.getFullYear(), n.getMonth(), 0))]; }],
  ["3 derniers mois", () => { const n = new Date(); return [jourLocal(new Date(n.getFullYear(), n.getMonth() - 2, 1)), jourLocal(n)]; }],
  ["Année en cours", () => { const n = new Date(); return [jourLocal(new Date(n.getFullYear(), 0, 1)), jourLocal(n)]; }],
];

export default function MenuPeriode({ onChoisir, couleur = "#6B5D52" }) {
  const choisir = (e) => { const p = PERIODES.find(([nom]) => nom === e.target.value); if (p) { const [debut, fin] = p[1](); onChoisir(debut, fin); } };
  return (
    <div>
      <label className="block text-xs mb-1" style={{ color: couleur }}>Période</label>
      <select value="" onChange={choisir} style={selectStyle}>
        <option value="">Choisir…</option>
        {PERIODES.map(([nom]) => <option key={nom}>{nom}</option>)}
      </select>
    </div>
  );
}
