import { useState, useEffect } from "react";
import { useAuth } from "../context/AuthContext.jsx";
import { api } from "../api.js";
import { Eye, Percent, Truck, ListChecks, ShieldCheck, ToggleLeft, CreditCard } from "lucide-react";
import { oublierBanques } from "../components/ChoixBanque.jsx";
import { FICHES_LIVRAISON_ACTIF } from "../constants.js";
import { JournalGeneral, FichesClients, RemisesParCaissiere, ControleLivraisons } from "./JournalAuditSection.jsx";
import { Statistiques, Gestion } from "./LieuxLivreursView.jsx";
import UtilisateursSection from "./UtilisateursSection.jsx";
import RolesSection from "./RolesSection.jsx";

function Pastilles({ items, valeur, onChange, petit }) {
  return (
    <div className={`flex gap-2 flex-wrap ${petit ? "mb-4" : "mb-5"}`}>
      {items.map(([id, label, Icon]) => (
        <button key={id} type="button" onClick={() => onChange(id)}
          className={`${petit ? "px-3 py-1.5" : "px-4 py-2"} rounded-full text-sm font-medium flex items-center gap-1.5`}
          style={valeur === id ? { background: "#2B2320", color: "#FBF3EC" } : { background: "transparent", color: "#6B5D52", border: "1px solid #DDD3C4" }}>
          {Icon && <Icon size={14} />} {label}
        </button>
      ))}
    </div>
  );
}

function SousOnglets({ items, children }) {
  const [v, setV] = useState(items[0][0]);
  return (
    <div>
      <Pastilles petit items={items} valeur={v} onChange={setV} />
      {children(v)}
    </div>
  );
}

const ONGLETS = [
  ["SUIVI", "Suivi", Eye],
  ["REMISES", "Remises", Percent],
  ["LIVRAISONS", "Livraisons", Truck],
  ["LISTES", "Listes", ListChecks],
  ["ACCES", "Utilisateurs et rôles", ShieldCheck],
  ["BANQUES", "Banques des cartes", CreditCard],
  ["INTERRUPTEURS", "Interrupteurs", ToggleLeft],
];

const LOTS = [["lot1", "Lot 1 — Caisse et livraisons"], ["lot2", "Lot 2 — Clientes et fidélité"], ["lot3", "Lot 3 — Analyses de ventes et de stock"], ["lot4", "Lot 4 — Dépenses, budget et objectifs"], ["lot5", "Lot 5 — Fiche article enrichie"], ["lot6", "Lot 6 — Obligations administratives"], ["lot7", "Lot 7 — Fournisseurs, achats et trésorerie"], ["lot9", "Lot 9 — Ressources humaines et paie"], ["lot10", "Lot 10 — Remise de fin de journée des livreurs"], ["publics", "Publics — Femme, Homme et Enfants (pointures par public)"], ["rappels", "Rappels par e-mail des échéances (lots 6 et 7)"], ["whatsapp", "WhatsApp automatique — réception (360dialog)"], ["recuWhatsapp", "WhatsApp — envoi du reçu en PDF (modèle approuvé par Meta requis)"], ["recuWhatsappAuto", "WhatsApp — envoi automatique du reçu à chaque vente (cliente consentante)"], ["siteEcommerce", "Site e-commerce — lecture du stock par le site, catégories du site"], ["anniversaires", "WhatsApp — message d'anniversaire automatique (chaque jour vers 9 h, hors 1er janvier ; modèle à soumettre d'abord)"], ["pilotage", "Pilotage du mois — vue d'ensemble mensuelle (ventes, clientes, campagnes, stock)"], ["campagnes", "WhatsApp — campagnes (remerciement, relance, catalogue) aux clientes qui ont consenti"], ["contactsPotentiels", "Prospects — personnes qui ont contacté Djenie sur WhatsApp sans être clientes (module séparé, campagnes prudentes)"], ["fichesLiens", "Fiches à compléter — lien personnel envoyé à la cliente, avec suivi (envoyé, ouvert, complété)"], ["controlePaiements", "Caisse — écran de contrôle des paiements avant validation de la vente (la caissière confirme ou change les moyens de paiement) et état des corrections par caissière"], ["recuAvecMerci", "Reçu avec remerciement — un seul message WhatsApp par vente (reçu PDF + remerciement), à la place du reçu seul (modèle approuvé par Meta)"], ["messagesCredit", "Crédits — message WhatsApp à la cliente après chaque versement, et quand le crédit est soldé"], ["messagesAvoir", "Avoirs — message WhatsApp à la création d'un avoir et rappel 7 jours avant la date limite"], ["relanceEnvoi", "Relance automatique — ENVOI RÉEL : 10 clientes par jour au maximum (relance à 3 mois, puis à 6 mois avec offre de 10 %) (modèles approuvés par Meta) ; allumer après avoir regardé l'aperçu"], ["banquesCarte", "Cartes bancaires : choisir la banque (BGFI, GT Bank…) à chaque paiement par carte, états et export par banque pour le rapprochement"], ["recapReponses", "Récapitulatif du soir des réponses WhatsApp des clientes (e-mail chaque jour vers 19 h, seulement s'il y a des réponses ; STOP signalés en tête)"], ["reponsesClientes", "Réponses des clientes : onglet dans États > Clientes (réponses WhatsApp par cliente, bouton Traité) et alerte sur l'Accueil de l'administratrice"], ["livraisonWhatsapp", "Livraison : bouton « Envoyer sur WhatsApp » sur les bons de livraison (message de confirmation de commande à la cliente) ; allumer seulement quand le modèle livraison_commande est approuvé par Meta"], ["relanceAuto", "Relance automatique — aperçu de ce qui partirait (aucun message n'est envoyé)"], ["stockCollections", "Stock — collections, recherche d'un article, comptage par les caissières, profil consultation seule, articles en veille"]];

// Banques proposées à la caisse pour un paiement par carte. On ajoute ou on désactive : jamais de suppression,
// car les anciens paiements gardent le nom de leur banque.
function BanquesCarte() {
  const [banques, setBanques] = useState([]);
  const [nom, setNom] = useState("");
  const [erreur, setErreur] = useState("");
  const charger = async () => { try { setBanques(await api.banquesCarte.listerToutes()); } catch (e) { setErreur(e.message); } };
  useEffect(() => { charger(); }, []);
  const ajouter = async () => {
    if (!nom.trim()) return;
    try { setErreur(""); await api.banquesCarte.ajouter(nom.trim()); setNom(""); oublierBanques(); await charger(); } catch (e) { setErreur(e.message); }
  };
  const basculer = async (b) => {
    try { setErreur(""); await api.banquesCarte.changerEtat(b.id, !b.actif); oublierBanques(); await charger(); } catch (e) { setErreur(e.message); }
  };
  return (
    <div className="max-w-xl">
      <p className="text-sm mb-4" style={{ color: "#6B5D52" }}>Ces banques sont proposées aux caissières quand une cliente paie par carte bancaire. Ajoute une banque ici quand tu reçois un nouveau terminal : rien à programmer. Une banque désactivée n'est plus proposée, mais ses anciens paiements restent dans les états.</p>
      {erreur && <p className="text-sm mb-3" style={{ color: "#B04A3B" }}>{erreur}</p>}
      {banques.map((b) => (
        <div key={b.id} className="flex items-center justify-between rounded-xl p-4 mb-2" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
          <div><p className="text-sm font-medium">{b.nom}</p><p className="text-xs" style={{ color: "#6B5D52" }}>{b.actif ? "Proposée à la caisse" : "Désactivée"}</p></div>
          <button type="button" onClick={() => basculer(b)} className="px-4 py-2 rounded-full text-sm font-medium"
            style={b.actif ? { background: "#3F6B4A", color: "#F3F7F3" } : { background: "transparent", color: "#6B5D52", border: "1px solid #DDD3C4" }}>{b.actif ? "Active" : "Désactivée"}</button>
        </div>
      ))}
      <div className="flex gap-2 mt-3">
        <input value={nom} onChange={(e) => setNom(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") ajouter(); }} placeholder="Nom de la nouvelle banque (ex : Ecobank)" style={{ flex: 1, padding: "8px 10px", borderRadius: "8px", border: "1px solid #DDD3C4", fontSize: "14px" }} />
        <button type="button" onClick={ajouter} className="px-4 py-2 rounded-lg text-sm font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC" }}>Ajouter</button>
      </div>
    </div>
  );
}

// Réservé au développeur : allume ou éteint les nouveautés de chaque lot, sans toucher au code.
function Interrupteurs() {
  const { fonctions, setFonctions } = useAuth();
  const [erreur, setErreur] = useState("");
  const basculer = async (code) => {
    try { setErreur(""); setFonctions(await api.fonctions.regler(code, !fonctions[code])); } catch (e) { setErreur(e.message); }
  };
  return (
    <div className="max-w-xl">
      <p className="text-sm mb-4" style={{ color: "#6B5D52" }}>Une nouveauté éteinte reste invisible pour tout le monde. Allume-la quand le lot est validé et l'acompte reçu.</p>
      {erreur && <p className="text-sm mb-3" style={{ color: "#B04A3B" }}>{erreur}</p>}
      {LOTS.map(([code, titre]) => (
        <div key={code} className="flex items-center justify-between rounded-xl p-4 mb-2" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
          <div><p className="text-sm font-medium">{titre}</p><p className="text-xs" style={{ color: "#6B5D52" }}>{fonctions[code] ? "Allumé : visible par tous" : "Éteint : invisible"}</p></div>
          <button type="button" onClick={() => basculer(code)} className="px-4 py-2 rounded-full text-sm font-medium"
            style={fonctions[code] ? { background: "#3F6B4A", color: "#F3F7F3" } : { background: "transparent", color: "#6B5D52", border: "1px solid #DDD3C4" }}>{fonctions[code] ? "Allumé" : "Éteint"}</button>
        </div>
      ))}
      <RappelsEmail />
      {fonctions.recapReponses && <RecapReponses />}
      {fonctions.whatsapp && <WhatsappEtat />}
    </div>
  );
}

// État de la réception WhatsApp : adresse à donner à 360dialog, dernier événement reçu, derniers messages.
function WhatsappEtat() {
  const [etat, setEtat] = useState(null);
  const [message, setMessage] = useState("");
  const [modele, setModele] = useState(null); // statut du modèle de reçu chez Meta
  const [modeleEnCours, setModeleEnCours] = useState(false);
  const verifierModele = async () => {
    setModeleEnCours(true); setModele(null);
    try { setModele(await api.whatsapp.modeleRecu()); } catch (e) { setModele({ erreur: e.message }); } finally { setModeleEnCours(false); }
  };
  const [campagnes, setCampagnes] = useState(null); // modèles de campagne (remerciement, relance)
  const [campagnesEnCours, setCampagnesEnCours] = useState(false);
  const verifierCampagnes = async () => {
    setCampagnesEnCours(true);
    try { setCampagnes(await api.whatsapp.modeles()); } catch (e) { setCampagnes({ erreur: e.message }); } finally { setCampagnesEnCours(false); }
  };
  const soumettreCampagnes = async () => {
    setCampagnesEnCours(true);
    try { const r = await api.whatsapp.soumettreModeles(); const m = await api.whatsapp.modeles(); setCampagnes({ ...m, resultats: r.resultats }); } catch (e) { setCampagnes({ erreur: e.message }); } finally { setCampagnesEnCours(false); }
  };
  const LIBELLE_STATUT = { APPROVED: "Approuvé ✓", PENDING: "En attente de Meta…", REJECTED: "Refusé ✗", PAUSED: "En pause", DISABLED: "Désactivé", IN_APPEAL: "En appel" };
  const charger = async () => { try { setMessage(""); setEtat(await api.whatsapp.etat()); } catch (e) { setMessage(e.message); } };
  useEffect(() => { charger(); }, []);
  const base = (import.meta.env.VITE_API_URL || "http://localhost:4000").replace(/\/$/, "");
  return (
    <div className="rounded-xl p-4 mt-4" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
      <p className="text-sm font-medium mb-1">WhatsApp — réception</p>
      <p className="text-xs mb-2" style={{ color: "#6B5D52" }}>Adresse à enregistrer chez 360dialog (réglage « webhook » du numéro) : <b>{base}/api/whatsapp/webhook?secret=</b>… (la clé secrète est celle définie dans Railway, variable WHATSAPP_WEBHOOK_SECRET).</p>
      {message && <p className="text-xs mb-2" style={{ color: "#B04A3B" }}>{message}</p>}
      {etat && (
        <div className="text-xs" style={{ color: "#6B5D52" }}>
          <p>Clé secrète configurée : <b>{etat.secretConfigure ? "oui" : "non — à ajouter avant l'inscription"}</b></p>
          <p>Dernier événement reçu : <b>{etat.dernierEvenement ? new Date(etat.dernierEvenement).toLocaleString("fr-FR") : "aucun pour l'instant"}</b></p>
          <p>Éléments d'historique reçus (non conservés) : <b>{etat.historiqueRecu}</b></p>
          {etat.compteurs.length > 0 && <p className="mt-1">{etat.compteurs.map((c) => `${c.sens} / ${c.statut} : ${c.nombre}`).join(" · ")}</p>}
          {etat.derniers.length > 0 && (
            <table className="w-full mt-2"><thead><tr style={{ textAlign: "left" }}><th>Date</th><th>Sens</th><th>Numéro</th><th>État</th></tr></thead>
              <tbody>{etat.derniers.map((m) => (<tr key={m.id}><td>{new Date(m.horodatage).toLocaleString("fr-FR")}</td><td>{m.sens}</td><td>{m.telephone || "—"}</td><td>{m.statut}{m.erreur ? ` (${m.erreur})` : ""}</td></tr>))}</tbody></table>
          )}
        </div>
      )}
      <button type="button" onClick={charger} className="mt-3 px-3 py-1.5 rounded-full text-xs" style={{ border: "1px solid #DDD3C4", color: "#6B5D52" }}>Actualiser</button>
      <button type="button" onClick={verifierModele} disabled={modeleEnCours} className="mt-3 ml-2 px-3 py-1.5 rounded-full text-xs" style={{ border: "1px solid #DDD3C4", color: "#6B5D52" }}>{modeleEnCours ? "Vérification…" : "Vérifier le modèle du reçu"}</button>
      <div className="mt-4 pt-3" style={{ borderTop: "1px solid #EFE7D9" }}>
        <p className="text-sm font-medium mb-1">Modèles de campagne (remerciement, relance, catalogue)</p>
        <p className="text-xs mb-2" style={{ color: "#6B5D52" }}>Ces messages doivent être approuvés par WhatsApp avant d'être envoyés. « Soumettre » les envoie à WhatsApp une seule fois ; « Vérifier » montre où ils en sont.</p>
        <button type="button" onClick={soumettreCampagnes} disabled={campagnesEnCours} className="px-3 py-1.5 rounded-full text-xs font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC" }}>{campagnesEnCours ? "En cours…" : "Soumettre les modèles"}</button>
        <button type="button" onClick={verifierCampagnes} disabled={campagnesEnCours} className="ml-2 px-3 py-1.5 rounded-full text-xs" style={{ border: "1px solid #DDD3C4", color: "#6B5D52" }}>Vérifier les modèles</button>
        {campagnes?.erreur && <p className="mt-2 text-xs" style={{ color: "#B04A3B" }}>{campagnes.erreur}</p>}
        {campagnes?.resultats && campagnes.resultats.map((r) => <p key={r.nom} className="mt-1 text-xs" style={{ color: r.resultat === "refusé" ? "#B04A3B" : "#3F6B4A" }}>{r.nom} : {r.resultat}{r.detail ? ` — ${r.detail}` : ""}</p>)}
        {campagnes?.modeles && campagnes.modeles.map((m) => (
          <p key={m.nom} className="mt-1 text-xs" style={{ color: "#6B5D52" }}>Modèle <b>{m.nom}</b> ({m.categorie}) : <b style={{ color: m.statut === "APPROVED" ? "#2F5A3A" : m.statut === "REJECTED" ? "#B04A3B" : "#6B5D52" }}>{m.soumis ? (LIBELLE_STATUT[m.statut] || m.statut) : "pas encore soumis"}</b>{m.raisonRefus ? ` — raison : ${m.raisonRefus}` : ""}</p>
        ))}
      </div>
      {modele && (
        <div className="mt-3 text-xs" style={{ color: "#6B5D52" }}>
          {modele.erreur && <p style={{ color: "#B04A3B" }}>{modele.erreur}</p>}
          {!modele.erreur && modele.trouves.length === 0 && <p style={{ color: "#B04A3B" }}>Aucun modèle nommé « {modele.nom} » trouvé (360dialog en liste {modele.nbModeles}). Vérifie le nom exact du modèle.</p>}
          {!modele.erreur && modele.trouves.map((t, i) => (
            <p key={i}>Modèle <b>{t.nom}</b> ({t.langue}, {t.categorie || "catégorie inconnue"}) : <b style={{ color: t.statut === "APPROVED" ? "#2F5A3A" : t.statut === "REJECTED" ? "#B04A3B" : "#6B5D52" }}>{LIBELLE_STATUT[t.statut] || t.statut}</b>{t.raisonRefus && t.raisonRefus !== "NONE" ? ` — raison : ${t.raisonRefus}` : ""}</p>
          ))}
        </div>
      )}
    </div>
  );
}

// Aperçu et envoi immédiat du rappel d'échéances (le rappel automatique du matin dépend de l'interrupteur « rappels »).
// Récapitulatif du soir des réponses WhatsApp : aperçu et envoi d'essai.
function RecapReponses() {
  const [apercu, setApercu] = useState(null);
  const [message, setMessage] = useState("");
  const [occupe, setOccupe] = useState(false);
  const voir = async () => { try { setMessage(""); setOccupe(true); setApercu(await api.recapReponses.apercu()); } catch (e) { setMessage(e.message); } finally { setOccupe(false); } };
  const envoyer = async () => {
    try { setOccupe(true); const r = await api.recapReponses.envoyer(); setMessage(r.envoye ? `E-mail envoyé à ${r.destinataire} (${r.total} personne${r.total > 1 ? "s" : ""}).` : r.raison); } catch (e) { setMessage(e.message); } finally { setOccupe(false); }
  };
  return (
    <div className="rounded-xl p-4 mt-4" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
      <p className="text-sm font-medium mb-1">Récapitulatif des réponses WhatsApp</p>
      <p className="text-xs mb-3" style={{ color: "#6B5D52" }}>Chaque soir vers 19 h, un e-mail liste les réponses reçues des clientes, avec les demandes STOP en tête. Il ne part que s'il y a au moins une réponse. Ces boutons permettent de voir et d'essayer maintenant (réponses d'aujourd'hui).</p>
      <div className="flex gap-2 mb-2">
        <button type="button" disabled={occupe} onClick={voir} className="px-4 py-2 rounded-full text-sm font-medium" style={{ border: "1px solid #DDD3C4", color: "#6B5D52" }}>Voir ce qui partirait</button>
        <button type="button" disabled={occupe} onClick={envoyer} className="px-4 py-2 rounded-full text-sm font-medium" style={{ background: "#2B2320", color: "#FBF3EC" }}>Envoyer maintenant</button>
      </div>
      {message && <p className="text-sm mb-2" style={{ color: "#6B5D52" }}>{message}</p>}
      {apercu && (
        <div className="text-xs" style={{ color: "#6B5D52" }}>
          <p className="mb-1">Destinataire : {apercu.destinataire || "non configuré"}{apercu.configure ? "" : " — envoi non configuré sur le serveur"}</p>
          <pre className="whitespace-pre-wrap" style={{ fontFamily: "inherit" }}>{apercu.total ? `${apercu.sujet}\n\n${apercu.texte}` : "Aucune réponse reçue aujourd'hui."}</pre>
        </div>
      )}
    </div>
  );
}

function RappelsEmail() {
  const [apercu, setApercu] = useState(null);
  const [message, setMessage] = useState("");
  const [occupe, setOccupe] = useState(false);
  const voir = async () => {
    try { setMessage(""); setOccupe(true); setApercu(await api.rappels.apercu()); } catch (e) { setMessage(e.message); } finally { setOccupe(false); }
  };
  const envoyer = async () => {
    try {
      setOccupe(true);
      const r = await api.rappels.envoyer();
      setMessage(r.envoye ? `E-mail envoyé à ${r.destinataire} (${r.total} échéance${r.total > 1 ? "s" : ""}).` : r.raison);
    } catch (e) { setMessage(e.message); } finally { setOccupe(false); }
  };
  return (
    <div className="rounded-xl p-4 mt-4" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
      <p className="text-sm font-medium mb-1">Rappels par e-mail</p>
      <p className="text-xs mb-3" style={{ color: "#6B5D52" }}>Quand l'interrupteur est allumé, un e-mail part chaque matin s'il y a une échéance en retard ou proche. Ces deux boutons te permettent de voir et d'essayer sans attendre.</p>
      <div className="flex gap-2 mb-2">
        <button type="button" disabled={occupe} onClick={voir} className="px-4 py-2 rounded-full text-sm font-medium" style={{ border: "1px solid #DDD3C4", color: "#6B5D52" }}>Voir ce qui partirait</button>
        <button type="button" disabled={occupe} onClick={envoyer} className="px-4 py-2 rounded-full text-sm font-medium" style={{ background: "#2B2320", color: "#FBF3EC" }}>Envoyer maintenant</button>
      </div>
      {message && <p className="text-sm mb-2" style={{ color: "#6B5D52" }}>{message}</p>}
      {apercu && (
        <div className="text-xs" style={{ color: "#6B5D52" }}>
          <p className="mb-1">Destinataire : {apercu.destinataire || "non configuré"}{apercu.configure ? "" : " — envoi non configuré sur le serveur"}</p>
          <pre className="whitespace-pre-wrap" style={{ fontFamily: "inherit" }}>{apercu.total ? `${apercu.sujet}\n\n${apercu.texte}` : "Rien à signaler pour le moment (ou les lots 6 et 7 sont éteints)."}</pre>
        </div>
      )}
    </div>
  );
}

export default function AdministrationSection({ ongletInitial = "SUIVI", peutGererAcces = true }) {
  const { user, fonctions } = useAuth();
  const lot1 = !!fonctions.lot1;
  const developpeur = ["phil"].includes(String(user?.login || "").toLowerCase()) || String(user?.prenom || "").toLowerCase() === "phil";
  const [vue, setVue] = useState(ongletInitial);
  const onglets = ONGLETS.filter(([id]) => (id !== "ACCES" || peutGererAcces) && (id !== "INTERRUPTEURS" || developpeur) && (id !== "BANQUES" || fonctions.banquesCarte));
  // Lot 1 (B5) : les statistiques lieux et livreurs passent dans le menu États
  const itemsLivraisons = [...(lot1 ? [] : [["STATS", "Statistiques lieux et livreurs"]]), ...(FICHES_LIVRAISON_ACTIF ? [["CONTROLE", "Contrôle des livraisons"]] : [])];
  return (
    <div>
      <h1 className="font-display text-2xl font-semibold mb-1">Administration</h1>
      <p className="text-sm mb-5" style={{ color: "#6B5D52" }}>
        Réservé à l'administrateur — suivi, contrôles, listes et accès.
      </p>
      <Pastilles items={onglets} valeur={vue} onChange={setVue} />
      {vue === "SUIVI" && (
        <SousOnglets items={[["JOURNAL", "Journal général"], ["CLIENTS", "Fiches clients"]]}>
          {(v) => (v === "JOURNAL" ? <JournalGeneral /> : <FichesClients />)}
        </SousOnglets>
      )}
      {vue === "REMISES" && <RemisesParCaissiere />}
      {vue === "BANQUES" && fonctions.banquesCarte && <BanquesCarte />}
      {vue === "INTERRUPTEURS" && developpeur && <Interrupteurs />}
      {vue === "LIVRAISONS" && itemsLivraisons.length > 0 && (
        <SousOnglets items={itemsLivraisons}>
          {(v) => (v === "STATS" ? <Statistiques /> : <ControleLivraisons />)}
        </SousOnglets>
      )}
      {vue === "LISTES" && <Gestion />}
      {vue === "ACCES" && (
        <SousOnglets items={[["USERS", "Utilisateurs"], ["ROLES", "Rôles"]]}>
          {(v) => (v === "USERS" ? <UtilisateursSection /> : <RolesSection />)}
        </SousOnglets>
      )}
    </div>
  );
}
