import { useState, useEffect } from "react";
import { api } from "../api.js";
import { ErrorBanner } from "../components/Shared.jsx";

// « Suivi des messages » (administratrice, interrupteur « campagnes ») : ce qu'il y a à traiter, au même endroit. Lecture seule.
const carte = { background: "#FFFFFF", border: "1px solid #EAE1D2" };
const dateFr = (d) => (d ? new Date(d).toLocaleDateString("fr-FR") : "—");
const dateHeure = (d) => (d ? new Date(d).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—");

function Tableau({ colonnes, lignes, vide }) {
  if (!lignes.length) return <p className="text-sm py-2" style={{ color: "#6B5D52" }}>{vide}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead><tr style={{ color: "#6B5D52" }}>{colonnes.map((c) => <th key={c.titre} className="text-left font-medium py-2 pr-3">{c.titre}</th>)}</tr></thead>
        <tbody>{lignes.map((l, i) => <tr key={i} style={{ borderTop: "1px solid #EFE7D9" }}>{colonnes.map((c) => <td key={c.titre} className="py-2 pr-3">{c.valeur(l)}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

function Bloc({ titre, nombre, aide, children }) {
  return (
    <div className="rounded-xl p-4" style={carte}>
      <p className="text-sm font-medium">{titre} <span className="ml-1 px-2 py-0.5 rounded-full text-xs" style={{ background: nombre ? "#F3DDD8" : "#E9F0EA", color: nombre ? "#8C3B2E" : "#3F6B4A" }}>{nombre}</span></p>
      {aide && <p className="text-xs mt-1 mb-2" style={{ color: "#6B5D52" }}>{aide}</p>}
      {children}
    </div>
  );
}

const Appeler = ({ tel }) => (tel ? <a href={`tel:${tel}`} style={{ color: "#8C3B2E" }}>{tel}</a> : "—");

export default function SuiviMessagesView() {
  const [d, setD] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => { api.campagnes.suiviMessages().then(setD).catch((e) => setError(e.message)); }, []);
  if (error) return <ErrorBanner error={error} onClose={() => setError("")} />;
  if (!d) return <p className="text-sm" style={{ color: "#6B5D52" }}>Chargement…</p>;
  const c = d.cout;
  const stops = d.reponses.filter((r) => r.stop).length;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[[d.reponses.length, `réponses reçues (${d.joursReponses} derniers jours)`], [d.aAppeler.length, "clientes à appeler"], [d.fichesSansSuite.length, "fiches sans suite"], [d.numerosACorriger.total, "numéros à corriger"]].map(([v, l]) => (
          <div key={l} className="rounded-xl px-4 py-3" style={carte}><p className="text-2xl font-semibold" style={{ color: "#8C3B2E" }}>{v}</p><p className="text-xs" style={{ color: "#6B5D52" }}>{l}</p></div>
        ))}
      </div>

      <Bloc titre="Réponses reçues" nombre={d.reponses.length} aide={`Dernier message de chaque numéro, ${d.joursReponses} derniers jours. ${stops ? `${stops} STOP : ne plus leur écrire (à vérifier dans leur fiche).` : ""}`}>
        <Tableau vide="Aucune réponse reçue." lignes={d.reponses} colonnes={[
          { titre: "Quand", valeur: (r) => dateHeure(r.date) }, { titre: "Cliente", valeur: (r) => r.cliente || <span style={{ color: "#6B5D52" }}>Numéro inconnu</span> },
          { titre: "Numéro", valeur: (r) => <a href={`https://wa.me/${String(r.telephone || "").replace(/\D/g, "")}`} target="_blank" rel="noreferrer" style={{ color: "#8C3B2E" }}>{r.telephone}</a> },
          { titre: "Message", valeur: (r) => <span style={r.stop ? { color: "#A33B2E", fontWeight: 600 } : {}}>{r.texte || "—"}</span> }]} />
      </Bloc>

      <Bloc titre="Clientes à appeler" nombre={d.aAppeler.length} aide="Deux relances reçues, sans retour en boutique : un appel de la direction est plus efficace qu'un troisième message.">
        <Tableau vide="Personne à appeler pour le moment." lignes={d.aAppeler} colonnes={[
          { titre: "Cliente", valeur: (l) => l.cliente }, { titre: "Téléphone", valeur: (l) => <Appeler tel={l.telephone} /> }, { titre: "Dernier achat", valeur: (l) => dateFr(l.dernierAchat) }, { titre: "2e relance", valeur: (l) => dateFr(l.relance2Le) }]} />
      </Bloc>

      <Bloc titre="Fiches sans suite" nombre={d.fichesSansSuite.length} aide="Lien « Compléter ma fiche » envoyé il y a plus de 5 jours : jamais ouvert, ou ouvert mais pas rempli.">
        <Tableau vide="Aucune fiche en attente de réponse." lignes={d.fichesSansSuite} colonnes={[
          { titre: "Cliente", valeur: (l) => <>{l.cliente}{l.prospect && <span className="ml-2 text-xs" style={{ color: "#6B5D52" }}>(prospect)</span>}</> },
          { titre: "Envoyé le", valeur: (l) => dateFr(l.envoyeLe) }, { titre: "État", valeur: (l) => (l.etat === "abandonne" ? "Ouvert, pas rempli" : "Jamais ouvert") }]} />
      </Bloc>

      <Bloc titre="Numéros à corriger" nombre={d.numerosACorriger.total} aide="Le message n'a pas pu arriver : le numéro n'a pas de compte WhatsApp. À redemander à la cliente en boutique.">
        <Tableau vide="Aucun numéro à corriger." lignes={d.numerosACorriger.lignes} colonnes={[
          { titre: "Cliente", valeur: (l) => l.cliente }, { titre: "Numéro essayé", valeur: (l) => l.numeroEssaye || l.telephone || "—" }, { titre: "Dernier échec", valeur: (l) => dateFr(l.dernierEchec) }, { titre: "Message", valeur: (l) => l.typeLibelle }]} />
        {d.numerosACorriger.total > d.numerosACorriger.lignes.length && <p className="text-xs mt-2" style={{ color: "#6B5D52" }}>Les {d.numerosACorriger.lignes.length} plus récents sont affichés.</p>}
      </Bloc>

      <div className="rounded-xl p-4 text-sm" style={carte}>
        <p className="font-medium mb-1">Coût du mois (estimation)</p>
        <p style={{ color: "#6B5D52" }}>{c.marketing} messages marketing × {c.coutMarketing} F + {c.utilitaire} messages utilitaires (reçus, crédits…) × {c.coutUtilitaire} F ≈ <b style={{ color: "#2B2320" }}>{c.fcfa.toLocaleString("fr-FR")} F</b>. Le chiffre exact est dans votre compte 360dialog.</p>
      </div>
    </div>
  );
}
