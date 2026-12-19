import { useState, useEffect } from "react";
import { api } from "../api.js";
import { fmt } from "../constants.js";
import { ErrorBanner } from "../components/Shared.jsx";

// Pilotage du mois (administratrice, interrupteur « pilotage ») : une seule page pour voir comment s'est passé le mois,
// comparé au mois précédent et au même mois de l'an dernier. Lecture seule.
const carte = { background: "#FFFFFF", border: "1px solid #EAE1D2" };
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const LIBELLE = { remerciement_achat: "Remerciement après achat", relance_cliente: "Relance (ancien modèle, sans STOP)", relance_cliente_2: "Relance (cliente absente)", catalogue_arrivage: "Catalogue (ancien texte)", catalogue_arrivage_2: "Catalogue (lien)", catalogue_pdf: "Catalogue (PDF)" };
const MOIS_COURT = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const nomMois = (m) => { const [a, n] = String(m).split("-"); return `${MOIS[Number(n) - 1] || n} ${a}`; };
const moisCourant = () => new Date().toISOString().slice(0, 7);
function decaler(m, delta) { const [a, n] = m.split("-").map(Number); const d = new Date(Date.UTC(a, n - 1 + delta, 1)); return d.toISOString().slice(0, 7); }

// Montants abrégés pour les axes : 44,4 M ; 380 k.
function court(n) {
  const v = Math.abs(n);
  if (v >= 1e6) return `${(n / 1e6).toFixed(v >= 1e7 ? 0 : 1).replace(".", ",")} M`;
  if (v >= 1e3) return `${Math.round(n / 1e3)} k`;
  return String(Math.round(n));
}
// Échelle « ronde » pour l'axe vertical : plus grand multiple de 1, 2 ou 5 × 10^n au-dessus du maximum.
function echelle(max) {
  if (max <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(max));
  for (const m of [1, 2, 5, 10]) if (m * p >= max) return m * p;
  return 10 * p;
}
const L = 720, H = 250, MG = { g: 52, d: 12, h: 14, b: 30 };

// Barres du chiffre d'affaires jour par jour. Les dimanches (boutiques fermées) sont en gris ; le mois précédent peut s'afficher en trait léger.
export function BarresJours({ jours, precedent, mois }) {
  const [surv, setSurv] = useState(null);
  const [comparer, setComparer] = useState(false);
  const n = jours.length;
  const max = echelle(Math.max(1, ...jours.map((j) => j.ca), ...(comparer ? precedent.map((j) => j.ca) : [])));
  const w = (L - MG.g - MG.d) / n;
  const x = (i) => MG.g + i * w;
  const y = (v) => H - MG.b - (v / max) * (H - MG.b - MG.h);
  const [a, m] = mois.split("-").map(Number);
  const dimanche = (i) => new Date(Date.UTC(a, m - 1, i + 1)).getUTCDay() === 0;
  const pic = jours.reduce((k, j, i) => (j.ca > (jours[k]?.ca ?? -1) ? i : k), 0);
  const ticksY = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);
  const trait = precedent.map((j, i) => `${i ? "L" : "M"}${(x(i) + w / 2).toFixed(1)},${y(j.ca).toFixed(1)}`).join(" ");
  const jourX = (i) => `${i + 1} ${MOIS[m - 1]}`;
  return (
    <div>
      <svg viewBox={`0 0 ${L} ${H}`} width="100%" role="img" aria-label="Chiffre d'affaires par jour" onMouseLeave={() => setSurv(null)}>
        {ticksY.map((t) => (
          <g key={t}>
            <line x1={MG.g} x2={L - MG.d} y1={y(t)} y2={y(t)} stroke="#EFE7D9" strokeWidth="1" />
            <text x={MG.g - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#6B5D52">{court(t)}</text>
          </g>
        ))}
        {jours.map((j, i) => (
          <g key={j.jour} onMouseEnter={() => setSurv(i)} onClick={() => setSurv(i)}>
            <rect x={x(i)} y={MG.h} width={w} height={H - MG.b - MG.h} fill="transparent" />
            {j.ca > 0 && <rect x={x(i) + w * 0.12} y={y(j.ca)} width={w * 0.76} height={H - MG.b - y(j.ca)} rx="2" fill={dimanche(i) ? "#B9AFA3" : i === pic ? "#8C3B2E" : "#C98F83"} opacity={surv === i ? 1 : 0.95} />}
            {(i === 0 || (i + 1) % 5 === 0 || dimanche(i) && false) && <text x={x(i) + w / 2} y={H - 10} textAnchor="middle" fontSize="11" fill="#6B5D52">{i + 1}</text>}
            {dimanche(i) && <rect x={x(i) + w * 0.12} y={H - MG.b + 3} width={w * 0.76} height="3" rx="1.5" fill="#B9AFA3" />}
          </g>
        ))}
        {comparer && <path d={trait} fill="none" stroke="#6B5D52" strokeWidth="1.5" strokeDasharray="4 3" />}
        {jours[pic]?.ca > 0 && <text x={Math.min(Math.max(x(pic) + w / 2, MG.g + 40), L - 50)} y={y(jours[pic].ca) - 6} textAnchor="middle" fontSize="11" fontWeight="600" fill="#8C3B2E">{court(jours[pic].ca)} F (le {pic + 1})</text>}
        {surv != null && <rect x={x(surv)} y={MG.h} width={w} height={H - MG.b - MG.h} fill="#8C3B2E" opacity="0.07" />}
      </svg>
      <div className="flex items-center gap-4 text-xs flex-wrap" style={{ color: "#6B5D52" }}>
        <span className="flex items-center gap-1.5"><span style={{ width: 10, height: 10, background: "#C98F83", display: "inline-block", borderRadius: 2 }} /> jour de vente</span>
        <span className="flex items-center gap-1.5"><span style={{ width: 10, height: 10, background: "#B9AFA3", display: "inline-block", borderRadius: 2 }} /> dimanche</span>
        <label className="flex items-center gap-1.5 cursor-pointer"><input type="checkbox" checked={comparer} onChange={(e) => setComparer(e.target.checked)} /> comparer au mois précédent</label>
        <span className="ml-auto font-medium" style={{ color: "#3A2E26", minHeight: 16 }}>
          {surv != null ? `${jourX(surv)}${dimanche(surv) ? " (dimanche)" : ""} : ${fmt(jours[surv]?.ca || 0)} F · ${jours[surv]?.nb || 0} vente(s)${comparer && precedent[surv] ? ` (mois précédent : ${fmt(precedent[surv].ca)} F)` : ""}` : "Passe la souris (ou touche) sur un jour pour voir le détail"}
        </span>
      </div>
    </div>
  );
}

// Barres du chiffre d'affaires des 12 derniers mois ; le mois affiché est en couleur pleine.
export function BarresMois({ mois12, courant, onChoisir, premiereVente }) {
  const debut = premiereVente ? premiereVente.slice(0, 7) : null;
  const max = echelle(Math.max(1, ...mois12.map((m) => m.ca)));
  const w = (L - MG.g - MG.d) / mois12.length;
  const y = (v) => H - MG.b - (v / max) * (H - MG.b - MG.h);
  const ticksY = [0, 0.5, 1].map((f) => f * max);
  return (
    <svg viewBox={`0 0 ${L} ${H}`} width="100%" role="img" aria-label="Chiffre d'affaires des 12 derniers mois">
      {ticksY.map((t) => (
        <g key={t}>
          <line x1={MG.g} x2={L - MG.d} y1={y(t)} y2={y(t)} stroke="#EFE7D9" strokeWidth="1" />
          <text x={MG.g - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#6B5D52">{court(t)}</text>
        </g>
      ))}
      {mois12.map((m, i) => {
        if (debut && m.mois < debut) return null; // avant la mise en service du logiciel : rien à montrer
        const actif = m.mois === courant;
        const bx = MG.g + i * w + w * 0.18, bw = w * 0.64;
        return (
          <g key={m.mois} onClick={() => onChoisir(m.mois)} style={{ cursor: "pointer" }}>
            <rect x={bx} y={y(m.ca)} width={bw} height={Math.max(0, H - MG.b - y(m.ca))} rx="3" fill={actif ? "#8C3B2E" : "#D9C3BC"} />
            {m.ca > 0 && <text x={bx + bw / 2} y={y(m.ca) - 5} textAnchor="middle" fontSize="10.5" fontWeight={actif ? 700 : 400} fill={actif ? "#8C3B2E" : "#6B5D52"}>{court(m.ca)}</text>}
            <text x={bx + bw / 2} y={H - 10} textAnchor="middle" fontSize="11" fontWeight={actif ? 700 : 400} fill={actif ? "#3A2E26" : "#6B5D52"}>{MOIS_COURT[Number(m.mois.slice(5)) - 1]}</text>
            <rect x={MG.g + i * w} y={MG.h} width={w} height={H - MG.b - MG.h + 20} fill="transparent" />
          </g>
        );
      })}
    </svg>
  );
}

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
          {v.brut != null && (v.cartesCadeaux > 0 || v.retoursMontant > 0 || v.supplements > 0) && (
            <p className="text-xs mt-2" style={{ color: "#6B5D52" }}>
              Chiffre d'affaires net, comme à l'Accueil : ventes {fmt(v.brut)} F
              {v.cartesCadeaux > 0 && <>, moins {fmt(v.cartesCadeaux)} F payés par carte cadeau (déjà encaissés à la vente de la carte)</>}
              {v.retoursMontant > 0 && <>{v.cartesCadeaux > 0 ? " et" : ", moins"} {fmt(v.retoursMontant)} F de retours remboursés</>}
              {v.supplements > 0 && <>, plus {fmt(v.supplements)} F de suppléments d'échange</>}.
            </p>
          )}

          <Bloc titre="Chiffre d'affaires jour par jour">
            <BarresJours jours={d.graphiques.jours} precedent={d.graphiques.joursMoisPrecedent} mois={d.mois} />
          </Bloc>

          <Bloc titre="Les 12 derniers mois">
            <BarresMois mois12={d.graphiques.douzeMois} courant={d.mois} onChoisir={setMois} premiereVente={d.premiereVente} />
            <p className="text-xs mt-1" style={{ color: "#6B5D52" }}>Un clic sur un mois l'affiche. Total des ventes validées, en francs.{d.premiereVente ? ` Le logiciel est utilisé depuis le ${new Date(d.premiereVente + "T00:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })} : les mois d'avant n'y figurent pas, et le premier mois est partiel.` : ""}</p>
          </Bloc>

          <Bloc titre="Comparaison">
            <Ligne a={`${nomMois(d.comparaison.moisPrecedent.mois)} (mois précédent${d.comparaison.joursEquivalents ? `, du 1er au ${d.comparaison.joursEquivalents}` : ""})`} b={<>{fmt(d.comparaison.moisPrecedent.ca)} F · {fmt(d.comparaison.moisPrecedent.nb)} vente(s) &nbsp;<Evolution v={d.comparaison.moisPrecedent.evolutionCa} /></>} />
            <Ligne a={`${nomMois(d.comparaison.anneePrecedente.mois)} (an dernier${d.comparaison.joursEquivalents ? `, du 1er au ${d.comparaison.joursEquivalents}` : ""})`} b={<>{fmt(d.comparaison.anneePrecedente.ca)} F · {fmt(d.comparaison.anneePrecedente.nb)} vente(s) &nbsp;<Evolution v={d.comparaison.anneePrecedente.evolutionCa} /></>} />
          </Bloc>

          <div className="grid gap-3 lg:grid-cols-2">
            <Bloc titre="Par boutique">{v.parBoutique.map((b) => <Ligne key={b.boutique} a={b.boutique} b={`${fmt(b.ca)} F · ${fmt(b.nb)} vente(s)`} />)}</Bloc>
            <Bloc titre="Par mode de vente">{v.parMode.length ? v.parMode.map((m) => <Ligne key={m.mode} a={m.mode} b={`${fmt(m.ca)} F · ${fmt(m.nb)} vente(s)`} />) : <p className="text-sm" style={{ color: "#6B5D52" }}>Aucune vente.</p>}</Bloc>
            <Bloc titre="Les 5 marques qui ont le plus vendu">{v.marques.length ? v.marques.map((m) => <Ligne key={m.marque} a={m.marque} b={`${fmt(m.ca)} F · ${fmt(m.paires)} paire(s)`} />) : <p className="text-sm" style={{ color: "#6B5D52" }}>Aucune vente.</p>}</Bloc>
            <Bloc titre="Retours et échanges"><Ligne a="Nombre de retours / échanges" b={fmt(d.retours.nb)} /><Ligne a="Avoirs générés (retours et échanges)" b={`${fmt(d.retours.avoirs)} · ${fmt(d.retours.montantAvoirs)} F`} /></Bloc>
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
