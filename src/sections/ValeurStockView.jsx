import { useState, useEffect } from "react";
import { api } from "../api.js";
import { BOUTIQUES, fmt } from "../constants.js";
import { ErrorBanner, selectStyle } from "../components/Shared.jsx";
import MenuPeriode from "../components/MenuPeriode.jsx";

// Lot 7 (I1) : valeur du stock au prix d'achat et au prix de vente, écart, marge. Administratrice seulement.
// Taux de marque (par rapport au prix de vente) en premier, choix de Djenie ; taux de marge (par rapport au prix d'achat) en option.
const jourIso = (d) => d.toISOString().slice(0, 10);
const carte = { background: "#FFFFFF", border: "1px solid #EAE1D2" };
const pct = (n) => (n == null ? "—" : `${String(n).replace(".", ",")} %`);

export function ValeurStock() {
  const [dateDebut, setDateDebut] = useState(jourIso(new Date(Date.now() - 30 * 86400000)));
  const [dateFin, setDateFin] = useState(jourIso(new Date()));
  const [boutique, setBoutique] = useState("");
  const [surAchat, setSurAchat] = useState(false);
  const [inclureVeille, setInclureVeille] = useState(false);
  const [regrouper, setRegrouper] = useState("article"); // article | marque | collection
  const [d, setD] = useState(null);
  const [error, setError] = useState("");
  const valide = dateDebut && dateFin && dateDebut <= dateFin;
  useEffect(() => {
    if (!valide) return;
    setError("");
    api.valeurStock({ dateDebut, dateFin, boutique, inclureVeille: inclureVeille ? "1" : "" }).then(setD).catch((e) => setError(e.message));
  }, [dateDebut, dateFin, boutique, valide, inclureVeille]);
  const taux = (o) => (surAchat ? o.tauxMarge : o.tauxMarque);
  const libelleTaux = surAchat ? "Taux de marge (sur prix d'achat)" : "Taux de marque (sur prix de vente)";
  return (
    <div>
      <div className="flex flex-wrap items-end gap-3 mb-4">
        <MenuPeriode onChoisir={(d, f) => { setDateDebut(d); setDateFin(f); }} />
        <div><label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Ventes du</label><input type="date" value={dateDebut} onChange={(e) => setDateDebut(e.target.value)} style={selectStyle} /></div>
        <div><label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>au</label><input type="date" value={dateFin} onChange={(e) => setDateFin(e.target.value)} style={selectStyle} /></div>
        <div><label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Boutique</label>
          <select value={boutique} onChange={(e) => setBoutique(e.target.value)} style={selectStyle}><option value="">Les deux</option>{BOUTIQUES.map((b) => <option key={b}>{b}</option>)}</select></div>
        <label className="flex items-center gap-2 text-sm" style={{ color: "#6B5D52" }}><input type="checkbox" checked={inclureVeille} onChange={(e) => setInclureVeille(e.target.checked)} /> Inclure les articles en veille</label>
        <button type="button" onClick={() => setSurAchat(!surAchat)} className="px-3 py-2 rounded-lg text-sm" style={{ border: "1px solid #DDD3C4", color: "#6B5D52" }}>{surAchat ? "Afficher le taux de marque" : "Afficher le taux de marge (sur prix d'achat)"}</button>
      </div>
      <ErrorBanner error={error} onClose={() => setError("")} />
      {d && (
        <div className="space-y-5">
          <div>
            <p className="text-sm font-medium mb-2">Stock actuel ({d.stock.paires} article{d.stock.paires > 1 ? "s" : ""} en stock)</p>
            {d.stock.veille?.paires > 0 && <p className="text-xs mb-2" style={{ color: "#8A6A22" }}>{d.stock.inclureVeille ? "Compte " : "Ne compte pas "}{d.stock.veille.paires} paire(s) d'articles en veille, soit {fmt(d.stock.veille.valeurVente)} F au prix de vente{d.stock.inclureVeille ? "." : " (coche « Inclure les articles en veille » pour les ajouter)."}</p>}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[["Valeur au prix d'achat", `${fmt(d.stock.valeurAchat)} F`], ["Valeur au prix de vente", `${fmt(d.stock.valeurVente)} F`], ["Écart (marge potentielle)", `${fmt(d.stock.ecart)} F`], [libelleTaux, pct(taux(d.stock))]].map(([t, v]) => (
                <div key={t} className="rounded-xl p-4" style={carte}><p className="text-xs mb-1" style={{ color: "#6B5D52" }}>{t}</p><p className="font-display text-xl font-semibold">{v}</p></div>
              ))}
            </div>
            {d.stock.pairesSansPrixAchat > 0 && <p className="text-xs mt-2" style={{ color: "#8A6A22" }}>{d.stock.pairesSansPrixAchat} article(s) en stock n'ont pas de prix d'achat : ils sont comptés dans la valeur de vente seulement, et exclus de l'écart.</p>}
          </div>
          <div>
            <p className="text-sm font-medium mb-2">Marge réalisée sur les ventes du {new Date(dateDebut).toLocaleDateString("fr-FR")} au {new Date(dateFin).toLocaleDateString("fr-FR")}</p>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[["Ventes (avec prix d'achat connu)", `${fmt(d.ventesPeriode.caAvecPrixAchat)} F`], ["Coût d'achat", `${fmt(d.ventesPeriode.coutAchat)} F`], ["Marge", `${fmt(d.ventesPeriode.marge)} F`], [libelleTaux, pct(taux(d.ventesPeriode))]].map(([t, v]) => (
                <div key={t} className="rounded-xl p-4" style={carte}><p className="text-xs mb-1" style={{ color: "#6B5D52" }}>{t}</p><p className="font-display text-xl font-semibold">{v}</p></div>
              ))}
            </div>
            {d.ventesPeriode.caSansPrixAchat > 0 && <p className="text-xs mt-2" style={{ color: "#8A6A22" }}>{fmt(d.ventesPeriode.caSansPrixAchat)} F de ventes concernent des articles sans prix d'achat : non comptés. Le prix d'achat est celui facturé par le fournisseur (sans transport ni douane) : la marge réelle est un peu plus basse.</p>}
          </div>
          <div className="rounded-xl p-4" style={carte}>
            <div className="flex items-center gap-2 flex-wrap mb-2">
              <p className="text-sm font-medium">Regrouper par</p>
              {[["article", "Article"], ["marque", "Marque"], ["collection", "Collection"]].map(([id, lib]) => (
                <button key={id} type="button" onClick={() => setRegrouper(id)} className="px-3 py-1 rounded-full text-sm"
                  style={regrouper === id ? { background: "#8C3B2E", color: "#FBF3EC" } : { border: "1px solid #DDD3C4", color: "#6B5D52" }}>{lib}</button>
              ))}
            </div>
            {regrouper !== "article" && (() => {
              const groupes = new Map();
              for (const a of d.articles) {
                const cle = (regrouper === "marque" ? a.marque : a.collection) || (regrouper === "marque" ? "Non renseignée" : "Sans collection");
                const g = groupes.get(cle) || { nom: cle, quantite: 0, vente: 0, achat: 0, venteAvecAchat: 0, sansAchat: 0 };
                g.quantite += a.quantite; g.vente += a.valeurVente || 0;
                if (a.prixAchat != null) { g.achat += a.valeurAchat || 0; g.venteAvecAchat += a.valeurVente || 0; } else g.sansAchat += a.quantite;
                groupes.set(cle, g);
              }
              const lignes = [...groupes.values()].sort((x, y) => y.vente - x.vente);
              return (
                <div className="overflow-x-auto"><table className="w-full text-sm">
                  <thead><tr style={{ color: "#6B5D52" }}>{[regrouper === "marque" ? "Marque" : "Collection", "Stock", "Valeur d'achat", "Valeur de vente", "Écart", libelleTaux].map((t, i) => <th key={t} className={`py-2 ${i === 0 ? "text-left" : "text-right"}`}>{t}</th>)}</tr></thead>
                  <tbody>{lignes.map((g) => { const ecart = g.venteAvecAchat - g.achat; const base = surAchat ? g.achat : g.venteAvecAchat; const t = g.achat > 0 || g.venteAvecAchat > 0 ? (base > 0 ? Math.round((ecart / base) * 1000) / 10 : null) : null;
                    return (
                    <tr key={g.nom} style={{ borderTop: "1px solid #EFE7D9" }}>
                      <td className="py-2">{g.nom}{g.sansAchat > 0 && <span className="text-xs" style={{ color: "#8A6A22" }}> ({g.sansAchat} sans prix d'achat)</span>}</td>
                      <td className="text-right">{g.quantite}</td><td className="text-right">{g.achat > 0 ? `${fmt(g.achat)} F` : "—"}</td>
                      <td className="text-right">{fmt(g.vente)} F</td><td className="text-right">{g.achat > 0 ? `${fmt(ecart)} F` : "—"}</td><td className="text-right font-medium">{pct(t)}</td>
                    </tr>); })}</tbody></table></div>
              );
            })()}
            {regrouper === "article" && <div className="overflow-x-auto"><table className="w-full text-sm">
              <thead><tr style={{ color: "#6B5D52" }}>{["Article", "Marque", "Stock", "Achat", "Vente", "Marge", libelleTaux].map((t, i) => <th key={t} className={`py-2 ${i < 2 ? "text-left" : "text-right"}`}>{t}</th>)}</tr></thead>
              <tbody>{d.articles.map((a) => (
                <tr key={a.id} style={{ borderTop: "1px solid #EFE7D9" }}>
                  <td className="py-2">{a.designation}</td><td>{a.marque}</td><td className="text-right">{a.quantite}</td>
                  <td className="text-right">{a.prixAchat != null ? `${fmt(a.prixAchat)} F${a.prixAchatEuro != null ? ` (${String(a.prixAchatEuro).replace(".", ",")} €)` : ""}` : "—"}</td>
                  <td className="text-right">{fmt(a.prixVente)} F</td><td className="text-right">{a.marge != null ? `${fmt(a.marge)} F` : "—"}</td><td className="text-right font-medium">{pct(surAchat ? a.tauxMarge : a.tauxMarque)}</td>
                </tr>
              ))}</tbody></table></div>}
          </div>
        </div>
      )}
    </div>
  );
}
