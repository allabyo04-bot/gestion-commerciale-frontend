import { useState, useEffect, useCallback } from "react";
import { api } from "../api.js";
import { fmt } from "../constants.js";
import { ErrorBanner, selectStyle } from "../components/Shared.jsx";

// État unique « Messages WhatsApp envoyés » (administratrice, interrupteur « campagnes ») : campagnes, anniversaires et reçus,
// une ligne par message avec l'état chez WhatsApp (remis, lu, échec et sa raison). Un clic sur une cliente montre tout ce qu'elle a reçu.
const carte = { background: "#FFFFFF", border: "1px solid #EAE1D2" };
const ETATS = { remis: ["Remis", "#3F6B4A"], lu: ["Lu", "#3F6B4A"], echec: ["Échec", "#A33B2E"], attente: ["En attente de confirmation", "#6B5D52"] };
const iso = (d) => d.toISOString().slice(0, 10);

export default function MessagesWhatsappView() {
  const aujourdhui = new Date();
  const [filtres, setFiltres] = useState({ du: iso(new Date(aujourdhui.getTime() - 30 * 86400000)), au: iso(aujourdhui), type: "", etat: "", q: "" });
  const [corrigerOuvert, setCorrigerOuvert] = useState(false); // liste des numéros refusés : repliée par défaut pour laisser la place aux messages
  const [cliente, setCliente] = useState(null); // { id, nom }
  const [d, setD] = useState(null);
  const [anniv, setAnniv] = useState(null);
  useEffect(() => { api.campagnes.anniversairesDuJour().then(setAnniv).catch(() => {}); }, []);
  const [aCorriger, setACorriger] = useState(null);
  useEffect(() => { api.campagnes.numerosACorriger().then(setACorriger).catch(() => {}); }, []);
  const [error, setError] = useState("");
  const [chargement, setChargement] = useState(false);

  const charger = useCallback(async () => {
    setError(""); setChargement(true);
    try { setD(await api.campagnes.messages({ ...filtres, clientId: cliente?.id })); } catch (e) { setError(e.message); } finally { setChargement(false); }
  }, [filtres, cliente]);
  useEffect(() => { charger(); }, [charger]);

  const maj = (k) => (e) => setFiltres({ ...filtres, [k]: e.target.value });
  const jours = (n) => iso(new Date(Date.now() - n * 86400000));
  const PERIODES = [
    ["Aujourd'hui", () => [iso(new Date()), iso(new Date())]],
    ["Hier", () => [jours(1), jours(1)]],
    ["7 jours", () => [jours(6), iso(new Date())]],
    ["30 jours", () => [jours(29), iso(new Date())]],
    ["Ce mois", () => { const n = new Date(); return [iso(new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), 1))), iso(n)]; }],
    ["Mois dernier", () => { const n = new Date(); return [iso(new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth() - 1, 1))), iso(new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), 0)))]; }],
    ["Tout", () => ["2026-01-01", iso(new Date())]],
  ];
  const choisir = (f) => { const [du, au] = f(); setFiltres({ ...filtres, du, au }); };
  const exporter = () => {
    const echap = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lignes = [["Date", "Type", "Cliente", "Téléphone", "Référence", "État", "Détail"], ...d.lignes.map((l) => [new Date(l.date).toLocaleString("fr-FR"), l.typeLibelle, l.cliente || "", l.telephone || "", l.reference || "", ETATS[l.etat][0], l.detail || ""])];
    const blob = new Blob(["\ufeff" + lignes.map((r) => r.map(echap).join(";")).join("\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `messages-whatsapp-${filtres.du}-${filtres.au}.csv`; a.click();
  };

  return (
    <div className="space-y-4">
      <ErrorBanner message={error} />
      <div className="rounded-xl p-4" style={carte}>
        <p className="text-sm font-medium mb-1">Messages WhatsApp envoyés</p>
        <p className="text-xs mb-3" style={{ color: "#6B5D52" }}>Tout ce qui est parti par WhatsApp depuis le logiciel : reçus, remerciements, relances, catalogues et anniversaires. Les essais sur ton propre numéro n'y figurent pas.</p>
        <div className="flex flex-wrap gap-2 mb-3">
          {PERIODES.map(([nom, f]) => { const [du, au] = f(); const actif = filtres.du === du && filtres.au === au; return <button key={nom} onClick={() => choisir(f)} className="px-3 py-1 rounded-full text-xs" style={actif ? { background: "#8C3B2E", color: "#FBF3EC" } : { border: "1px solid #DDD3C4", color: "#6B5D52" }}>{nom}</button>; })}
        </div>
        <div className="flex flex-wrap items-end gap-3 text-xs">
          <label>Du<br /><input type="date" value={filtres.du} onChange={maj("du")} style={selectStyle} /></label>
          <label>Au<br /><input type="date" value={filtres.au} onChange={maj("au")} style={selectStyle} /></label>
          <label>Type<br /><select value={filtres.type} onChange={maj("type")} style={selectStyle}><option value="">Tous</option>{(d?.types || []).map((t) => <option key={t.nom} value={t.nom}>{t.libelle}</option>)}</select></label>
          <label>État<br /><select value={filtres.etat} onChange={maj("etat")} style={selectStyle}><option value="">Tous</option><option value="echec">Échecs seulement</option><option value="attente">En attente</option><option value="remis">Remis</option><option value="lu">Lus</option></select></label>
          <label>Cliente, téléphone ou n° de reçu<br /><input value={filtres.q} onChange={maj("q")} placeholder="Nom, 07…, REC-…" style={{ ...selectStyle, width: 220 }} /></label>
          <button onClick={exporter} disabled={!d || !d.lignes.length} className="px-3 py-2 rounded-lg text-sm" style={{ border: "1px solid #DDD3C4", color: "#6B5D52" }}>Exporter (Excel)</button>
        </div>
        {cliente && <p className="text-sm mt-3">Messages reçus par <b>{cliente.nom}</b> <button onClick={() => setCliente(null)} className="ml-2 text-xs underline" style={{ color: "#6B5D52" }}>voir toutes les clientes</button></p>}
      </div>

      {d && d.totaux.length > 0 && (
        <div className="flex flex-wrap gap-3">
          {d.totaux.map((t) => (
            <div key={t.type} className="rounded-xl p-3 text-xs" style={carte}>
              <p className="font-medium text-sm">{t.libelle}</p>
              <p className="mt-1">{fmt(t.total)} envoyé(s) · <span style={{ color: "#3F6B4A" }}>{fmt(t.remis)} remis dont {fmt(t.lus)} lus</span>{t.echecs ? <> · <span style={{ color: "#A33B2E" }}>{fmt(t.echecs)} échec(s)</span></> : null}{t.attente ? <> · {fmt(t.attente)} en attente</> : null}</p>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-xl p-4" style={carte}>
        {chargement && !d ? <p className="text-xs" style={{ color: "#6B5D52" }}>Chargement…</p> : !d || d.lignes.length === 0 ? <p className="text-xs" style={{ color: "#6B5D52" }}>Aucun message sur cette période avec ces critères.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm" style={{ minWidth: 900 }}>
              <thead><tr style={{ color: "#6B5D52" }}>{["Date", "Type", "Cliente", "Téléphone", "Référence", "État"].map((t) => <th key={t} className="text-left font-medium py-2 pr-3">{t}</th>)}</tr></thead>
              <tbody>{d.lignes.map((l, i) => {
                const [lib, coul] = ETATS[l.etat];
                return (
                  <tr key={i} style={{ borderTop: "1px solid #EFE7D9" }}>
                    <td className="py-2 pr-3 whitespace-nowrap">{new Date(l.date).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}</td>
                    <td className="pr-4 whitespace-nowrap">{l.typeLibelle}</td>
                    <td className="pr-4" style={{ minWidth: 170 }}>{l.clientId ? <button onClick={() => setCliente({ id: l.clientId, nom: l.cliente })} className="underline text-left" style={{ color: "#3A2E26" }}>{l.cliente || "(sans nom)"}</button> : <span style={{ color: "#6B5D52" }}>—</span>}</td>
                    <td className="pr-3 whitespace-nowrap">{l.telephone || "—"}</td>
                    <td className="pr-3" style={{ color: "#6B5D52" }}>{l.reference || "—"}</td>
                    <td style={{ color: coul }} title={l.detail || ""}>{lib}{l.detail ? ` : ${l.detail.length > 70 ? l.detail.slice(0, 70) + "…" : l.detail}` : ""}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        )}
        {d?.tronque && <p className="text-xs mt-2" style={{ color: "#A33B2E" }}>Seuls les 1 000 messages les plus récents sont affichés : réduis la période ou ajoute un filtre.</p>}
        {d && <p className="text-xs mt-2" style={{ color: "#6B5D52" }}>{fmt(d.total)} message(s) du {d.du} au {d.au}. « Remis » et « Lu » viennent des confirmations de WhatsApp (quelques minutes après l'envoi) ; « En attente » si elle n'est pas encore arrivée.</p>}
      </div>
      {anniv && (
        <div className="rounded-xl p-4 text-sm" style={carte}>
          <p className="font-medium">Anniversaires d'aujourd'hui</p>
          {!anniv.interrupteur ? <p className="text-xs mt-1" style={{ color: "#A33B2E" }}>L'envoi automatique est éteint (interrupteur « anniversaires »).</p>
            : anniv.premierJanvier ? <p className="text-xs mt-1" style={{ color: "#6B5D52" }}>Le 1er janvier, aucun message n'est envoyé : c'est la date par défaut des fiches sans date de naissance.</p>
            : anniv.fetes === 0 ? <p className="text-xs mt-1" style={{ color: "#6B5D52" }}>Aucune cliente ne fête son anniversaire aujourd'hui. L'envoi automatique est actif.</p>
            : (
              <p className="text-xs mt-1" style={{ color: "#4A3F37" }}>
                {fmt(anniv.fetes)} cliente(s) fêtent leur anniversaire · {fmt(anniv.joignables)} joignable(s) par WhatsApp · <span style={{ color: "#3F6B4A" }}>{fmt(anniv.envoyes)} message(s) envoyé(s)</span>
                {anniv.souhaitesAMain ? <> · {fmt(anniv.souhaitesAMain)} déjà souhaité(s) à la main par une caissière</> : null}
                {anniv.echecs ? <> · <span style={{ color: "#A33B2E" }}>{fmt(anniv.echecs)} échec(s)</span></> : null}
                {anniv.sansConsentement ? <> · {fmt(anniv.sansConsentement)} sans consentement aux offres</> : null}
                {anniv.sansNumero ? <> · {fmt(anniv.sansNumero)} sans numéro valide</> : null}
                {!anniv.apresHeure ? <> · l'envoi part à partir de {anniv.heureDepart} h</> : anniv.joignables > anniv.envoyes + anniv.echecs + (anniv.souhaitesAMain || 0) ? <> · {fmt(anniv.joignables - anniv.envoyes - anniv.echecs - (anniv.souhaitesAMain || 0))} en cours d'envoi (le logiciel vérifie toutes les 30 minutes)</> : null}
              </p>
            )}
        </div>
      )}

      {aCorriger && aCorriger.total > 0 && (
        <div className="rounded-xl p-4" style={{ ...carte, borderColor: "#E3B7AE" }}>
          <button onClick={() => setCorrigerOuvert((o) => !o)} className="w-full flex items-center justify-between text-left">
            <span className="text-sm font-medium" style={{ color: "#A33B2E" }}>Numéros à corriger ({fmt(aCorriger.total)})</span>
            <span className="text-xs" style={{ color: "#6B5D52" }}>{corrigerOuvert ? "Masquer ▲" : "Afficher ▼"}</span>
          </button>
          {corrigerOuvert && <>
          <p className="text-xs mt-1 mb-3" style={{ color: "#6B5D52" }}>Ces clientes n'ont pas reçu leur dernier message parce que le numéro enregistré n'a pas de compte WhatsApp (erreur 131026). Demandez-leur leur numéro WhatsApp, puis corrigez-le dans Clients &gt; Fiche clients (champ « WhatsApp » ou « Téléphone »). La cliente disparaît de cette liste dès que son numéro change. Derniers {aCorriger.jours} jours.</p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm" style={{ minWidth: 760 }}>
              <thead><tr style={{ color: "#6B5D52" }}>{["Cliente", "Fiche", "Numéro enregistré", "Dernier échec", "Message", "Échecs"].map((t) => <th key={t} className="text-left font-medium py-2 pr-3">{t}</th>)}</tr></thead>
              <tbody>{aCorriger.lignes.map((l) => (
                <tr key={l.clientId} style={{ borderTop: "1px solid #EFE7D9" }}>
                  <td className="py-2 pr-3" style={{ minWidth: 170 }}>{l.cliente || "(sans nom)"}</td>
                  <td className="pr-3 whitespace-nowrap" style={{ color: "#6B5D52" }}>{l.code}</td>
                  <td className="pr-3 whitespace-nowrap">{l.whatsapp || l.telephone || "—"}</td>
                  <td className="pr-3 whitespace-nowrap">{new Date(l.dernierEchec).toLocaleDateString("fr-FR")}</td>
                  <td className="pr-3 whitespace-nowrap">{l.typeLibelle}</td>
                  <td>{fmt(l.echecs)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          </>}
        </div>
      )}

    </div>
  );
}
