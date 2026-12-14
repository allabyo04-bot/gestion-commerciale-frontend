import { useState, useEffect } from "react";
import { api } from "../api.js";
import { ErrorBanner } from "../components/Shared.jsx";
import MenuPeriode from "../components/MenuPeriode.jsx";

// Suivi des reçus WhatsApp : envoyés / échoués par jour et par boutique, avec le détail des échecs (administratrice).
const jourIso = (d) => d.toISOString().slice(0, 10);
const carte = { background: "#FFFFFF", border: "1px solid #EAE1D2" };
const fr = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" });

export function SuiviRecusWhatsapp() {
  const [du, setDu] = useState(jourIso(new Date(Date.now() - 29 * 86400000)));
  const [au, setAu] = useState(jourIso(new Date()));
  const [d, setD] = useState(null);
  const [error, setError] = useState("");
  const valide = du && au && du <= au;
  useEffect(() => {
    if (!valide) return;
    setError("");
    api.recuWhatsapp.suivi({ du, au }).then(setD).catch((e) => setError(e.message));
  }, [du, au, valide]);

  const boutiques = d ? [...new Set(d.parJour.map((l) => l.boutique))].sort() : [];
  const parBoutique = boutiques.map((b) => ({
    boutique: b,
    envoyes: d.parJour.filter((l) => l.boutique === b).reduce((s, l) => s + l.envoyes, 0),
    echecs: d.parJour.filter((l) => l.boutique === b).reduce((s, l) => s + l.echecs, 0),
  }));
  const jours = d ? [...new Set(d.parJour.map((l) => l.jour))] : [];
  const cellule = (jour, b) => d.parJour.find((l) => l.jour === jour && l.boutique === b);

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-lg font-semibold" style={{ color: "#2B2118" }}>Suivi des reçus WhatsApp</h3>
        <p className="text-sm" style={{ color: "#6B5D52" }}>Chaque tentative d'envoi du reçu est comptée. Les ventes sans consentement ou sans numéro valide ne donnent lieu à aucune tentative et n'apparaissent pas ici.</p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <MenuPeriode onChoisir={(d, f) => { setDu(d); setAu(f); }} />
        <label className="text-sm" style={{ color: "#6B5D52" }}>Du<input type="date" value={du} onChange={(e) => setDu(e.target.value)} className="block mt-1 px-3 py-2 rounded-lg border text-sm" style={{ borderColor: "#EAE1D2" }} /></label>
        <label className="text-sm" style={{ color: "#6B5D52" }}>Au<input type="date" value={au} onChange={(e) => setAu(e.target.value)} className="block mt-1 px-3 py-2 rounded-lg border text-sm" style={{ borderColor: "#EAE1D2" }} /></label>
      </div>
      {!valide && <p className="text-sm" style={{ color: "#B04A3B" }}>La date de début doit précéder la date de fin.</p>}
      <ErrorBanner error={error} onClose={() => setError("")} />
      {d && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
            <div className="rounded-xl p-4" style={carte}><div className="text-xs" style={{ color: "#6B5D52" }}>Acceptés par WhatsApp</div><div className="text-2xl font-semibold" style={{ color: "#3F6B4A" }}>{d.totaux.envoyes}</div></div>
            <div className="rounded-xl p-4" style={carte}><div className="text-xs" style={{ color: "#6B5D52" }}>Échoués (total)</div><div className="text-2xl font-semibold" style={{ color: d.totaux.echecs ? "#B04A3B" : "#2B2118" }}>{d.totaux.echecs}</div></div>
            <div className="rounded-xl p-4" style={carte}><div className="text-xs" style={{ color: "#6B5D52" }}>Remis sur le téléphone</div><div className="text-2xl font-semibold" style={{ color: "#3F6B4A" }}>{d.totaux.remis}</div></div>
            <div className="rounded-xl p-4" style={carte}><div className="text-xs" style={{ color: "#6B5D52" }}>Sans nouvelle de la remise</div><div className="text-2xl font-semibold" style={{ color: d.totaux.sansNouvelle ? "#A8823D" : "#2B2118" }}>{d.totaux.sansNouvelle}</div></div>
            {parBoutique.map((b) => (
              <div key={b.boutique} className="rounded-xl p-4" style={carte}>
                <div className="text-xs" style={{ color: "#6B5D52" }}>{b.boutique}</div>
                <div className="text-sm"><span className="font-semibold" style={{ color: "#3F6B4A" }}>{b.envoyes}</span> envoyés · <span className="font-semibold" style={{ color: b.echecs ? "#B04A3B" : "#2B2118" }}>{b.echecs}</span> échoués</div>
              </div>
            ))}
          </div>

          {jours.length === 0 ? (
            <p className="text-sm" style={{ color: "#6B5D52" }}>Aucun envoi sur cette période.</p>
          ) : (
            <div className="rounded-xl overflow-x-auto" style={carte}>
              <table className="w-full text-sm">
                <thead>
                  <tr style={{ background: "#FBF7F0", color: "#6B5D52" }}>
                    <th className="text-left px-3 py-2">Jour</th>
                    {boutiques.map((b) => <th key={b} className="text-right px-3 py-2">{b}<div className="text-xs font-normal">envoyés / échoués</div></th>)}
                  </tr>
                </thead>
                <tbody>
                  {jours.map((j) => (
                    <tr key={j} style={{ borderTop: "1px solid #EAE1D2" }}>
                      <td className="px-3 py-2">{fr(j)}</td>
                      {boutiques.map((b) => {
                        const c = cellule(j, b);
                        return <td key={b} className="px-3 py-2 text-right">{c ? <><span style={{ color: "#3F6B4A" }}>{c.envoyes}</span> / <span style={{ color: c.echecs ? "#B04A3B" : "#6B5D52", fontWeight: c.echecs ? 600 : 400 }}>{c.echecs}</span></> : <span style={{ color: "#B9AD9C" }}>—</span>}</td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {d.derniers.length > 0 && (
            <div>
              <h4 className="font-semibold mb-2" style={{ color: "#2B2118" }}>Derniers reçus acceptés par WhatsApp</h4>
              <p className="text-xs mb-2" style={{ color: "#6B5D52" }}>« Remis » ou « lu » = le message est bien arrivé sur le téléphone. « Accepté seulement » = WhatsApp l'a pris en charge mais n'a pas (encore) confirmé la remise ; si cela dure, le message n'est probablement pas arrivé (numéro sans WhatsApp, modèle bloqué, etc.).</p>
              <div className="rounded-xl overflow-x-auto" style={carte}>
                <table className="w-full text-sm">
                  <thead><tr style={{ background: "#FBF7F0", color: "#6B5D52" }}><th className="text-left px-3 py-2">Date</th><th className="text-left px-3 py-2">Boutique</th><th className="text-left px-3 py-2">Vente</th><th className="text-left px-3 py-2">Cliente</th><th className="text-left px-3 py-2">Téléphone</th><th className="text-left px-3 py-2">État</th></tr></thead>
                  <tbody>
                    {d.derniers.map((e) => {
                      const ok = e.etat === "delivered" || e.etat === "read";
                      return (
                        <tr key={e.id} style={{ borderTop: "1px solid #EAE1D2" }}>
                          <td className="px-3 py-2 whitespace-nowrap">{new Date(e.date).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</td>
                          <td className="px-3 py-2">{e.boutique}</td>
                          <td className="px-3 py-2">{e.vente || "—"}</td>
                          <td className="px-3 py-2">{e.cliente || "—"}</td>
                          <td className="px-3 py-2">{e.telephone || "—"}</td>
                          <td className="px-3 py-2 font-medium" style={{ color: ok ? "#3F6B4A" : "#A8823D" }}>{e.etat === "read" ? "Lu" : e.etat === "delivered" ? "Remis" : e.etat === "sent" ? "Accepté seulement" : "Accepté, remise inconnue"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {d.echecs.length > 0 && (
            <div>
              <h4 className="font-semibold mb-2" style={{ color: "#B04A3B" }}>Envois échoués ({d.echecs.length}{d.echecs.length >= 200 ? "+, les 200 plus récents" : ""})</h4>
              <div className="rounded-xl overflow-x-auto" style={carte}>
                <table className="w-full text-sm">
                  <thead><tr style={{ background: "#FBF7F0", color: "#6B5D52" }}><th className="text-left px-3 py-2">Date</th><th className="text-left px-3 py-2">Boutique</th><th className="text-left px-3 py-2">Vente</th><th className="text-left px-3 py-2">Cliente</th><th className="text-left px-3 py-2">Téléphone</th><th className="text-left px-3 py-2">Motif</th></tr></thead>
                  <tbody>
                    {d.echecs.map((e) => (
                      <tr key={e.id} style={{ borderTop: "1px solid #EAE1D2" }}>
                        <td className="px-3 py-2 whitespace-nowrap">{new Date(e.date).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</td>
                        <td className="px-3 py-2">{e.boutique}</td>
                        <td className="px-3 py-2">{e.vente || "—"}</td>
                        <td className="px-3 py-2">{e.cliente || "—"}</td>
                        <td className="px-3 py-2">{e.telephone || "—"}</td>
                        <td className="px-3 py-2" style={{ color: "#B04A3B" }}>{e.erreur || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
