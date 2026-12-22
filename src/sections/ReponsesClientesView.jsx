import { useState, useEffect, useCallback } from "react";
import { api } from "../api.js";
import { ErrorBanner } from "../components/Shared.jsx";

// « Réponses des clientes » (administratrice, interrupteur « reponsesClientes ») : tout ce que les clientes ont écrit sur WhatsApp,
// une carte par cliente, avec ce qui reste à traiter. « Traité » se rouvre tout seul si la cliente écrit de nouveau.
const carte = { background: "#FFFFFF", border: "1px solid #EAE1D2" };
const PERIODES = [[1, "Aujourd'hui"], [7, "7 jours"], [30, "30 jours"]];
const heure = (d) => new Date(d).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export default function ReponsesClientesView() {
  const [jours, setJours] = useState(7);
  const [seulementATraiter, setSeulementATraiter] = useState(true);
  const [relanceSeule, setRelanceSeule] = useState(false); // seulement les clientes qui ont répondu après une relance automatique
  const [groupe, setGroupe] = useState("connues"); // clientes reconnues, ou numéros inconnus (prospects, publicités)
  const [depliees, setDepliees] = useState({});
  const [d, setD] = useState(null);
  const [error, setError] = useState("");
  const [occupe, setOccupe] = useState(null);

  const charger = useCallback(async () => {
    try { setD(await api.reponsesClientes.liste(jours)); } catch (e) { setError(e.message); }
  }, [jours]);
  useEffect(() => { charger(); }, [charger]);

  const agir = async (cle, fn) => {
    setOccupe(cle); setError("");
    try { await fn(); await charger(); } catch (e) { setError(e.message); } finally { setOccupe(null); }
  };

  if (!d) return <div><ErrorBanner error={error} onClose={() => setError("")} /><p className="text-sm" style={{ color: "#6B5D52" }}>Chargement…</p></div>;
  const duGroupe = d.contacts.filter((c) => (groupe === "connues" ? c.connue : !c.connue));
  const aTraiterGroupe = groupe === "connues" ? d.aTraiterConnues : d.aTraiterInconnus;
  const totalGroupe = groupe === "connues" ? d.totalConnues : d.totalInconnus;
  const parRelance = relanceSeule ? duGroupe.filter((c) => c.apresRelance) : duGroupe;
  const affiches = seulementATraiter ? parRelance.filter((c) => !c.traitee) : parRelance;
  const libRelance = (c) => `${c.relanceModele === "relance_6_mois_remise" ? "relance 6 mois" : "relance 3 mois"} du ${new Date(c.relanceLe).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" })}`;
  const LIMITE = 220;
  const pastille = (actif) => actif ? { background: "#2B2320", color: "#FBF3EC" } : { border: "1px solid #DDD3C4", color: "#6B5D52" };

  return (
    <div>
      <ErrorBanner error={error} onClose={() => setError("")} />
      <div className="rounded-xl p-4 mb-4" style={carte}>
        <p className="text-sm font-medium">Réponses des clientes</p>
        <p className="text-xs mt-1 mb-3" style={{ color: "#6B5D52" }}>Ce que les clientes ont répondu sur WhatsApp (aux relances, aux remerciements, aux reçus…). Quand une réponse est traitée, appuyez sur « Traité » : elle disparaît de la liste, et revient seulement si la cliente écrit de nouveau.</p>
        <div className="flex flex-wrap gap-2 items-center">
          {PERIODES.map(([n, l]) => <button key={n} onClick={() => setJours(n)} className="text-sm px-3 py-1.5 rounded-full" style={pastille(jours === n)}>{l}</button>)}
          <span className="mx-1" style={{ color: "#DDD3C4" }}>|</span>
          <button onClick={() => { setSeulementATraiter(true); setRelanceSeule(false); }} className="text-sm px-3 py-1.5 rounded-full" style={pastille(seulementATraiter && !relanceSeule)}>À traiter ({aTraiterGroupe})</button>
          <button onClick={() => { setSeulementATraiter(false); setRelanceSeule(false); }} className="text-sm px-3 py-1.5 rounded-full" style={pastille(!seulementATraiter && !relanceSeule)}>Toutes ({totalGroupe})</button>
          {groupe === "connues" && <button onClick={() => { setSeulementATraiter(true); setRelanceSeule(true); }} className="text-sm px-3 py-1.5 rounded-full" style={relanceSeule ? { background: "#8C3B2E", color: "#FBF3EC" } : { border: "1px solid #8C3B2E", color: "#8C3B2E" }}>Après une relance ({d.aTraiterRelance})</button>}
          {aTraiterGroupe > 0 && (
            <button disabled={occupe === "tout"} onClick={() => { if (window.confirm(`Marquer les ${aTraiterGroupe} réponse(s) comme traitées ?`)) agir("tout", () => api.reponsesClientes.toutTraiter(jours, groupe)); }} className="text-sm px-3 py-1.5 rounded-full ml-auto" style={{ border: "1px solid #DDD3C4", color: "#6B5D52" }}>Tout marquer comme traité</button>
          )}
        </div>
      </div>
      <div className="flex gap-2 mb-4">
        <button onClick={() => { setGroupe("connues"); }} className="text-sm px-4 py-2 rounded-xl font-medium" style={groupe === "connues" ? { background: "#8C3B2E", color: "#FBF3EC" } : { border: "1px solid #DDD3C4", color: "#6B5D52", background: "#fff" }}>Clientes ({d.aTraiterConnues} à traiter)</button>
        <button onClick={() => { setGroupe("inconnus"); setRelanceSeule(false); }} className="text-sm px-4 py-2 rounded-xl font-medium" style={groupe === "inconnus" ? { background: "#8C3B2E", color: "#FBF3EC" } : { border: "1px solid #DDD3C4", color: "#6B5D52", background: "#fff" }}>Numéros inconnus ({d.aTraiterInconnus} à traiter)</button>
      </div>
      {groupe === "inconnus" && <p className="text-xs mb-3" style={{ color: "#6B5D52" }}>Numéros qui ne sont dans aucune fiche cliente : parfois des futures clientes qui demandent un prix, souvent des publicités. À lire de temps en temps.</p>}

      {affiches.length === 0 && (
        <div className="rounded-xl p-6 text-center" style={carte}>
          <p className="text-sm" style={{ color: "#3F6B4A" }}>{relanceSeule ? "Aucune cliente à traiter parmi celles qui ont répondu à une relance." : totalGroupe === 0 ? "Aucune réponse reçue sur cette période." : "Toutes les réponses sont traitées ✓"}</p>
        </div>
      )}

      <div className="space-y-3">
        {affiches.map((c) => (
          <div key={c.fin8} className="rounded-xl p-4" style={{ ...carte, borderColor: c.stop && !c.traitee ? "#B04A3B" : "#EAE1D2", opacity: c.traitee ? 0.7 : 1 }}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-sm font-semibold">
                  {c.cliente || "Numéro inconnu"}
                  {c.apresRelance && <span className="ml-2 px-2 py-0.5 rounded-full text-xs font-medium" style={{ background: "#FFF4E5", color: "#7A4A12", border: "1px solid #E8C58A" }}>Répond à la {libRelance(c)}</span>}
                  {c.stop && <span className="ml-2 px-2 py-0.5 rounded-full text-xs font-medium" style={{ background: "#F3DDD8", color: "#8C3B2E" }}>STOP — ne plus lui écrire</span>}
                  {c.traitee && <span className="ml-2 px-2 py-0.5 rounded-full text-xs" style={{ background: "#E9F0EA", color: "#3F6B4A" }}>Traité</span>}
                </p>
                <p className="text-xs" style={{ color: "#6B5D52" }}><a href={`tel:+${String(c.telephone).replace(/\D/g, "")}`} style={{ color: "#8C3B2E" }}>{c.telephone}</a></p>
              </div>
              {c.traitee
                ? <button disabled={occupe === c.fin8} onClick={() => agir(c.fin8, () => api.reponsesClientes.rouvrir(c.telephone))} className="text-xs px-3 py-1.5 rounded-lg" style={{ border: "1px solid #DDD3C4", color: "#6B5D52" }}>Rouvrir</button>
                : <button disabled={occupe === c.fin8} onClick={() => agir(c.fin8, () => api.reponsesClientes.traiter(c.telephone))} className="text-sm px-4 py-2 rounded-lg font-medium" style={{ background: "#3F6B4A", color: "#F3F7F3", opacity: occupe === c.fin8 ? 0.6 : 1 }}>Traité ✓</button>}
            </div>
            <div className="mt-2 space-y-1">
              {c.messages.map((m, i) => (
                <p key={i} className="text-sm"><span className="text-xs mr-2" style={{ color: "#6B5D52" }}>{heure(m.date)}</span>« {m.texte.length > LIMITE && !depliees[`${c.fin8}-${i}`] ? `${m.texte.slice(0, LIMITE)}…` : m.texte} »{m.texte.length > LIMITE && <button onClick={() => setDepliees({ ...depliees, [`${c.fin8}-${i}`]: !depliees[`${c.fin8}-${i}`] })} className="ml-2 text-xs underline" style={{ color: "#8C3B2E" }}>{depliees[`${c.fin8}-${i}`] ? "Réduire" : "Voir tout"}</button>}</p>
              ))}
            </div>
            {c.traitee && <p className="text-xs mt-2" style={{ color: "#6B5D52" }}>Traité par {c.traiteePar} le {heure(c.traiteeLe)}</p>}
            <p className="text-xs mt-2" style={{ color: "#6B5D52" }}>Pour répondre : WhatsApp (360dialog).</p>
          </div>
        ))}
      </div>
    </div>
  );
}
