import { useState, useEffect } from "react";
import { api } from "../api.js";
import { fmt } from "../constants.js";
import { ErrorBanner } from "../components/Shared.jsx";

// Pilotage du mois (administratrice, interrupteur « pilotage ») : une seule page pour voir comment s'est passé le mois,
// comparé au mois précédent et au même mois de l'an dernier. Lecture seule.
const carte = { background: "#FFFFFF", border: "1px solid #EAE1D2" };
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const LIBELLE = { remerciement_achat: "Remerciement après achat", relance_cliente: "Relance (cliente absente)", catalogue_arrivage: "Catalogue (nouvel arrivage)" };
const nomMois = (m) => { const [a, n] = String(m).split("-"); return `${MOIS[Number(n) - 1] || n} ${a}`; };
const moisCourant = () => new Date().toISOString().slice(0, 7);
function decaler(m, delta) { const [a, n] = m.split("-").map(Number); const d = new Date(Date.UTC(a, n - 1 + delta, 1)); return d.toISOString().slice(0, 7); }

function Evolution({ v }) {
  if (v == null) return <span className="text-xs" style={{ color: "#6B5D52" }}>pas de comparaison</span>;
  return <span className="text-xs font-medium" style={{ color: v >= 0 ? "#2F6B3A" : "#A33A2A" }}>{v >= 0 ? "▲ +" : "▼ "}{String(v).replace(".", ",")} %</span>;
}
function Chiffre({ titre, valeur, detail }) {
  return (
    <div className="rounded-xl p-4" style={carte}>
      <p className="text-xs" style={{ color: "#6B5D52" }}>{titre}</p>
      <p className="text-xl font-semibold mt-1" style={{ color: "#3A2E26" }}>{valeur}</p>
      {detail && <div className="mt-1">{detail}</div>}
    </div>
  );
}
function Bloc({ titre, children }) {
  return <div className="rounded-xl p-4" style={carte}><p className="text-sm font-medium mb-2">{titre}</p>{children}</div>;
}
const Ligne = ({ a, b }) => <div className="flex justify-between text-sm py-1" style={{ borderTop: "1px solid #F4EEE3" }}><span>{a}</span><span className="font-medium">{b}</span></div>;

export default function PilotageView() {
  const [mois, setMois] = useState(moisCourant());
  const [d, setD] = useState(null);
  const [error, setError] = useState("");
  const [enCours, setEnCours] = useState(false);

  useEffect(() => {
    let annule = false;
    setEnCours(true); setError("");
    api.pilotage.mois(mois).then((r) => { if (!annule) setD(r); }).catch((e) => { if (!annule) setError(e.message); }).finally(() => { if (!annule) setEnCours(false); });
    return () => { annule = true; };
  }, [mois]);

  const v = d?.ventes;
  const bouton = { border: "1px solid #EAE1D2", background: "#FFFFFF" };
  return (
    <div className="space-y-4">
      <ErrorBanner error={error} onClose={() => setError("")} />
      <div className="flex items-center gap-2 flex-wrap">
        <button onClick={() => setMois(decaler(mois, -1))} className="px-3 py-1.5 rounded-lg text-sm" style={bouton}>← Mois précédent</button>
        <p className="text-base font-semibold capitalize px-2">{nomMois(mois)}</p>
        <button onClick={() => setMois(decaler(mois, 1))} disabled={mois >= moisCourant()} className="px-3 py-1.5 rounded-lg text-sm" style={{ ...bouton, opacity: mois >= moisCourant() ? 0.4 : 1 }}>Mois suivant →</button>
        {mois !== moisCourant() && <button onClick={() => setMois(moisCourant())} className="px-3 py-1.5 rounded-lg text-sm underline" style={{ color: "#8C3B2E" }}>Ce mois-ci</button>}
        {enCours && <span className="text-xs" style={{ color: "#6B5D52" }}>Chargement…</span>}
      </div>

      {d && (
        <>
          <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
            <Chiffre titre="Chiffre d'affaires" valeur={`${fmt(v.ca)} F`} detail={<Evolution v={d.comparaison.moisPrecedent.evolutionCa} />} />
            <Chiffre titre="Ventes" valeur={fmt(v.nb)} detail={<span className="text-xs" style={{ color: "#6B5D52" }}>{fmt(v.paires)} article(s) vendu(s)</span>} />
            <Chiffre titre="Panier moyen" valeur={`${fmt(v.panierMoyen)} F`} />
            <Chiffre titre="Remises accordées" valeur={`${fmt(v.remises)} F`} />
          </div>

          <Bloc titre="Comparaison">
            <Ligne a={`${nomMois(d.comparaison.moisPrecedent.mois)} (mois précédent)`} b={<>{fmt(d.comparaison.moisPrecedent.ca)} F · {fmt(d.comparaison.moisPrecedent.nb)} vente(s) &nbsp;<Evolution v={d.comparaison.moisPrecedent.evolutionCa} /></>} />
            <Ligne a={`${nomMois(d.comparaison.anneePrecedente.mois)} (an dernier)`} b={<>{fmt(d.comparaison.anneePrecedente.ca)} F · {fmt(d.comparaison.anneePrecedente.nb)} vente(s) &nbsp;<Evolution v={d.comparaison.anneePrecedente.evolutionCa} /></>} />
          </Bloc>

          <div className="grid gap-3 lg:grid-cols-2">
            <Bloc titre="Par boutique">{v.parBoutique.map((b) => <Ligne key={b.boutique} a={b.boutique} b={`${fmt(b.ca)} F · ${fmt(b.nb)} vente(s)`} />)}</Bloc>
            <Bloc titre="Par mode de vente">{v.parMode.length ? v.parMode.map((m) => <Ligne key={m.mode} a={m.mode} b={`${fmt(m.ca)} F · ${fmt(m.nb)} vente(s)`} />) : <p className="text-sm" style={{ color: "#6B5D52" }}>Aucune vente.</p>}</Bloc>
            <Bloc titre="Les 5 marques qui ont le plus vendu">{v.marques.length ? v.marques.map((m) => <Ligne key={m.marque} a={m.marque} b={`${fmt(m.ca)} F · ${fmt(m.paires)} paire(s)`} />) : <p className="text-sm" style={{ color: "#6B5D52" }}>Aucune vente.</p>}</Bloc>
            <Bloc titre="Retours et échanges"><Ligne a="Nombre de retours / échanges" b={fmt(d.retours.nb)} /><Ligne a="Remboursé en avoirs" b={`${fmt(d.retours.montant)} F`} /></Bloc>
          </div>

          {d.depenses && d.marge && (
            <Bloc titre="Dépenses et marge">
              <Ligne a="Dépenses du mois" b={`${fmt(d.depenses.total)} F (${fmt(d.depenses.nb)} dépense(s))`} />
              {d.depenses.parBoutique.map((b) => <Ligne key={b.boutique} a={`   dont ${b.boutique}`} b={`${fmt(b.montant)} F`} />)}
              <Ligne a="Marge sur les ventes (prix d'achat connu)" b={`${fmt(d.marge.marge)} F${d.marge.tauxMarque != null ? ` · ${String(d.marge.tauxMarque).replace(".", ",")} %` : ""}`} />
              {d.marge.caSansPrixAchat > 0 && <p className="text-xs mt-1" style={{ color: "#A33A2A" }}>{fmt(d.marge.caSansPrixAchat)} F de ventes concernent des articles sans prix d'achat : ils ne sont pas dans la marge.</p>}
              <Ligne a="Marge moins dépenses" b={`${fmt(d.marge.marge - d.depenses.total)} F`} />
            </Bloc>
          )}

          <div className="grid gap-3 lg:grid-cols-2">
            <Bloc titre="Clientes">
              <Ligne a="Nouvelles clientes enregistrées" b={fmt(d.clientes.nouvelles)} />
              <Ligne a="Clientes ayant acheté (fiche renseignée)" b={fmt(d.clientes.acheteuses)} />
              <Ligne a="Ont accepté le catalogue et les offres (total)" b={`${fmt(d.clientes.accepteOffres)} sur ${fmt(d.clientes.total)}`} />
              <Ligne a="Accords obtenus ce mois" b={fmt(d.clientes.accepteOffresCeMois)} />
            </Bloc>
            <Bloc titre="Campagnes WhatsApp du mois">
              {d.campagnes.length ? d.campagnes.map((c) => <Ligne key={c.modele} a={LIBELLE[c.modele] || c.modele} b={`${fmt(c.envoyes)} envoyés · ${fmt(c.remis)} remis · ${fmt(c.lus)} lus`} />) : <p className="text-sm" style={{ color: "#6B5D52" }}>Aucun message de campagne envoyé ce mois.</p>}
            </Bloc>
          </div>

          <Bloc titre="Stock (situation d'aujourd'hui, articles actifs)">
            <Ligne a="Paires et sacs en stock" b={fmt(d.stock.paires)} />
            {d.stock.parBoutique.map((b) => <Ligne key={b.boutique} a={`   dont ${b.boutique}`} b={fmt(b.paires)} />)}
            <Ligne a="Valeur au prix de vente" b={`${fmt(d.stock.valeurVente)} F`} />
          </Bloc>
          <p className="text-xs" style={{ color: "#6B5D52" }}>Seules les ventes validées sont comptées. Le stock est celui d'aujourd'hui, quel que soit le mois affiché.</p>
        </>
      )}
    </div>
  );
}
