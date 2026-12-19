import { useState, useEffect } from "react";
import { api } from "../api.js";
import { BOUTIQUES, fmt } from "../constants.js";
import { ErrorBanner, selectStyle } from "../components/Shared.jsx";
import { numeroWhatsApp } from "./SuiviClientesViews.jsx";
import MenuPeriode from "../components/MenuPeriode.jsx";

// Lot 2 : états sur les clientes et la fidélité (administratrice).
const jourIso = (d) => d.toISOString().slice(0, 10);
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

function Filtres({ dateDebut, setDateDebut, dateFin, setDateFin, boutique, setBoutique, sansDates }) {
  return (
    <div className="flex flex-wrap items-end gap-3 mb-4">
      {!sansDates && <>
        <MenuPeriode onChoisir={(d, f) => { setDateDebut(d); setDateFin(f); }} />
        <div><label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Du</label><input type="date" value={dateDebut} onChange={(e) => setDateDebut(e.target.value)} style={selectStyle} /></div>
        <div><label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Au</label><input type="date" value={dateFin} onChange={(e) => setDateFin(e.target.value)} style={selectStyle} /></div>
      </>}
      <div><label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Boutique</label>
        <select value={boutique} onChange={(e) => setBoutique(e.target.value)} style={selectStyle}><option value="">Les deux</option>{BOUTIQUES.map((b) => <option key={b}>{b}</option>)}</select></div>
    </div>
  );
}

function useEtat(appel, dateDebut, dateFin, boutique) {
  const [d, setD] = useState(null);
  const [error, setError] = useState("");
  const valide = !dateDebut || !dateFin || dateDebut <= dateFin;
  useEffect(() => {
    if (!valide) return;
    setError("");
    appel({ ...(dateDebut ? { dateDebut } : {}), ...(dateFin ? { dateFin } : {}), ...(boutique ? { boutique } : {}) }).then(setD).catch((e) => setError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateDebut, dateFin, boutique, valide]);
  return { d, error, setError, valide };
}

const Chiffre = ({ titre, valeur }) => (
  <div className="rounded-xl p-4" style={carte}><p className="text-xs mb-1" style={{ color: "#6B5D52" }}>{titre}</p><p className="font-display text-2xl font-semibold">{valeur}</p></div>
);

// Suivi des liens « Compléter ma fiche » envoyés : envoyé, ouvert, complété, ou sans suite (la cliente a « zappé »).
const ETAT_LIEN = {
  cree: ["Lien créé, pas encore envoyé", "#6B5D52"], envoye: ["Envoyé, pas encore ouvert", "#8A6A1F"], ouvert: ["Ouvert, pas encore rempli", "#8A6A1F"],
  complete: ["Complétée ✓", "#3F6B4A"], sans_reponse: ["Sans réponse (jamais ouvert)", "#B04A3B"], abandonne: ["Ouvert mais pas rempli", "#B04A3B"], expire: ["Lien expiré", "#6B5D52"],
};
function SuiviLiens({ rev }) {
  const [d, setD] = useState(null);
  const [error, setError] = useState("");
  const [filtre, setFiltre] = useState("");
  useEffect(() => { api.fichesLiens.liste().then(setD).catch((e) => setError(e.message)); }, [rev]);
  if (error) return <ErrorBanner error={error} onClose={() => setError("")} />;
  if (!d) return null;
  const lignes = filtre ? d.lignes.filter((l) => l.etat === filtre) : d.lignes;
  return (
    <div className="rounded-xl p-4" style={carte}>
      <p className="text-sm font-medium mb-2">Suivi des liens envoyés ({d.resume.total})</p>
      <div className="flex flex-wrap gap-2 mb-3">
        <button onClick={() => setFiltre("")} className="px-3 py-1 rounded-full text-xs" style={!filtre ? { background: "#8C3B2E", color: "#FBF3EC" } : { border: "1px solid #DDD3C4", color: "#6B5D52" }}>Tous</button>
        {Object.entries(ETAT_LIEN).filter(([k]) => d.resume[k] > 0).map(([k, [lib]]) => (
          <button key={k} onClick={() => setFiltre(k)} className="px-3 py-1 rounded-full text-xs" style={filtre === k ? { background: "#8C3B2E", color: "#FBF3EC" } : { border: "1px solid #DDD3C4", color: "#6B5D52" }}>{lib} ({d.resume[k]})</button>
        ))}
      </div>
      <Tableau vide="Aucun lien envoyé pour le moment." lignes={lignes} colonnes={[
        { titre: "Cliente", valeur: (l) => <>{l.cliente}{l.type === "PROSPECT" && <span className="ml-2 text-xs" style={{ color: "#6B5D52" }}>(prospect)</span>}</> },
        { titre: "Téléphone", valeur: (l) => l.telephone || "—" },
        { titre: "Envoyé le", valeur: (l) => dateFr(l.envoyeLe) }, { titre: "Ouvert le", valeur: (l) => dateFr(l.ouvertLe) }, { titre: "Complétée le", valeur: (l) => dateFr(l.completeLe) },
        { titre: "État", valeur: (l) => <span style={{ color: ETAT_LIEN[l.etat][1], fontWeight: 600 }}>{ETAT_LIEN[l.etat][0]}</span> }]} />
      <p className="text-xs mt-2" style={{ color: "#6B5D52" }}>« Sans réponse » = envoyé depuis plus de 5 jours et jamais ouvert : à relancer ou à appeler. Un lien expire au bout de 30 jours et ne sert qu'une fois.</p>
    </div>
  );
}

// C1 — fiches à compléter, et fiches complétées (qui, quand).
export function FichesIncompletes({ lienActif = false }) {
  const [dateDebut, setDateDebut] = useState(jourIso(new Date(Date.now() - 30 * 86400000)));
  const [dateFin, setDateFin] = useState(jourIso(new Date()));
  const [boutique, setBoutique] = useState("");
  const { d, error, setError, valide } = useEtat(api.etatsClientes.fichesIncompletes, dateDebut, dateFin, boutique);
  const [aujourdhuiSeul, setAujourdhuiSeul] = useState(false);
  const jourLocal = (v) => new Date(v).toLocaleDateString("fr-CA"); // AAAA-MM-JJ, à l'heure de la boutique
  const auj = new Date().toLocaleDateString("fr-CA");
  const aCompleter = d ? (aujourdhuiSeul ? d.aCompleter.filter((l) => l.creeLe && jourLocal(l.creeLe) === auj) : d.aCompleter) : [];
  const [rev, setRev] = useState(0);
  const [info, setInfo] = useState("");
  const [erreurLien, setErreurLien] = useState("");
  // Crée le lien personnel de la cliente, ouvre WhatsApp avec le message prêt, et démarre le suivi.
  const envoyerLien = async (l, copierSeulement = false) => {
    setErreurLien(""); setInfo("");
    try {
      const lien = await api.fichesLiens.creerCliente(l.id);
      if (copierSeulement) { await navigator.clipboard.writeText(lien.url); setInfo(`Lien de ${l.nomPrenoms} copié.`); setRev((v) => v + 1); return; }
      const n = numeroWhatsApp(l.whatsapp || l.telephone, l.pays);
      if (!n) { setErreurLien("Le numéro de cette cliente est absent ou son pays est inconnu : corrigez la fiche d'abord."); return; }
      const prenom = String(l.nomPrenoms || "").trim().split(/\s+/).slice(1).join(" ");
      const texte = `Bonjour ${prenom || "chère cliente"}, pour mieux vous servir à La Pointure Españole, nous aimerions compléter votre fiche cliente. Cela prend moins d'une minute : ${lien.url}`;
      window.open(`https://wa.me/${n}?text=${encodeURIComponent(texte)}`, "_blank");
      await api.fichesLiens.envoye(lien.id);
      setInfo(`WhatsApp ouvert pour ${l.nomPrenoms} : envoyez le message, le suivi est démarré.`); setRev((v) => v + 1);
    } catch (e) { setErreurLien(e.message); }
  };
  const parCaissiere = {};
  for (const l of aCompleter) { const k = l.creePar || "Inconnue"; parCaissiere[k] = (parCaissiere[k] || 0) + 1; }
  return (
    <div>
      <Filtres {...{ dateDebut, setDateDebut, dateFin, setDateFin, boutique, setBoutique }} />
      <div className="mb-4">
        <button onClick={() => setAujourdhuiSeul((v) => !v)} className="px-3 py-2 rounded-lg text-sm font-medium" style={aujourdhuiSeul ? { background: "#8C3B2E", color: "#fff" } : { background: "#fff", color: "#4A3F37", border: "1px solid #EAE1D2" }}>
          {aujourdhuiSeul ? "✓ Créées aujourd'hui seulement" : "Créées aujourd'hui"}
        </button>
        <span className="text-xs ml-3" style={{ color: "#6B5D52" }}>Affiche seulement les fiches incomplètes créées ce jour, pour que les caissières les complètent avant de partir.</span>
      </div>
      {!valide && <p className="text-xs mb-3" style={{ color: "#B04A3B" }}>Choisis deux dates, la première avant la seconde.</p>}
      <ErrorBanner error={error} onClose={() => setError("")} />
      {d && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3"><Chiffre titre={aujourdhuiSeul ? "Fiches à compléter (créées aujourd'hui)" : "Fiches à compléter"} valeur={aCompleter.length} /><Chiffre titre="Fiches complétées sur la période" valeur={d.completees.length} /></div>
          <div className="rounded-xl p-4" style={carte}>
            <p className="text-sm font-medium mb-2">À compléter</p>
            {aujourdhuiSeul && Object.keys(parCaissiere).length > 0 && <p className="text-xs mb-2" style={{ color: "#6B5D52" }}>Par caissière : {Object.entries(parCaissiere).map(([k, n]) => `${k} (${n})`).join(" · ")}</p>}
            <Tableau vide={aujourdhuiSeul ? "Aucune fiche incomplète créée aujourd'hui." : "Toutes les fiches sont complètes."} lignes={aCompleter} colonnes={[
              { titre: "Cliente", valeur: (l) => l.nomPrenoms }, { titre: "Téléphone", valeur: (l) => l.telephone || "—" },
              { titre: "Il manque", valeur: (l) => l.manques.join(", ") }, { titre: "Créée le", valeur: (l) => dateFr(l.creeLe) }, { titre: "Par", valeur: (l) => l.creePar || "—" },
              ...(lienActif ? [{ titre: "Lien personnel", valeur: (l) => (
                <span className="whitespace-nowrap">
                  <button onClick={() => envoyerLien(l)} className="px-2 py-1 rounded-lg text-xs font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC" }}>Envoyer par WhatsApp</button>
                  <button onClick={() => envoyerLien(l, true)} className="ml-1 px-2 py-1 rounded-lg text-xs" style={{ border: "1px solid #DDD3C4", color: "#6B5D52" }}>Copier</button>
                </span>) }] : [])]} />
          </div>
          {lienActif && info && <p className="text-xs px-3 py-2 rounded-lg" style={{ background: "#E9F0EA", color: "#3F6B4A" }}>{info}</p>}
          {lienActif && erreurLien && <p className="text-xs px-3 py-2 rounded-lg" style={{ background: "#FBEAE7", color: "#8C3B2E" }}>{erreurLien}</p>}
          {lienActif && <SuiviLiens rev={rev} />}
          <div className="rounded-xl p-4" style={carte}>
            <p className="text-sm font-medium mb-2">Complétées</p>
            <Tableau vide="Aucune fiche complétée sur cette période." lignes={d.completees} colonnes={[
              { titre: "Cliente", valeur: (l) => l.nomPrenoms }, { titre: "Complétée le", valeur: (l) => dateFr(l.completeeLe) }, { titre: "Par", valeur: (l) => l.completeePar || "—" }]} />
          </div>
        </div>
      )}
    </div>
  );
}

// Fiches dont le téléphone ou le numéro WhatsApp n'a pas la bonne longueur : à corriger dans Clients avant qu'un message échoue.
export function NumerosSuspects() {
  const [boutique, setBoutique] = useState("");
  const [recherche, setRecherche] = useState("");
  const { d, error, setError } = useEtat(api.etatsClientes.numerosSuspects, "", "", boutique);
  const q = recherche.trim().toLowerCase();
  const lignes = d ? d.lignes.filter((l) => !q || (l.nomPrenoms || "").toLowerCase().includes(q) || (l.code || "").toLowerCase().includes(q) || String(l.telephone || "").includes(q)) : [];
  // Fichier à remettre aux caissières (s'ouvre dans Excel) : ce qui est affiché à l'écran, avec une colonne vide pour le bon numéro.
  const exporter = () => {
    const echap = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = [["Cliente", "Fiche", "Téléphone", "WhatsApp", "Pays", "Saisie par", "Boutique", "Problème", "Bon numéro (à remplir)"],
      ...lignes.map((l) => [l.nomPrenoms, l.code, l.telephone || "", l.whatsapp || "", l.pays || "", l.creePar || "", l.boutique || "", l.problemes.join(" · "), ""])];
    const blob = new Blob(["\ufeff" + rows.map((r) => r.map(echap).join(";")).join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `numeros-a-corriger${boutique ? `-${boutique}` : ""}.csv`; a.click();
  };
  return (
    <div>
      <Filtres {...{ dateDebut: "", setDateDebut: () => {}, dateFin: "", setDateFin: () => {}, boutique, setBoutique, sansDates: true }} />
      <p className="text-xs mb-3" style={{ color: "#6B5D52" }}>Fiches dont le numéro n'a pas la bonne longueur (10 chiffres en Côte d'Ivoire ; 10 chiffres commençant par 01 au Bénin). Demandez le bon numéro à la cliente, puis corrigez-le dans Clients > Fiche clients : la ligne disparaît de cette liste dès que le numéro est correct.</p>
      <ErrorBanner error={error} onClose={() => setError("")} />
      {d && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3"><Chiffre titre="Numéros à corriger" valeur={fmt(d.total)} /><Chiffre titre="Fiches vérifiées" valeur={fmt(d.verifiees)} /></div>
          <div className="rounded-xl p-4" style={carte}>
            <div className="flex flex-wrap items-center gap-3 mb-3">
              <input value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Rechercher (nom, fiche ou numéro)" style={{ ...selectStyle, width: "100%", maxWidth: 360 }} />
              <button onClick={exporter} disabled={!lignes.length} className="px-3 py-2 rounded-lg text-sm" style={{ border: "1px solid #DDD3C4", color: "#6B5D52" }}>Exporter (Excel)</button>
            </div>
            <Tableau vide={q ? "Aucune fiche ne correspond à cette recherche." : "Tous les numéros ont la bonne longueur."} lignes={lignes} colonnes={[
              { titre: "Cliente", valeur: (l) => l.nomPrenoms }, { titre: "Fiche", valeur: (l) => <span style={{ color: "#6B5D52" }}>{l.code}</span> },
              { titre: "Téléphone", valeur: (l) => l.telephone || "—" }, { titre: "WhatsApp", valeur: (l) => l.whatsapp || "—" },
              { titre: "Pays", valeur: (l) => l.pays || "—" }, { titre: "Saisie par", valeur: (l) => l.creePar ? <span>{l.creePar}{l.boutique ? <span style={{ color: "#6B5D52" }}> · {l.boutique}</span> : null}</span> : <span style={{ color: "#6B5D52" }}>— (ancienne fiche)</span> }, { titre: "Créée le", valeur: (l) => dateFr(l.creeLe) }, { titre: "Problème", valeur: (l) => <span style={{ color: "#A33B2E" }}>{l.problemes.join(" · ")}</span> }]} />
          </div>
        </div>
      )}
    </div>
  );
}

// D2 — bonus à consommer / consommés, et leur coût.
export function EtatBonus() {
  const [dateDebut, setDateDebut] = useState(jourIso(new Date(Date.now() - 30 * 86400000)));
  const [dateFin, setDateFin] = useState(jourIso(new Date()));
  const [boutique, setBoutique] = useState("");
  const { d, error, setError, valide } = useEtat(api.etatsClientes.bonus, dateDebut, dateFin, boutique);
  return (
    <div>
      <Filtres {...{ dateDebut, setDateDebut, dateFin, setDateFin, boutique, setBoutique }} />
      {!valide && <p className="text-xs mb-3" style={{ color: "#B04A3B" }}>Choisis deux dates, la première avant la seconde.</p>}
      <ErrorBanner error={error} onClose={() => setError("")} />
      {d && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Chiffre titre="Bonus consommés (période)" valeur={d.consommes.nombre} /><Chiffre titre="Coût des bonus consommés" valeur={`${fmt(d.consommes.cout)} F`} />
            <Chiffre titre="Bonus à consommer" valeur={d.aConsommer.nombre} /><Chiffre titre="Coût si tous consommés" valeur={`${fmt(d.aConsommer.montant)} F`} />
          </div>
          <div className="rounded-xl p-4" style={carte}>
            <p className="text-sm font-medium mb-2">Par boutique</p>
            <Tableau vide="Aucun bonus." lignes={Object.entries(d.parBoutique).map(([b, v]) => ({ id: b, boutique: b, ...v }))} colonnes={[
              { titre: "Boutique", valeur: (l) => l.boutique }, { titre: "Consommés", valeur: (l) => l.consommes }, { titre: "Coût (F)", valeur: (l) => fmt(l.coutConsommes) },
              { titre: "À consommer", valeur: (l) => l.aConsommer }, { titre: "Montant (F)", valeur: (l) => fmt(l.montantAConsommer) }]} />
          </div>
          <div className="rounded-xl p-4" style={carte}>
            <p className="text-sm font-medium mb-2">À consommer — clientes concernées</p>
            <Tableau vide="Aucune cliente n'a de bonus disponible." lignes={d.aConsommer.lignes} colonnes={[
              { titre: "Cliente", valeur: (l) => l.nomPrenoms }, { titre: "Téléphone", valeur: (l) => l.telephone || "—" }, { titre: "Bonus (F)", valeur: (l) => fmt(l.montant) },
              { titre: "Dernier achat", valeur: (l) => `${dateFr(l.dernierAchat)}${l.boutique ? ` · ${l.boutique}` : ""}` }]} />
          </div>
          <div className="rounded-xl p-4" style={carte}>
            <p className="text-sm font-medium mb-2">Consommés sur la période</p>
            <Tableau vide="Aucun bonus consommé sur cette période." lignes={d.consommes.lignes} colonnes={[
              { titre: "Date", valeur: (l) => dateFr(l.createdAt) }, { titre: "Cliente", valeur: (l) => l.client.nomPrenoms }, { titre: "Vente", valeur: (l) => `${l.vente.numero} · ${l.vente.boutique}` }, { titre: "Montant (F)", valeur: (l) => fmt(l.montant) }]} />
          </div>
        </div>
      )}
    </div>
  );
}

// D3 — nouvelles clientes, par boutique.
export function NouvellesClientes() {
  const [dateDebut, setDateDebut] = useState(jourIso(new Date(Date.now() - 30 * 86400000)));
  const [dateFin, setDateFin] = useState(jourIso(new Date()));
  const [boutique, setBoutique] = useState("");
  const { d, error, setError, valide } = useEtat(api.etatsClientes.nouvellesClientes, dateDebut, dateFin, boutique);
  return (
    <div>
      <Filtres {...{ dateDebut, setDateDebut, dateFin, setDateFin, boutique, setBoutique }} />
      {!valide && <p className="text-xs mb-3" style={{ color: "#B04A3B" }}>Choisis deux dates, la première avant la seconde.</p>}
      <ErrorBanner error={error} onClose={() => setError("")} />
      {d && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Chiffre titre="Nouvelles clientes" valeur={d.total} />
            {Object.entries(d.parBoutique).map(([b, n]) => <Chiffre key={b} titre={b} valeur={n} />)}
          </div>
          {d.reprises > 0 && !boutique && <p className="text-xs" style={{ color: "#6B5D52" }}>{fmt(d.reprises)} fiche(s) créée(s) sur la période sans caissière (reprise des anciennes livraisons, imports) ne sont pas comptées ici.</p>}
          {d.parCanal && Object.keys(d.parCanal).length > 0 && (
            <div className="rounded-xl p-4" style={carte}>
              <p className="text-sm font-medium mb-2">Par canal (comment elles nous ont connus)</p>
              <Tableau vide="Aucune donnée." lignes={Object.entries(d.parCanal).map(([canal, v]) => ({ id: canal, canal, ...v })).sort((x, y) => y.total - x.total)} colonnes={[
                { titre: "Canal", valeur: (l) => l.canal }, { titre: "Nouvelles clientes", valeur: (l) => l.total }, ...BOUTIQUES.map((bq) => ({ titre: bq, valeur: (l) => l[bq] || 0 }))]} />
            </div>
          )}
          <div className="rounded-xl p-4" style={carte}>
            <Tableau vide="Aucune nouvelle cliente sur cette période." lignes={d.lignes} colonnes={[
              { titre: "Créée le", valeur: (l) => dateFr(l.creeLe) }, { titre: "Cliente", valeur: (l) => l.nomPrenoms }, { titre: "Téléphone", valeur: (l) => l.telephone || "—" }, { titre: "Boutique", valeur: (l) => l.boutique }, { titre: "Canal", valeur: (l) => l.canal || "—" }]} />
          </div>
        </div>
      )}
    </div>
  );
}
