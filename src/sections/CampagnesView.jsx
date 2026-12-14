import { useState, useEffect, useCallback } from "react";
import { api } from "../api.js";
import { fmt } from "../constants.js";
import { ErrorBanner, selectStyle } from "../components/Shared.jsx";
import { useAuth } from "../context/AuthContext.jsx";

// Campagnes WhatsApp (administratrice, interrupteur « campagnes ») : choisir un modèle approuvé et un public, voir combien de
// clientes seront touchées, faire un essai sur son propre numéro, puis envoyer par paquets avec le suivi (remis, lus, échecs).
const carte = { background: "#FFFFFF", border: "1px solid #EAE1D2" };
const bouton = { background: "#8C3B2E", color: "#FBF3EC" };
const LIBELLE = { remerciement_achat: "Remerciement après achat", relance_cliente: "Relance (ancien modèle, sans STOP)", relance_cliente_2: "Relance (cliente absente)", relance_cliente_3: "Relance 2 (cliente toujours absente)", catalogue_arrivage: "Catalogue (ancien texte)", catalogue_arrivage_2: "Catalogue — lien à ouvrir (FlipHTML5)", catalogue_pdf: "Catalogue — PDF joint au message", anniversaire_cliente: "Anniversaire (envoi automatique)" };

export default function CampagnesView() {
  const { fonctions } = useAuth();
  const contactsOk = !!fonctions?.contactsPotentiels;
  const [pdfs, setPdfs] = useState([]); // catalogues PDF déjà confiés à WhatsApp
  const [pdfMaxMo, setPdfMaxMo] = useState(64);
  const [pdfId, setPdfId] = useState("");
  const [pdfFichier, setPdfFichier] = useState(null);
  const [pdfNom, setPdfNom] = useState("");
  const chargerPdfs = useCallback(() => { api.campagnes.pdfs().then((r) => { setPdfs(r.pdfs); setPdfMaxMo(r.maxMo); }).catch(() => {}); }, []);
  useEffect(() => { chargerPdfs(); }, [chargerPdfs]);
  const [pub, setPub] = useState("clientes"); // clientes | contacts | tous
  const [boutiqueContacts, setBoutiqueContacts] = useState("");
  const [modeles, setModeles] = useState([]);
  const [modele, setModele] = useState("");
  const [lien, setLien] = useState("CATALOGUE_OH-MY-SANDALS/");
  const [f, setF] = useState({ dateDebut: "", dateFin: "", boutique: "", marque: "", pointure: "", inactifDepuisMois: "" });
  const [options, setOptions] = useState({ marques: [], pointures: [] });
  const [apercu, setApercu] = useState(null);
  const [essais, setEssais] = useState([]);
  const [cons, setCons] = useState(null);
  const [consInfo, setConsInfo] = useState("");
  const [consConfirmer, setConsConfirmer] = useState(null); // "appliquer" | "annuler"
  const chargerCons = () => api.campagnes.consentementDefaut().then(setCons).catch(() => {});
  useEffect(() => { chargerCons(); }, []);
  const confirmerCons = async () => {
    const action = consConfirmer; setConsConfirmer(null); setError(""); setConsInfo(""); setEnCours(true);
    try {
      if (action === "appliquer") { const r = await api.campagnes.consentementDefautAppliquer(); setConsInfo(`${fmt(r.coches)} cliente(s) cochées par défaut pour le catalogue et les offres.`); }
      else { const r = await api.campagnes.consentementDefautAnnuler(); setConsInfo(`${fmt(r.retires)} consentement(s) par défaut retirés.`); }
    } catch (e) { setError(e.message); } finally { setEnCours(false); chargerCons(); }
  };
  const chargerEssais = () => api.campagnes.essais().then(setEssais).catch(() => {});
  useEffect(() => { chargerEssais(); }, []);
  const [campagneId, setCampagneId] = useState("");
  const [limite, setLimite] = useState(50);
  const [essai, setEssai] = useState({ telephone: "", prenom: "" });
  const [info, setInfo] = useState("");
  const [error, setError] = useState("");
  const [enCours, setEnCours] = useState(false);
  const [confirmer, setConfirmer] = useState(false);
  const [liste, setListe] = useState([]);

  const lienDe = () => (modeles.find((m) => m.nom === modele)?.entete ? pdfId : lien);
  const filtres = () => Object.fromEntries(Object.entries({ ...f, ...(pub !== "clientes" ? { boutiqueContacts } : {}) }).filter(([, v]) => v));
  const chargerListe = useCallback(() => { api.campagnes.liste().then(setListe).catch(() => {}); }, []);
  useEffect(() => {
    api.campagnes.modeles().then((m) => { setModeles(m); if (m[0]) setModele(m[0].nom); }).catch((e) => setError(e.message));
    api.analyses.habitudesClientes({}).then((d) => setOptions({ marques: d.marquesDispo || [], pointures: d.pointuresDispo || [] })).catch(() => {});
    chargerListe();
  }, [chargerListe]);
  useEffect(() => { setApercu(null); setCampagneId(""); setInfo(""); }, [modele, lien, pdfId, f.dateDebut, f.dateFin, f.boutique, f.marque, f.pointure, f.inactifDepuisMois, pub, boutiqueContacts]);

  const calculer = async (id = campagneId) => {
    setError(""); setEnCours(true);
    try { setApercu(await api.campagnes.apercu({ modele, lien: lienDe(), public: pub, filtres: filtres(), campagneId: id || undefined })); } catch (e) { setError(e.message); } finally { setEnCours(false); }
  };
  const televerserPdf = async () => {
    setError(""); setInfo(""); setEnCours(true);
    try {
      const r = await api.campagnes.pdfTeleverser(pdfFichier, pdfNom.trim());
      setPdfFichier(null); setPdfNom(""); setPdfId(r.id); chargerPdfs();
      setInfo("Catalogue PDF confié à WhatsApp. Il est valable 29 jours : au-delà, il faut le téléverser de nouveau.");
    } catch (e) { setError(e.message); } finally { setEnCours(false); }
  };
  const supprimerPdf = async (id) => {
    if (!window.confirm("Retirer ce catalogue PDF de la liste ?")) return;
    try { await api.campagnes.pdfSupprimer(id); if (pdfId === id) setPdfId(""); chargerPdfs(); } catch (e) { setError(e.message); }
  };
  const envoyerEssai = async () => {
    setError(""); setInfo(""); setEnCours(true);
    try { await api.campagnes.essai({ modele, lien: lienDe(), telephone: essai.telephone, prenom: essai.prenom }); setInfo("Message d'essai envoyé. Vérifie ton téléphone."); } catch (e) { setError(e.message); } finally { setEnCours(false); chargerEssais(); }
  };
  const envoyer = async () => {
    setConfirmer(false); setError(""); setInfo(""); setEnCours(true);
    try {
      const r = await api.campagnes.envoyer({ modele, lien: lienDe(), public: pub, filtres: filtres(), limite: Number(limite) || 50, campagneId: campagneId || undefined });
      setCampagneId(r.campagneId);
      setInfo(`${fmt(r.envoyes)} message(s) envoyé(s)${r.echecs ? `, ${fmt(r.echecs)} échec(s)` : ""}. Il en reste ${fmt(r.restants)} à envoyer.${r.interrompu ? " WhatsApp a demandé de ralentir : le paquet s'est arrêté, relance dans quelques minutes." : ""}`);
      chargerListe();
      await calculer(r.campagneId);
    } catch (e) { setError(e.message); } finally { setEnCours(false); }
  };

  const courant = modeles.find((m) => m.nom === modele);
  return (
    <div className="space-y-4">
      <ErrorBanner error={error} onClose={() => setError("")} />
      <div className="rounded-xl p-4" style={carte}>
        <p className="text-sm font-medium mb-1">Qui peut recevoir les messages ?</p>
        {cons && (
          <>
            <p className="text-xs" style={{ color: "#4A3F37" }}>
              {fmt(cons.explicites + cons.defaut)} cliente(s) sur {fmt(cons.total)} peuvent recevoir le catalogue et les offres : {fmt(cons.explicites)} ont donné leur accord, {fmt(cons.defaut)} sont cochées par défaut (clientèle existante).
              {cons.refus ? ` ${fmt(cons.refus)} ont refusé (STOP) : elles ne sont jamais recochées.` : ""}
            </p>
            <p className="text-xs mt-1" style={{ color: "#6B5D52" }}>
              Cochage par défaut des nouvelles clientes : <b>{cons.actifNouvelles ? "actif" : "inactif"}</b>. Une cliente qui répond STOP est retirée aussitôt.
            </p>
            <div className="flex flex-wrap gap-2 mt-3">
              {cons.aCocher > 0 && <button onClick={() => setConsConfirmer("appliquer")} disabled={enCours} className="px-3 py-2 rounded-lg text-sm font-medium" style={bouton}>Cocher par défaut les {fmt(cons.aCocher)} clientes restantes</button>}
              {cons.defaut > 0 && <button onClick={() => setConsConfirmer("annuler")} disabled={enCours} className="px-3 py-2 rounded-lg text-sm" style={{ border: "1px solid #DDD3C4", color: "#6B5D52" }}>Annuler le cochage par défaut ({fmt(cons.defaut)})</button>}
            </div>
            {cons.aCocher > 0 && <p className="text-xs mt-2" style={{ color: "#6B5D52" }}>Ne sont pas cochées : les clientes sans numéro valide ({fmt(cons.sansNumero)}), celles qui ont écrit STOP ou refusé, et les fiches génériques « LPE ».</p>}
          </>
        )}
        {consInfo && <p className="text-sm mt-3" style={{ color: "#3F6B4A" }}>{consInfo}</p>}
        {consConfirmer && (
          <div className="mt-3 p-3 rounded-lg text-sm" style={{ background: "#F7F2EA" }}>
            <p>{consConfirmer === "appliquer" ? `Cocher « catalogue et offres » pour ${fmt(cons.aCocher)} clientes ? Elles pourront recevoir vos messages jusqu'à ce qu'elles répondent STOP. Les nouvelles clientes seront aussi cochées par défaut.` : `Retirer le consentement des ${fmt(cons.defaut)} clientes cochées par défaut ? Celles qui ont donné leur accord elles-mêmes ne sont pas touchées.`}</p>
            <div className="flex gap-2 mt-2">
              <button onClick={confirmerCons} className="px-3 py-1.5 rounded-lg text-sm font-medium" style={bouton}>Oui, confirmer</button>
              <button onClick={() => setConsConfirmer(null)} className="px-3 py-1.5 rounded-lg text-sm" style={{ border: "1px solid #DDD3C4", color: "#6B5D52" }}>Non</button>
            </div>
          </div>
        )}
      </div>

      <div className="rounded-xl p-4" style={carte}>
        <p className="text-sm font-medium mb-1">1. Le message</p>
        <select value={modele} onChange={(e) => setModele(e.target.value)} style={selectStyle}>
          {modeles.map((m) => <option key={m.nom} value={m.nom}>{LIBELLE[m.nom] || m.nom}</option>)}
        </select>
        {courant?.nom === "anniversaire_cliente" && <p className="text-xs mt-2" style={{ color: "#8C3B2E" }}>Ce message part tout seul le jour de l'anniversaire (interrupteur « anniversaires », réservé à Phil). Ici, tu peux seulement l'essayer sur ton numéro (étape 3, « Envoyer un essai »).</p>}
        {courant && <p className="text-xs mt-2 whitespace-pre-line p-3 rounded-lg" style={{ background: "#F7F2EA", color: "#4A3F37" }}>{courant.corps.replace("{{1}}", essai.prenom.trim() || "(prénom de la cliente)")}</p>}
        {courant?.entete === "DOCUMENT" && (
          <div className="mt-2 p-3 rounded-lg" style={{ border: "1px solid #EAE1D2" }}>
            <label className="text-xs block mb-1" style={{ color: "#6B5D52" }}>Catalogue PDF à joindre au message</label>
            <select value={pdfId} onChange={(e) => setPdfId(e.target.value)} style={selectStyle}>
              <option value="">— Choisir un catalogue déjà téléversé —</option>
              {pdfs.map((p) => <option key={p.id} value={p.id} disabled={p.expire}>{p.nom} ({(p.taille / 1048576).toFixed(1)} Mo{p.expire ? ", expiré" : `, valable jusqu'au ${new Date(p.expireLe).toLocaleDateString("fr-FR")}`})</option>)}
            </select>
            {pdfId && <button onClick={() => supprimerPdf(pdfId)} className="ml-3 text-xs underline" style={{ color: "#A33B2E" }}>Retirer de la liste</button>}
            <p className="text-xs mt-3 mb-1" style={{ color: "#6B5D52" }}>Ou téléverser un nouveau PDF (maximum {pdfMaxMo} Mo ; au-dessus de 16 Mo, il s'ouvre lentement sur un téléphone) :</p>
            <div className="flex flex-wrap items-end gap-3 text-xs">
              <input type="file" accept="application/pdf,.pdf" onChange={(e) => { const f = e.target.files?.[0] || null; setPdfFichier(f); if (f && !pdfNom) setPdfNom(f.name.replace(/\.pdf$/i, "")); }} className="text-sm" />
              <label>Nom affiché<br /><input value={pdfNom} onChange={(e) => setPdfNom(e.target.value)} placeholder="Catalogue UNISA décembre" style={selectStyle} /></label>
              <button onClick={televerserPdf} disabled={enCours || !pdfFichier} className="px-4 py-2 rounded-lg text-sm font-medium" style={{ ...bouton, opacity: enCours || !pdfFichier ? 0.5 : 1 }}>{enCours && pdfFichier ? "Envoi du fichier…" : "Téléverser le PDF"}</button>
            </div>
            {pdfFichier && <p className="text-xs mt-1" style={{ color: pdfFichier.size > pdfMaxMo * 1048576 ? "#A33B2E" : "#6B5D52" }}>{pdfFichier.name} — {(pdfFichier.size / 1048576).toFixed(1)} Mo{pdfFichier.size > pdfMaxMo * 1048576 ? ` : trop gros (maximum ${pdfMaxMo} Mo)` : ""}</p>}
            <p className="text-xs mt-2" style={{ color: "#6B5D52" }}>Le PDF est confié à WhatsApp, qui le garde 30 jours. Les clientes le reçoivent directement dans la conversation, sans lien à ouvrir. Il consomme leurs données mobiles : un PDF léger est préférable.</p>
          </div>
        )}
        {courant?.bouton && (
          <div className="mt-2">
            <label className="text-xs block mb-1" style={{ color: "#6B5D52" }}>Nom du catalogue (fin de l'adresse du bouton « {courant.bouton.texte} »)</label>
            <input value={lien} onChange={(e) => setLien(e.target.value)} placeholder={courant.bouton.exemple} className="w-full px-3 py-2 rounded-lg text-sm" style={{ border: "1px solid #EAE1D2" }} />
            <p className="text-xs mt-1" style={{ color: "#6B5D52" }}>Adresse ouverte par la cliente : {courant.bouton.base}{lien.trim() || "…"}</p>
          </div>
        )}
        <p className="text-xs mt-2" style={{ color: "#6B5D52" }}>Le modèle doit être « Approuvé » par WhatsApp (Administration &gt; Vérifier les modèles), sinon l'envoi échoue.</p>
      </div>

      <div className="rounded-xl p-4" style={carte}>
        {contactsOk && (
          <div className="mb-3">
            <p className="text-sm font-medium mb-1">Public</p>
            <div className="flex flex-wrap gap-2 items-center">
              {[["clientes", "Clientes"], ["contacts", "Contacts potentiels"], ["tous", "Les deux"]].map(([id, label]) => (
                <button key={id} onClick={() => setPub(id)} className="px-3 py-1.5 rounded-full text-xs font-medium" style={pub === id ? bouton : { border: "1px solid #DDD3C4", color: "#6B5D52" }}>{label}</button>
              ))}
              {pub !== "clientes" && <label className="text-xs ml-2">Boutique des contacts <select value={boutiqueContacts} onChange={(e) => setBoutiqueContacts(e.target.value)} style={selectStyle}><option value="">Toutes</option><option value="ANGRE">Angré</option><option value="KOUMASSI">Koumassi</option><option value="LES_DEUX">Les deux boutiques</option></select></label>}
            </div>
            {pub !== "clientes" && <p className="text-xs mt-1" style={{ color: "#6B5D52" }}>Les contacts potentiels sont des personnes qui ont écrit à la boutique sans être dans la base clientes. Les critères d'achat ci-dessous ne concernent que les clientes. Pour protéger le compte WhatsApp, le nombre de contacts potentiels est limité chaque jour.</p>}
          </div>
        )}
        <p className="text-sm font-medium mb-2">2. Les clientes visées <span className="font-normal text-xs" style={{ color: "#6B5D52" }}>(seules celles qui ont consenti aux offres sont contactées)</span></p>
        <div className="flex flex-wrap items-end gap-3 text-sm">
          <label className="text-xs">Achats du<br /><input type="date" value={f.dateDebut} onChange={(e) => setF({ ...f, dateDebut: e.target.value })} style={selectStyle} /></label>
          <label className="text-xs">au<br /><input type="date" value={f.dateFin} onChange={(e) => setF({ ...f, dateFin: e.target.value })} style={selectStyle} /></label>
          <label className="text-xs">Boutique<br /><select value={f.boutique} onChange={(e) => setF({ ...f, boutique: e.target.value })} style={selectStyle}><option value="">Les deux</option><option>Angré</option><option>Koumassi</option></select></label>
          <label className="text-xs">Marque<br /><select value={f.marque} onChange={(e) => setF({ ...f, marque: e.target.value })} style={selectStyle}><option value="">Toutes</option>{options.marques.map((m) => <option key={m} value={m}>{m}</option>)}</select></label>
          <label className="text-xs">Pointure<br /><select value={f.pointure} onChange={(e) => setF({ ...f, pointure: e.target.value })} style={selectStyle}><option value="">Toutes</option>{options.pointures.map((p) => <option key={p} value={p}>T{p}</option>)}</select></label>
          <label className="text-xs">Sans achat depuis<br /><select value={f.inactifDepuisMois} onChange={(e) => setF({ ...f, inactifDepuisMois: e.target.value })} style={selectStyle}><option value="">—</option>{[2, 3, 4, 6, 9, 12].map((n) => <option key={n} value={n}>{n} mois</option>)}</select></label>
        </div>
        <button onClick={() => calculer()} disabled={enCours || !modele} className="mt-3 px-4 py-2 rounded-lg text-sm font-medium" style={{ ...bouton, opacity: enCours ? 0.6 : 1 }}>Calculer combien de clientes seront touchées</button>
        {apercu && (
          <div className="mt-3 text-sm space-y-1">
            {apercu.public === "contacts" ? <p>{fmt(apercu.cibles)} contact(s) potentiel(s) enregistré(s){apercu.contactsDevenusClientes ? `, dont ${fmt(apercu.contactsDevenusClientes)} sont devenues clientes (ignorés)` : ""}.</p>
              : <p>{fmt(apercu.public === "tous" ? apercu.cibles : apercu.cibles)} {apercu.public === "tous" ? "destinataire(s) possible(s) (clientes + contacts)" : "cliente(s) correspondent aux critères"}, dont <b>{fmt(apercu.consentantes)}</b> {apercu.public === "tous" ? "clientes consentantes ou contacts" : "ont consenti aux offres"}.</p>}
            {apercu.public && apercu.public !== "clientes" && <p>Dont à envoyer : <b>{fmt(apercu.clientesAEnvoyer)}</b> cliente(s) et <b>{fmt(apercu.contactsAEnvoyer)}</b> contact(s) potentiel(s). Contacts potentiels autorisés aujourd'hui : {fmt(apercu.resteContactsAujourdhui)} sur {fmt(apercu.plafondContactsJour)}.</p>}
            <p>{fmt(apercu.avecNumero)} ont un numéro valide{apercu.dejaContactees ? `, ${fmt(apercu.dejaContactees)} ont déjà reçu ce message récemment (elles sont ignorées)` : ""}.</p>
            <p>À envoyer : <b>{fmt(apercu.aEnvoyer)}</b>. Maximum autorisé aujourd'hui : {fmt(apercu.resteAujourdhui)} (déjà {fmt(apercu.envoyesAujourdhui)} sur {fmt(apercu.plafondJour)}).</p>
            {apercu.exemple && <p className="text-xs whitespace-pre-line p-3 rounded-lg mt-2" style={{ background: "#F7F2EA", color: "#4A3F37" }}><b>Exemple pour {apercu.exemple.prenom} :</b>{"\n"}{apercu.exemple.message}</p>}
          </div>
        )}
      </div>

      <div className="rounded-xl p-4" style={carte}>
        <p className="text-sm font-medium mb-2">3. Essai, puis envoi</p>
        <div className="flex flex-wrap items-end gap-3 text-xs">
          <label>Ton numéro<br /><input value={essai.telephone} onChange={(e) => setEssai({ ...essai, telephone: e.target.value })} placeholder="07 00 00 00 00" style={selectStyle} /></label>
          <label>Prénom à afficher<br /><input value={essai.prenom} onChange={(e) => setEssai({ ...essai, prenom: e.target.value })} placeholder="Phil" style={selectStyle} /></label>
          <button onClick={envoyerEssai} disabled={enCours || !essai.telephone} className="px-4 py-2 rounded-lg text-sm" style={{ border: "1px solid #DDD3C4", color: "#6B5D52" }}>Envoyer un essai</button>
        </div>
        <div className="flex flex-wrap items-end gap-3 text-xs mt-4">
          <label>Nombre de messages à envoyer maintenant<br /><input type="number" min="1" max="250" value={limite} onChange={(e) => setLimite(e.target.value)} style={{ ...selectStyle, width: 120 }} /></label>
          <button onClick={() => setConfirmer(true)} disabled={enCours || !apercu || !apercu.aEnvoyer} className="px-4 py-2 rounded-lg text-sm font-medium" style={{ ...bouton, opacity: enCours || !apercu || !apercu.aEnvoyer ? 0.5 : 1 }}>{enCours ? "Envoi en cours…" : "Envoyer ce paquet"}</button>
        </div>
        {!apercu && <p className="text-xs mt-2" style={{ color: "#6B5D52" }}>Calcule d'abord le nombre de clientes touchées (étape 2).</p>}
        {info && <p className="text-sm mt-3" style={{ color: "#3F6B4A" }}>{info}</p>}
        {essais.length > 0 && (
          <div className="mt-4 text-xs" style={{ color: "#4A3F37" }}>
            <p className="font-medium mb-1">Derniers essais <button onClick={chargerEssais} className="ml-2 underline" style={{ color: "#6B5D52" }}>actualiser</button></p>
            {essais.map((e, i) => {
              const etat = e.envoi === "ECHEC" ? `échec : ${e.erreur || "inconnu"}` : e.suivi === "failed" ? `non remis : ${e.erreurSuivi || "échec WhatsApp"}` : e.suivi === "read" ? "lu" : e.suivi === "delivered" ? "remis" : e.suivi === "sent" ? "accepté, en attente de remise" : "accepté par WhatsApp (pas encore de confirmation)";
              return <p key={i} style={{ color: e.envoi === "ECHEC" || e.suivi === "failed" ? "#A33B2E" : "#4A3F37" }}>{new Date(e.date).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })} · {LIBELLE[e.modele] || e.modele} · {e.telephone} · {etat}</p>;
            })}
          </div>
        )}
      </div>

      <div className="rounded-xl p-4" style={carte}>
        <p className="text-sm font-medium mb-2">Campagnes déjà envoyées</p>
        {liste.length === 0 ? <p className="text-xs" style={{ color: "#6B5D52" }}>Aucune pour l'instant.</p> : (
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead><tr style={{ color: "#6B5D52" }}>{["Date", "Message", "Envoyés", "Remis", "Lus", "Rejetés par WhatsApp", "Échecs"].map((t) => <th key={t} className="text-left font-medium py-2 pr-3">{t}</th>)}</tr></thead>
            <tbody>{liste.map((c) => <tr key={c.campagneId} style={{ borderTop: "1px solid #EFE7D9" }}><td className="py-2 pr-3">{new Date(c.date).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}</td><td className="pr-3">{LIBELLE[c.modele] || c.modele}</td><td className="pr-3">{c.envoyes}</td><td className="pr-3">{c.remis}</td><td className="pr-3">{c.lus}</td><td className="pr-3">{c.rejetes}</td><td>{c.echecs}</td></tr>)}</tbody>
          </table></div>
        )}
        <p className="text-xs mt-2" style={{ color: "#6B5D52" }}>« Remis » et « Lus » se mettent à jour quand WhatsApp renvoie ses confirmations (quelques minutes). Une cliente qui répond STOP est retirée automatiquement des clientes contactables.</p>
      </div>

      {confirmer && (
        <div className="fixed inset-0 flex items-center justify-center p-4 z-20" style={{ background: "rgba(43,35,32,0.4)" }}>
          <div className="rounded-xl p-6 max-w-sm w-full" style={{ background: "#FFFFFF" }}>
            <p className="font-display text-lg font-semibold mb-2">Envoyer ce paquet ?</p>
            <p className="text-sm mb-5" style={{ color: "#6B5D52" }}>Jusqu'à {fmt(Math.min(Number(limite) || 50, apercu?.aEnvoyer || 0))} message(s) « {LIBELLE[modele] || modele} » partiront maintenant. Chaque message est facturé par WhatsApp. Un message envoyé ne peut pas être rappelé.</p>
            <div className="flex justify-end gap-3">
              <button onClick={() => setConfirmer(false)} className="px-4 py-2 rounded-lg text-sm" style={{ color: "#6B5D52" }}>Annuler</button>
              <button onClick={envoyer} className="px-4 py-2 rounded-lg text-sm font-medium" style={bouton}>Envoyer</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
