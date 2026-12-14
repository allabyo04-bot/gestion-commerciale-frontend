import { useState, useEffect } from "react";
import { api } from "../api.js";
import { BOUTIQUES, fmt } from "../constants.js";
import { ErrorBanner, selectStyle } from "../components/Shared.jsx";

// Lot 3 : analyses de ventes et de stock (administratrice). Paires de chaussures, retours déduits.
const carte = { background: "#FFFFFF", border: "1px solid #EAE1D2" };
const aujourdhui = () => new Date().toISOString().slice(0, 10);
const ilYAUnAn = () => new Date(Date.now() - 365 * 86400000).toISOString().slice(0, 10);
const moisLisible = (m) => { const [a, n] = m.split("-"); return `${["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."][Number(n) - 1]} ${a}`; };

function Tableau({ colonnes, lignes, vide }) {
  if (!lignes.length) return <p className="text-sm py-3" style={{ color: "#6B5D52" }}>{vide}</p>;
  return (
    <div className="overflow-x-auto"><table className="w-full text-sm">
      <thead><tr style={{ color: "#6B5D52" }}>{colonnes.map((c) => <th key={c.titre} className="text-left font-medium py-2 pr-3" style={c.large ? { minWidth: c.large } : { whiteSpace: "nowrap" }}>{c.titre}</th>)}</tr></thead>
      <tbody>{lignes.map((l, i) => <tr key={l.id || l.marque || l.mois || i} style={{ borderTop: "1px solid #EFE7D9" }}>{colonnes.map((c) => <td key={c.titre} className="py-2 pr-3" style={c.fond ? { background: "#F7EEE6", fontWeight: 600 } : c.large ? { minWidth: c.large } : undefined}>{c.valeur(l)}</td>)}</tr>)}</tbody>
    </table></div>
  );
}

// Raccourcis de période (dates locales de l'ordinateur, pas de décalage d'un jour).
const jourLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const PERIODES = [
  ["Aujourd'hui", () => { const n = new Date(); return [jourLocal(n), jourLocal(n)]; }],
  ["Hier", () => { const h = new Date(Date.now() - 86400000); return [jourLocal(h), jourLocal(h)]; }],
  ["7 derniers jours", () => { const n = new Date(); return [jourLocal(new Date(Date.now() - 6 * 86400000)), jourLocal(n)]; }],
  ["30 derniers jours", () => { const n = new Date(); return [jourLocal(new Date(Date.now() - 29 * 86400000)), jourLocal(n)]; }],
  ["Mois en cours", () => { const n = new Date(); return [jourLocal(new Date(n.getFullYear(), n.getMonth(), 1)), jourLocal(n)]; }],
  ["Mois dernier", () => { const n = new Date(); return [jourLocal(new Date(n.getFullYear(), n.getMonth() - 1, 1)), jourLocal(new Date(n.getFullYear(), n.getMonth(), 0))]; }],
  ["3 derniers mois", () => { const n = new Date(); return [jourLocal(new Date(n.getFullYear(), n.getMonth() - 2, 1)), jourLocal(n)]; }],
  ["Année en cours", () => { const n = new Date(); return [jourLocal(new Date(n.getFullYear(), 0, 1)), jourLocal(n)]; }],
];

function Filtres({ f, set, avecRecherche }) {
  const choisir = (e) => { const p = PERIODES.find(([nom]) => nom === e.target.value); if (p) { const [dateDebut, dateFin] = p[1](); set({ ...f, dateDebut, dateFin }); } };
  return (
    <div className="flex flex-wrap items-end gap-3 mb-4">
      <div><label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Période</label>
        <select value="" onChange={choisir} style={selectStyle}><option value="">Choisir…</option>{PERIODES.map(([nom]) => <option key={nom}>{nom}</option>)}</select></div>
      <div><label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Du</label><input type="date" value={f.dateDebut} onChange={(e) => set({ ...f, dateDebut: e.target.value })} style={selectStyle} /></div>
      <div><label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Au</label><input type="date" value={f.dateFin} onChange={(e) => set({ ...f, dateFin: e.target.value })} style={selectStyle} /></div>
      <div><label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Boutique</label>
        <select value={f.boutique} onChange={(e) => set({ ...f, boutique: e.target.value })} style={selectStyle}><option value="">Les deux</option>{BOUTIQUES.map((b) => <option key={b}>{b}</option>)}</select></div>
      {avecRecherche && <div><label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Chercher une cliente</label><input value={f.q} onChange={(e) => set({ ...f, q: e.target.value })} placeholder="Nom ou téléphone" style={selectStyle} /></div>}
    </div>
  );
}

function useAnalyse(appel, f) {
  const [d, setD] = useState(null);
  const [error, setError] = useState("");
  const valide = !f.dateDebut || !f.dateFin || f.dateDebut <= f.dateFin;
  useEffect(() => {
    if (!valide) return undefined;
    setError("");
    const t = setTimeout(() => {
      appel(Object.fromEntries(Object.entries(f).filter(([, v]) => v))).then(setD).catch((e) => setError(e.message));
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.dateDebut, f.dateFin, f.boutique, f.q, f.marque, f.pointure, f.inactifDepuisMois, f.consentement, valide]);
  return { d, error, setError, valide };
}
const Note = ({ children }) => <p className="text-xs mt-3" style={{ color: "#6B5D52" }}>{children}</p>;
const Chiffre = ({ titre, valeur }) => <div className="rounded-xl p-4" style={carte}><p className="text-xs mb-1" style={{ color: "#6B5D52" }}>{titre}</p><p className="font-display text-2xl font-semibold">{valeur}</p></div>;
const liste = (a) => a.map((x) => `T${x.pointure} (${x.paires})`).join(", ");

// F4 — pointures les plus et les moins vendues, par marque.
export function PointuresParMarque() {
  const [f, setF] = useState({ dateDebut: ilYAUnAn(), dateFin: aujourdhui(), boutique: "", q: "" });
  const { d, error, setError, valide } = useAnalyse(api.analyses.pointuresParMarque, f);
  return (
    <div>
      <Filtres f={f} set={setF} />
      {!valide && <p className="text-xs mb-3" style={{ color: "#B04A3B" }}>Choisis deux dates, la première avant la seconde.</p>}
      <ErrorBanner error={error} onClose={() => setError("")} />
      {d && (
        <div className="space-y-4">
          <Chiffre titre="Paires vendues sur la période" valeur={d.totalPaires} />
          <div className="rounded-xl p-4" style={carte}>
            <Tableau vide="Aucune vente de chaussures sur cette période." lignes={d.marques} colonnes={[
              { titre: "Marque", valeur: (m) => m.marque }, { titre: "Paires", valeur: (m) => m.paires },
              { titre: "Pointures les plus vendues", valeur: (m) => liste(m.plusVendues) },
              { titre: "Pointures les moins vendues", valeur: (m) => (m.detail.length > 1 ? liste(m.moinsVendues) : "—") }]} />
            <Note>Seules les pointures déjà vendues sont comptées. Entre parenthèses : le nombre de paires. Les retours sont déduits.</Note>
          </div>
          {d.marques.map((m) => (
            <details key={m.marque} className="rounded-xl p-4" style={carte}>
              <summary className="text-sm font-medium cursor-pointer">{m.marque} — détail par pointure</summary>
              <div className="flex flex-wrap gap-2 mt-3">{m.detail.map((x) => { const bas = x.paires >= 3 && x.stock <= 1; return <span key={x.pointure} className="px-2 py-1 rounded-lg text-xs" style={{ background: bas ? "#F6DCD6" : "#F1E9DC", color: bas ? "#8C2F23" : undefined }}>T{x.pointure} · {x.paires} vendues · stock {x.stock}{bas ? " ⚠" : ""}</span>; })}</div>
              <p className="text-xs mt-2" style={{ color: "#6B5D52" }}>⚠ = se vend bien (3 paires ou plus) et il reste 1 paire ou moins en stock.</p>
            </details>
          ))}
        </div>
      )}
    </div>
  );
}

// Paires vendues par collection, puis par marque et par modèle, pour une boutique et une période.
export function PairesParCollection() {
  const [f, setF] = useState({ dateDebut: new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10), dateFin: aujourdhui(), boutique: "", q: "" });
  const { d, error, setError, valide } = useAnalyse(api.analyses.pairesParCollection, f);
  const lblStock = f.boutique ? `Stock restant ${f.boutique}` : "Stock restant (les deux)";
  return (
    <div>
      <Filtres f={f} set={setF} />
      {!valide && <p className="text-xs mb-3" style={{ color: "#B04A3B" }}>Choisis deux dates, la première avant la seconde.</p>}
      <ErrorBanner error={error} onClose={() => setError("")} />
      {d && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3" style={{ maxWidth: 420 }}>
            <Chiffre titre="Paires vendues" valeur={fmt(d.totalPaires)} />
            <Chiffre titre="Ventes (F)" valeur={fmt(d.totalCa)} />
          </div>
          {!d.collectionConfiguree && <p className="text-xs" style={{ color: "#B04A3B" }}>Aucune collection n'est encore enregistrée sur les articles : tout apparaît dans « Sans collection ».</p>}
          {d.collections.length === 0 && <div className="rounded-xl p-4" style={carte}><p className="text-sm" style={{ color: "#6B5D52" }}>Aucune paire vendue sur cette période.</p></div>}
          {d.collections.map((c, i) => (
            <details key={c.nom} open={i < 2} className="rounded-xl p-4" style={carte}>
              <summary className="text-sm font-medium cursor-pointer">{c.nom} — {fmt(c.paires)} paire(s) · {fmt(c.ca)} F</summary>
              <div className="mt-3 space-y-4">
                {c.marques.map((m) => (
                  <div key={m.marque}>
                    <p className="text-xs font-semibold mb-1" style={{ color: "#8C3B2E" }}>{m.marque} — {fmt(m.paires)} paire(s) · {fmt(m.ca)} F</p>
                    <Tableau vide="" lignes={m.modeles} colonnes={[
                      { titre: "Modèle", large: 220, valeur: (x) => <>{x.designation}{x.reference ? <span style={{ color: "#6B5D52" }}> · {x.reference}</span> : null}</> },
                      { titre: "Paires vendues", valeur: (x) => x.paires },
                      { titre: "Ventes (F)", valeur: (x) => fmt(x.ca) },
                      { titre: lblStock, valeur: (x) => <span style={{ color: x.paires >= 3 && x.stock <= 1 ? "#B04A3B" : undefined }}>{x.stock}{x.paires >= 3 && x.stock <= 1 ? " ⚠" : ""}</span> }]} />
                  </div>
                ))}
              </div>
            </details>
          ))}
          <Note>Ventes validées de la période, retours déduits ; un échange ne change pas le nombre de paires. La collection est celle enregistrée sur l'article aujourd'hui. Le stock restant est celui d'aujourd'hui (pas celui de la fin de période). ⚠ = se vend bien (3 paires ou plus) et il reste 1 paire ou moins.</Note>
        </div>
      )}
    </div>
  );
}

// F3 — mois de meilleures ventes.
export function MeilleursMois() {
  const [f, setF] = useState({ dateDebut: ilYAUnAn(), dateFin: aujourdhui(), boutique: "", q: "" });
  const { d, error, setError, valide } = useAnalyse(api.analyses.meilleursMois, f);
  return (
    <div>
      <Filtres f={f} set={setF} />
      {!valide && <p className="text-xs mb-3" style={{ color: "#B04A3B" }}>Choisis deux dates, la première avant la seconde.</p>}
      <ErrorBanner error={error} onClose={() => setError("")} />
      {d && (
        <div className="space-y-4">
          <div className="rounded-xl p-4" style={carte}>
            <p className="text-sm font-medium mb-2">Les 5 meilleurs mois</p>
            <Tableau vide="Aucune vente sur cette période." lignes={d.classement} colonnes={[{ titre: "Mois", valeur: (m) => moisLisible(m.mois) }, { titre: "Paires", valeur: (m) => m.paires }, { titre: "Ventes (F)", valeur: (m) => fmt(m.ca) }]} />
          </div>
          <div className="rounded-xl p-4" style={carte}>
            <p className="text-sm font-medium mb-2">Mois par mois</p>
            <Tableau vide="Aucune vente." lignes={d.chrono} colonnes={[{ titre: "Mois", valeur: (m) => moisLisible(m.mois) }, { titre: "Paires", valeur: (m) => m.paires }, { titre: "Ventes (F)", valeur: (m) => fmt(m.ca) },
              { titre: "Même mois, an passé", valeur: (m) => (m.anPasse ? `${m.anPasse.paires} paires · ${fmt(m.anPasse.ca)} F` : "—") },
              { titre: "Évolution", valeur: (m) => { if (!m.anPasse || !m.anPasse.ca) return "—"; const e = Math.round(((m.ca - m.anPasse.ca) / m.anPasse.ca) * 100); return <span style={{ color: e >= 0 ? "#3F6B4A" : "#B04A3B", fontWeight: 600 }}>{e >= 0 ? "+" : ""}{e} %</span>; } }]} />
          </div>
          <div className="rounded-xl p-4" style={carte}>
            <p className="text-sm font-medium mb-2">Par mois de l'année (toutes années confondues sur la période)</p>
            <Tableau vide="Aucune vente." lignes={d.saisonnalite} colonnes={[{ titre: "Mois", valeur: (m) => m.mois }, { titre: "Paires", valeur: (m) => m.paires }, { titre: "Ventes (F)", valeur: (m) => fmt(m.ca) }]} />
          </div>
        </div>
      )}
    </div>
  );
}

// G1 (simple) — nombre de clientes par boutique et habitudes d'achat.
export function HabitudesClientes() {
  const [f, setF] = useState({ dateDebut: "", dateFin: "", boutique: "", q: "", marque: "", pointure: "", inactifDepuisMois: "", consentement: "" });
  const { d, error, setError, valide } = useAnalyse(api.analyses.habitudesClientes, f);
  const [marques, setMarques] = useState([]);
  const [pointures, setPointures] = useState([]);
  useEffect(() => { if (d?.pointuresDispo && !f.pointure) setPointures(d.pointuresDispo); }, [d, f.pointure]);
  const cible = Boolean(f.marque || f.pointure);
  const filtree = cible || f.consentement || f.inactifDepuisMois;
  const libelleCible = [f.marque, f.pointure && `T${f.pointure}`].filter(Boolean).join(" · ");
  const [export_, setExport] = useState(false);
  const exporter = async () => {
    setExport(true);
    try {
      const r = await api.analyses.habitudesClientes({ ...Object.fromEntries(Object.entries(f).filter(([, v]) => v)), tout: "1" });
      const lignes = [["Cliente", "Téléphone", "Consentement WhatsApp", "Dernier achat", "Total paires", cible ? `Paires ${libelleCible}` : "", "Marques préférées", "Pointures", "Boutique"]];
      r.clientes.forEach((c) => lignes.push([c.nomPrenoms, c.telephone || "", c.consentement ? "OUI" : "non", c.dernierAchat ? new Date(c.dernierAchat).toLocaleDateString("fr-FR") : "", c.paires, cible ? c.pairesMarque : "", c.marques.map((m) => `${m.nom} (${m.paires})`).join(", "), c.pointures.map((p) => `T${p.nom}`).join(", "), c.boutiques.join(", ")]));
      const csv = lignes.map((l) => l.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(";")).join("\r\n");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" }));
      a.download = `clientes${libelleCible ? "_" + libelleCible.replace(/[^A-Za-z0-9]+/g, "-") : ""}_${aujourdhui()}.csv`;
      a.click();
    } catch (e) { setError(e.message); }
    setExport(false);
  };
  useEffect(() => { if (d?.marquesDispo && !f.marque) setMarques(d.marquesDispo); }, [d, f.marque]);
  return (
    <div>
      <Filtres f={f} set={setF} avecRecherche />
      <div className="flex flex-wrap items-center gap-2 mb-3 text-sm">
        <span>Marque :</span>
        <select value={f.marque} onChange={(e) => setF({ ...f, marque: e.target.value })} style={selectStyle}>
          <option value="">Toutes les marques</option>
          {marques.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
        <span className="ml-2">Pointure :</span>
        <select value={f.pointure} onChange={(e) => setF({ ...f, pointure: e.target.value })} style={selectStyle}>
          <option value="">Toutes</option>
          {pointures.map((p) => <option key={p} value={p}>T{p}</option>)}
        </select>
        <button onClick={exporter} disabled={export_ || !d} className="ml-auto px-3 py-1.5 rounded-lg text-sm font-medium" style={{ border: "1px solid #DDD3C4", color: "#8C3B2E", opacity: export_ ? 0.6 : 1 }}>{export_ ? "Préparation…" : "Exporter la liste (Excel)"}</button>
      </div>
      <div className="flex flex-wrap items-center gap-4 mb-3 text-sm">
        <label className="flex items-center gap-2">Sans achat depuis
          <select value={f.inactifDepuisMois} onChange={(e) => setF({ ...f, inactifDepuisMois: e.target.value })} style={selectStyle}>
            <option value="">—</option>{[2, 3, 4, 6, 9, 12].map((n) => <option key={n} value={n}>{n} mois</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={f.consentement === "1"} onChange={(e) => setF({ ...f, consentement: e.target.checked ? "1" : "" })} /> Seulement celles qui ont consenti à WhatsApp</label>
      </div>
      {!valide && <p className="text-xs mb-3" style={{ color: "#B04A3B" }}>Choisis deux dates, la première avant la seconde.</p>}
      <ErrorBanner error={error} onClose={() => setError("")} />
      {d && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3"><Chiffre titre="Clientes ayant acheté" valeur={d.nbClientes} />{Object.entries(d.parBoutique).map(([b, n]) => <Chiffre key={b} titre={b} valeur={n} />)}</div>
          <div className="rounded-xl p-4" style={carte}>
            {filtree && <div className="rounded-lg px-4 py-3 mb-3 text-sm" style={{ background: "#F7EEE6", border: "1px solid #EAD9CB" }}>{libelleCible && <><strong>{libelleCible}</strong> : </>}{fmt(d.nbFiltrees)} cliente{d.nbFiltrees > 1 ? "s" : ""}{cible ? `, ${fmt(d.pairesMarqueTotal || 0)} paire${d.pairesMarqueTotal > 1 ? "s" : ""}` : ""}</div>}
            <Tableau vide="Aucune cliente identifiée sur cette période." lignes={d.clientes} colonnes={[
              { titre: "Cliente", valeur: (c) => c.nomPrenoms }, { titre: "Total paires", valeur: (c) => c.paires },
              ...(cible ? [{ titre: f.marque && f.pointure ? "Paires ciblées" : f.marque ? "Paires de la marque" : "Paires de cette pointure", valeur: (c) => c.pairesMarque, fond: true }] : []),
              { titre: "Marques préférées", valeur: (c) => c.marques.map((m) => `${m.nom} (${m.paires})`).join(", ") },
              { titre: "Pointures", large: 150, valeur: (c) => c.pointures.map((p) => `T${p.nom}`).join(", ") }, { titre: "Boutique", valeur: (c) => c.boutiques.join(", ") },
              { titre: "Dernier achat", valeur: (c) => (c.dernierAchat ? new Date(c.dernierAchat).toLocaleDateString("fr-FR") : "—") },
              { titre: "WhatsApp", valeur: (c) => (c.consentement ? "✓" : "—") }]} />
            
            <Note>Les 200 clientes qui ont le plus acheté{cible ? " (selon le ciblage)" : ""}. L'export contient toute la liste. Le détail par modèle, couleur ou talon viendra avec la fiche article enrichie.</Note>
          </div>
        </div>
      )}
    </div>
  );
}
