import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { api } from "../api.js";
import { Field, inputStyle, selectStyle } from "../components/Shared.jsx";

// Lot 5 (F2) : fiche article enrichie. Les caractéristiques (couleur, matière, hauteur du talon...) sont créées par
// l'administratrice ; les filtres du stock sont construits à partir de ces listes.
const FAMILLES_CARAC = ["Chaussure", "Sac", "Article d'entretien"];

// Charge les caractéristiques et leurs valeurs par article ; ne fait rien tant que le lot est éteint.
export function useCaracteristiques(actif) {
  const [defs, setDefs] = useState([]);
  const [lignes, setLignes] = useState([]);
  const recharger = useCallback(async () => {
    if (!actif) return;
    try {
      const [d, l] = await Promise.all([api.caracteristiques.list(), api.caracteristiques.articles()]);
      setDefs(d); setLignes(l);
    } catch { /* l'écran Stock reste utilisable sans ces informations */ }
  }, [actif]);
  useEffect(() => { recharger(); }, [recharger]);
  const liens = useMemo(() => {
    const m = new Map();
    for (const l of lignes) { if (!m.has(l.articleId)) m.set(l.articleId, {}); m.get(l.articleId)[l.caracteristiqueId] = l.valeurId; }
    return m;
  }, [lignes]);
  return { actif, defs, liens, recharger };
}

const concerne = (def, famille) => def.actif && (!def.famille || !famille || famille === "Tous" || def.famille === famille);

// Un menu déroulant par caractéristique ; une caractéristique créée demain apparaît ici sans rien changer.
export function FiltresCaracteristiques({ carac, famille, filtres, setFiltres }) {
  if (!carac.actif) return null;
  const visibles = carac.defs.filter((d) => concerne(d, famille) && d.valeurs.some((v) => v.actif));
  if (!visibles.length) return null;
  const nb = Object.values(filtres).filter(Boolean).length;
  return (
    <div className="flex gap-2 flex-wrap items-center mb-4">
      {visibles.map((d) => (
        <select key={d.id} value={filtres[d.id] || ""} onChange={(e) => setFiltres({ ...filtres, [d.id]: e.target.value })} style={selectStyle}>
          <option value="">{d.nom} : toutes</option>
          {d.valeurs.filter((v) => v.actif).map((v) => <option key={v.id} value={v.id}>{v.valeur}</option>)}
        </select>
      ))}
      {nb > 0 && <button onClick={() => setFiltres({})} className="text-xs" style={{ color: "#6B5D52" }}>Effacer les filtres ({nb})</button>}
    </div>
  );
}

// Vrai si l'article répond à tous les filtres choisis.
export function correspondAuxFiltres(carac, articleId, filtres) {
  const choisis = Object.entries(filtres).filter(([, v]) => v);
  if (!choisis.length) return true;
  const siens = carac.liens.get(articleId) || {};
  return choisis.every(([cid, vid]) => siens[cid] === vid);
}

export function BadgesCaracteristiques({ carac, article }) {
  if (!carac.actif) return null;
  const siens = carac.liens.get(article.id) || {};
  const items = carac.defs.map((d) => [d, d.valeurs.find((v) => v.id === siens[d.id])]).filter(([, v]) => v);
  if (!items.length) return null;
  return (
    <div className="flex gap-1.5 flex-wrap mt-2">
      {items.map(([d, v]) => (
        <span key={d.id} className="text-[11px] px-2 py-0.5 rounded-full" style={{ background: "#FBF3EC", color: "#6B5D52", border: "1px solid #EAE1D2" }} title={d.nom}>{d.nom} : {v.valeur}</span>
      ))}
    </div>
  );
}

// Champs de la fiche article (fenêtre « Nouvel article » / « Modifier »).
// Saisie assistée : on tape les premières lettres, la liste se réduit ; une valeur absente peut être créée d'un clic.
function ChampValeur({ def, valeurId, onChoisir, onCreer, enAttente }) {
  const valeurs = def.valeurs.filter((v) => v.actif || v.id === valeurId);
  const choisie = valeurs.find((v) => v.id === valeurId);
  const [texte, setTexte] = useState(choisie?.valeur || "");
  const [ouvert, setOuvert] = useState(false);
  // La liste s'ouvre vers le haut quand il n'y a pas assez de place en dessous (champs du bas du formulaire, coupés par la fenêtre).
  const racine = useRef(null);
  const [versLeHaut, setVersLeHaut] = useState(false);
  const placer = () => {
    const el = racine.current; if (!el) return;
    let zone = el.parentElement;
    while (zone && !/(auto|scroll)/.test(getComputedStyle(zone).overflowY)) zone = zone.parentElement;
    const bas = zone ? zone.getBoundingClientRect().bottom : window.innerHeight;
    const haut = zone ? zone.getBoundingClientRect().top : 0;
    const r = el.getBoundingClientRect();
    const dessous = Math.min(bas, window.innerHeight) - r.bottom;
    const dessus = r.top - Math.max(haut, 0);
    setVersLeHaut(dessous < 200 && dessus > dessous);
  };
  useEffect(() => { setTexte(choisie?.valeur || ""); }, [valeurId]); // eslint-disable-line react-hooks/exhaustive-deps
  const norm = (t) => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const q = norm(texte);
  const propositions = valeurs.filter((v) => !q || norm(v.valeur).includes(q)).slice(0, 8);
  const exacte = valeurs.find((v) => norm(v.valeur) === q);
  const peutCreer = q && !exacte;
  // Texte tapé qui ne correspond à aucune valeur : signalé au formulaire pour ne pas l'oublier à l'enregistrement.
  useEffect(() => { if (enAttente) enAttente.current[def.id] = peutCreer ? texte.trim() : ""; return () => { if (enAttente) delete enAttente.current[def.id]; }; }, [peutCreer, texte]); // eslint-disable-line react-hooks/exhaustive-deps
  const taper = (t) => { setTexte(t); setOuvert(true); if (!t.trim() && valeurId) onChoisir(""); };
  const prendre = (v) => { setTexte(v.valeur); setOuvert(false); onChoisir(v.id); };
  return (
    <div className="relative" ref={racine}>
      <input value={texte} onChange={(e) => taper(e.target.value)} onFocus={() => { placer(); setOuvert(true); }} onBlur={() => setTimeout(() => setOuvert(false), 150)}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (exacte) prendre(exacte); else if (propositions.length === 1) prendre(propositions[0]); else if (peutCreer) { setOuvert(false); onCreer(texte.trim()); } } }}
        placeholder="Taper pour chercher…" autoComplete="off" style={inputStyle} />
      {texte && <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { setTexte(""); onChoisir(""); }} className="absolute right-2 top-1/2 -translate-y-1/2 text-xs" style={{ color: "#6B5D52" }} aria-label="Effacer">✕</button>}
      {!ouvert && peutCreer && <p className="text-xs mt-1" style={{ color: "#B3261E" }}>⚠ « {texte.trim()} » n'existe pas encore : appuie sur Entrée ou clique dans le champ puis sur « ➕ Créer ».</p>}
      {ouvert && (propositions.length > 0 || peutCreer) && (
        <div className={`absolute z-20 w-full rounded-lg overflow-hidden ${versLeHaut ? "bottom-full mb-1" : "mt-1"}`} style={{ background: "#FFFFFF", border: "1px solid #EAE1D2", maxHeight: "220px", overflowY: "auto", boxShadow: "0 4px 14px rgba(43,35,32,0.15)" }}>
          {propositions.map((v) => <button key={v.id} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => prendre(v)} className="w-full text-left px-3 py-2 text-sm" style={{ borderTop: "1px solid #EFE7D9" }}>{v.valeur}</button>)}
          {peutCreer && <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={async () => { setOuvert(false); await onCreer(texte.trim()); }} className="w-full text-left px-3 py-2 text-sm font-medium" style={{ borderTop: "1px solid #EFE7D9", color: "#3F6B4A" }}>➕ Créer « {texte.trim()} »</button>}
        </div>
      )}
    </div>
  );
}

// `seulement` : n'affiche que la caractéristique de ce nom ; `sauf` : liste de noms à ne pas afficher (ex. « Genre » quand le Public fait le travail).
export function ChampsCaracteristiques({ carac, famille, valeurs, onChange, onError, seulement, sauf = [], titre = "Caractéristiques", aide, compact = false, colonnes = 2, enAttente }) {
  if (!carac.actif) return null;
  const defs = carac.defs.filter((d) => concerne(d, famille) && (!seulement || d.nom.trim().toLowerCase() === seulement.toLowerCase()) && !sauf.some((n) => n.toLowerCase() === d.nom.trim().toLowerCase()));
  if (!defs.length) return null;
  const creer = async (def, texte) => {
    try {
      const v = await api.caracteristiques.ajouterValeur(def.id, texte);
      await carac.recharger();
      onChange({ ...valeurs, [def.id]: v.id });
    } catch (e) { onError(e.message); }
  };
  return (
    <div className={compact ? "" : "mt-4 pt-4"} style={compact ? undefined : { borderTop: "1px solid #EFE7D9" }}>
      {titre && <p className="text-xs font-mono uppercase tracking-wide mb-3" style={{ color: "#8C3B2E" }}>{titre}</p>}
      <div className={`grid gap-x-3 ${colonnes === 3 ? "grid-cols-2 sm:grid-cols-3" : colonnes === 1 ? "grid-cols-1" : "grid-cols-2"}`}>
        {defs.map((d) => (
          <Field key={d.id} label={d.nom}>
            <ChampValeur def={d} enAttente={enAttente} valeurId={valeurs[d.id] || ""} onChoisir={(id) => onChange({ ...valeurs, [d.id]: id })} onCreer={(t) => creer(d, t)} />
          </Field>
        ))}
      </div>
      {aide && <p className="text-xs" style={{ color: "#6B5D52" }}>{aide}</p>}
    </div>
  );
}

// Onglet « Caractéristiques » (administratrice) : créer, masquer, supprimer des caractéristiques et leurs valeurs.
export function GestionCaracteristiques({ carac, onError }) {
  const [nom, setNom] = useState("");
  const [famille, setFamille] = useState("");
  const [nouvelles, setNouvelles] = useState({});
  const agir = async (f) => { try { await f(); await carac.recharger(); } catch (e) { onError(e.message); } };
  const ajouter = () => nom.trim() && agir(async () => { await api.caracteristiques.creer({ nom: nom.trim(), famille: famille || null }); setNom(""); });

  return (
    <div>
      <p className="text-xs mb-4" style={{ color: "#6B5D52" }}>
        Chaque caractéristique ci-dessous devient automatiquement un filtre dans « Articles » et un champ de la fiche article. Une valeur déjà utilisée par des articles ne peut être que masquée.
      </p>
      <div className="flex items-center gap-2 mb-6 flex-wrap">
        <input value={nom} onChange={(e) => setNom(e.target.value)} onKeyDown={(e) => e.key === "Enter" && ajouter()} placeholder="Nouvelle caractéristique (ex. Semelle)" className="flex-1 min-w-48 px-3 py-2 rounded-lg text-sm outline-none" style={{ border: "1px solid #DDD3C4", background: "#FFFFFF" }} />
        <select value={famille} onChange={(e) => setFamille(e.target.value)} style={selectStyle}>
          <option value="">Pour tous les articles</option>
          {FAMILLES_CARAC.map((f) => <option key={f} value={f}>{f} seulement</option>)}
        </select>
        <button onClick={ajouter} className="px-4 py-2 rounded-lg text-sm font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC" }}>Ajouter</button>
      </div>
      <div className="grid sm:grid-cols-2 gap-4">
        {carac.defs.map((d) => (
          <div key={d.id} className="rounded-xl p-4" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2", opacity: d.actif ? 1 : 0.55 }}>
            <div className="flex items-center justify-between mb-2">
              <p className="font-medium text-sm">{d.nom} <span className="text-xs font-normal" style={{ color: "#6B5D52" }}>· {d.famille || "tous les articles"}</span></p>
              <span className="flex gap-3 text-xs">
                <button className="underline" onClick={() => agir(() => api.caracteristiques.modifier(d.id, { actif: !d.actif }))}>{d.actif ? "Masquer" : "Réactiver"}</button>
                <button className="underline" style={{ color: "#B04A3B" }} onClick={() => window.confirm(`Supprimer la caractéristique « ${d.nom} » et ses valeurs ?`) && agir(() => api.caracteristiques.supprimer(d.id))}>Supprimer</button>
              </span>
            </div>
            <div className="flex gap-1.5 flex-wrap mb-3">
              {d.valeurs.map((v) => (
                <span key={v.id} className="text-xs px-2.5 py-1 rounded-full flex items-center gap-1.5" style={{ background: v.actif ? "#F1E9DC" : "#EEE8DE", color: v.actif ? "#2B2320" : "#A89B8C", textDecoration: v.actif ? "none" : "line-through" }}>
                  {v.valeur}{v.nbArticles > 0 && <span style={{ color: "#6B5D52" }}>({v.nbArticles})</span>}
                  <button title="Renommer (tous les articles concernés suivent)" onClick={() => { const n = window.prompt(`Nouveau nom pour « ${v.valeur} » :`, v.valeur); if (n && n.trim() && n.trim() !== v.valeur) agir(() => api.caracteristiques.modifierValeur(v.id, { valeur: n.trim() })); }}>✎</button>
                  <button title={v.actif ? "Masquer" : "Réactiver"} onClick={() => agir(() => api.caracteristiques.modifierValeur(v.id, { actif: !v.actif }))}>{v.actif ? "◐" : "↺"}</button>
                  {v.nbArticles === 0 && <button title="Supprimer" style={{ color: "#B04A3B" }} onClick={() => agir(() => api.caracteristiques.supprimerValeur(v.id))}>✕</button>}
                </span>
              ))}
              {d.valeurs.length === 0 && <span className="text-xs" style={{ color: "#6B5D52" }}>Aucune valeur pour l'instant.</span>}
            </div>
            <div className="flex gap-1.5">
              <input value={nouvelles[d.id] || ""} onChange={(e) => setNouvelles({ ...nouvelles, [d.id]: e.target.value })} placeholder="Nouvelle valeur"
                onKeyDown={(e) => e.key === "Enter" && (nouvelles[d.id] || "").trim() && agir(async () => { await api.caracteristiques.ajouterValeur(d.id, nouvelles[d.id]); setNouvelles({ ...nouvelles, [d.id]: "" }); })}
                className="flex-1 px-2 py-1 rounded text-xs outline-none" style={{ border: "1px solid #DDD3C4" }} />
              <button onClick={() => (nouvelles[d.id] || "").trim() && agir(async () => { await api.caracteristiques.ajouterValeur(d.id, nouvelles[d.id]); setNouvelles({ ...nouvelles, [d.id]: "" }); })} className="text-xs px-2 py-1 rounded" style={{ background: "#8C3B2E", color: "#FBF3EC" }}>+</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
