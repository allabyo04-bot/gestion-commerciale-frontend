import { useState, useEffect } from "react";
import { api } from "../api.js";
import { ErrorBanner } from "../components/Shared.jsx";

const carte = { background: "#FFFFFF", border: "1px solid #EAE1D2" };
const dateFr = (d) => (d ? new Date(d).toLocaleDateString("fr-FR") : "—");

function Tableau({ colonnes, lignes, vide }) {
  if (!lignes.length) return <p className="text-sm py-3" style={{ color: "#6B5D52" }}>{vide}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead><tr style={{ color: "#6B5D52" }}>{colonnes.map((c) => <th key={c.titre} className="text-left font-medium py-2 pr-3">{c.titre}</th>)}</tr></thead>
        <tbody>{lignes.map((l, i) => <tr key={l.id || i} style={{ borderTop: "1px solid #EFE7D9" }}>{colonnes.map((c) => <td key={c.titre} className="py-2 pr-3">{c.valeur(l)}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

function Pastille({ valeur, libelle }) {
  return <div className="rounded-xl px-4 py-3" style={carte}><p className="text-2xl font-semibold" style={{ color: "#8C3B2E" }}>{valeur}</p><p className="text-xs" style={{ color: "#6B5D52" }}>{libelle}</p></div>;
}

// Aperçu de la relance automatique : ce qui partirait demain si la fonction était branchée. Ne déclenche AUCUN envoi.
export default function RelanceAutoView() {
  const [d, setD] = useState(null);
  const [error, setError] = useState("");
  const [plafond, setPlafond] = useState(10);
  useEffect(() => { api.relanceAuto.apercu(plafond).then(setD).catch((e) => setError(e.message)); }, [plafond]);
  if (error) return <ErrorBanner error={error} onClose={() => setError("")} />;
  if (!d) return <p className="text-sm" style={{ color: "#6B5D52" }}>Chargement…</p>;
  const b = d.bilan;
  return (
    <div className="space-y-4">
      <div className="rounded-xl p-4 text-sm" style={{ background: "#F7F1E7", color: "#2B2320" }}>
        <p className="font-medium mb-1">Aperçu — aucun message n'est envoyé</p>
        <p style={{ color: "#6B5D52" }}>1re relance : 3 mois après le dernier achat. 2e relance : 3 mois après la 1re, si la cliente n'est pas revenue. Ensuite, la cliente apparaît dans « À appeler ». Seules comptent les clientes dont le dernier achat connu date d'après le {dateFr(d.debutSuivi)} (date de début du logiciel), qui ont accepté les offres et dont le numéro est valide.</p>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Pastille valeur={d.relance1} libelle="1res relances dues" />
        <Pastille valeur={d.relance2} libelle="2es relances dues" />
        <Pastille valeur={d.aAppeler.length} libelle="À appeler" />
        <Pastille valeur={d.joursPourToutEnvoyer ?? 0} libelle={`jours pour tout envoyer à ${d.plafond}/jour`} />
      </div>
      <div className="flex items-center gap-2 text-sm">
        <label style={{ color: "#6B5D52" }}>Plafond par jour</label>
        <select value={plafond} onChange={(e) => setPlafond(parseInt(e.target.value, 10))} className="rounded-lg px-2 py-1" style={{ border: "1px solid #DDD3C4" }}>
          {[5, 10, 20, 30, 50].map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </div>
      <div className="rounded-xl p-4" style={carte}>
        <p className="text-sm font-medium mb-2">Ce qui partirait demain ({d.demain.length})</p>
        <Tableau vide="Aucune relance due pour le moment." lignes={d.demain} colonnes={[
          { titre: "Cliente", valeur: (l) => l.cliente }, { titre: "Téléphone", valeur: (l) => l.telephone || "—" },
          { titre: "Dernier achat", valeur: (l) => dateFr(l.dernierAchat) }, { titre: "Relance", valeur: (l) => `${l.relance === 2 ? "2e" : "1re"} relance` },
          { titre: "1re relance le", valeur: (l) => dateFr(l.relance1Le) }]} />
      </div>
      <div className="rounded-xl p-4" style={carte}>
        <p className="text-sm font-medium mb-2">À appeler ({d.aAppeler.length})</p>
        <p className="text-xs mb-2" style={{ color: "#6B5D52" }}>Deux relances reçues, aucun retour en boutique depuis plus de {d.joursAvantAAppeler} jours.</p>
        <Tableau vide="Personne à appeler pour le moment." lignes={d.aAppeler} colonnes={[
          { titre: "Cliente", valeur: (l) => l.cliente }, { titre: "Téléphone", valeur: (l) => l.telephone || "—" },
          { titre: "Dernier achat", valeur: (l) => dateFr(l.dernierAchat) }, { titre: "1re relance", valeur: (l) => dateFr(l.relance1Le) }, { titre: "2e relance", valeur: (l) => dateFr(l.relance2Le) }]} />
      </div>
      <div className="rounded-xl p-4 text-sm" style={carte}>
        <p className="font-medium mb-2">Clientes écartées</p>
        <ul className="space-y-1" style={{ color: "#6B5D52" }}>
          <li>{b.sansAchatConnu} sans achat connu depuis le {dateFr(d.debutSuivi)}</li>
          <li>{b.tropRecentes} dont le dernier achat date de moins de 3 mois</li>
          <li>{b.enAttente} déjà relancées, en attente du prochain délai</li>
          <li>{b.sansConsentement} sans accord pour les offres</li>
          <li>{b.refus} ayant répondu STOP</li>
          <li>{b.sansNumero} sans numéro valide</li>
        </ul>
      </div>
    </div>
  );
}
