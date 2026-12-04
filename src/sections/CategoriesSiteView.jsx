import { useState, useEffect, useCallback, useRef } from "react";
import { api } from "../api.js";
import { ErrorBanner, selectStyle, inputStyle } from "../components/Shared.jsx";

// Catégories du site e-commerce et classement des articles (administratrice, interrupteur « siteEcommerce »).
// Un article peut avoir plusieurs catégories. Le site reçoit les catégories par l'API.
const carte = { background: "#FFFFFF", border: "1px solid #EAE1D2" };
const bouton = { background: "#8C3B2E", color: "#FBF3EC" };
const CATEGORIES_DU_SITE = ["Mariage et cérémonies", "Les incontournables", "Les orthopédiques", "Escarpins", "Mules", "Compensées", "Ballerines", "Sandales", "Snekears", "Mocassins"];

export default function CategoriesSiteView() {
  const [cats, setCats] = useState([]);
  const [donnees, setDonnees] = useState(null);
  const [q, setQ] = useState("");
  const [sans, setSans] = useState(true);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [nouvelle, setNouvelle] = useState("");
  const [enregistrement, setEnregistrement] = useState("");
  const [import_, setImport] = useState(null);
  const fichier = useRef(null);

  const chargerCats = useCallback(() => api.site.categories().then(setCats).catch((e) => setError(e.message)), []);
  const chargerArticles = useCallback(() => api.site.classement({ q, sansCategorie: sans ? "1" : "" }).then(setDonnees).catch((e) => setError(e.message)), [q, sans]);
  useEffect(() => { chargerCats(); }, [chargerCats]);
  useEffect(() => { const t = setTimeout(chargerArticles, 250); return () => clearTimeout(t); }, [chargerArticles]);

  const creer = async (noms) => {
    setError(""); setInfo("");
    try { const r = await api.site.creerCategories(noms); setInfo(`${r.creees} catégorie(s) créée(s)${r.ignorees ? `, ${r.ignorees} déjà existante(s)` : ""}.`); setNouvelle(""); chargerCats(); } catch (e) { setError(e.message); }
  };
  const basculer = async (article, categorieId) => {
    const ids = article.categorieIds.includes(categorieId) ? article.categorieIds.filter((i) => i !== categorieId) : [...article.categorieIds, categorieId];
    setEnregistrement(article.id);
    try { await api.site.classer(article.id, ids); await chargerArticles(); chargerCats(); } catch (e) { setError(e.message); } finally { setEnregistrement(""); }
  };

  // Import Excel / CSV : colonnes « Référence » et « Catégories » (plusieurs séparées par ;). Lecture simple d'un CSV enregistré depuis Excel.
  const lireFichier = async (e) => {
    const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
    setError(""); setInfo("");
    try {
      const texte = (await f.text()).replace(/^﻿/, "");
      const lignes = texte.split(/\r?\n/).filter((l) => l.trim());
      const sep = lignes[0].includes(";") && !lignes[0].includes("\t") ? ";" : lignes[0].includes("\t") ? "\t" : ",";
      const tete = lignes[0].split(sep).map((c) => c.trim().toLowerCase());
      const iRef = tete.findIndex((c) => c.startsWith("réf") || c.startsWith("ref"));
      const iCat = tete.findIndex((c) => c.startsWith("cat"));
      if (iRef < 0 || iCat < 0) throw new Error("Le fichier doit avoir une colonne « Référence » et une colonne « Catégories ».");
      const data = lignes.slice(1).map((l) => { const c = l.split(sep); return { reference: (c[iRef] || "").trim().replace(/^"|"$/g, ""), categories: (c[iCat] || "").replace(/^"|"$/g, "").split(/[;|]/).map((x) => x.trim()).filter(Boolean) }; }).filter((l) => l.reference);
      if (!data.length) throw new Error("Aucune ligne exploitable.");
      const apercu = await api.site.importer({ lignes: data });
      setImport({ lignes: data, apercu });
    } catch (err) { const d = err.data; setError(d?.erreurs ? `${err.message} ${d.erreurs.slice(0, 8).join(" — ")}${d.nbErreurs > 8 ? ` … (+${d.nbErreurs - 8})` : ""}` : err.message); }
  };
  const confirmerImport = async () => {
    try { await api.site.importer({ lignes: import_.lignes, confirmer: true }); setInfo(`Classement appliqué à ${import_.apercu.articles} article(s).`); setImport(null); chargerArticles(); chargerCats(); } catch (e) { setError(e.message); setImport(null); }
  };

  const actives = cats.filter((c) => c.actif);
  return (
    <div className="space-y-4">
      <ErrorBanner error={error} onClose={() => setError("")} />
      {info && <p className="text-sm" style={{ color: "#3F6B4A" }}>{info}</p>}

      <div className="rounded-xl p-4" style={carte}>
        <p className="text-sm font-medium mb-2">Catégories du site</p>
        {cats.length === 0 ? (
          <div>
            <p className="text-xs mb-2" style={{ color: "#6B5D52" }}>Aucune catégorie pour l'instant. On peut créer en un clic celles du site actuel :</p>
            <button onClick={() => creer(CATEGORIES_DU_SITE)} className="px-4 py-2 rounded-lg text-sm font-medium" style={bouton}>Créer les 10 catégories du site</button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">{cats.map((c) => <span key={c.id} className="px-3 py-1 rounded-full text-xs" style={{ background: "#F7F2EA", border: "1px solid #E4D9C8" }}>{c.nom} · {c.nbArticles}</span>)}</div>
        )}
        <div className="flex gap-2 mt-3">
          <input value={nouvelle} onChange={(e) => setNouvelle(e.target.value)} placeholder="Ajouter une catégorie" style={{ ...inputStyle, marginTop: 0, maxWidth: 260 }} />
          <button onClick={() => nouvelle.trim() && creer([nouvelle])} className="px-3 py-2 rounded-lg text-sm" style={{ border: "1px solid #DDD3C4", color: "#6B5D52" }}>Ajouter</button>
        </div>
      </div>

      <div className="rounded-xl p-4" style={carte}>
        <p className="text-sm font-medium mb-1">Classer les articles</p>
        <p className="text-xs mb-3" style={{ color: "#6B5D52" }}>Cliquez sur une ou plusieurs catégories pour chaque article. Le site les reçoit automatiquement.</p>
        <div className="flex flex-wrap items-center gap-3 mb-3 text-sm">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher (nom, marque, référence)" style={{ ...inputStyle, marginTop: 0, maxWidth: 280 }} />
          <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={sans} onChange={(e) => setSans(e.target.checked)} /> Seulement ceux sans catégorie</label>
          {donnees && <span className="text-xs" style={{ color: "#6B5D52" }}>{donnees.sansCategorie} sans catégorie sur {donnees.total} articles actifs</span>}
          <button onClick={() => fichier.current?.click()} className="px-3 py-2 rounded-lg text-xs" style={{ border: "1px solid #DDD3C4", color: "#6B5D52" }}>Importer un fichier (CSV)</button>
          <input ref={fichier} type="file" accept=".csv,.txt" onChange={lireFichier} style={{ display: "none" }} />
        </div>
        {!donnees ? <p className="text-xs">Chargement…</p> : donnees.articles.length === 0 ? <p className="text-xs" style={{ color: "#6B5D52" }}>Aucun article.</p> : (
          <div className="space-y-2">
            {donnees.articles.map((a) => (
              <div key={a.id} className="p-2 rounded-lg" style={{ border: "1px solid #EFE7D9", opacity: enregistrement === a.id ? 0.6 : 1 }}>
                <p className="text-sm"><b>{a.designation}</b> <span className="text-xs" style={{ color: "#6B5D52" }}>· {a.marque} · {a.reference}</span></p>
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {actives.map((c) => { const on = a.categorieIds.includes(c.id); return <button key={c.id} onClick={() => basculer(a, c.id)} className="px-2.5 py-1 rounded-full text-xs" style={{ background: on ? "#8C3B2E" : "#FFFFFF", color: on ? "#FBF3EC" : "#6B5D52", border: "1px solid " + (on ? "#8C3B2E" : "#DDD3C4") }}>{c.nom}</button>; })}
                </div>
              </div>
            ))}
            {donnees.articles.length >= 300 && <p className="text-xs" style={{ color: "#6B5D52" }}>Les 300 premiers sont affichés : affinez la recherche ou classez par lots.</p>}
          </div>
        )}
        <p className="text-xs mt-3" style={{ color: "#6B5D52" }}>Import : un fichier CSV (enregistré depuis Excel) avec une colonne « Référence » et une colonne « Catégories » (plusieurs catégories séparées par un point-virgule). Aperçu avant application, tout ou rien.</p>
      </div>

      {import_ && (
        <div className="fixed inset-0 flex items-center justify-center p-4 z-20" style={{ background: "rgba(43,35,32,0.4)" }}>
          <div className="rounded-xl p-6 max-w-sm w-full" style={{ background: "#FFFFFF" }}>
            <p className="font-display text-lg font-semibold mb-2">Appliquer ce classement ?</p>
            <p className="text-sm mb-5" style={{ color: "#6B5D52" }}>{import_.apercu.articles} article(s) et {import_.apercu.associations} association(s) de catégorie. Le classement actuel de ces articles sera remplacé.</p>
            <div className="flex justify-end gap-3">
              <button onClick={() => setImport(null)} className="px-4 py-2 rounded-lg text-sm" style={{ color: "#6B5D52" }}>Annuler</button>
              <button onClick={confirmerImport} className="px-4 py-2 rounded-lg text-sm font-medium" style={bouton}>Appliquer</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
