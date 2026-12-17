import { useState, useEffect } from "react";
import { api } from "../api.js";
import { ErrorBanner, inputStyle } from "../components/Shared.jsx";
import MenuPeriode, { jourLocal } from "../components/MenuPeriode.jsx";

// « Corrections de paiement par caissière » (administratrice, interrupteur « controlePaiements ») :
// combien d'erreurs de moyen de paiement par caissière, corrigées au contrôle avant validation ou ensuite par l'administratrice.
const carte = { background: "#FFFFFF", border: "1px solid #EAE1D2" };

export default function CorrectionsPaiementView() {
  const aujourdhui = jourLocal(new Date());
  const [du, setDu] = useState(jourLocal(new Date(Date.now() - 29 * 86400000)));
  const [au, setAu] = useState(aujourdhui);
  const [data, setData] = useState(null);
  const [erreur, setErreur] = useState("");

  useEffect(() => {
    setErreur("");
    api.ventes.correctionsPaiement({ du, au }).then(setData).catch((e) => { setData(null); setErreur(e.message); });
  }, [du, au]);

  return (
    <div>
      <h2 className="font-display text-xl font-semibold mb-1">Corrections de paiement par caissière</h2>
      <p className="text-xs mb-4" style={{ color: "#6B5D52" }}>Erreurs de moyen de paiement (Wave, MTN, Orange…) : celles que la caissière a changées elle-même à l'écran de contrôle avant de valider, et celles que vous avez corrigées ensuite. Les ventes sont rattachées à la caissière qui les a encaissées.</p>
      <div className="flex gap-3 flex-wrap items-end mb-4">
        <MenuPeriode onChoisir={(d, f) => { setDu(d); setAu(f); }} />
        <div><label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Du</label><input type="date" value={du} onChange={(e) => setDu(e.target.value)} style={{ ...inputStyle, marginTop: 0 }} /></div>
        <div><label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Au</label><input type="date" value={au} onChange={(e) => setAu(e.target.value)} style={{ ...inputStyle, marginTop: 0 }} /></div>
      </div>
      <ErrorBanner error={erreur} onClose={() => setErreur("")} />
      {data && (
        <>
          <div className="rounded-xl p-4 mb-4" style={carte}>
            {data.resume.length === 0 ? <p className="text-sm" style={{ color: "#6B5D52" }}>Aucune correction sur cette période.</p> : (
              <table className="w-full text-sm">
                <thead><tr style={{ color: "#6B5D52" }}><th className="text-left font-medium py-2 pr-3">Caissière</th><th className="text-left font-medium py-2 pr-3">Boutique</th><th className="text-right font-medium py-2 pr-3">Changées au contrôle</th><th className="text-right font-medium py-2 pr-3">Corrigées ensuite</th><th className="text-right font-medium py-2">Total</th></tr></thead>
                <tbody>{data.resume.map((c, i) => (
                  <tr key={i} style={{ borderTop: "1px solid #EFE7D9" }}><td className="py-2 pr-3">{c.caissiere}</td><td className="py-2 pr-3">{c.boutique}</td><td className="py-2 pr-3 text-right">{c.corrigeesAuControle}</td><td className="py-2 pr-3 text-right">{c.corrigeesApres}</td><td className="py-2 text-right font-semibold">{c.total}</td></tr>
                ))}</tbody>
              </table>
            )}
          </div>
          {data.detail.length > 0 && (
            <div className="rounded-xl p-4" style={carte}>
              <p className="text-sm font-medium mb-2">Détail (200 dernières)</p>
              <div className="overflow-x-auto"><table className="w-full text-sm">
                <thead><tr style={{ color: "#6B5D52" }}><th className="text-left font-medium py-2 pr-3">Date</th><th className="text-left font-medium py-2 pr-3">Vente</th><th className="text-left font-medium py-2 pr-3">Caissière</th><th className="text-left font-medium py-2 pr-3">Quand</th><th className="text-left font-medium py-2">Changement</th></tr></thead>
                <tbody>{data.detail.map((d, i) => (
                  <tr key={i} style={{ borderTop: "1px solid #EFE7D9" }}><td className="py-2 pr-3 whitespace-nowrap">{new Date(d.date).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</td><td className="py-2 pr-3">{d.vente}</td><td className="py-2 pr-3">{d.caissiere}</td><td className="py-2 pr-3">{d.type === "controle" ? "Au contrôle" : "Corrigée ensuite"}</td><td className="py-2">{d.detail}</td></tr>
                ))}</tbody>
              </table></div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
