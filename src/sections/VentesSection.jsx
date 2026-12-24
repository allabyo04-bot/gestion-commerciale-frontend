import { useState, useEffect, useCallback, useRef } from "react";
import { Plus, Trash2, X, ShoppingCart, Printer, Wallet, Search, Minus, PauseCircle, PlayCircle, RotateCcw, Gift, Percent, Clock, CheckCircle2, XCircle, MessageCircle } from "lucide-react";
import { api } from "../api.js";
import { useAuth } from "../context/AuthContext.jsx";
import { usePointures } from "../publics.js";
import { BOUTIQUES, POINTURES, CIVILITES, MOIS, JOURS, COMMUNES, MODES_VENTE, MODES_PAIEMENT, INFOS_BOUTIQUE, MESSAGE_FIN_TICKET, PAYS_INDICATIF, FIDELITE_ACTIF, libelleModeVente, fmt } from "../constants.js";
import { Field, ErrorBanner, inputStyle } from "../components/Shared.jsx";
import ControleReglement from "../components/ControleReglement.jsx";
import ChoixBanque, { banqueManquante } from "../components/ChoixBanque.jsx";
import { DestinationExpedition } from "../components/LieuxChamps.jsx";

function uid() { return `tmp_${Date.now()}_${Math.floor(Math.random() * 10000)}`; }

// Interrupteur temporaire : le bouton "WhatsApp" sur le reçu est désactivé le temps que Djenie
// forme les caissières à son utilisation — repasser à true dès qu'elle donne le feu vert.
const WHATSAPP_RECU_ACTIF = true;

export default function VentesSection({ subTabInitial, onSubTabInitialConsomme } = {}) {
  const { user, fonctions } = useAuth();
  const { pointuresDe, toutes: toutesPointures } = usePointures();
  const lot1 = !!fonctions.lot1;
  const lot2 = !!fonctions.lot2;
  const estAdmin = !!user?.role?.systeme;
  const [subTab, setSubTab] = useState(subTabInitial || "nouvelle");
  useEffect(() => {
    if (subTabInitial) {
      setSubTab(subTabInitial);
      onSubTabInitialConsomme?.();
    }
  }, [subTabInitial, onSubTabInitialConsomme]);
  const [articles, setArticles] = useState([]);
  const [brands, setBrands] = useState([]);
  const [clients, setClients] = useState([]);
  const [ventes, setVentes] = useState([]);
  const [attentes, setAttentes] = useState([]);
  const [ventesCredit, setVentesCredit] = useState([]);
  const [vendeurs, setVendeurs] = useState([]);
  const [vendeurId, setVendeurId] = useState("");
  const [demandeRemise, setDemandeRemise] = useState(null);
  // Offre de relance (message à 6 mois) : 10 % sur les articles non soldés, une seule fois, à appliquer à la caisse.
  const [offreRelance, setOffreRelance] = useState(null);
  const [offreChargement, setOffreChargement] = useState(false);
  const [historiqueSearch, setHistoriqueSearch] = useState("");
  const [venteAAnnuler, setVenteAAnnuler] = useState(null);
  const [motifAnnulation, setMotifAnnulation] = useState("");
  const [annulationChargement, setAnnulationChargement] = useState(false);
  const [remiseFormOuvert, setRemiseFormOuvert] = useState(false);
  const [remiseType, setRemiseType] = useState("MONTANT");
  const [remiseValeur, setRemiseValeur] = useState("");
  const [remiseChargement, setRemiseChargement] = useState(false);
  const [nbRemisesEnAttente, setNbRemisesEnAttente] = useState(0);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [receipt, setReceipt] = useState(null);

  const [boutique, setBoutique] = useState(estAdmin ? "" : (user?.boutique || BOUTIQUES[0]));
  const [clientId, setClientId] = useState("");
  const [clientSearch, setClientSearch] = useState("");
  const [fideliteClient, setFideliteClient] = useState(null);
  // Cliente dont le numéro n'a pas de fiche : la caissière peut la créer sans quitter la vente. La fiche n'est créée
  // qu'à la validation de la vente (jamais pendant la saisie), et ne bloque jamais la vente.
  const [nouvelleCliente, setNouvelleCliente] = useState(null); // { telephone, nom, pointure }
  const [carteConflit, setCarteConflit] = useState(null); // propriétaire d'une carte de fidélité déjà attribuée
  const [consentementOffres, setConsentementOffres] = useState(false); // la cliente accepte le catalogue et les offres (campagnes)
  const [consentementWa, setConsentementWa] = useState(false); // la cliente accepte ses reçus sur WhatsApp (demandé une seule fois)
  useEffect(() => { setConsentementWa(false); setConsentementOffres(false); }, [clientId, nouvelleCliente?.telephone]); // propre à chaque cliente
  const [expeditionZone, setExpeditionZone] = useState("");
  const [expeditionLieu, setExpeditionLieu] = useState("");
  // Lot 10 : livreur qui emmène le colis au point d'expédition (le logiciel signale s'il n'est pas choisi)
  const [livreurDepotId, setLivreurDepotId] = useState("");
  const [livreursListe, setLivreursListe] = useState([]);
  useEffect(() => { if (fonctions.lot10) api.referentiels.livreurs().then((l) => setLivreursListe((l || []).filter((x) => x.actif !== false))).catch(() => {}); }, [fonctions.lot10]);
  // Lot 1 (B3) : frais d'expédition pris en charge par la boutique
  const [fraisPris, setFraisPris] = useState(false);
  const fraisEstimeSaisi = useRef(false); // vrai dès que la caissière tape elle-même le coût estimé
  const [fraisEstime, setFraisEstime] = useState("");
  const [partCliente, setPartCliente] = useState("");
  const [modeVente, setModeVente] = useState(MODES_VENTE[0]);
  const [typeVente, setTypeVente] = useState("Comptant");
  const [lignes, setLignes] = useState([]);
  const [paiements, setPaiements] = useState([]);
  const [cartesCadeauxPanier, setCartesCadeauxPanier] = useState([]);
  const [denominationsCartes, setDenominationsCartes] = useState([]);
  const [carteFormOuvert, setCarteFormOuvert] = useState(false);
  const [carteNumeroForm, setCarteNumeroForm] = useState("");

  const [selArticle, setSelArticle] = useState("");
  const [articleSearch, setArticleSearch] = useState("");
  const [selPointure, setSelPointure] = useState("");
  const [selQty, setSelQty] = useState(1);

  const brandName = (id) => brands.find((b) => b.id === id)?.nom || "—";

  const load = useCallback(async () => {
    if (!boutique) { setLoading(false); return; }
    setLoading(true);
    try {
      const [a, b, c, v, at, vc, vd] = await Promise.all([
        api.articles.list(), api.brands.list(), api.clients.list(),
        api.ventes.list({ boutique }), api.ventesAttente.list(boutique), api.ventes.creditListe({ boutique }),
        api.vendeurs.list(boutique),
      ]);
      setArticles(a); setBrands(b); setClients(c); setVentes(v); setAttentes(at); setVentesCredit(vc);
      setVendeurs(vd);
    } catch (e) { setError(e.message); } finally { setLoading(false); }
  }, [boutique]);
  useEffect(() => { load(); }, [load]);
  // Lot 10 : coût estimé de l'expédition proposé d'après le nombre de paires et le tarif par paire de la zone (la caissière peut le corriger).
  const nbPairesPanier = lignes.filter((l) => l.pointure).reduce((n, l) => n + l.quantite, 0);
  useEffect(() => {
    if (!fonctions.lot10 || !fonctions.lot1 || modeVente !== "Expédition" || !fraisPris || !expeditionZone || fraisEstimeSaisi.current) return;
    api.tarifsLivreur.estimation(expeditionZone, nbPairesPanier).then((r) => { if (r.estime != null && !fraisEstimeSaisi.current) setFraisEstime(String(r.estime)); }).catch(() => {});
  }, [fonctions.lot10, fonctions.lot1, modeVente, fraisPris, expeditionZone, nbPairesPanier]);

  useEffect(() => {
    api.denominationsCartesCadeaux.lister().then(setDenominationsCartes).catch(() => {});
  }, []);

  useEffect(() => { setVendeurId(""); }, [boutique]);

  useEffect(() => {
    const dernierClientId = localStorage.getItem("gc_dernier_client_id");
    if (dernierClientId && clients.some((c) => c.id === dernierClientId)) {
      setClientId(dernierClientId);
      localStorage.removeItem("gc_dernier_client_id");
    }
  }, [clients]);

  useEffect(() => {
    if (!demandeRemise || demandeRemise.statut !== "EN_ATTENTE") return;
    const interval = setInterval(async () => {
      try {
        const maj = await api.remises.get(demandeRemise.id);
        if (maj.statut !== "EN_ATTENTE") setDemandeRemise(maj);
      } catch { /* erreur reseau ponctuelle */ }
    }, 4000);
    return () => clearInterval(interval);
  }, [demandeRemise]);

  useEffect(() => {
    if (!estAdmin) return;
    const rafraichir = async () => {
      try { setNbRemisesEnAttente((await api.remises.list("EN_ATTENTE")).length); } catch { /* ignore */ }
    };
    rafraichir();
    const interval = setInterval(rafraichir, 5000);
    return () => clearInterval(interval);
  }, [estAdmin]);

  const currentArticle = articles.find((a) => a.id === selArticle);
  const disponibilite = (article, b, pointure) => {
    if (!article) return 0;
    const item = article.stocks?.find((s) => s.boutique === b && s.pointure === (pointure || ""));
    return item?.quantite || 0;
  };
  const articleADuStock = (article, b) => {
    if (article.famille === "Chaussure") return pointuresDe(article).some((p) => disponibilite(article, b, p) > 0);
    return disponibilite(article, b) > 0;
  };

  const total = lignes.reduce((s, l) => s + l.sousTotal, 0);

  // Recherche de cliente : nom, carte ou téléphone (quel que soit le format : « 07 05 06 07 08 », « +225… »).
  const cleTel = (t) => { const d = String(t || "").replace(/\D/g, ""); return d.length >= 8 ? d.slice(-10) : null; };
  const rechercheClient = clientSearch.trim().toLowerCase();
  const cleSaisie = cleTel(clientSearch);
  const resultatsClient = rechercheClient ? clients.filter((c) =>
    c.nomPrenoms.toLowerCase().includes(rechercheClient) || (c.carteFidelite || "").toLowerCase().includes(rechercheClient)
    || (c.telephone || "").includes(clientSearch.trim()) || (cleSaisie && (cleTel(c.telephone) === cleSaisie || cleTel(c.whatsapp) === cleSaisie))).slice(0, 6) : [];
  // Un numéro complet que personne n'a : on propose de créer la fiche juste ici.
  const numeroSaisiInconnu = !!cleSaisie && !clients.some((c) => cleTel(c.telephone) === cleSaisie || cleTel(c.whatsapp) === cleSaisie);

  useEffect(() => {
    if (!FIDELITE_ACTIF || !clientId || typeVente !== "Comptant") { setFideliteClient(null); return; }
    api.fidelite.client(clientId).then(setFideliteClient).catch(() => setFideliteClient(null));
  }, [clientId, typeVente]);
  useEffect(() => {
    if (!clientId) { setOffreRelance(null); return; }
    api.offresRelance.client(clientId).then(setOffreRelance).catch(() => setOffreRelance(null));
  }, [clientId]);
  const appliquerOffreRelance = async () => {
    if (estAdmin && !boutique) { setError("Choisis d'abord la boutique de la vente."); return; }
    setOffreChargement(true);
    try {
      const demande = await api.offresRelance.appliquer({ clientId, boutique: estAdmin ? boutique : undefined, lignes: lignes.map(({ articleId, quantite }) => ({ articleId, quantite })) });
      setDemandeRemise(demande); setError("");
    } catch (e) { setError(e.message); }
    setOffreChargement(false);
  };
  const bonusApplicable = fideliteClient?.bonusDisponible > 0 && total >= fideliteClient.bonusDisponible;

  useEffect(() => {
    if (demandeRemise && demandeRemise.totalVente !== total) {
      setDemandeRemise(null);
      setError("Le panier a change depuis la demande de remise : elle a ete annulee. Refais une demande si besoin.");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [total]);

  const montantRemiseApplique = demandeRemise && demandeRemise.statut !== "REFUSEE" ? demandeRemise.montantRemise : 0;
  const montantBonusApplique = bonusApplicable ? fideliteClient.bonusDisponible : 0;
  const totalCartesCadeauxPanier = cartesCadeauxPanier.reduce((s, c) => s + c.montant, 0);
  const totalNet = total - montantRemiseApplique - montantBonusApplique + totalCartesCadeauxPanier;
  const totalPaye = paiements.reduce((s, p) => s + (Number(p.montant) || 0), 0);
  const reste = totalNet - totalPaye;

  const addLigne = () => {
    if (!currentArticle) { setError("Choisis un article."); return; }
    if (currentArticle.famille === "Chaussure" && !selPointure) { setError("Choisis une pointure."); return; }
    const qty = Math.max(1, parseInt(selQty, 10) || 1);
    const dispo = disponibilite(currentArticle, boutique, selPointure);
    const dejaDansPanier = lignes.filter((l) => l.articleId === currentArticle.id && l.pointure === (selPointure || null)).reduce((s, l) => s + l.quantite, 0);
    if (qty + dejaDansPanier > dispo) { setError(`Stock insuffisant : ${dispo} disponible(s).`); return; }
    setError("");
    setLignes([...lignes, {
      id: uid(), articleId: currentArticle.id, designation: currentArticle.designation,
      marque: brandName(currentArticle.marqueId), famille: currentArticle.famille,
      pointure: selPointure || null, quantite: qty, prixUnitaire: Number(currentArticle.prixVente),
      sousTotal: qty * Number(currentArticle.prixVente),
    }]);
    setSelArticle(""); setSelPointure(""); setSelQty(1);
  };
  const removeLigne = (id) => setLignes(lignes.filter((l) => l.id !== id));

  const addPaiement = (mode) => setPaiements([...paiements, { id: uid(), mode, montant: (mode === "bon_achat" || mode === "avoir") ? "" : (reste > 0 ? reste : ""), carteNumero: "" }]);
  const updatePaiement = (id, patch) => setPaiements(paiements.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  // Une fois le numero de carte/avoir tape (au blur du champ), on va chercher sa vraie valeur —
  // jamais le total de la facture, meme si la carte vaut moins que ce qui reste a payer.
  const verifierEtRemplirCarte = async (p) => {
    if (!p.carteNumero?.trim()) return;
    try {
      const bon = await api.bonsValeur.verifier(p.carteNumero.trim());
      const resteActualise = totalNet - paiements.filter((x) => x.id !== p.id).reduce((s, x) => s + (Number(x.montant) || 0), 0);
      updatePaiement(p.id, { montant: Math.min(bon.montant, Math.max(0, resteActualise)) });
    } catch (e) {
      // Numero invalide ou deja utilise — on laisse le montant tel quel, validerVente() donnera
      // le vrai message d'erreur au moment de valider si le numero est toujours mauvais.
    }
  };
  const removePaiement = (id) => setPaiements(paiements.filter((p) => p.id !== id));

  const [verificationCarteEnCours, setVerificationCarteEnCours] = useState(false);
  const ajouterCarteCadeauPanier = async () => {
    const numero = carteNumeroForm.trim();
    if (!numero) { setError("Indique le numéro imprimé sur la carte."); return; }
    if (cartesCadeauxPanier.some((c) => c.numero === numero)) { setError("Ce numéro de carte est déjà dans le panier."); return; }
    setVerificationCarteEnCours(true);
    try {
      const res = await api.denominationsCartesCadeaux.verifierCarte(numero, boutique);
      setCartesCadeauxPanier([...cartesCadeauxPanier, { id: uid(), montant: res.montant, numero }]);
      setCarteNumeroForm(""); setCarteFormOuvert(false); setError("");
    } catch (e) { setError(e.message); } finally { setVerificationCarteEnCours(false); }
  };
  const retirerCarteCadeauPanier = (id) => setCartesCadeauxPanier(cartesCadeauxPanier.filter((c) => c.id !== id));

  const resetVente = () => {
    setLignes([]); setPaiements([]); setClientId(""); setClientSearch(""); setModeVente(MODES_VENTE[0]);
    setNouvelleCliente(null); setConsentementWa(false); setExpeditionZone(""); setExpeditionLieu(""); setLivreurDepotId(""); setFraisPris(false); setFraisEstime(""); fraisEstimeSaisi.current = false; setPartCliente("");
    setVendeurId(""); setDemandeRemise(null); setRemiseFormOuvert(false); setRemiseValeur("");
    setCartesCadeauxPanier([]); setCarteFormOuvert(false); setCarteNumeroForm("");
  };

  // Le client se desiste avant paiement : on vide le panier en cours sans rien
  // enregistrer (ni en attente, ni en base). Simple confirmation pour eviter
  // un clic accidentel qui ferait perdre une vente en cours de saisie.
  const annulerVenteEnCours = () => {
    if (lignes.length === 0 && cartesCadeauxPanier.length === 0) return;
    const confirme = window.confirm("Annuler cette vente ? Le panier sera vide et rien ne sera enregistre.");
    if (!confirme) return;
    resetVente();
    setError("");
  };

  const demanderRemise = async () => {
    if (!remiseValeur || Number(remiseValeur) <= 0) { setError("Indique une valeur de remise valide."); return; }
    if (remiseType === "POURCENTAGE" && Number(remiseValeur) > 100) { setError("Un pourcentage ne peut pas depasser 100."); return; }
    if (estAdmin && !boutique) { setError("Choisis d'abord la boutique de la vente."); return; }
    setRemiseChargement(true);
    try {
      const clientSel = clients.find((c) => c.id === clientId);
      const demande = await api.remises.create({
        totalVente: total, type: remiseType, valeur: Number(remiseValeur),
        boutique: estAdmin ? boutique : undefined,
        clientNom: clientSel ? clientSel.nomPrenoms : undefined,
      });
      setDemandeRemise(demande);
      setRemiseFormOuvert(false);
      setRemiseValeur("");
      setError("");
    } catch (e) { setError(e.message); } finally { setRemiseChargement(false); }
  };

  // Écran de contrôle des paiements (interrupteur « controlePaiements ») : la caissière confirme ou change les moyens de paiement avant la validation.
  const [controleOuvert, setControleOuvert] = useState(false);
  const controleInitial = useRef({});
  const couleurMode = (id) => ({ especes: ["#E3F1E6", "#2F5A3A"], wave: ["#D9ECFB", "#0B5FA5"], mtn_money: ["#FFF1B8", "#6B5300"], orange_money: ["#FFE0C2", "#9A4A00"], moov_money: ["#D6F0F0", "#0B6B6D"], carte: ["#E8E0F4", "#4E3A86"] }[id] || ["#EFE7D9", "#6B5D52"]);
  const validerVente = async (controleFait = false) => {
    if (lignes.length === 0 && cartesCadeauxPanier.length === 0) { setError("Ajoute au moins un article ou une carte cadeau a la vente."); return; }
    if (modeVente === "Boutique" && !vendeurId) { setError("Choisis le vendeur qui a realise cette vente."); return; }
    if (nouvelleCliente && /^[\d\s+().-]+$/.test((nouvelleCliente.nom || "").trim()) && (nouvelleCliente.nom || "").replace(/\D/g, "").length >= 7) { setError("La case Nom contient un numéro : écris le nom de la cliente (ou laisse vide si tu ne le connais pas)."); return; }
    if (!clientId && nouvelleCliente && ((nouvelleCliente.jourAnniv && !nouvelleCliente.moisAnniv) || (!nouvelleCliente.jourAnniv && nouvelleCliente.moisAnniv))) { setError("Anniversaire : choisis le jour ET le mois (ou laisse les deux vides)."); return; }
    if (typeVente === "Credit" && !clientId && !nouvelleCliente) { setError("Un client est obligatoire pour une vente a credit."); return; }
    if (modeVente === "Expédition" && (!expeditionZone || !expeditionLieu.trim())) { setError("Précise la destination de l'expédition (en Côte d'Ivoire : la ville ; hors Côte d'Ivoire : le pays)."); return; }
    if (typeVente === "Comptant" && totalPaye < totalNet) { setError("Le total paye est inferieur au total de la vente."); return; }
    if (banqueManquante(fonctions, paiements)) { setControleOuvert(false); setError("Paiement par carte : choisis la banque (BGFI, GT Bank…) avant de valider."); return; }
    if (fonctions.controlePaiements && controleFait !== true) {
      controleInitial.current = { ...Object.fromEntries(paiements.map((p) => [p.id, p.mode])), ...controleInitial.current };
      setError(""); setControleOuvert(true);
      return;
    }
    const controleModifs = fonctions.controlePaiements
      ? paiements.filter((p) => controleInitial.current[p.id] && controleInitial.current[p.id] !== p.mode).map((p) => ({ de: MODES_PAIEMENT.find((m) => m.id === controleInitial.current[p.id])?.label || controleInitial.current[p.id], vers: MODES_PAIEMENT.find((m) => m.id === p.mode)?.label || p.mode, montant: Number(p.montant) || 0 }))
      : [];
    try {
      const vente = await api.ventes.create({
        boutique, vendeurId, modeVente, typeVente, clientId: clientId || null,
        nouvelleCliente: !clientId && nouvelleCliente ? { telephone: nouvelleCliente.telephone, nom: nouvelleCliente.nom.trim(), pointure: nouvelleCliente.pointure || undefined, civilite: nouvelleCliente.civilite, jourAnniv: nouvelleCliente.jourAnniv || undefined, moisAnniv: nouvelleCliente.moisAnniv || undefined, commune: nouvelleCliente.commune || undefined, quartier: (nouvelleCliente.quartier || "").trim() || undefined, whatsapp: (nouvelleCliente.whatsapp || "").trim() || undefined, adresse: (nouvelleCliente.adresse || "").trim() || undefined, carteFidelite: (nouvelleCliente.carteFidelite || "").trim() || undefined } : undefined,
        consentementWhatsapp: fonctions.recuWhatsapp && consentementWa ? true : undefined,
        consentementOffres: fonctions.campagnes && consentementOffres ? true : undefined,
        expeditionZone: modeVente === "Expédition" ? expeditionZone : undefined,
        ...(lot1 && modeVente === "Expédition" && fraisPris ? { fraisPrisEnCharge: true, fraisEstime: Number(fraisEstime) || 0, partCliente: Number(partCliente) || 0 } : {}),
        expeditionLieu: modeVente === "Expédition" ? expeditionLieu.trim() : undefined,
        livreurDepotId: fonctions.lot10 && modeVente === "Expédition" && livreurDepotId ? livreurDepotId : undefined,
        demandeRemiseId: demandeRemise && demandeRemise.statut !== "REFUSEE" ? demandeRemise.id : undefined,
        lignes: lignes.map(({ articleId, pointure, quantite }) => ({ articleId, pointure, quantite })),
        cartesCadeauxAEmettre: cartesCadeauxPanier.map(({ numero }) => ({ numero })),
        paiements: paiements.map((p) => ({ mode: p.mode, montant: Number(p.montant), banque: p.mode === "carte" ? p.banque : undefined, carteNumero: (p.mode === "bon_achat" || p.mode === "avoir") ? p.carteNumero : undefined })),
        controleModifs: controleModifs.length ? controleModifs : undefined,
      });
      setReceipt(vente);
      controleInitial.current = {};
      resetVente();
      setError(""); setCarteConflit(null);
      load();
    } catch (e) {
      setError(e.message);
      setCarteConflit(e.data?.carteProprietaire || null);
    }
  };

  const mettreEnAttente = async () => {
    if (lignes.length === 0) { setError("Le panier est vide."); return; }
    if (modeVente === "Boutique" && !vendeurId) { setError("Choisis le vendeur qui a realise cette vente."); return; }
    try {
      const clientSel = clients.find((c) => c.id === clientId);
      await api.ventesAttente.create({
        boutique, vendeurId, clientId: clientId || null, modeVente,
        label: clientSel ? clientSel.nomPrenoms : undefined,
        panier: lignes, paiements, cartesCadeaux: cartesCadeauxPanier,
      });
      resetVente();
      setSubTab("attente");
      load();
    } catch (e) { setError(e.message); }
  };

  const reprendreAttente = async (ticket) => {
    setLignes(ticket.panier || []);
    setPaiements(ticket.paiements || []);
    setCartesCadeauxPanier(ticket.cartesCadeaux || []);
    setClientId(ticket.clientId || "");
    setModeVente(ticket.modeVente || MODES_VENTE[0]);
    setVendeurId(ticket.vendeurId || "");
    try { await api.ventesAttente.remove(ticket.id); } catch { /* deja supprime, tant pis */ }
    setSubTab("nouvelle");
    load();
  };

  const annulerAttente = async (ticket) => {
    try { await api.ventesAttente.remove(ticket.id); load(); } catch (e) { setError(e.message); }
  };

  const annulerVente = async () => {
    if (!motifAnnulation.trim()) { setError("Le motif d'annulation est obligatoire."); return; }
    setAnnulationChargement(true);
    try {
      await api.ventes.annuler(venteAAnnuler.id, { motif: motifAnnulation.trim() });
      setVenteAAnnuler(null);
      setMotifAnnulation("");
      setError("");
      load();
    } catch (e) { setError(e.message); } finally { setAnnulationChargement(false); }
  };

  return (
    <div>
      <ErrorBanner error={error} onClose={() => setError("")} />

      {estAdmin && !boutique ? (
        <div className="rounded-xl p-6 text-center" style={{ background: "#F1E9DC", color: "#6B5D52" }}>
          <p className="font-display text-lg font-semibold mb-1">Choisis une boutique</p>
          <p className="text-sm mb-4">Angré ou Koumassi — pour commencer une vente ou consulter l'activité.</p>
          <div className="flex items-center justify-center gap-3">
            {BOUTIQUES.map((b) => (
              <button key={b} onClick={() => setBoutique(b)} className="px-5 py-2 rounded-lg text-sm font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC" }}>{b}</button>
            ))}
          </div>
        </div>
      ) : (
      <div className="flex flex-col md:flex-row gap-3 md:gap-6 items-stretch md:items-start">
        <div className="flex flex-row md:flex-col gap-2 no-print shrink-0 overflow-x-auto md:overflow-visible md:w-52 pb-1 md:pb-0">
          {[["nouvelle", "Nouvelle vente"], ["attente", `En attente (${attentes.length})`], ["credit", `Ventes a credit (${ventesCredit.length})`], ["creances", "Créances historiques"], ["historique", "Historique"], ["retours", "Retours / Echanges"], ["cartes", "Cartes cadeaux"], ["avoirs", "Avoirs"],
            ...(estAdmin ? [["remises-admin", `Demandes de remise${nbRemisesEnAttente > 0 ? ` (${nbRemisesEnAttente})` : ""}`]] : [])].map(([id, label]) => (
            <button key={id} onClick={() => setSubTab(id)} className="px-4 py-2 rounded-lg text-sm font-medium text-left whitespace-nowrap shrink-0" style={subTab === id ? { background: "#8C3B2E", color: "#FBF3EC" } : { background: "transparent", color: "#6B5D52", border: "1px solid #DDD3C4" }}>{label}</button>
          ))}
        </div>

        <div className="flex-1 min-w-0">
        {subTab === "nouvelle" && (        <div className="grid lg:grid-cols-5 gap-6">
          <div className="lg:col-span-3">
            <div className="rounded-xl p-5 mb-4" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
              <div className="grid sm:grid-cols-2 gap-3">
                <Field label="Boutique">
                  {user?.role?.systeme ? (
                    <select value={boutique} onChange={(e) => setBoutique(e.target.value)} style={inputStyle}>
                      <option value="">— Choisir une boutique —</option>
                      {BOUTIQUES.map((b) => <option key={b}>{b}</option>)}
                    </select>
                  ) : (
                    <div style={{ ...inputStyle, background: "#F1E9DC", color: "#6B5D52" }}>{boutique}</div>
                  )}
                </Field>
                {modeVente === "Boutique" ? (
                  <Field label="Vendeur">
                    <select value={vendeurId} onChange={(e) => setVendeurId(e.target.value)} style={inputStyle}>
                      <option value="">— Choisir —</option>
                      {vendeurs.filter((v) => v.actif !== false).map((v) => <option key={v.id} value={v.id}>{v.nom}</option>)}
                    </select>
                  </Field>
                ) : (
                  <Field label="Vendeur">
                    <div style={{ ...inputStyle, background: "#F1E9DC", color: "#6B5D52" }}>Non applicable ({libelleModeVente(modeVente, lot1)})</div>
                  </Field>
                )}
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <Field label="Mode de vente"><select value={modeVente} onChange={(e) => { setModeVente(e.target.value); setExpeditionZone(""); setExpeditionLieu(""); setLivreurDepotId(""); }} style={inputStyle}>{MODES_VENTE.map((m) => <option key={m} value={m}>{libelleModeVente(m, lot1)}</option>)}</select>
                </Field>
<Field label="Type de vente">
                  <div className="flex gap-2 mt-1">
                    <button type="button" onClick={() => setTypeVente("Comptant")} className="flex-1 px-3 py-2 rounded-lg text-sm font-medium" style={typeVente === "Comptant" ? { background: "#8C3B2E", color: "#FBF3EC" } : { border: "1px solid #DDD3C4", color: "#6B5D52" }}>Comptant</button>
                    <button type="button" onClick={() => setTypeVente("Credit")} className="flex-1 px-3 py-2 rounded-lg text-sm font-medium" style={typeVente === "Credit" ? { background: "#8C3B2E", color: "#FBF3EC" } : { border: "1px solid #DDD3C4", color: "#6B5D52" }}>Credit</button>
                  </div>
                </Field>
                <div className="sm:col-span-2">
                <Field label="Client (nom, n° carte ou téléphone)">
                  {clientId ? (
                    <div className="flex items-center justify-between mt-1 px-3 py-2 rounded-lg" style={{ background: "#F1E9DC" }}>
                      <span className="text-sm">{clients.find((c) => c.id === clientId)?.nomPrenoms}</span>
                      <button onClick={() => { setClientId(""); setClientSearch(""); }} style={{ color: "#B04A3B" }}><X size={14} /></button>
                    </div>
                  ) : nouvelleCliente ? (
                    <div className="mt-1 rounded-lg p-3" style={{ background: "#FBF3E3", border: "1px solid #EBD9A8" }}>
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium">Nouvelle cliente · {nouvelleCliente.telephone}</span>
                        <button onClick={() => setNouvelleCliente(null)} style={{ color: "#B04A3B" }} title="Ne pas créer de fiche"><X size={14} /></button>
                      </div>
                      {lot1 && <p className="text-xs mt-2" style={{ color: "#8A6A22" }}>Renseigne sa fiche dans le cadre ci-dessous.</p>}
                      {!lot1 && <div className="grid grid-cols-2 gap-2 mt-2">
                        <input value={nouvelleCliente.nom} onChange={(e) => setNouvelleCliente({ ...nouvelleCliente, nom: e.target.value })} placeholder="Nom et prénoms (vide si inconnu)" style={{ ...inputStyle, marginTop: 0 }} />
                        <select value={nouvelleCliente.civilite} onChange={(e) => setNouvelleCliente({ ...nouvelleCliente, civilite: e.target.value })} style={{ ...inputStyle, marginTop: 0 }}>
                          {CIVILITES.map((c) => <option key={c}>{c}</option>)}
                        </select>
                        <select value={nouvelleCliente.pointure} onChange={(e) => setNouvelleCliente({ ...nouvelleCliente, pointure: e.target.value })} style={{ ...inputStyle, marginTop: 0 }}>
                          <option value="">Pointure (facultative)</option>
                          {toutesPointures.map((p) => <option key={p} value={p}>T{p}</option>)}
                        </select>
                        <div className="grid grid-cols-2 gap-2">
                          <select value={nouvelleCliente.jourAnniv} onChange={(e) => setNouvelleCliente({ ...nouvelleCliente, jourAnniv: e.target.value })} style={{ ...inputStyle, marginTop: 0 }}>
                            <option value="">Jour anniv.</option>
                            {JOURS.map((j) => <option key={j}>{j}</option>)}
                          </select>
                          <select value={nouvelleCliente.moisAnniv} onChange={(e) => setNouvelleCliente({ ...nouvelleCliente, moisAnniv: e.target.value })} style={{ ...inputStyle, marginTop: 0 }}>
                            <option value="">Mois</option>
                            {MOIS.map((m) => <option key={m}>{m}</option>)}
                          </select>
                        </div>
                        <select value={nouvelleCliente.commune} onChange={(e) => setNouvelleCliente({ ...nouvelleCliente, commune: e.target.value })} style={{ ...inputStyle, marginTop: 0 }}>
                          <option value="">Commune (facultative)</option>
                          {COMMUNES.map((c) => <option key={c}>{c}</option>)}
                        </select>
                        <input value={nouvelleCliente.quartier} onChange={(e) => setNouvelleCliente({ ...nouvelleCliente, quartier: e.target.value })} placeholder="Quartier (facultatif)" style={{ ...inputStyle, marginTop: 0 }} />
                        <input value={nouvelleCliente.carteFidelite || ""} onChange={(e) => setNouvelleCliente({ ...nouvelleCliente, carteFidelite: e.target.value })} placeholder="N° carte de fidélité (facultatif)" style={{ ...inputStyle, marginTop: 0 }} className="col-span-2" />
                      </div>}
                      <p className="text-xs mt-2" style={{ color: "#8A6A22" }}>Sa fiche sera créée à la validation de la vente. Seul le téléphone est obligatoire : sans nom, la fiche s'appelle « CLIENTE 000N » et sera à corriger plus tard.</p>
                    </div>
                  ) : (
                    <div className="relative mt-1">
                      <input value={clientSearch} onChange={(e) => setClientSearch(e.target.value)} style={{ ...inputStyle, marginTop: 0, paddingLeft: "30px" }} placeholder="Rechercher…" />
                      <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2" color="#6B5D52" />
                      {clientSearch.trim() && (
                        <div className="absolute z-10 w-full mt-1 rounded-lg overflow-hidden max-h-40 overflow-y-auto" style={{ background: "#FFFFFF", border: "1px solid #DDD3C4" }}>
                          {resultatsClient.map((c) => (
                            <button key={c.id} onClick={() => { setClientId(c.id); setClientSearch(""); }} className="w-full text-left px-3 py-2 text-sm" style={{ background: "#FFFFFF" }}>
                              {c.nomPrenoms} {c.carteFidelite ? <span className="font-mono text-xs" style={{ color: "#6B5D52" }}>· {c.carteFidelite}</span> : null} {c.telephone ? <span className="font-mono text-xs" style={{ color: "#6B5D52" }}>· {c.telephone}</span> : null}
                            </button>
                          ))}
                          {numeroSaisiInconnu && (
                            <button onClick={() => { setNouvelleCliente({ telephone: clientSearch.trim(), nom: "", pointure: "", civilite: "Madame", jourAnniv: "", moisAnniv: "", commune: "", quartier: "", whatsapp: "", adresse: "" }); setClientSearch(""); }} className="w-full text-left px-3 py-2 text-sm font-medium" style={{ background: "#FBF3E3", color: "#8A6A22", borderTop: "1px solid #EFE7D9" }}>
                              + Numéro inconnu : créer la fiche de cette cliente ({clientSearch.trim()})
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </Field>
                </div>
              </div>
              {carteConflit && nouvelleCliente && (
                <div className="mt-2 p-3 rounded-lg text-sm" style={{ background: "#FFF4E5", border: "1px solid #F0D4A8", color: "#7A4A12" }}>
                  <p>Cette carte est déjà à <b>{carteConflit.nomPrenoms}</b>{carteConflit.telephone ? ` (${carteConflit.telephone})` : ""}.</p>
                  <div className="flex flex-wrap gap-2 mt-2">
                    <button type="button" onClick={() => { setClientId(carteConflit.id); setNouvelleCliente(null); setCarteConflit(null); setError(""); }} className="px-3 py-1.5 rounded-lg text-xs font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC" }}>C'est elle : utiliser sa fiche</button>
                    <button type="button" onClick={() => { setNouvelleCliente({ ...nouvelleCliente, carteFidelite: "" }); setCarteConflit(null); setError(""); }} className="px-3 py-1.5 rounded-lg text-xs" style={{ border: "1px solid #F0D4A8" }}>Ce n'est pas elle : continuer sans la carte</button>
                  </div>
                </div>
              )}
              {fonctions.recuWhatsapp && (nouvelleCliente || (clientId && !clients.find((c) => c.id === clientId)?.consentementWhatsapp)) && (
                <label className="flex items-start gap-2 text-xs mt-2 p-2 rounded-lg" style={{ background: "#F3F7F3", border: "1px solid #D6E4D6", color: "#2F5A3A" }}>
                  <input type="checkbox" checked={consentementWa} onChange={(e) => setConsentementWa(e.target.checked)} className="mt-0.5" />
                  <span>La cliente accepte de recevoir ses reçus sur WhatsApp (à demander une seule fois).</span>
                </label>
              )}
              {fonctions.campagnes && (nouvelleCliente || (clientId && !clients.find((c) => c.id === clientId)?.consentementOffres)) && (
                <label className="flex items-start gap-2 text-xs mt-2 p-2 rounded-lg" style={{ background: "#F3F7F3", border: "1px solid #D6E4D6", color: "#2F5A3A" }}>
                  <input type="checkbox" checked={consentementOffres} onChange={(e) => setConsentementOffres(e.target.checked)} className="mt-0.5" />
                  <span>La cliente accepte de recevoir le catalogue, les nouveautés et les offres sur WhatsApp (à demander une seule fois).</span>
                </label>
              )}
              {lot1 && !clientId && nouvelleCliente && <FicheNouvelleCliente nc={nouvelleCliente} onChange={setNouvelleCliente} modeVente={modeVente} />}
              {modeVente === "Expédition" && <DestinationExpedition zone={expeditionZone} onZone={setExpeditionZone} lieu={expeditionLieu} onLieu={setExpeditionLieu} />}
              {fonctions.lot10 && modeVente === "Expédition" && (
                <div className="mt-3">
                  <Field label="Livreur qui emmène le colis">
                    <select value={livreurDepotId} onChange={(e) => setLivreurDepotId(e.target.value)} style={inputStyle}>
                      <option value="">— Choisir le livreur —</option>
                      {livreursListe.map((l) => <option key={l.id} value={l.id}>{l.nom}</option>)}
                    </select>
                  </Field>
                  {!livreurDepotId && <p className="text-xs mt-1 px-3 py-2 rounded-lg" style={{ background: "#FBF3E3", color: "#8A6A22" }}>⚠ Le livreur n'est pas renseigné. Choisis-le : sans lui, son dépôt du colis ne sera pas compté dans sa paie.</p>}
                </div>
              )}
              {lot1 && modeVente === "Expédition" && (
                <div className="rounded-lg p-3 mt-3" style={{ background: "#FAF7F2", border: "1px solid #EFE7D9" }}>
                  <label className="flex items-center gap-2 text-sm cursor-pointer">
                    <input type="checkbox" checked={fraisPris} onChange={(e) => setFraisPris(e.target.checked)} /> Suivre les frais d'expédition de ce colis (la boutique en paie tout ou partie)
                  </label>
                  {fraisPris && (
                    <>
                      <div className="grid grid-cols-2 gap-3 mt-3">
                        <div><label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Coût estimé de l'expédition (F)</label><input type="number" min="0" inputMode="numeric" value={fraisEstime} onChange={(e) => { fraisEstimeSaisi.current = true; setFraisEstime(e.target.value); }} style={{ ...inputStyle, marginTop: 0 }} /></div>
                        <div><label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Part payée par la cliente (F, 0 si rien)</label><input type="number" min="0" inputMode="numeric" value={partCliente} onChange={(e) => setPartCliente(e.target.value)} style={{ ...inputStyle, marginTop: 0 }} /></div>
                      </div>
                      <p className="text-xs mt-2" style={{ color: "#6B5D52" }}>À la charge de la boutique (estimation) : <strong>{fmt(Math.max(0, (Number(fraisEstime) || 0) - (Number(partCliente) || 0)))} F</strong>. Le coût réel se saisit au retour du livreur (menu Livreurs).</p>
                    </>
                  )}
                </div>
              )}
              {lot2 && FIDELITE_ACTIF && fideliteClient?.viaExpedition && (
                <div className="mt-3 px-3 py-2 rounded-lg text-sm font-medium" style={{ background: "#E7EEF8", color: "#2F5A8A" }}>
                  📦 Cliente d'expédition{fideliteClient.bonusDisponible > 0 ? ` — elle a droit à son bonus de ${fmt(fideliteClient.bonusDisponible)} F, à lui remettre en boutique.` : " — son bonus se remet en boutique."}
                </div>
              )}
              {FIDELITE_ACTIF && fideliteClient && (fideliteClient.bonusDisponible > 0 || (fideliteClient.prochainPalierDistance != null && fideliteClient.prochainPalierDistance <= 50000)) && (
                <div className="mt-3 px-3 py-2 rounded-lg text-sm" style={bonusApplicable ? { background: "#E9F0EA", color: "#3F6B4A" } : { background: "#FBF3E3", color: "#A8823D" }}>
                  {bonusApplicable ? (
                    <>🎁 Bonus fidélité de <strong>{fmt(fideliteClient.bonusDisponible)} F</strong> — sera déduit automatiquement à la validation.</>
                  ) : fideliteClient.bonusDisponible > 0 ? (
                    <>🎁 Cette cliente a un bonus de {fmt(fideliteClient.bonusDisponible)} F, mais le panier actuel ({fmt(total)} F) n'atteint pas ce montant — il reste disponible pour un prochain achat.</>
                  ) : fideliteClient.prochainPalierDistance != null && fideliteClient.prochainPalierDistance <= 50000 ? (
                    <>👑 Cendrillon : il ne manque que {fmt(fideliteClient.prochainPalierDistance)} F à cette cliente pour débloquer son prochain bonus.</>
                  ) : null}
                </div>
              )}
            </div>

            <div className="rounded-xl p-5" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
              <p className="font-display font-semibold mb-3">Ajouter un article</p>
              <div className="grid sm:grid-cols-3 gap-3">
                <Field label="Article">
                  {selArticle ? (
                    <div className="flex items-center justify-between mt-1 px-3 py-2 rounded-lg" style={{ background: "#F1E9DC" }}>
                      <div className="flex items-center gap-2">
                        <span className="text-sm">{currentArticle?.designation} · {brandName(currentArticle?.marqueId)}</span>
                        <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded-full" style={{ background: "#E9F0EA", color: "#3F6B4A" }}>
                          {currentArticle?.famille === "Chaussure"
                            ? pointuresDe(currentArticle).reduce((s, p) => s + disponibilite(currentArticle, boutique, p), 0)
                            : disponibilite(currentArticle, boutique)} en stock
                        </span>
                      </div>
                      <button onClick={() => { setSelArticle(""); setArticleSearch(""); setSelPointure(""); }} style={{ color: "#B04A3B" }}><X size={14} /></button>
                    </div>
                  ) : (
                    <div className="relative mt-1">
                      <input value={articleSearch} onChange={(e) => setArticleSearch(e.target.value)} style={{ ...inputStyle, marginTop: 0, paddingLeft: "30px" }} placeholder="Rechercher un article…" />
                      <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2" color="#6B5D52" />
                      {articleSearch.trim() && (
                        <div className="absolute z-10 w-full bottom-full mb-1 rounded-lg overflow-hidden max-h-48 overflow-y-auto" style={{ background: "#FFFFFF", border: "1px solid #DDD3C4", boxShadow: "0 -4px 12px rgba(0,0,0,0.1)" }}>
                          {articles.filter((a) => a.actif !== false && articleADuStock(a, boutique) && (a.designation.toLowerCase().includes(articleSearch.toLowerCase()) || brandName(a.marqueId).toLowerCase().includes(articleSearch.toLowerCase()))).slice(0, 20).map((a) => (
                            <button key={a.id} onClick={() => { setSelArticle(a.id); setArticleSearch(""); setSelPointure(""); }} className="w-full text-left px-3 py-2 text-sm" style={{ background: "#FFFFFF" }}>
                              {a.designation} · {brandName(a.marqueId)}{a.collection ? ` · ${a.collection}` : ""}
                            </button>
                          ))}
                          {articles.filter((a) => a.actif !== false && articleADuStock(a, boutique) && (a.designation.toLowerCase().includes(articleSearch.toLowerCase()) || brandName(a.marqueId).toLowerCase().includes(articleSearch.toLowerCase()))).length === 0 && (
                            <div className="px-3 py-2 text-sm" style={{ color: "#6B5D52" }}>Aucun article trouvé.</div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </Field>
                {currentArticle?.famille === "Chaussure" ? (
                  <Field label="Pointure">
                    <select value={selPointure} onChange={(e) => setSelPointure(e.target.value)} style={inputStyle}>
                      <option value="">— Choisir —</option>
                      {pointuresDe(currentArticle).filter((p) => disponibilite(currentArticle, boutique, p) > 0).map((p) => { const dispo = disponibilite(currentArticle, boutique, p); return <option key={p} value={p}>T{p} ({dispo} dispo.)</option>; })}
                    </select>
                  </Field>
                 ) : (
                  <Field label="Disponible"><div style={{ ...inputStyle, background: "#F1E9DC", color: "#6B5D52" }}>{currentArticle ? `${disponibilite(currentArticle, boutique)} en stock` : "—"}</div></Field>
                )}
                <Field label="Quantite"><input type="number" min="1" value={selQty} onChange={(e) => setSelQty(e.target.value)} style={inputStyle} /></Field>
              </div>
              <button onClick={addLigne} className="mt-4 flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC" }}><Plus size={16} /> Ajouter au panier</button>
            </div>
          </div>

          <div className="lg:col-span-2">
            <div className="rounded-xl p-5" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
              <p className="font-display font-semibold mb-3 flex items-center gap-2"><ShoppingCart size={16} /> Panier</p>
              {lignes.length === 0 && <p className="text-sm" style={{ color: "#6B5D52" }}>Aucun article ajoute.</p>}
              <div className="space-y-2">
                {lignes.map((l) => (
                  <div key={l.id} className="flex items-center justify-between text-sm pb-2" style={{ borderBottom: "1px solid #EFE7D9" }}>
                    <div><p className="font-medium">{l.designation}{l.pointure ? ` · T${l.pointure}` : ""}</p><p className="text-xs font-mono" style={{ color: "#6B5D52" }}>{l.quantite} × {fmt(l.prixUnitaire)} F</p></div>
                    <div className="flex items-center gap-3"><p className="font-mono">{fmt(l.sousTotal)} F</p><button onClick={() => removeLigne(l.id)} style={{ color: "#B04A3B" }}><Trash2 size={14} /></button></div>
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between mt-4 pt-3" style={{ borderTop: "1px solid #EAE1D2" }}>
                <p className="font-display font-semibold">Total</p><p className="font-display text-xl font-semibold" style={{ color: "#8C3B2E" }}>{fmt(total)} F</p>
              </div>

              <div className="mt-3 pt-3" style={{ borderTop: "1px solid #EFE7D9" }}>
                {offreRelance && !demandeRemise && lignes.length > 0 && (
                  <div className="rounded-lg p-3 mb-3" style={{ background: "#E9F0EA", border: "1px solid #BFD3C3" }}>
                    <p className="text-xs font-medium" style={{ color: "#2F5A3A" }}>🎁 Offre relance : {offreRelance.pourcentage} % sur les articles non soldés, valable jusqu'au {new Date(offreRelance.valideJusqu).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", timeZone: "UTC" })} (une seule fois)</p>
                    <button onClick={appliquerOffreRelance} disabled={offreChargement} className="mt-2 px-3 py-1.5 rounded-lg text-xs font-medium" style={{ background: "#3F6B4A", color: "#F3F7F3" }}>{offreChargement ? "Calcul…" : "Appliquer l'offre"}</button>
                  </div>
                )}
                {!demandeRemise && !remiseFormOuvert && (
                  <button onClick={() => setRemiseFormOuvert(true)} className="flex items-center gap-1.5 text-xs font-medium" style={{ color: "#8C3B2E" }}>
                    <Percent size={13} /> Demander une remise
                  </button>
                )}
                {!demandeRemise && remiseFormOuvert && (
                  <div className="rounded-lg p-3" style={{ background: "#F1E9DC" }}>
                    <div className="flex gap-2 mb-2">
                      <button type="button" onClick={() => setRemiseType("MONTANT")} className="flex-1 px-2 py-1.5 rounded-lg text-xs font-medium" style={remiseType === "MONTANT" ? { background: "#8C3B2E", color: "#FBF3EC" } : { border: "1px solid #DDD3C4", color: "#6B5D52" }}>Montant (F)</button>
                      <button type="button" onClick={() => setRemiseType("POURCENTAGE")} className="flex-1 px-2 py-1.5 rounded-lg text-xs font-medium" style={remiseType === "POURCENTAGE" ? { background: "#8C3B2E", color: "#FBF3EC" } : { border: "1px solid #DDD3C4", color: "#6B5D52" }}>Pourcentage (%)</button>
                    </div>
                    <input type="number" min="0" value={remiseValeur} onChange={(e) => setRemiseValeur(e.target.value)} placeholder={remiseType === "MONTANT" ? "Ex : 5000" : "Ex : 10"} style={{ ...inputStyle, marginTop: 0 }} />
                    <div className="flex gap-2 mt-2">
                      <button onClick={() => { setRemiseFormOuvert(false); setRemiseValeur(""); }} className="flex-1 px-3 py-1.5 rounded-lg text-xs" style={{ color: "#6B5D52" }}>Annuler</button>
                      <button onClick={demanderRemise} disabled={remiseChargement} className="flex-1 px-3 py-1.5 rounded-lg text-xs font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC" }}>{remiseChargement ? "Envoi..." : "Envoyer à la direction"}</button>
                    </div>
                  </div>
                )}
                {demandeRemise?.statut === "EN_ATTENTE" && (
                  <div className="flex items-center gap-2 text-xs px-3 py-2 rounded-lg" style={{ background: "#F1E9DC", color: "#6B5D52" }}>
                    <Clock size={13} /> Remise en attente de validation par la direction ({demandeRemise.numero}) — tu peux deja encaisser au tarif reduit, elle validera apres coup
                  </div>
                )}
                {demandeRemise?.statut === "APPROUVEE" && (
                  <div className="flex items-center justify-between gap-2 text-xs px-3 py-2 rounded-lg" style={{ background: "#E9F0EA", color: "#3F6B4A" }}>
                    <span className="flex items-center gap-1.5"><CheckCircle2 size={13} /> Remise approuvee : - {fmt(demandeRemise.montantRemise)} F</span>
                    <button onClick={() => setDemandeRemise(null)} style={{ color: "#B04A3B" }}><X size={13} /></button>
                  </div>
                )}
                {demandeRemise?.statut === "REFUSEE" && (
                  <div className="flex items-center justify-between gap-2 text-xs px-3 py-2 rounded-lg" style={{ background: "#FBEAE7", color: "#8C3B2E" }}>
                    <span className="flex items-center gap-1.5"><XCircle size={13} /> Remise refusée par la direction</span>
                    <button onClick={() => setDemandeRemise(null)} style={{ color: "#8C3B2E" }}><X size={13} /></button>
                  </div>
                )}
                {montantBonusApplique > 0 && (
                  <div className="flex items-center justify-between mt-2 text-sm font-semibold" style={{ color: "#3F6B4A" }}>
                    <span>🎁 BONUS FIDÉLITÉ</span><span>- {fmt(montantBonusApplique)} F</span>
                  </div>
                )}
                {(montantRemiseApplique > 0 || montantBonusApplique > 0 || totalCartesCadeauxPanier > 0) && (
                  <div className="flex items-center justify-between mt-2 text-sm font-semibold">
                    <span style={{ color: "#6B5D52" }}>Net a payer</span><span style={{ color: "#3F6B4A" }}>{fmt(totalNet)} F</span>
                  </div>
                )}
              </div>

              <div className="mt-3 pt-3" style={{ borderTop: "1px solid #EFE7D9" }}>
                {cartesCadeauxPanier.length > 0 && (
                  <p className="text-xs mb-2 font-medium" style={{ color: "#8C3B2E" }}>Carte(s) cadeau vendue(s) dans cette vente :</p>
                )}
                {cartesCadeauxPanier.map((c) => (
                  <div key={c.id} className="flex items-center justify-between text-xs px-3 py-2 rounded-lg mb-2" style={{ background: "#F1E9DC", color: "#6B5D52" }}>
                    <span className="flex items-center gap-1.5"><Gift size={13} /> Carte cadeau {fmt(c.montant)} F — n° {c.numero}</span>
                    <button onClick={() => retirerCarteCadeauPanier(c.id)} style={{ color: "#B04A3B" }}><X size={13} /></button>
                  </div>
                ))}
                {!carteFormOuvert && (
                  <button onClick={() => setCarteFormOuvert(true)} className="flex items-center gap-1.5 text-xs font-medium" style={{ color: "#8C3B2E" }}>
                    <Gift size={13} /> Vendre une carte cadeau (nouvelle)
                  </button>
                )}
                {carteFormOuvert && (
                  <div className="rounded-lg p-3" style={{ background: "#F1E9DC" }}>
                    <input value={carteNumeroForm} onChange={(e) => setCarteNumeroForm(e.target.value)} onKeyDown={(e) => e.key === "Enter" && ajouterCarteCadeauPanier()} placeholder="Numéro imprimé sur la carte" style={{ ...inputStyle, marginTop: 0 }} autoFocus />
                    <p className="text-xs mt-1" style={{ color: "#6B5D52" }}>Le montant est retrouvé automatiquement selon le numéro — pas besoin de le choisir.</p>
                    <div className="flex gap-2 mt-2">
                      <button onClick={() => { setCarteFormOuvert(false); setCarteNumeroForm(""); }} className="flex-1 px-3 py-1.5 rounded-lg text-xs" style={{ color: "#6B5D52" }}>Annuler</button>
                      <button onClick={ajouterCarteCadeauPanier} disabled={verificationCarteEnCours} className="flex-1 px-3 py-1.5 rounded-lg text-xs font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC", opacity: verificationCarteEnCours ? 0.6 : 1 }}>{verificationCarteEnCours ? "Vérification..." : "Ajouter au panier"}</button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-xl p-5 mt-4" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
              <p className="font-display font-semibold mb-3 flex items-center gap-2"><Wallet size={16} /> Paiement (mixte possible)</p>
              <p className="text-xs mb-3" style={{ color: "#6B5D52" }}>
                Une cliente a plusieurs cartes cadeaux ? Clique sur "Carte cadeau" une fois par carte — chacune aura son propre numéro à renseigner.
              </p>
              <div className="flex gap-2 mb-3 flex-wrap">
                {MODES_PAIEMENT.map(({ id, label }) => (
                  <button key={id} onClick={() => addPaiement(id)} className="px-3 py-1.5 rounded-full text-xs font-medium" style={{ border: "1px solid #DDD3C4", color: "#6B5D52" }}>{label}</button>
                ))}
              </div>
              <div className="space-y-2">
                {paiements.map((p) => {
                  const mode = MODES_PAIEMENT.find((m) => m.id === p.mode);
                  return (
                    <div key={p.id}>
                      <div className="flex items-center gap-2">
                        <span className="text-xs w-28 shrink-0" style={{ color: "#6B5D52" }}>{mode?.label}</span>
                        <input type="number" min="0" value={p.montant} onChange={(e) => updatePaiement(p.id, { montant: e.target.value })} style={{ ...inputStyle, marginTop: 0 }} />
                        <button onClick={() => removePaiement(p.id)} style={{ color: "#B04A3B" }}><Minus size={14} /></button>
                      </div>
                      <ChoixBanque mode={p.mode} value={p.banque} onChange={(v) => updatePaiement(p.id, { banque: v })} className="mt-1" />
                      {(p.mode === "bon_achat" || p.mode === "avoir") && (
                        <input value={p.carteNumero} onChange={(e) => updatePaiement(p.id, { carteNumero: e.target.value })} onBlur={() => verifierEtRemplirCarte(p)} placeholder={p.mode === "avoir" ? "Numero de l'avoir" : "Numero de la carte cadeau"} style={{ ...inputStyle, marginTop: "6px" }} />
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="flex items-center justify-between mt-3 text-sm"><span style={{ color: "#6B5D52" }}>Paye</span><span className="font-mono">{fmt(totalPaye)} F</span></div>
              <div className="flex items-center justify-between text-sm"><span style={{ color: reste > 0 ? "#B04A3B" : "#3F6B4A" }}>{reste > 0 ? "Reste a payer" : "Monnaie a rendre"}</span><span className="font-mono" style={{ color: reste > 0 ? "#B04A3B" : "#3F6B4A" }}>{fmt(Math.abs(reste))} F</span></div>
              <div className="flex gap-2 mt-4">
                <button onClick={annulerVenteEnCours} disabled={lignes.length === 0} className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium" style={{ border: "1px solid #B04A3B", color: "#B04A3B" }}><XCircle size={16} /> Annuler</button>
                <button onClick={mettreEnAttente} className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium" style={{ border: "1px solid #DDD3C4", color: "#6B5D52" }}><PauseCircle size={16} /> Mettre en attente</button>
                <button onClick={() => validerVente(false)} className="flex-1 px-4 py-2.5 rounded-lg text-sm font-medium" style={{ background: "#3F6B4A", color: "#F3F7F3" }}>Valider la vente</button>
              </div>
              {controleOuvert && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(43,35,32,0.6)" }}>
                  <div className="rounded-2xl p-6 w-full max-w-2xl max-h-[92vh] overflow-y-auto" style={{ background: "#FFFDF9" }}>
                    <p className="font-display text-xl font-semibold mb-1">Contrôlez les paiements de la cliente</p>
                    <div className="rounded-lg px-3 py-2 mb-3 text-sm font-bold text-center" style={typeVente === "Credit" ? { background: "#FBEAE7", color: "#8C3B2E", border: "2px solid #8C3B2E" } : { background: "#E3F1E6", color: "#2F5A3A", border: "2px solid #2F5A3A" }}>{typeVente === "Credit" ? "VENTE À CRÉDIT — la cliente paiera le reste plus tard" : "VENTE AU COMPTANT — payée en totalité maintenant"}</div>
                    <p className="text-sm mb-4" style={{ color: "#6B5D52" }}>Vérifiez que chaque montant est bien arrivé par le bon moyen de paiement. Si ce n'est pas le cas, changez-le ici avant de valider.</p>
                    <div className="space-y-3">
                      {paiements.length === 0 && <p className="text-sm p-3 rounded-lg" style={{ background: "#F3F0EA" }}>Vente à crédit : aucun paiement encaissé maintenant.</p>}
                      {paiements.map((p) => {
                        const [fond, texte] = couleurMode(p.mode);
                        const libre = p.mode === "bon_achat" || p.mode === "avoir";
                        return (
                          <div key={p.id} className="rounded-xl p-4" style={{ background: fond, border: `2px solid ${texte}` }}>
                            <div className="flex items-center justify-between gap-3 flex-wrap">
                              <span className="font-display font-bold" style={{ color: texte, fontSize: "22px" }}>{MODES_PAIEMENT.find((m) => m.id === p.mode)?.label}</span>
                              <span className="font-display font-bold" style={{ color: texte, fontSize: "22px" }}>{fmt(Number(p.montant) || 0)} F</span>
                            </div>
                            {!libre && (
                              <div className="mt-3 flex items-center gap-2">
                                <span className="text-xs" style={{ color: texte }}>Ce n'est pas le bon moyen ? Changer pour :</span>
                                <select value={p.mode} onChange={(e) => updatePaiement(p.id, { mode: e.target.value })} style={{ ...inputStyle, marginTop: 0, width: "auto" }}>
                                  {MODES_PAIEMENT.filter((m) => m.id !== "bon_achat" && m.id !== "avoir").map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                                </select>
                              </div>
                            )}
                            <ChoixBanque mode={p.mode} value={p.banque} onChange={(v) => updatePaiement(p.id, { banque: v })} />
                          </div>
                        );
                      })}
                    </div>
                    <div className="mt-4 text-sm space-y-1">
                      <div className="flex justify-between"><span style={{ color: "#6B5D52" }}>Total de la vente</span><span className="font-mono font-semibold">{fmt(totalNet)} F</span></div>
                      <div className="flex justify-between"><span style={{ color: "#6B5D52" }}>Total encaissé</span><span className="font-mono font-semibold">{fmt(totalPaye)} F</span></div>
                      {reste < 0 && <div className="flex justify-between"><span style={{ color: "#3F6B4A" }}>Monnaie à rendre</span><span className="font-mono font-semibold" style={{ color: "#3F6B4A" }}>{fmt(-reste)} F</span></div>}
                    </div>
                    <p className="text-sm font-medium mt-4">Le paiement de la cliente est-il bien celui indiqué ci-dessus ?</p>
                    <div className="flex gap-2 mt-3 flex-wrap">
                      <button onClick={() => { setControleOuvert(false); validerVente(true); }} className="flex-1 px-4 py-3 rounded-lg text-sm font-semibold" style={{ background: "#3F6B4A", color: "#F3F7F3", minWidth: "200px" }}>Oui, tout est correct — valider la vente</button>
                      <button onClick={() => setControleOuvert(false)} className="px-4 py-3 rounded-lg text-sm" style={{ border: "1px solid #DDD3C4" }}>Retour à la caisse</button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {subTab === "attente" && (
        <div className="space-y-3">
          {attentes.length === 0 && <p className="text-sm" style={{ color: "#6B5D52" }}>Aucune vente en attente pour {boutique}.</p>}
          {attentes.map((t) => (
            <div key={t.id} className="flex items-center justify-between rounded-xl p-4 flex-wrap gap-2" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
              <div>
                <p className="font-medium text-sm">{t.label}</p>
                <p className="text-xs" style={{ color: "#6B5D52" }}>{new Date(t.createdAt).toLocaleTimeString("fr-FR")} · {(t.panier || []).length} article(s)</p>
              </div>
              <div className="flex gap-2">
                <button onClick={() => reprendreAttente(t)} className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC" }}><PlayCircle size={14} /> Reprendre</button>
                <button onClick={() => annulerAttente(t)} className="px-3 py-1.5 rounded-lg text-xs" style={{ color: "#B04A3B" }}>Annuler</button>
              </div>
            </div>
          ))}
        </div>
      )}

     {subTab === "historique" && (
        <div>
          {!estAdmin && (
            <p className="text-xs mb-4 px-3 py-2 rounded-lg" style={{ background: "#F1E9DC", color: "#6B5D52" }}>
              Tu consultes les ventes d'aujourd'hui ({new Date().toLocaleDateString("fr-FR")}). Seule Djenie peut consulter et annuler les jours précédents.
            </p>
          )}
          <div className="relative mb-4 max-w-md">
            <input value={historiqueSearch} onChange={(e) => setHistoriqueSearch(e.target.value)} placeholder="Rechercher par n° de reçu ou nom du client…" style={{ ...inputStyle, marginTop: 0, paddingLeft: "32px" }} />
            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2" color="#6B5D52" />
          </div>
          <div className="space-y-3">
            {ventes.filter((v) => {
              if (!historiqueSearch.trim()) return true;
              const q = historiqueSearch.trim().toLowerCase();
              return v.numero.toLowerCase().includes(q) || (v.client?.nomPrenoms || "").toLowerCase().includes(q);
            }).map((v) => (
              <div key={v.id} className="rounded-xl p-4 flex items-center justify-between flex-wrap gap-2 cursor-pointer card-hover" style={{ background: v.statut === "Annulee" ? "#FBEAE7" : "#FFFFFF", border: "1px solid #EAE1D2", opacity: v.statut === "Annulee" ? 0.7 : 1 }} onClick={() => setReceipt(v)}>
                <div>
                  <p className="font-mono text-sm font-medium">
                    {v.numero}{v.client ? ` · ${v.client.nomPrenoms}` : ""}
                    {v.statut === "Annulee" && <span className="ml-2 text-xs px-2 py-0.5 rounded-full" style={{ background: "#8C3B2E", color: "#FBF3EC" }}>ANNULÉE</span>}
                  </p>
                  <p className="text-xs" style={{ color: "#6B5D52" }}>{new Date(v.date).toLocaleString("fr-FR")} · {v.boutique} · Vendeur : {v.vendeur?.nom} · {libelleModeVente(v.modeVente, lot1)}{v.montantRemise > 0 ? " · Remise appliquée" : ""}</p>
                  {v.statut === "Annulee" && <p className="text-xs mt-1" style={{ color: "#8C3B2E" }}>Motif : {v.motifAnnulation} · par {v.annuleePar?.prenom} {v.annuleePar?.nom}</p>}
                </div>
                <div className="flex items-center gap-3">
                  <p className="font-display font-semibold" style={{ color: "#8C3B2E", textDecoration: v.statut === "Annulee" ? "line-through" : "none" }}>{fmt(v.total)} F</p>
                  {v.statut !== "Annulee" && (
                    <button onClick={(e) => { e.stopPropagation(); setVenteAAnnuler(v); setMotifAnnulation(""); setError(""); }} className="px-3 py-1.5 rounded-lg text-xs font-medium" style={{ border: "1px solid #DDD3C4", color: "#B04A3B" }}>Annuler</button>
                  )}
                  <span className="text-xs hidden sm:inline" style={{ color: "#A89A87" }}>Voir le détail →</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === "retours" && <RetoursSection ventes={ventes} articles={articles} boutique={boutique} onDone={load} />}
      {subTab === "cartes" && <CartesCadeauxSection boutique={boutique} estAdmin={estAdmin} />}
      {subTab === "avoirs" && <AvoirsSection />}
      {subTab === "credit" && <CreditSection estAdmin={estAdmin} onDone={load} />}
      {subTab === "creances" && <CreancesHistoriquesSection boutique={boutique} clients={clients} estAdmin={estAdmin} onDone={load} />}
      {subTab === "remises-admin" && estAdmin && <RemisesAdminSection onTraite={() => setNbRemisesEnAttente((n) => Math.max(0, n - 1))} />}
        </div>
      </div>
      )}

      {receipt && <ReceiptModal vente={receipt} onClose={() => setReceipt(null)} onCorrige={load} />}

      {venteAAnnuler && (
        <div className="fixed inset-0 flex items-center justify-center p-4 z-10" style={{ background: "rgba(43,35,32,0.45)" }}>
          <div className="rounded-xl p-6 max-w-sm w-full" style={{ background: "#FFFDF9" }}>
            <div className="flex items-center justify-between mb-4">
              <p className="font-display font-semibold">Annuler {venteAAnnuler.numero}</p>
              <button onClick={() => setVenteAAnnuler(null)}><X size={18} color="#6B5D52" /></button>
            </div>
            <p className="text-sm mb-3" style={{ color: "#6B5D52" }}>
              Cette vente sera marquée annulée, le stock sera remis, et le total sera exclu du chiffre d'affaires du jour. Cette action est tracée avec ton nom.
            </p>
            <Field label="Motif de l'annulation">
              <textarea value={motifAnnulation} onChange={(e) => setMotifAnnulation(e.target.value)} style={{ ...inputStyle, minHeight: "70px" }} placeholder="Ex : erreur de saisie, client absent, mauvais article…" />
            </Field>
            <div className="flex gap-2 mt-4">
              <button onClick={() => setVenteAAnnuler(null)} className="flex-1 px-4 py-2.5 rounded-lg text-sm font-medium" style={{ border: "1px solid #DDD3C4", color: "#6B5D52" }}>Retour</button>
              <button onClick={annulerVente} disabled={annulationChargement} className="flex-1 px-4 py-2.5 rounded-lg text-sm font-medium" style={{ background: "#B04A3B", color: "#FBF3EC" }}>{annulationChargement ? "Annulation..." : "Confirmer l'annulation"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Lot 1 (A1, A3) : fiche de la nouvelle cliente, pleine largeur (plus de fenêtre tronquée), tous les champs de la
// fiche, sans jamais bloquer la vente. Les champs s'adaptent au mode : une expédition n'a ni commune ni quartier.
function FicheNouvelleCliente({ nc, onChange, modeVente }) {
  const { toutes: toutesPointures } = usePointures();
  const { fonctions } = useAuth();
  const [canaux, setCanaux] = useState([]);
  useEffect(() => { if (fonctions.lot2) api.referentiels.lieux().then((l) => setCanaux((l.canaux || []).filter((c) => c.actif))).catch(() => {}); }, [fonctions.lot2]);
  const maj = (champ) => (e) => onChange({ ...nc, [champ]: e.target.value });
  const st = { ...inputStyle, marginTop: 0 };
  const expedition = modeVente === "Expédition";
  return (
    <div className="mt-3 rounded-lg p-4" style={{ background: "#FBF3E3", border: "1px solid #EBD9A8" }}>
      <p className="text-sm font-medium mb-3">Fiche de la nouvelle cliente · {nc.telephone}</p>
      <div className="grid sm:grid-cols-3 gap-3">
        <div className="sm:col-span-2"><label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Nom et prénoms (laisser vide si inconnu : « CLIENTE 000N »)</label><input value={nc.nom} onChange={maj("nom")} style={st} /></div>
        <div><label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Civilité</label>
          <select value={nc.civilite} onChange={maj("civilite")} style={st}>{CIVILITES.map((c) => <option key={c}>{c}</option>)}</select></div>
        <div><label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Pointure</label>
          <select value={nc.pointure} onChange={maj("pointure")} style={st}><option value="">—</option>{toutesPointures.map((p) => <option key={p} value={p}>T{p}</option>)}</select></div>
        <div><label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Anniversaire (jour)</label>
          <select value={nc.jourAnniv} onChange={maj("jourAnniv")} style={st}><option value="">—</option>{JOURS.map((j) => <option key={j}>{j}</option>)}</select></div>
        <div><label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Anniversaire (mois)</label>
          <select value={nc.moisAnniv} onChange={maj("moisAnniv")} style={st}><option value="">—</option>{MOIS.map((m) => <option key={m}>{m}</option>)}</select></div>
        <div className="sm:col-span-3"><label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>N° de carte de fidélité (facultatif)</label><input value={nc.carteFidelite || ""} onChange={maj("carteFidelite")} style={st} /></div>
        {fonctions.lot2 && <div className="sm:col-span-3"><label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Comment nous a-t-elle connus ? (facultatif)</label><select value={nc.canal || ""} onChange={maj("canal")} style={st}><option value="">—</option>{canaux.map((c) => <option key={c.id} value={c.nom}>{c.nom}</option>)}</select></div>}
        <div className="sm:col-span-3"><label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>WhatsApp (si différent du téléphone)</label><input value={nc.whatsapp || ""} onChange={maj("whatsapp")} style={st} inputMode="tel" /></div>
        {!expedition && (
          <>
            <div><label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Commune</label>
              <select value={nc.commune} onChange={maj("commune")} style={st}><option value="">—</option>{COMMUNES.map((c) => <option key={c}>{c}</option>)}</select></div>
            <div><label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Quartier</label><input value={nc.quartier} onChange={maj("quartier")} style={st} /></div>
            <div><label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Adresse</label><input value={nc.adresse || ""} onChange={maj("adresse")} style={st} /></div>
          </>
        )}
      </div>
      <p className="text-xs mt-3" style={{ color: "#8A6A22" }}>Sa fiche sera créée à la validation de la vente. Seul le téléphone est obligatoire : sans nom, la fiche s'appelle « CLIENTE 000N » et sera à corriger plus tard.</p>
    </div>
  );
}

export function ReceiptModal({ vente, onClose, onCorrige }) {
  const { fonctions, user } = useAuth();
  const adminRecu = !!user?.role?.systeme;
  // Correction d'un moyen de paiement saisi par erreur (administratrice seulement) : seul le moyen change, jamais le montant.
  const [paiementsRecu, setPaiementsRecu] = useState(vente.paiements);
  const [correction, setCorrection] = useState({ id: null, mode: "", banque: "", motif: "", enCours: false, message: null });
  const MODES_CORRIGEABLES = MODES_PAIEMENT.filter((m) => m.id !== "bon_achat" && m.id !== "avoir");
  const libelleMode = (id) => MODES_PAIEMENT.find((m) => m.id === id)?.label || id;
  const enregistrerCorrection = async () => {
    setCorrection((c) => ({ ...c, enCours: true, message: null }));
    try {
      await api.ventes.corrigerModePaiement(correction.id, { mode: correction.mode, motif: correction.motif, banque: correction.mode === "carte" ? correction.banque : undefined });
      setPaiementsRecu((liste) => liste.map((p) => (p.id === correction.id ? { ...p, mode: correction.mode, banque: correction.mode === "carte" ? correction.banque : null } : p)));
      setCorrection({ id: null, mode: "", motif: "", enCours: false, message: { ok: true, texte: "Moyen de paiement corrigé. La fermeture de caisse est à jour." } });
      if (onCorrige) onCorrige();
    } catch (e) { setCorrection((c) => ({ ...c, enCours: false, message: { ok: false, texte: e.message } })); }
  };
  // Vente à crédit : retrait d'un paiement saisi à tort (administratrice) — la vente redevient due pour ce montant.
  const [retrait, setRetrait] = useState({ id: null, motif: "", enCours: false });
  const retirerPaiement = async () => {
    setRetrait((r) => ({ ...r, enCours: true }));
    try {
      await api.ventes.retirerPaiement(retrait.id, { motif: retrait.motif });
      setPaiementsRecu((liste) => liste.filter((p) => p.id !== retrait.id));
      setRetrait({ id: null, motif: "", enCours: false });
      setCorrection({ id: null, mode: "", motif: "", enCours: false, message: { ok: true, texte: "Paiement retiré : la vente est de nouveau à crédit pour ce montant." } });
      if (onCorrige) onCorrige();
    } catch (e) { setRetrait((r) => ({ ...r, enCours: false })); setCorrection((c) => ({ ...c, message: { ok: false, texte: e.message } })); }
  };
  const lot1 = !!fonctions.lot1;
  const infos = INFOS_BOUTIQUE[vente.boutique] || {};
const totalPayeRecu = paiementsRecu.reduce((s, p) => s + p.montant, 0);
  const [fideliteRecu, setFideliteRecu] = useState(null);
  useEffect(() => {
    if (!FIDELITE_ACTIF || !vente.client?.id) return;
    api.fidelite.client(vente.client.id).then(setFideliteRecu).catch(() => {});
  }, [vente.client?.id]);

  const numeroWhatsApp = (numero, pays) => {
    if (!numero) return null;
    const chiffres = String(numero).replace(/\D/g, "");
    if (!chiffres) return null;
    const conf = PAYS_INDICATIF[pays];
    if (!conf) return null; // pays inconnu/non renseigné ("Autre") — indicatif inconnu, on ne devine pas
    if (chiffres.startsWith(conf.code)) return chiffres; // déjà au format international
    // Zéro de tête : conservé uniquement pour la Côte d'Ivoire (confirmé) — retiré pour les
    // autres pays par défaut (convention la plus courante, à vérifier au cas par cas si besoin).
    const local = chiffres.startsWith("0") && !conf.garderZero ? chiffres.slice(1) : chiffres;
    return conf.code + local;
  };
  const numeroClient = vente.client && (vente.client.whatsapp || vente.client.telephone);
  const numeroWA = numeroWhatsApp(numeroClient, vente.client?.pays || "Côte d'Ivoire");

  // Reçu en PDF envoyé automatiquement par WhatsApp (interrupteur « recuWhatsapp ») : consentement de la cliente d'abord.
  const recuWaActif = !!fonctions.recuWhatsapp && !!vente.client && vente.statut !== "Annulee";
  const [waEtat, setWaEtat] = useState(null);
  const [waAccord, setWaAccord] = useState(false);
  const [waMessage, setWaMessage] = useState(null); // { ok, texte }
  const [waEnCours, setWaEnCours] = useState(false);
  useEffect(() => {
    if (!recuWaActif) return;
    api.recuWhatsapp.etat(vente.id).then(setWaEtat).catch(() => setWaEtat(null));
  }, [recuWaActif, vente.id]);
  // Envoi automatique en cours (cliente consentante) : on attend le résultat au lieu de laisser cliquer sur « Envoyer ».
  useEffect(() => {
    if (!recuWaActif || !waEtat?.autoEnCours) return undefined;
    const t = setInterval(() => { api.recuWhatsapp.etat(vente.id).then(setWaEtat).catch(() => {}); }, 2000);
    const stop = setTimeout(() => clearInterval(t), 60000);
    return () => { clearInterval(t); clearTimeout(stop); };
  }, [recuWaActif, waEtat?.autoEnCours, vente.id]);
  const envoyerRecuPdf = async (renvoyer = false) => {
    setWaEnCours(true); setWaMessage(null);
    try {
      await api.recuWhatsapp.envoyer(vente.id, { consentement: waAccord || undefined, renvoyer: renvoyer || undefined });
      setWaMessage({ ok: true, texte: "Reçu envoyé sur WhatsApp." });
      setWaEtat(await api.recuWhatsapp.etat(vente.id));
    } catch (e) { setWaMessage({ ok: false, texte: e.message }); } finally { setWaEnCours(false); }
  };
  const voirApercu = async () => {
    try { window.open(await api.recuWhatsapp.apercu(vente.id), "_blank"); } catch (e) { setWaMessage({ ok: false, texte: e.message }); }
  };

  const envoyerSurWhatsApp = () => {
    const message = [
      "Merci pour votre achat de ce jour chez La Pointure Españole !",
      "Nous espérons que votre nouvelle paire vous plaît. Au plaisir de vous revoir très bientôt, belle Cendrillon !",
    ].join("\n");
    window.open(`https://wa.me/${numeroWA}?text=${encodeURIComponent(message)}`, "_blank");
  };

  return (
    <div className="fixed inset-0 flex items-center justify-center p-4 z-10" style={{ background: "rgba(43,35,32,0.45)" }}>
      <div className="print-area rounded-xl p-6 max-w-sm w-full max-h-[90vh] overflow-y-auto" style={{ background: "#FFFDF9", fontFamily: "'IBM Plex Mono', monospace" }}>
        <div className="flex items-center justify-between mb-4 no-print"><p className="font-display font-semibold">Recu de vente</p><button onClick={onClose}><X size={18} color="#6B5D52" /></button></div>

        <div className="text-center mb-3">
          <p className="font-display font-bold text-sm leading-tight">{infos.nom}</p>
          <p className="font-display font-bold text-sm leading-tight">{infos.ligne2}</p>
          <p className="text-xs mt-1" style={{ color: "#6B5D52" }}>{infos.adresse}</p>
          <p className="text-xs" style={{ color: "#6B5D52" }}>{infos.telephone}</p>
        </div>
        <div style={{ borderTop: "1px dashed #DDD3C4" }} className="my-2" />

        <p className="text-center font-display text-lg font-semibold">{vente.numero}</p>
        <p className="text-center text-xs mb-4" style={{ color: "#6B5D52" }}>{new Date(vente.date).toLocaleString("fr-FR")} · {vente.boutique}</p>
        <div className="text-xs mb-2" style={{ color: "#6B5D52" }}>Vendeur : {vente.vendeur?.nom}</div>
        <div className="text-xs mb-2" style={{ color: "#6B5D52" }}>Caissier : {vente.caissier?.prenom} {vente.caissier?.nom}</div>
        <div className="text-xs mb-2" style={{ color: "#6B5D52" }}>Mode : {libelleModeVente(vente.modeVente, lot1)}</div>
        {vente.client && <div className="text-xs mb-3" style={{ color: "#6B5D52" }}>Client : {vente.client.nomPrenoms}</div>}
        <div style={{ borderTop: "1px dashed #DDD3C4", borderBottom: "1px dashed #DDD3C4" }} className="py-3 space-y-1.5">
          {vente.lignes.map((l) => <div key={l.id} className="flex justify-between gap-2 text-xs"><span>{l.designation}{lot1 && l.marque ? ` (${l.marque})` : ""}{l.pointure ? ` T${l.pointure}` : ""} ×{l.quantite}</span><span className="whitespace-nowrap">{fmt(l.sousTotal)} F</span></div>)}
          {vente.cartesCadeauxEmises?.map((c) => <div key={c.id} className="flex justify-between gap-2 text-xs"><span>Carte cadeau n° {c.numero}</span><span className="whitespace-nowrap">{fmt(c.montant)} F</span></div>)}
        </div>
        {(vente.montantRemise > 0 || vente.montantBonusFidelite > 0) ? (
          <div className="mt-3 space-y-1">
            <div className="flex justify-between gap-2 text-xs" style={{ color: "#6B5D52" }}><span>Sous-total</span><span className="whitespace-nowrap">{fmt(vente.total + vente.montantRemise + (vente.montantBonusFidelite || 0))} F</span></div>
            {vente.montantRemise > 0 && (
              <div className="flex justify-between gap-2 text-xs font-medium" style={{ color: "#3F6B4A" }}><span>Remise accordee</span><span className="whitespace-nowrap">- {fmt(vente.montantRemise)} F</span></div>
            )}
            {vente.montantBonusFidelite > 0 && (
              <div className="flex justify-between gap-2 text-xs font-medium" style={{ color: "#3F6B4A" }}><span>BONUS FIDÉLITÉ</span><span className="whitespace-nowrap">- {fmt(vente.montantBonusFidelite)} F</span></div>
            )}
            <div className="flex justify-between gap-2 font-semibold text-sm"><span>NET A PAYER</span><span className="whitespace-nowrap">{fmt(vente.total)} F</span></div>
          </div>
        ) : (
          <div className="flex justify-between gap-2 font-semibold mt-3 text-sm"><span>TOTAL</span><span className="whitespace-nowrap">{fmt(vente.total)} F</span></div>
        )}
        {FIDELITE_ACTIF && fideliteRecu && (
          <div className="mt-3 pt-2 text-xs" style={{ borderTop: "1px dashed #DDD3C4", color: "#A8823D" }}>
            {fideliteRecu.statut && <div className="font-semibold">👑 STATUT : {fideliteRecu.statut.toUpperCase()}</div>}
            <div>Cumul fidélité en cours : {fmt(fideliteRecu.cumulFideliteCourant)} F</div>
            {fideliteRecu.bonusDisponible > 0 ? (
              <div>Bonus disponible : {fmt(fideliteRecu.bonusDisponible)} F dès ton prochain achat</div>
            ) : fideliteRecu.prochainPalierDistance != null ? (
              <div>Plus que {fmt(fideliteRecu.prochainPalierDistance)} F avant ton prochain bonus</div>
            ) : null}
          </div>
        )}
{vente.typeVente === "Credit" && (
          <div className="mt-1 space-y-1">
            <div className="flex justify-between gap-2 text-xs" style={{ color: "#6B5D52" }}><span>Paye</span><span className="whitespace-nowrap">{fmt(totalPayeRecu)} F</span></div>
            <div className="flex justify-between gap-2 text-xs font-semibold" style={{ color: "#B04A3B" }}><span>Reste a payer</span><span className="whitespace-nowrap">{fmt(vente.total - totalPayeRecu)} F</span></div>
          </div>
        )}
        <div className="mt-2 space-y-1">
          {paiementsRecu.map((p) => <div key={p.id} className="flex justify-between gap-2 text-xs" style={{ color: "#6B5D52" }}><span>{MODES_PAIEMENT.find((m) => m.id === p.mode)?.label}{p.banque ? ` · ${p.banque}` : ""}</span><span className="whitespace-nowrap">{fmt(p.montant)} F</span></div>)}
          {vente.monnaieRendue > 0 && <div className="flex justify-between gap-2 text-xs font-medium" style={{ color: "#3F6B4A" }}><span>Monnaie rendue</span><span className="whitespace-nowrap">{fmt(vente.monnaieRendue)} F</span></div>}
        </div>

        <div style={{ borderTop: "1px dashed #DDD3C4" }} className="mt-3 pt-3">
          <p className="text-xs text-center whitespace-pre-line leading-relaxed" style={{ color: "#6B5D52" }}>{MESSAGE_FIN_TICKET}</p>
        </div>

        {adminRecu && vente.statut !== "Annulee" && (paiementsRecu.some((p) => p.mode !== "bon_achat" && p.mode !== "avoir") || correction.message) && (
          <div className="no-print mt-4 p-3 rounded-lg text-sm" style={{ background: "#FBF6EC", border: "1px solid #EAD9B8", fontFamily: "'Inter', sans-serif" }}>
            <p className="font-medium mb-2" style={{ color: "#7A5A12" }}>Corriger un moyen de paiement</p>
            <p className="text-xs mb-2" style={{ color: "#6B5D52" }}>Si la caissière s'est trompée (par exemple Wave au lieu de MTN Money), choisissez le bon moyen. Le montant ne change pas ; la fermeture de caisse se met à jour et la correction est notée dans le journal d'audit.</p>
            {paiementsRecu.filter((p) => p.mode !== "bon_achat" && p.mode !== "avoir").map((p) => (
              <div key={p.id} className="mb-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span>Moyen de paiement actuel : <b>{libelleMode(p.mode)}</b> · <b>{fmt(p.montant)} F</b></span>
                  {correction.id !== p.id && <button onClick={() => setCorrection({ id: p.id, mode: "", motif: "", enCours: false, message: null })} className="px-2 py-1 rounded-lg" style={{ border: "1px solid #DDD3C4", background: "#fff" }}>Corriger</button>}
                </div>
                {vente.typeVente === "Credit" && retrait.id !== p.id && (
                  <button onClick={() => setRetrait({ id: p.id, motif: "", enCours: false })} className="mt-1 text-xs underline" style={{ color: "#B04A3B" }}>La cliente n'a rien versé : retirer ce paiement</button>
                )}
                {retrait.id === p.id && (
                  <div className="mt-2 p-2 rounded-lg space-y-2" style={{ background: "#FBEDEA", border: "1px solid #E8C4BC" }}>
                    <p className="text-xs" style={{ color: "#8C3B2E" }}>Ce paiement de <b>{fmt(p.montant)} F</b> sera retiré : la vente redevient due pour ce montant et la caisse du jour diminue d'autant. Opération notée dans le journal d'audit.</p>
                    <input value={retrait.motif} onChange={(e) => setRetrait({ ...retrait, motif: e.target.value })} placeholder="Motif (obligatoire)" style={{ ...inputStyle, marginTop: 0 }} />
                    <div className="flex gap-2">
                      <button onClick={retirerPaiement} disabled={retrait.motif.trim().length < 3 || retrait.enCours} className="px-3 py-1.5 rounded-lg text-xs font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC", opacity: retrait.motif.trim().length < 3 || retrait.enCours ? 0.5 : 1 }}>{retrait.enCours ? "Retrait…" : "Oui, retirer ce paiement"}</button>
                      <button onClick={() => setRetrait({ id: null, motif: "", enCours: false })} className="px-3 py-1.5 rounded-lg text-xs" style={{ border: "1px solid #DDD3C4" }}>Annuler</button>
                    </div>
                  </div>
                )}
                {correction.id === p.id && (
                  <div className="mt-2 space-y-2">
                    <select value={correction.mode} onChange={(e) => setCorrection({ ...correction, mode: e.target.value, confirmer: false })} style={{ ...inputStyle, marginTop: 0 }}>
                      <option value="">Bon moyen de paiement…</option>
                      {MODES_CORRIGEABLES.filter((m) => m.id !== p.mode || (m.id === "carte" && fonctions.banquesCarte)).map((m) => <option key={m.id} value={m.id}>{m.id === p.mode ? `${m.label} — changer la banque` : m.label}</option>)}
                    </select>
                    <ChoixBanque mode={correction.mode} value={correction.banque} onChange={(v) => setCorrection({ ...correction, banque: v, confirmer: false })} className="" />
                    <input value={correction.motif} onChange={(e) => setCorrection({ ...correction, motif: e.target.value })} placeholder="Motif (facultatif)" style={{ ...inputStyle, marginTop: 0 }} />
                    {correction.confirmer && correction.mode && (
                      <div className="p-2 rounded-lg text-xs" style={{ background: "#FFF4E5", border: "1px solid #F0D4A8", color: "#7A4A12" }}>
                        Confirmez-vous le changement de <b>{libelleMode(p.mode)}</b> vers <b>{libelleMode(correction.mode)}</b> pour <b>{fmt(p.montant)} F</b> ? La fermeture de caisse sera recalculée.
                      </div>
                    )}
                    <div className="flex gap-2">
                      {!correction.confirmer ? (
                        <button onClick={() => setCorrection((c) => ({ ...c, confirmer: true }))} disabled={!correction.mode || (correction.mode === "carte" && fonctions.banquesCarte && !correction.banque)} className="px-3 py-1.5 rounded-lg text-xs font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC", opacity: !correction.mode ? 0.5 : 1 }}>Enregistrer la correction</button>
                      ) : (
                        <button onClick={enregistrerCorrection} disabled={!correction.mode || correction.enCours} className="px-3 py-1.5 rounded-lg text-xs font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC", opacity: !correction.mode || correction.enCours ? 0.5 : 1 }}>{correction.enCours ? "Enregistrement…" : "Oui, confirmer"}</button>
                      )}
                      <button onClick={() => setCorrection({ id: null, mode: "", motif: "", enCours: false, message: null })} className="px-3 py-1.5 rounded-lg text-xs" style={{ border: "1px solid #DDD3C4" }}>Annuler</button>
                    </div>
                  </div>
                )}
              </div>
            ))}
            {correction.message && <p className="text-xs mt-1" style={{ color: correction.message.ok ? "#3F6B4A" : "#B04A3B" }}>{correction.message.texte}</p>}
          </div>
        )}
        {vente.ficheCliente?.carteDejaAttribuee && (
          <div className="no-print mt-4 p-2 rounded-lg text-xs" style={{ background: "#FFF4E5", border: "1px solid #F0D4A8", color: "#7A4A12", fontFamily: "'Inter', sans-serif" }}>
            Carte enregistrée : <b>{vente.ficheCliente.carteDejaAttribuee}</b>. Carte saisie : <b>{vente.ficheCliente.carteSaisie}</b>, non retenue. Djenie en est informée dans le journal d'audit.
          </div>
        )}
        {recuWaActif && (
          <div className="no-print mt-4 p-3 rounded-lg text-sm" style={{ background: "#F3F7F3", border: "1px solid #D6E4D6", fontFamily: "'Inter', sans-serif" }}>
            <p className="font-medium mb-2" style={{ color: "#2F5A3A" }}>Envoyer le reçu en PDF par WhatsApp</p>
            {!waEtat && <p className="text-xs" style={{ color: "#6B5D52" }}>Vérification…</p>}
            {waEtat && !waEtat.numeroValide && <p className="text-xs" style={{ color: "#B04A3B" }}>Le numéro de la cliente est absent ou son pays est inconnu : complète sa fiche.</p>}
            {waEtat && !waEtat.cleConfiguree && <p className="text-xs" style={{ color: "#B04A3B" }}>La clé WhatsApp n'est pas configurée sur le serveur.</p>}
            {waEtat && waEtat.numeroValide && waEtat.cleConfiguree && (
              <>
                {!waEtat.consentement && (
                  <label className="flex items-start gap-2 text-xs mb-2" style={{ color: "#3A332E" }}>
                    <input type="checkbox" checked={waAccord} onChange={(e) => setWaAccord(e.target.checked)} className="mt-0.5" />
                    <span>La cliente accepte de recevoir son reçu sur WhatsApp (et, plus tard, les nouveautés de la boutique).</span>
                  </label>
                )}
                {waEtat.autoEnCours && !waEtat.dejaEnvoyeLe && <p className="text-xs mb-2 font-medium" style={{ color: "#A8823D" }}>⏳ Envoi automatique en cours… Pas besoin de cliquer : le reçu part tout seul.</p>}
                {waEtat.dejaEnvoyeLe && <p className="text-xs mb-2" style={{ color: "#2F5A3A" }}>Reçu envoyé sur WhatsApp le {new Date(waEtat.dejaEnvoyeLe).toLocaleString("fr-FR")} ✓</p>}
                {!waEtat.dejaEnvoyeLe && waEtat.dernierEchec && <p className="text-xs mb-2" style={{ color: "#B04A3B" }}>Dernier envoi échoué : {waEtat.dernierEchec}</p>}
                <div className="flex gap-2">
                  {(!waEtat.dejaEnvoyeLe || adminRecu) && (
                    <button type="button" onClick={() => { if (waEtat.dejaEnvoyeLe && !window.confirm(`Ce reçu a déjà été envoyé à la cliente le ${new Date(waEtat.dejaEnvoyeLe).toLocaleString("fr-FR")}. Le renvoyer une deuxième fois ?`)) return; envoyerRecuPdf(!!waEtat.dejaEnvoyeLe); }} disabled={waEnCours || (waEtat.autoEnCours && !waEtat.dejaEnvoyeLe) || (!waEtat.consentement && !waAccord)}
                      className="flex-1 px-3 py-2 rounded-lg text-sm font-medium" style={{ background: waEnCours || (waEtat.autoEnCours && !waEtat.dejaEnvoyeLe) || (!waEtat.consentement && !waAccord) ? "#9DBFA4" : "#25D366", color: "#fff" }}>
                      {waEnCours ? "Envoi…" : waEtat.autoEnCours && !waEtat.dejaEnvoyeLe ? "Envoi automatique…" : waEtat.dejaEnvoyeLe ? "Renvoyer" : "Envoyer"}
                    </button>
                  )}
                  <button type="button" onClick={voirApercu} className="px-3 py-2 rounded-lg text-sm" style={{ border: "1px solid #D6E4D6", color: "#2F5A3A" }}>Voir le PDF</button>
                </div>
              </>
            )}
            {waMessage && <p className="text-xs mt-2" style={{ color: waMessage.ok ? "#2F5A3A" : "#B04A3B" }}>{waMessage.texte}</p>}
          </div>
        )}
        <div className="no-print flex gap-2 mt-5">
          <button onClick={() => window.print()} className="flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC", fontFamily: "'Inter', sans-serif" }}><Printer size={15} /> Imprimer</button>
          {WHATSAPP_RECU_ACTIF && !recuWaActif && numeroWA && (
            <button onClick={envoyerSurWhatsApp} className="flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium" style={{ background: "#25D366", color: "#FFFFFF", fontFamily: "'Inter', sans-serif" }}>
              <MessageCircle size={15} /> WhatsApp
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function RemisesAdminSection({ onTraite }) {
  const [vue, setVue] = useState("EN_ATTENTE"); // "EN_ATTENTE" | "REFUSEE"
  const [demandes, setDemandes] = useState([]);
  const [error, setError] = useState("");
  const [traitementId, setTraitementId] = useState(null);

  const load = useCallback(async () => {
    try { setDemandes(await api.remises.list(vue)); } catch (e) { setError(e.message); }
  }, [vue]);
  useEffect(() => {
    load();
    // L'actualisation automatique n'a d'intérêt que sur les demandes en attente — la liste des
    // refusées ne bouge pas toute seule.
    if (vue !== "EN_ATTENTE") return;
    const interval = setInterval(load, 5000);
    return () => clearInterval(interval);
  }, [load, vue]);

  const traiter = async (demande, statut) => {
    setTraitementId(demande.id);
    try {
      await api.remises.traiter(demande.id, statut);
      setDemandes((d) => d.filter((x) => x.id !== demande.id));
      onTraite?.();
    } catch (e) { setError(e.message); } finally { setTraitementId(null); }
  };

  return (
    <div>
      <div className="flex gap-2 mb-4">
        {[["EN_ATTENTE", "En attente"], ["APPROUVEE", "Approuvées"], ["REFUSEE", "Refusées"]].map(([id, label]) => (
          <button key={id} onClick={() => setVue(id)} className="px-4 py-2 rounded-full text-sm font-medium"
            style={vue === id ? { background: "#2B2320", color: "#FBF3EC" } : { background: "transparent", color: "#6B5D52", border: "1px solid #DDD3C4" }}>
            {label}
          </button>
        ))}
      </div>
      {vue === "EN_ATTENTE" && <p className="text-sm mb-4" style={{ color: "#6B5D52" }}>Cette liste se met a jour automatiquement toutes les 5 secondes.</p>}
      {vue === "APPROUVEE" && <p className="text-sm mb-4" style={{ color: "#6B5D52" }}>Corrections de CA déjà appliquées — le CA du jour de la vente a été ajusté à la baisse (pas celui du jour d'approbation). Pense à reporter chaque ajustement dans ta comptabilité sur la bonne date.</p>}
      {vue === "REFUSEE" && <p className="text-sm mb-4" style={{ color: "#6B5D52" }}>Historique des remises refusées — utile pour retrouver un écart en caisse resté à régulariser manuellement.</p>}
      {error && <p className="text-sm mb-4 px-3 py-2 rounded-lg" style={{ background: "#FBEAE7", color: "#8C3B2E" }}>{error}</p>}
      {demandes.length === 0 && <p className="text-sm" style={{ color: "#6B5D52" }}>{vue === "EN_ATTENTE" ? "Aucune demande en attente pour le moment." : vue === "APPROUVEE" ? "Aucune remise approuvée pour l'instant." : "Aucune remise refusée."}</p>}
      <div className="space-y-3">
        {demandes.map((d) => (
          <div key={d.id} className="rounded-xl p-4 flex items-center justify-between flex-wrap gap-3" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
            <div>
              <p className="font-mono text-sm font-medium">{d.numero} · {d.boutique}</p>
              <p className="text-xs" style={{ color: "#6B5D52" }}>
                Demandee par {d.demandePar?.prenom} {d.demandePar?.nom}{d.clientNom ? ` · Client : ${d.clientNom}` : ""}
              </p>
              <p className="text-xs mt-1" style={{ color: "#6B5D52" }}>
                Panier {fmt(d.totalVente)} F · Remise demandee : {d.type === "POURCENTAGE" ? `${d.valeur}%` : `${fmt(d.valeur)} F`} → <strong style={{ color: "#8C3B2E" }}>-{fmt(d.montantRemise)} F</strong>
              </p>
              {vue === "REFUSEE" && (
                <p className="text-xs mt-1" style={{ color: "#B04A3B" }}>
                  Refusée le {new Date(d.dateTraitement).toLocaleString("fr-FR")} par {d.traitePar?.prenom} {d.traitePar?.nom} — le CA de la vente est resté au plein tarif, l'écart en caisse (le cas échéant) reste à régulariser manuellement
                </p>
              )}
              {vue === "APPROUVEE" && (
                <p className="text-xs mt-1" style={{ color: "#3F6B4A" }}>
                  Approuvée le {new Date(d.dateTraitement).toLocaleString("fr-FR")} par {d.traitePar?.prenom} {d.traitePar?.nom} — le CA a été corrigé sur le jour de la vente ci-dessous, pas sur celui-ci
                </p>
              )}
              {d.vente ? (
                <p className="text-xs mt-1" style={{ color: "#3F6B4A" }}>
                  Vente {d.vente.numero} du {new Date(d.vente.date).toLocaleDateString("fr-FR")}{vue === "EN_ATTENTE" ? " — après approbation, vérifier le CA de ce jour-là dans États → Par date (pas \"aujourd'hui\" si la vente date d'un autre jour)" : ""}
                </p>
              ) : d.retour ? (
                <p className="text-xs mt-1" style={{ color: "#3F6B4A" }}>
                  Supplément d'échange sur la vente {d.retour.vente?.numero || "—"} du {new Date(d.retour.date).toLocaleDateString("fr-FR")}{vue === "EN_ATTENTE" ? " — le montant réduit a déjà été encaissé, approuver ou refuser sert ici uniquement de trace pour toi" : ""}
                </p>
              ) : (
                <p className="text-xs mt-1" style={{ color: "#6B5D52", fontStyle: "italic" }}>
                  Ancienne demande sans vente rattachée — approuver ou refuser n'aura aucun impact sur le CA
                </p>
              )}
            </div>
            {vue === "EN_ATTENTE" && (
              <div className="flex gap-2">
                <button onClick={() => traiter(d, "REFUSEE")} disabled={traitementId === d.id} className="px-3 py-1.5 rounded-lg text-xs font-medium" style={{ border: "1px solid #DDD3C4", color: "#B04A3B" }}>Refuser</button>
                <button onClick={() => traiter(d, "APPROUVEE")} disabled={traitementId === d.id} className="px-3 py-1.5 rounded-lg text-xs font-medium" style={{ background: "#3F6B4A", color: "#F3F7F3" }}>Approuver</button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function RetoursSection({ ventes, articles, boutique, onDone }) {
  const { toutes: toutesPointures } = usePointures();
  const [numero, setNumero] = useState("");
  const [venteChoisie, setVenteChoisie] = useState(null);
  const [ligneChoisie, setLigneChoisie] = useState("");
  const [type, setType] = useState("Retour");
  const [quantite, setQuantite] = useState(1);
  const [modeEchange, setModeEchange] = useState("pointure"); // "pointure" | "article"
  const [remiseFormOuvert, setRemiseFormOuvert] = useState(false);
  const [remiseType, setRemiseType] = useState("MONTANT");
  const [remiseValeur, setRemiseValeur] = useState("");
  const [remiseChargement, setRemiseChargement] = useState(false);
  const [demandeRemiseEchange, setDemandeRemiseEchange] = useState(null);
  const [nouvellePointure, setNouvellePointure] = useState("");
  const [rechercheNouvelArticle, setRechercheNouvelArticle] = useState("");
  const [nouvelArticle, setNouvelArticle] = useState(null);
  const [motif, setMotif] = useState("");
  const [montantRembourse, setMontantRembourse] = useState("");
  const [dateValiditeAvoir, setDateValiditeAvoir] = useState("");
  const dateMaxAvoir = (() => { const d = new Date(); d.setDate(d.getDate() + 60); return d.toISOString().slice(0, 10); })();
  const [paiementsSupplement, setPaiementsSupplement] = useState([{ id: uid(), mode: "especes", montant: "" }]);
  const [error, setError] = useState("");
  const [succes, setSucces] = useState("");
  const [recuOperation, setRecuOperation] = useState(null);
  const [recuAImprimer, setRecuAImprimer] = useState(null);

  const [rechercheEnCours, setRechercheEnCours] = useState(false);
  const rechercherVente = async () => {
    if (!numero.trim()) return;
    setRechercheEnCours(true);
    setError(""); setVenteChoisie(null); setRecuOperation(null);
    try {
      const v = await api.ventes.rechercheParNumero(numero.trim());
      setVenteChoisie(v);
    } catch (e) { setError(e.message); } finally { setRechercheEnCours(false); }
  };

  // Recherche alternative par nom ou téléphone, pour une cliente qui n'a pas gardé son reçu —
  // affiche tout son historique d'achats, puis on choisit la bonne vente dedans.
  const [modeRecherche, setModeRecherche] = useState("numero"); // "numero" | "client"
  const [rechercheClient, setRechercheClient] = useState("");
  const [clientsTrouves, setClientsTrouves] = useState([]);
  const [clientChoisi, setClientChoisi] = useState(null);
  const [ventesClient, setVentesClient] = useState([]);
  const rechercherClient = async () => {
    if (!rechercheClient.trim()) return;
    setRechercheEnCours(true);
    setError(""); setVenteChoisie(null); setRecuOperation(null); setClientChoisi(null); setVentesClient([]);
    try {
      const trouves = await api.clients.rechercheMulti(rechercheClient.trim());
      if (trouves.length === 0) { setClientsTrouves([]); setError("Aucune cliente ne correspond à cette recherche."); return; }
      if (trouves.length === 1) { await choisirClientHistorique(trouves[0]); return; }
      setClientsTrouves(trouves);
    } catch (e) { setError(e.message); } finally { setRechercheEnCours(false); }
  };
  const choisirClientHistorique = async (c) => {
    setRechercheEnCours(true);
    try {
      const complet = await api.clients.historiqueAchats(c.id);
      setClientChoisi(complet);
      setVentesClient(complet.ventes.filter((v) => v.statut !== "Annulee"));
      setClientsTrouves([]);
    } catch (e) { setError(e.message); } finally { setRechercheEnCours(false); }
  };
  const ligne = venteChoisie?.lignes.find((l) => l.id === ligneChoisie);

  useEffect(() => {
    if (type === "Retour" && ligne) {
      setMontantRembourse(String(ligne.prixUnitaire * Math.max(1, parseInt(quantite, 10) || 1)));
    }
  }, [type, ligne, quantite]);

  const resultatsArticles = rechercheNouvelArticle.trim()
    ? (articles || []).filter((a) => a.actif !== false && (a.designation.toLowerCase().includes(rechercheNouvelArticle.trim().toLowerCase()) || a.reference.toLowerCase().includes(rechercheNouvelArticle.trim().toLowerCase()))).slice(0, 8)
    : [];

  const qte = Math.max(1, parseInt(quantite, 10) || 1);
  const difference = modeEchange === "article" && nouvelArticle && ligne ? (nouvelArticle.prixVente - ligne.prixUnitaire) * qte : 0;
  const montantRemiseAppliqueEchange = demandeRemiseEchange && demandeRemiseEchange.statut !== "REFUSEE" ? demandeRemiseEchange.montantRemise : 0;
  const supplementApresRemise = Math.max(0, difference - montantRemiseAppliqueEchange);

  const demanderRemiseEchange = async () => {
    if (!remiseValeur || Number(remiseValeur) <= 0) { setError("Indique une valeur de remise valide."); return; }
    if (remiseType === "POURCENTAGE" && Number(remiseValeur) > 100) { setError("Un pourcentage ne peut pas dépasser 100."); return; }
    setRemiseChargement(true);
    try {
      const demande = await api.remises.create({
        totalVente: difference, type: remiseType, valeur: Number(remiseValeur),
        boutique: boutique || venteChoisie?.boutique || undefined,
        clientNom: venteChoisie?.client?.nomPrenoms || clientChoisi?.nomPrenoms || undefined,
      });
      setDemandeRemiseEchange(demande);
      setRemiseFormOuvert(false); setRemiseValeur(""); setError("");
    } catch (e) { setError(e.message); } finally { setRemiseChargement(false); }
  };

  // Un avoir est valable 60 jours (2 mois) au maximum, décision de la direction : pré-rempli à 60 jours, modifiable vers une date plus proche.
  useEffect(() => {
    const doitAvoirUneDate = (type === "Retour" && ligne) || (type === "Echange" && modeEchange === "article" && difference < 0);
    if (doitAvoirUneDate && !dateValiditeAvoir) {
      const d = new Date(); d.setDate(d.getDate() + 60);
      setDateValiditeAvoir(d.toISOString().slice(0, 10));
    }
  }, [type, ligne, modeEchange, difference]);

  const ajouterPaiementSupplement = () => setPaiementsSupplement([...paiementsSupplement, { id: uid(), mode: "especes", montant: "" }]);
  const majPaiementSupplement = (id, champ, val) => setPaiementsSupplement(paiementsSupplement.map((p) => (p.id === id ? { ...p, [champ]: val } : p)));
  const retirerPaiementSupplement = (id) => setPaiementsSupplement(paiementsSupplement.filter((p) => p.id !== id));
  const totalPaiementSupplement = paiementsSupplement.reduce((s, p) => s + (Number(p.montant) || 0), 0);

  const resetTout = () => {
    setVenteChoisie(null); setLigneChoisie(""); setNumero(""); setMotif(""); setQuantite(1);
    setModeEchange("pointure"); setNouvellePointure(""); setRechercheNouvelArticle(""); setNouvelArticle(null);
    setMontantRembourse(""); setDateValiditeAvoir(""); setPaiementsSupplement([{ id: uid(), mode: "especes", montant: "" }]);
    setRechercheClient(""); setClientsTrouves([]); setClientChoisi(null); setVentesClient([]);
    setRemiseFormOuvert(false); setRemiseValeur(""); setDemandeRemiseEchange(null);
  };

  const submit = async () => {
    if (!venteChoisie || !ligneChoisie) { setError("Choisis la vente et la ligne concernee."); return; }
    if (type === "Retour") {
      if (!venteChoisie.clientId) { setError("Un client doit etre associe a cette vente pour generer un avoir. Ajoute d'abord le client sur la vente."); return; }
      if (!montantRembourse) { setError("Le montant de l'avoir est obligatoire."); return; }
      if (!dateValiditeAvoir) { setError("La date de validite de l'avoir est obligatoire."); return; }
      if (dateValiditeAvoir > dateMaxAvoir) { setError("Un avoir est valable 60 jours au maximum."); return; }
    }
    if (type === "Echange") {
      if (!nouvellePointure) { setError("Choisis la pointure du nouvel article."); return; }
      if (modeEchange === "article") {
        if (!nouvelArticle) { setError("Choisis le nouvel article."); return; }
        if (difference > 0 && totalPaiementSupplement !== supplementApresRemise) { setError(`Le supplément dû est de ${fmt(supplementApresRemise)} F — le paiement doit couvrir exactement ce montant.`); return; }
        if (difference < 0) {
          if (!venteChoisie.clientId) { setError("Un client doit etre associe a cette vente pour generer un avoir."); return; }
          if (!dateValiditeAvoir) { setError("La date de validite de l'avoir (pour la difference en sa faveur) est obligatoire."); return; }
        }
      }
    }
    const clientNomAvantReset = venteChoisie.client?.nomPrenoms || clientChoisi?.nomPrenoms || "Client de passage";
    const venteOrigineNumero = venteChoisie.numero;
    try {
      const retourCree = await api.retours.create({
        venteId: venteChoisie.id, ligneVenteId: ligneChoisie, type, quantite: Number(quantite),
        nouvellePointure: type === "Echange" ? nouvellePointure : undefined,
        nouvelArticleId: type === "Echange" && modeEchange === "article" ? nouvelArticle.id : undefined,
        paiements: type === "Echange" && modeEchange === "article" && difference > 0
          ? paiementsSupplement.filter((p) => Number(p.montant) > 0).map((p) => ({ mode: p.mode, montant: Number(p.montant), banque: p.mode === "carte" ? p.banque : undefined })) : undefined,
        demandeRemiseId: type === "Echange" && modeEchange === "article" && difference > 0 && demandeRemiseEchange && demandeRemiseEchange.statut !== "REFUSEE" ? demandeRemiseEchange.id : undefined,
        motif, boutique,
        montantRembourse: type === "Retour" ? Number(montantRembourse) : undefined,
        dateValiditeAvoir: type === "Retour" ? dateValiditeAvoir : (type === "Echange" && difference < 0 ? dateValiditeAvoir : undefined),
      });
      setRecuOperation({ retour: retourCree, venteOrigineNumero, clientNom: clientNomAvantReset, boutique });
      setSucces(""); setError("");
      resetTout();
      onDone();
    } catch (e) { setError(e.message); }
  };

  return (
    <div className="max-w-lg">
      {recuOperation && (
        <div className="mb-4 px-4 py-3 rounded-lg" style={{ background: "#E9F0EA", color: "#3F6B4A" }}>
          <p className="font-semibold mb-1">{recuOperation.retour.type === "Retour" ? "Retour enregistré" : "Échange enregistré"}</p>
          {recuOperation.retour.bonValeurGenere && (
            <>
              <p className="text-sm">Avoir généré n° <span className="font-mono font-semibold">{recuOperation.retour.bonValeurGenere.numero}</span> — <span className="font-semibold">{fmt(recuOperation.retour.bonValeurGenere.montant)} F</span></p>
              <p className="text-sm">Valable jusqu'au : <span className="font-semibold">{new Date(recuOperation.retour.bonValeurGenere.dateValidite).toLocaleDateString("fr-FR")}</span></p>
            </>
          )}
          {recuOperation.retour.supplementPaye > 0 && (
            <p className="text-sm">Supplément payé par la cliente : <span className="font-semibold">{fmt(recuOperation.retour.supplementPaye)} F</span></p>
          )}
          <button onClick={() => setRecuAImprimer(recuOperation)} className="mt-3 flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium" style={{ background: "#3F6B4A", color: "#F3F7F3" }}><Printer size={14} /> Imprimer le reçu</button>
        </div>
      )}
      {succes && <p className="text-sm mb-4 px-3 py-2 rounded-lg" style={{ background: "#E9F0EA", color: "#3F6B4A" }}>{succes}</p>}
      {error && <p className="text-sm mb-4 px-3 py-2 rounded-lg" style={{ background: "#FBEAE7", color: "#8C3B2E" }}>{error}</p>}

      <div className="flex gap-2 mb-3">
        {[["numero", "Par numéro de reçu"], ["client", "Par nom ou téléphone"]].map(([id, label]) => (
          <button key={id} onClick={() => { setModeRecherche(id); setError(""); setVenteChoisie(null); setRecuOperation(null); setClientsTrouves([]); setClientChoisi(null); setVentesClient([]); }} className="text-xs px-3 py-1.5 rounded-full font-medium" style={modeRecherche === id ? { background: "#8C3B2E", color: "#FBF3EC" } : { border: "1px solid #DDD3C4", color: "#6B5D52" }}>{label}</button>
        ))}
      </div>

      {modeRecherche === "numero" ? (
        <>
          <Field label="Numero de recu">
            <div className="flex gap-2">
              <input value={numero} onChange={(e) => { setNumero(e.target.value); setVenteChoisie(null); setRecuOperation(null); }} onKeyDown={(e) => e.key === "Enter" && rechercherVente()} style={inputStyle} placeholder="REC-000123" />
              <button onClick={rechercherVente} disabled={rechercheEnCours} className="px-4 rounded-lg text-sm font-medium whitespace-nowrap" style={{ background: "#8C3B2E", color: "#FBF3EC", opacity: rechercheEnCours ? 0.6 : 1 }}>{rechercheEnCours ? "..." : "Rechercher"}</button>
            </div>
          </Field>
          <p className="text-xs -mt-2 mb-3" style={{ color: "#6B5D52" }}>Fonctionne pour un reçu de n'importe quel jour — tape le numéro complet.</p>
        </>
      ) : (
        <>
          <Field label="Nom ou téléphone de la cliente">
            <div className="flex gap-2">
              <input value={rechercheClient} onChange={(e) => setRechercheClient(e.target.value)} onKeyDown={(e) => e.key === "Enter" && rechercherClient()} style={inputStyle} placeholder="Ex : Konan Awa, ou 0708735901" />
              <button onClick={rechercherClient} disabled={rechercheEnCours} className="px-4 rounded-lg text-sm font-medium whitespace-nowrap" style={{ background: "#8C3B2E", color: "#FBF3EC", opacity: rechercheEnCours ? 0.6 : 1 }}>{rechercheEnCours ? "..." : "Rechercher"}</button>
            </div>
          </Field>
          <p className="text-xs -mt-2 mb-3" style={{ color: "#6B5D52" }}>Utile quand la cliente n'a pas gardé son reçu — affiche tout son historique d'achats.</p>

          {clientsTrouves.length > 0 && (
            <div className="rounded-lg overflow-hidden mb-3" style={{ border: "1px solid #DDD3C4" }}>
              <p className="text-xs px-3 py-2" style={{ background: "#F1E9DC", color: "#6B5D52" }}>{clientsTrouves.length} cliente(s) trouvée(s) — choisis-en une :</p>
              {clientsTrouves.map((c) => (
                <button key={c.id} onClick={() => choisirClientHistorique(c)} className="w-full text-left px-3 py-2 text-sm" style={{ background: "#FFFFFF", borderTop: "1px solid #EFE7D9" }}>
                  {c.nomPrenoms} <span style={{ color: "#6B5D52" }}>{c.telephone ? `· ${c.telephone}` : ""}</span>
                </button>
              ))}
            </div>
          )}

          {clientChoisi && !venteChoisie && (
            <div className="rounded-lg overflow-hidden mb-3" style={{ border: "1px solid #DDD3C4" }}>
              <div className="flex items-center justify-between px-3 py-2" style={{ background: "#F1E9DC" }}>
                <p className="text-xs font-medium">{clientChoisi.nomPrenoms} — {ventesClient.length} achat(s)</p>
                <button onClick={() => { setClientChoisi(null); setVentesClient([]); }} style={{ color: "#B04A3B" }}><X size={14} /></button>
              </div>
              {ventesClient.length === 0 && <p className="text-sm px-3 py-2" style={{ color: "#6B5D52" }}>Aucun achat trouvé pour cette cliente.</p>}
              {ventesClient.map((v) => (
                <button key={v.id} onClick={() => setVenteChoisie(v)} className="w-full text-left px-3 py-2 text-sm" style={{ background: "#FFFFFF", borderTop: "1px solid #EFE7D9" }}>
                  {v.numero} · {new Date(v.date).toLocaleDateString("fr-FR")} — {fmt(v.total)} F ({v.boutique})
                </button>
              ))}
            </div>
          )}
        </>
      )}

      {venteChoisie && modeRecherche === "client" && (
        <p className="text-xs mb-3 flex items-center gap-2" style={{ color: "#6B5D52" }}>
          Vente sélectionnée : <strong>{venteChoisie.numero}</strong>
          <button onClick={() => setVenteChoisie(null)} style={{ color: "#B04A3B" }}>changer</button>
        </p>
      )}

      {venteChoisie && (
        <>
          <Field label="Article concerne">
            <select value={ligneChoisie} onChange={(e) => setLigneChoisie(e.target.value)} style={inputStyle}>
              <option value="">— Choisir —</option>
              {venteChoisie.lignes.map((l) => <option key={l.id} value={l.id}>{l.designation}{l.pointure ? ` T${l.pointure}` : ""} (×{l.quantite})</option>)}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Type"><select value={type} onChange={(e) => setType(e.target.value)} style={inputStyle}><option>Retour</option><option>Echange</option></select></Field>
            <Field label="Quantite"><input type="number" min="1" max={ligne?.quantite || 1} value={quantite} onChange={(e) => setQuantite(e.target.value)} style={inputStyle} /></Field>
          </div>

          {type === "Echange" && (
            <>
              <div className="flex gap-2 my-2">
                {[["pointure", "Meme article, autre pointure"], ["article", "Article different"]].map(([id, label]) => (
                  <button key={id} onClick={() => { setModeEchange(id); setNouvelArticle(null); setNouvellePointure(""); }} className="text-xs px-3 py-1.5 rounded-full font-medium" style={modeEchange === id ? { background: "#8C3B2E", color: "#FBF3EC" } : { border: "1px solid #DDD3C4", color: "#6B5D52" }}>{label}</button>
                ))}
              </div>

              {modeEchange === "article" && (
                <div className="rounded-lg p-3 mb-2" style={{ background: "#F1E9DC" }}>
                  {!nouvelArticle ? (
                    <div className="relative">
                      <input value={rechercheNouvelArticle} onChange={(e) => setRechercheNouvelArticle(e.target.value)} placeholder="Rechercher le nouvel article…" style={{ ...inputStyle, marginTop: 0 }} />
                      {resultatsArticles.length > 0 && (
                        <div className="absolute z-10 w-full mt-1 rounded-lg overflow-hidden" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2", maxHeight: "200px", overflowY: "auto" }}>
                          {resultatsArticles.map((a) => (
                            <button key={a.id} onClick={() => { setNouvelArticle(a); setRechercheNouvelArticle(""); setNouvellePointure(""); }} className="w-full text-left px-3 py-2 text-sm" style={{ borderTop: "1px solid #EFE7D9" }}>
                              {a.designation} <span style={{ color: "#6B5D52" }}>({a.reference}) — {fmt(a.prixVente)} F</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center justify-between text-sm">
                      <span>{nouvelArticle.designation} — {fmt(nouvelArticle.prixVente)} F</span>
                      <button onClick={() => { setNouvelArticle(null); setNouvellePointure(""); }} style={{ color: "#B04A3B" }}><X size={14} /></button>
                    </div>
                  )}
                </div>
              )}

              <Field label={modeEchange === "article" ? "Pointure du nouvel article" : "Nouvelle pointure"}>
                <select value={nouvellePointure} onChange={(e) => setNouvellePointure(e.target.value)} style={inputStyle}>
                  <option value="">— Choisir —</option>{toutesPointures.map((p) => <option key={p} value={p}>T{p}</option>)}
                </select>
              </Field>

              {modeEchange === "article" && nouvelArticle && ligne && (
                <div className="rounded-lg p-3 mb-2" style={{ background: difference === 0 ? "#F1E9DC" : difference > 0 ? "#FBEAE7" : "#E9F0EA" }}>
                  <p className="text-sm font-medium" style={{ color: difference === 0 ? "#6B5D52" : difference > 0 ? "#B04A3B" : "#3F6B4A" }}>
                    {difference === 0 && "Même prix — aucun complément à gérer."}
                    {difference > 0 && `Le nouvel article coûte ${fmt(difference)} F de plus — à faire payer (jamais remboursé en espèces).`}
                    {difference < 0 && `La cliente a ${fmt(-difference)} F en sa faveur — un avoir sera généré (jamais remboursé en espèces).`}
                  </p>

                  {difference > 0 && (
                    <div className="mt-3">
                      {!demandeRemiseEchange && !remiseFormOuvert && (
                        <button onClick={() => setRemiseFormOuvert(true)} className="flex items-center gap-1.5 text-xs font-medium mb-3" style={{ color: "#8C3B2E" }}>
                          <Percent size={13} /> Appliquer une remise sur ce supplément
                        </button>
                      )}
                      {!demandeRemiseEchange && remiseFormOuvert && (
                        <div className="rounded-lg p-3 mb-3" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
                          <div className="flex gap-2 mb-2">
                            <button type="button" onClick={() => setRemiseType("MONTANT")} className="flex-1 px-2 py-1.5 rounded-lg text-xs font-medium" style={remiseType === "MONTANT" ? { background: "#8C3B2E", color: "#FBF3EC" } : { border: "1px solid #DDD3C4", color: "#6B5D52" }}>Montant (F)</button>
                            <button type="button" onClick={() => setRemiseType("POURCENTAGE")} className="flex-1 px-2 py-1.5 rounded-lg text-xs font-medium" style={remiseType === "POURCENTAGE" ? { background: "#8C3B2E", color: "#FBF3EC" } : { border: "1px solid #DDD3C4", color: "#6B5D52" }}>Pourcentage (%)</button>
                          </div>
                          <input type="number" min="0" value={remiseValeur} onChange={(e) => setRemiseValeur(e.target.value)} placeholder={remiseType === "MONTANT" ? "Ex : 5000" : "Ex : 10"} style={{ ...inputStyle, marginTop: 0 }} />
                          <div className="flex gap-2 mt-2">
                            <button onClick={() => { setRemiseFormOuvert(false); setRemiseValeur(""); }} className="flex-1 px-3 py-1.5 rounded-lg text-xs" style={{ color: "#6B5D52" }}>Annuler</button>
                            <button onClick={demanderRemiseEchange} disabled={remiseChargement} className="flex-1 px-3 py-1.5 rounded-lg text-xs font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC" }}>{remiseChargement ? "Envoi..." : "Envoyer à la direction"}</button>
                          </div>
                        </div>
                      )}
                      {demandeRemiseEchange?.statut === "EN_ATTENTE" && (
                        <div className="flex items-center gap-2 text-xs px-3 py-2 rounded-lg mb-3" style={{ background: "#FFFFFF", color: "#6B5D52" }}>
                          <Clock size={13} /> Remise en attente de validation par la direction ({demandeRemiseEchange.numero}) — la cliente peut déjà payer le montant réduit
                        </div>
                      )}
                      {demandeRemiseEchange?.statut === "APPROUVEE" && (
                        <div className="flex items-center justify-between gap-2 text-xs px-3 py-2 rounded-lg mb-3" style={{ background: "#E9F0EA", color: "#3F6B4A" }}>
                          <span className="flex items-center gap-1.5"><CheckCircle2 size={13} /> Remise approuvée : - {fmt(demandeRemiseEchange.montantRemise)} F</span>
                          <button onClick={() => setDemandeRemiseEchange(null)} style={{ color: "#B04A3B" }}><X size={13} /></button>
                        </div>
                      )}
                      {demandeRemiseEchange?.statut === "REFUSEE" && (
                        <div className="flex items-center justify-between gap-2 text-xs px-3 py-2 rounded-lg mb-3" style={{ background: "#FBEAE7", color: "#8C3B2E" }}>
                          <span className="flex items-center gap-1.5"><XCircle size={13} /> Remise refusée par la direction</span>
                          <button onClick={() => setDemandeRemiseEchange(null)} style={{ color: "#8C3B2E" }}><X size={13} /></button>
                        </div>
                      )}
                      {paiementsSupplement.map((p) => (
                        <div key={p.id} className="flex items-center gap-2 mb-2">
                          <select value={p.mode} onChange={(e) => majPaiementSupplement(p.id, "mode", e.target.value)} style={{ ...inputStyle, marginTop: 0, flex: 1 }}>
                            {MODES_PAIEMENT.filter((m) => m.id !== "bon_achat" && m.id !== "avoir").map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                          </select>
                          <ChoixBanque mode={p.mode} value={p.banque} onChange={(v) => majPaiementSupplement(p.id, "banque", v)} className="" style={{ width: "150px" }} />
                          <input type="number" value={p.montant} onChange={(e) => majPaiementSupplement(p.id, "montant", e.target.value)} placeholder="Montant" style={{ ...inputStyle, marginTop: 0, width: "120px" }} />
                          {paiementsSupplement.length > 1 && <button onClick={() => retirerPaiementSupplement(p.id)} style={{ color: "#B04A3B" }}><X size={14} /></button>}
                        </div>
                      ))}
                      <button onClick={ajouterPaiementSupplement} className="text-xs" style={{ color: "#8C3B2E" }}>+ Ajouter un mode de paiement</button>
                      <p className="text-xs mt-2" style={{ color: totalPaiementSupplement === supplementApresRemise ? "#3F6B4A" : "#B04A3B" }}>Payé : {fmt(totalPaiementSupplement)} F / {fmt(supplementApresRemise)} F attendu</p>
                    </div>
                  )}
                  {difference < 0 && (
                    <Field label="Date de validite de l'avoir"><input type="date" value={dateValiditeAvoir} max={dateMaxAvoir} onChange={(e) => setDateValiditeAvoir(e.target.value)} style={inputStyle} /></Field>
                  )}
                </div>
              )}
            </>
          )}

          {type === "Retour" && (
            <div className="rounded-lg p-3 mt-1 mb-1" style={{ background: "#F1E9DC" }}>
              <p className="text-xs font-medium mb-2" style={{ color: "#6B5D52" }}>Un avoir sera genere automatiquement pour la cliente — aucun remboursement en especes.</p>
              {!venteChoisie.clientId && (
                <p className="text-xs mb-2" style={{ color: "#B04A3B" }}>Cette vente n'a pas de client associe : l'avoir ne pourra pas etre cree.</p>
              )}
              <div className="grid grid-cols-2 gap-3">
                <Field label="Montant de l'avoir (F CFA)"><input type="number" min="0" value={montantRembourse} onChange={(e) => setMontantRembourse(e.target.value)} style={inputStyle} /></Field>
                <Field label="Date de validite de l'avoir"><input type="date" value={dateValiditeAvoir} max={dateMaxAvoir} onChange={(e) => setDateValiditeAvoir(e.target.value)} style={inputStyle} /></Field>
              </div>
              <p className="text-xs mt-2" style={{ color: "#6B5D52" }}>Montant pre-rempli selon le prix de l'article — modifiable si besoin.</p>
            </div>
          )}
          <Field label="Motif (optionnel)"><input value={motif} onChange={(e) => setMotif(e.target.value)} style={inputStyle} /></Field>
          <button onClick={submit} className="mt-4 flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC" }}><RotateCcw size={15} /> Enregistrer {type === "Retour" ? "le retour" : "l'échange"}</button>
        </>
      )}

      {recuAImprimer && <RetourEchangeReceiptModal recu={recuAImprimer} onClose={() => setRecuAImprimer(null)} />}
    </div>
  );
}

function AvoirReceiptModal({ avoir, boutique, clientNom, onClose }) {
  const infos = INFOS_BOUTIQUE[boutique] || {};
  return (
    <div className="fixed inset-0 flex items-center justify-center p-4 z-10" style={{ background: "rgba(43,35,32,0.45)" }}>
      <div className="print-area rounded-xl p-6 max-w-sm w-full max-h-[90vh] overflow-y-auto" style={{ background: "#FFFDF9", fontFamily: "'IBM Plex Mono', monospace" }}>
        <div className="flex items-center justify-between mb-4 no-print"><p className="font-display font-semibold">Bon d'avoir</p><button onClick={onClose}><X size={18} color="#6B5D52" /></button></div>

        <div className="text-center mb-3">
          <p className="font-display font-bold text-sm leading-tight">{infos.nom}</p>
          <p className="font-display font-bold text-sm leading-tight">{infos.ligne2}</p>
          <p className="text-xs mt-1" style={{ color: "#6B5D52" }}>{infos.adresse}</p>
          <p className="text-xs" style={{ color: "#6B5D52" }}>{infos.telephone}</p>
        </div>
        <div style={{ borderTop: "1px dashed #DDD3C4" }} className="my-2" />

        <p className="text-center font-display text-lg font-semibold">BON D'AVOIR</p>
        <p className="text-center font-mono text-base font-semibold mt-1">{avoir.numero}</p>
        <p className="text-center text-xs mb-4" style={{ color: "#6B5D52" }}>Emis le {new Date(avoir.createdAt || Date.now()).toLocaleDateString("fr-FR")}</p>

        <div style={{ borderTop: "1px dashed #DDD3C4", borderBottom: "1px dashed #DDD3C4" }} className="py-3 space-y-2">
          <div className="flex justify-between text-sm"><span style={{ color: "#6B5D52" }}>Client</span><span className="font-medium">{clientNom || "—"}</span></div>
          <div className="flex justify-between text-sm"><span style={{ color: "#6B5D52" }}>Montant</span><span className="font-semibold">{fmt(avoir.montant)} F</span></div>
          <div className="flex justify-between text-sm"><span style={{ color: "#6B5D52" }}>Valable jusqu'au</span><span className="font-medium">{new Date(avoir.dateValidite).toLocaleDateString("fr-FR")}</span></div>
        </div>

        <div className="mt-3 pt-3">
          <p className="text-xs text-center whitespace-pre-line leading-relaxed" style={{ color: "#6B5D52" }}>
            Ce bon est valable dans les deux boutiques La Pointure Espagnole (Angre et Koumassi), en une seule fois, jusqu'a sa date de validite. Il doit etre presente en caisse — numero obligatoire pour l'utiliser.
          </p>
        </div>

        <button onClick={() => window.print()} className="no-print w-full mt-5 flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC", fontFamily: "'Inter', sans-serif" }}><Printer size={15} /> Imprimer</button>
      </div>
    </div>
  );
}

// Reçu unique couvrant les trois cas : échange simple (même article, autre pointure), échange
// vers un article différent (avec supplément ou avoir selon l'écart de prix), et retour classique.
function RetourEchangeReceiptModal({ recu, onClose }) {
  const { retour, venteOrigineNumero, clientNom, boutique } = recu;
  const infos = INFOS_BOUTIQUE[boutique] || {};
  const estEchange = retour.type === "Echange";
  const nouvelArticleDesignation = retour.nouvelArticle ? retour.nouvelArticle.designation : retour.ligneVente?.designation;

  return (
    <div className="fixed inset-0 flex items-center justify-center p-4 z-10" style={{ background: "rgba(43,35,32,0.45)" }}>
      <div className="print-area rounded-xl p-6 max-w-sm w-full max-h-[90vh] overflow-y-auto" style={{ background: "#FFFDF9", fontFamily: "'IBM Plex Mono', monospace" }}>
        <div className="flex items-center justify-between mb-4 no-print"><p className="font-display font-semibold">Reçu {estEchange ? "d'échange" : "de retour"}</p><button onClick={onClose}><X size={18} color="#6B5D52" /></button></div>

        <div className="text-center mb-3">
          <p className="font-display font-bold text-sm leading-tight">{infos.nom}</p>
          <p className="font-display font-bold text-sm leading-tight">{infos.ligne2}</p>
          <p className="text-xs mt-1" style={{ color: "#6B5D52" }}>{infos.adresse}</p>
          <p className="text-xs" style={{ color: "#6B5D52" }}>{infos.telephone}</p>
        </div>
        <div style={{ borderTop: "1px dashed #DDD3C4" }} className="my-2" />

        <p className="text-center font-display text-lg font-semibold">{estEchange ? "REÇU D'ÉCHANGE" : "REÇU DE RETOUR"}</p>
        <p className="text-center text-xs mb-1" style={{ color: "#6B5D52" }}>Vente d'origine : {venteOrigineNumero}</p>
        <p className="text-center text-xs mb-4" style={{ color: "#6B5D52" }}>{new Date(retour.date).toLocaleString("fr-FR")}</p>

        <div style={{ borderTop: "1px dashed #DDD3C4" }} className="py-2 space-y-2">
          <div className="flex justify-between text-sm"><span style={{ color: "#6B5D52" }}>Client</span><span className="font-medium">{clientNom || "—"}</span></div>
        </div>

        <div style={{ borderTop: "1px dashed #DDD3C4" }} className="py-3">
          <p className="text-xs font-semibold mb-1" style={{ color: "#6B5D52" }}>Article rendu</p>
          <p className="text-sm">{retour.ligneVente?.designation}{retour.ligneVente?.pointure ? ` T${retour.ligneVente.pointure}` : ""} × {retour.quantite}</p>
        </div>

        {estEchange && (
          <div style={{ borderTop: "1px dashed #DDD3C4" }} className="py-3">
            <p className="text-xs font-semibold mb-1" style={{ color: "#6B5D52" }}>Article reçu en échange</p>
            <p className="text-sm">{nouvelArticleDesignation}{retour.nouvellePointure ? ` T${retour.nouvellePointure}` : ""} × {retour.quantite}</p>
          </div>
        )}

        {retour.supplementPaye > 0 && (
          <div style={{ borderTop: "1px dashed #DDD3C4" }} className="py-3">
            <div className="flex justify-between text-sm">
              <span style={{ color: "#6B5D52" }}>Supplément payé</span>
              <span className="font-semibold">{fmt(retour.supplementPaye)} F</span>
            </div>
            {retour.demandeRemise && (
              <p className="text-xs mt-1" style={{ color: "#6B5D52" }}>
                Remise appliquée ({retour.demandeRemise.numero}) — {retour.demandeRemise.statut === "APPROUVEE" ? "approuvée" : retour.demandeRemise.statut === "REFUSEE" ? "refusée" : "en attente de validation par la direction"}
              </p>
            )}
          </div>
        )}

        {retour.bonValeurGenere && (
          <div style={{ borderTop: "1px dashed #DDD3C4", borderBottom: "1px dashed #DDD3C4" }} className="py-3 space-y-1">
            <p className="text-xs font-semibold" style={{ color: "#6B5D52" }}>Avoir généré</p>
            <div className="flex justify-between text-sm"><span style={{ color: "#6B5D52" }}>Numéro</span><span className="font-mono font-semibold">{retour.bonValeurGenere.numero}</span></div>
            <div className="flex justify-between text-sm"><span style={{ color: "#6B5D52" }}>Montant</span><span className="font-semibold">{fmt(retour.bonValeurGenere.montant)} F</span></div>
            <div className="flex justify-between text-sm"><span style={{ color: "#6B5D52" }}>Valable jusqu'au</span><span className="font-medium">{new Date(retour.bonValeurGenere.dateValidite).toLocaleDateString("fr-FR")}</span></div>
            <p className="text-xs font-semibold mt-1" style={{ color: "#B04A3B" }}>Passé ce délai, l'avoir est définitivement perdu.</p>
          </div>
        )}

        {retour.motif && (
          <p className="text-xs mt-3" style={{ color: "#6B5D52" }}>Motif : {retour.motif}</p>
        )}

        <p className="text-xs text-center mt-4" style={{ color: "#6B5D52" }}>Traité par {retour.traitePar?.prenom || "—"}</p>

        <button onClick={() => window.print()} className="no-print w-full mt-5 flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC", fontFamily: "'Inter', sans-serif" }}><Printer size={15} /> Imprimer</button>
      </div>
    </div>
  );
}

function CartesCadeauxSection({ boutique, estAdmin }) {
  const { fonctions } = useAuth();
  const [cartes, setCartes] = useState([]);
  const [numero, setNumero] = useState("");
  const [montant, setMontant] = useState("");
  const [dateValidite, setDateValidite] = useState("");
  const [modePaiement, setModePaiement] = useState("especes");
  const [banqueCarte, setBanqueCarte] = useState("");
  const [historique, setHistorique] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  const [denominations, setDenominations] = useState([]);
  const [nouvelleDenomination, setNouvelleDenomination] = useState("");
  const [stockageOuvertId, setStockageOuvertId] = useState(null);
  const [stockageBoutique, setStockageBoutique] = useState(BOUTIQUES[0]);
  const [stockageNumeros, setStockageNumeros] = useState("");
  const [stockageEnCours, setStockageEnCours] = useState(false);

  const load = useCallback(async () => { try { setCartes(await api.bonsValeur.list("CADEAU")); } catch (e) { setError(e.message); } }, []);
  useEffect(() => { load(); }, [load]);

  const chargerDenominations = useCallback(async () => {
    if (!estAdmin) return;
    try { setDenominations(await api.denominationsCartesCadeaux.lister(true)); } catch (e) { setError(e.message); }
  }, [estAdmin]);
  useEffect(() => { chargerDenominations(); }, [chargerDenominations]);

  const ajouterDenomination = async () => {
    if (!nouvelleDenomination || Number(nouvelleDenomination) <= 0) { setError("Indique un montant valide."); return; }
    try { await api.denominationsCartesCadeaux.creer(Number(nouvelleDenomination)); setNouvelleDenomination(""); chargerDenominations(); } catch (e) { setError(e.message); }
  };
  const toggleDenomination = async (d) => {
    try { await api.denominationsCartesCadeaux.activer(d.id, !d.actif); chargerDenominations(); } catch (e) { setError(e.message); }
  };
  const supprimerDenomination = async (d) => {
    if (!window.confirm(`Supprimer définitivement le montant ${fmt(d.montant)} F ?`)) return;
    try { await api.denominationsCartesCadeaux.supprimer(d.id); chargerDenominations(); } catch (e) { setError(e.message); }
  };
  const ouvrirStockage = (d) => { setStockageOuvertId(d.id); setStockageBoutique(BOUTIQUES[0]); setStockageNumeros(""); setInfo(""); };
  const enregistrerStockage = async (d) => {
    if (!stockageNumeros.trim()) { setError("Colle la liste des numéros reçus (un par ligne)."); return; }
    setStockageEnCours(true);
    try {
      const res = await api.denominationsCartesCadeaux.stockerNumeros(d.id, stockageBoutique, stockageNumeros);
      let msg = `${res.creees} carte(s) ajoutée(s) en stock à ${stockageBoutique}.`;
      if (res.dejaExistants.length > 0) msg += ` ${res.dejaExistants.length} numéro(s) déjà connu(s) ignoré(s) : ${res.dejaExistants.join(", ")}.`;
      setInfo(msg); setError("");
      setStockageNumeros(""); setStockageOuvertId(null);
      chargerDenominations();
    } catch (e) { setError(e.message); } finally { setStockageEnCours(false); }
  };

  const creer = async () => {
    if (!montant) { setError("Le montant est obligatoire."); return; }
    if (!historique && modePaiement === "carte" && fonctions.banquesCarte && !banqueCarte) { setError("Paiement par carte : choisis la banque (BGFI, GT Bank…)."); return; }
    try {
      await api.bonsValeur.create({ numero: numero.trim() || undefined, montant: Number(montant), dateValidite: dateValidite || undefined, boutique, banque: !historique && modePaiement === "carte" ? banqueCarte : undefined, modePaiement: historique ? undefined : modePaiement, historique });
      setNumero(""); setMontant(""); setDateValidite(""); setHistorique(false); setError(""); load();
    } catch (e) { setError(e.message); }
  };

  return (
    <div>
      {error && <p className="text-sm mb-4 px-3 py-2 rounded-lg" style={{ background: "#FBEAE7", color: "#8C3B2E" }}>{error}</p>}

      {estAdmin && (
        <div className="rounded-xl p-5 mb-6 max-w-lg" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
          <p className="font-display font-semibold mb-1">Montants des cartes cadeaux</p>
          <p className="text-xs mb-3" style={{ color: "#6B5D52" }}>Les montants imprimés sur tes cartes physiques. Chaque carte a un numéro déjà imprimé par le fournisseur — colle la liste de numéros reçus à chaque arrivage, par boutique.</p>
          {info && <p className="text-xs mb-3 px-3 py-2 rounded-lg" style={{ background: "#E9F0EA", color: "#3F6B4A" }}>{info}</p>}
          <div className="space-y-2 mb-3">
            {denominations.map((d) => (
              <div key={d.id} className="rounded-lg px-3 py-2" style={{ background: "#F1E9DC" }}>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <button onClick={() => toggleDenomination(d)} className="text-xs px-2 py-1 rounded-full font-medium" style={d.actif ? { background: "#8C3B2E", color: "#FBF3EC" } : { background: "#DDD3C4", color: "#6B5D52", textDecoration: "line-through" }} title={d.actif ? "Cliquer pour désactiver" : "Cliquer pour réactiver"}>
                    {fmt(d.montant)} F
                  </button>
                  <div className="flex items-center gap-3 text-xs" style={{ color: "#6B5D52" }}>
                    {(d.parBoutique || []).map((pb) => (
                      <span key={pb.boutique} style={{ color: pb.enStock <= 5 ? "#B04A3B" : "#6B5D52" }}>
                        {pb.boutique} : {pb.enStock} en stock{pb.enStock <= 5 ? " ⚠" : ""}
                      </span>
                    ))}
                  </div>
                  <button onClick={() => ouvrirStockage(d)} className="text-xs px-2 py-1 rounded-lg font-medium" style={{ background: "#2B2320", color: "#FBF3EC" }}>Réceptionner un lot</button>
                  <button onClick={() => supprimerDenomination(d)} className="text-xs px-2 py-1 rounded-lg" style={{ border: "1px solid #B04A3B", color: "#B04A3B" }}>Supprimer</button>
                </div>
                {stockageOuvertId === d.id && (
                  <div className="mt-3 pt-3" style={{ borderTop: "1px solid #DDD3C4" }}>
                    <select value={stockageBoutique} onChange={(e) => setStockageBoutique(e.target.value)} style={{ ...inputStyle, marginTop: 0, marginBottom: "8px" }}>
                      {BOUTIQUES.map((b) => <option key={b}>{b}</option>)}
                    </select>
                    <textarea value={stockageNumeros} onChange={(e) => setStockageNumeros(e.target.value)} rows={4} placeholder={"Colle ici la liste des numéros reçus, un par ligne :\nCG-0101\nCG-0102\nCG-0103"} style={{ ...inputStyle, marginTop: 0, fontFamily: "monospace", fontSize: "13px" }} />
                    <div className="flex gap-2 mt-2">
                      <button onClick={() => setStockageOuvertId(null)} className="flex-1 px-3 py-1.5 rounded-lg text-xs" style={{ color: "#6B5D52" }}>Annuler</button>
                      <button onClick={() => enregistrerStockage(d)} disabled={stockageEnCours} className="flex-1 px-3 py-1.5 rounded-lg text-xs font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC", opacity: stockageEnCours ? 0.6 : 1 }}>{stockageEnCours ? "Enregistrement..." : "Ajouter au stock"}</button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <input value={nouvelleDenomination} onChange={(e) => setNouvelleDenomination(e.target.value.replace(/\D/g, ""))} placeholder="Nouveau montant, ex : 200000" style={{ ...inputStyle, marginTop: 0 }} />
            <button onClick={ajouterDenomination} className="px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap" style={{ background: "#2B2320", color: "#FBF3EC" }}>Créer</button>
          </div>
        </div>
      )}

      {estAdmin && (
      <div className="rounded-xl p-5 mb-6 max-w-md" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
        <p className="font-display font-semibold mb-3 flex items-center gap-2"><Gift size={16} /> Nouvelle carte cadeau (création directe, cas particulier)</p>
        <p className="text-xs mb-3" style={{ color: "#6B5D52" }}>Pour un cas exceptionnel uniquement (ex : carte promotionnelle) — pour une vraie carte physique reçue du fournisseur, utilise plutôt "Réceptionner un lot" ci-dessus.</p>
        <label className="flex items-center gap-2 mb-3 text-sm" style={{ color: "#6B5D52" }}>
          <input type="checkbox" checked={historique} onChange={(e) => setHistorique(e.target.checked)} />
          Carte ancienne, vendue avant ce logiciel (aucun encaissement aujourd'hui)
        </label>
        <Field label="Numero (laisser vide pour generer automatiquement)"><input value={numero} onChange={(e) => setNumero(e.target.value)} style={inputStyle} placeholder="Ex : CG-0001" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Montant (F CFA)"><input value={montant} onChange={(e) => setMontant(e.target.value.replace(/\D/g, ""))} style={inputStyle} /></Field>
          <Field label="Validite (optionnel)"><input type="date" value={dateValidite} onChange={(e) => setDateValidite(e.target.value)} style={inputStyle} /></Field>
        </div>
        {!historique && (
          <Field label="Mode de paiement reçu">
            <select value={modePaiement} onChange={(e) => setModePaiement(e.target.value)} style={inputStyle}>
              {MODES_PAIEMENT.filter((m) => m.id !== "bon_achat" && m.id !== "avoir").map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
            <ChoixBanque mode={modePaiement} value={banqueCarte} onChange={setBanqueCarte} />
          </Field>
        )}
        <p className="text-xs mt-2" style={{ color: "#6B5D52" }}>
          {historique
            ? "Carte enregistrée sans impact sur la caisse — ni encaissement, ni sortie de stock comptée aujourd'hui."
            : <>Boutique : <strong>{boutique}</strong> — ce montant sera compté dans le chiffre d'affaires du jour.</>}
        </p>
        <button onClick={creer} className="mt-4 flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC" }}><Plus size={16} /> Creer la carte</button>
      </div>
      )}

      <CartesCadeauxListeSection estAdmin={estAdmin} cartes={cartes} onCorrige={load} />
    </div>
  );
}

function CartesCadeauxListeSection({ estAdmin, cartes, onCorrige }) {
  const [recherche, setRecherche] = useState("");
  const [filtreStatut, setFiltreStatut] = useState("tous"); // "tous" | "disponible" | "utilisee" | "historique"
  const [filtreMontant, setFiltreMontant] = useState("");
  const [creeeDu, setCreeeDu] = useState("");
  const [creeeAu, setCreeeAu] = useState("");
  const jourCreation = (c) => (c.createdAt ? new Date(c.createdAt).toLocaleDateString("sv-SE") : "");

  const corriger = async (c) => {
    try { await api.bonsValeur.marquerHistorique(c.id); onCorrige(); } catch (e) { alert(e.message); }
  };
  const supprimer = async (c) => {
    try { await api.bonsValeur.remove(c.id); onCorrige(); } catch (e) { alert(e.message); }
  };

  const montantsDisponibles = [...new Set(cartes.map((c) => c.montant))].sort((a, b) => a - b);

  const cartesFiltrees = cartes.filter((c) => {
    if (recherche.trim() && !c.numero.toLowerCase().includes(recherche.trim().toLowerCase())) return false;
    if (filtreMontant && c.montant !== Number(filtreMontant)) return false;
    if (creeeDu && jourCreation(c) < creeeDu) return false;
    if (creeeAu && jourCreation(c) > creeeAu) return false;
    if (filtreStatut === "disponible" && c.utilisee) return false;
    if (filtreStatut === "utilisee" && !c.utilisee) return false;
    if (filtreStatut === "historique" && c.modePaiement) return false;
    return true;
  });
  // Liste imprimable de ce qui est affiché (ex. cartes « Historiques » + « Disponibles » à contrôler sur les carnets) : colonne « Vérifiée » à cocher à la main.
  const imprimerCartes = () => {
    const esc = (t) => String(t ?? "").replace(/[&<>]/g, (x) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[x]));
    const lignes = cartesFiltrees.map((c) => `<tr><td>${esc(c.numero)}</td><td style="text-align:right">${fmt(c.montant)} F</td><td>${esc(c.client ? c.client.nomPrenoms : "Client inconnu")}</td><td>Créée le ${c.createdAt ? new Date(c.createdAt).toLocaleDateString("fr-FR") : "—"} · ${c.dateValidite ? new Date(c.dateValidite).toLocaleDateString("fr-FR") : "Sans expiration"}${c.modePaiement ? "" : " · Historique"}</td><td>${c.utilisee ? "Utilisée" : "Disponible"}</td><td class="v"></td></tr>`).join("");
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(`<html><head><title>Cartes cadeaux</title><style>body{font-family:Arial,sans-serif;font-size:12px;margin:24px}h1{font-size:16px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #999;padding:5px 7px;text-align:left}.v{width:70px}</style></head><body><h1>La Pointure Españole — Cartes cadeaux (${filtreStatut === "tous" ? "toutes" : filtreStatut === "disponible" ? "disponibles" : filtreStatut === "utilisee" ? "utilisées" : "historiques"})</h1><p>Édité le ${new Date().toLocaleDateString("fr-FR")} · ${cartesFiltrees.length} carte(s) · total ${fmt(cartesFiltrees.reduce((t, c) => t + c.montant, 0))} F</p><table><thead><tr><th>N° carte</th><th>Montant</th><th>Cliente</th><th>Validité</th><th>État</th><th>Vérifiée</th></tr></thead><tbody>${lignes}</tbody></table><script>window.onload=function(){window.print()}<\/script></body></html>`);
    w.document.close();
  };

  return (
    <div>
      <div className="flex gap-2 mb-3 flex-wrap">
        <div className="relative max-w-xs flex-1" style={{ minWidth: "200px" }}>
          <input value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Rechercher par numéro…" style={{ ...inputStyle, marginTop: 0, paddingLeft: "30px", width: "100%" }} />
          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2" color="#6B5D52" />
        </div>
        <select value={filtreMontant} onChange={(e) => setFiltreMontant(e.target.value)} style={{ ...inputStyle, marginTop: 0, width: "auto" }}>
          <option value="">Tous les montants</option>
          {montantsDisponibles.map((m) => <option key={m} value={m}>{fmt(m)} F</option>)}
        </select>
        <label className="text-xs flex items-center gap-1" style={{ color: "#6B5D52" }}>Créée du
          <input type="date" value={creeeDu} onChange={(e) => setCreeeDu(e.target.value)} style={{ ...inputStyle, marginTop: 0, width: "auto" }} />
        </label>
        <label className="text-xs flex items-center gap-1" style={{ color: "#6B5D52" }}>au
          <input type="date" value={creeeAu} onChange={(e) => setCreeeAu(e.target.value)} style={{ ...inputStyle, marginTop: 0, width: "auto" }} />
        </label>
        {(creeeDu || creeeAu) && <button onClick={() => { setCreeeDu(""); setCreeeAu(""); }} className="text-xs px-2 py-1 rounded-lg" style={{ border: "1px solid #DDD3C4", color: "#6B5D52" }}>Effacer les dates</button>}
      </div>
      <div className="flex gap-2 mb-4">
        {[["tous", "Toutes"], ["disponible", "Disponibles"], ["utilisee", "Utilisées"], ["historique", "Historiques"]].map(([id, label]) => (
          <button key={id} onClick={() => setFiltreStatut(id)} className="text-xs px-3 py-1.5 rounded-full font-medium" style={filtreStatut === id ? { background: "#8C3B2E", color: "#FBF3EC" } : { border: "1px solid #DDD3C4", color: "#6B5D52" }}>{label}</button>
        ))}
      </div>
      {estAdmin && cartesFiltrees.length > 0 && (
        <div className="flex items-center justify-between mb-3 text-xs" style={{ color: "#6B5D52" }}>
          <span>{cartesFiltrees.length} carte(s) · total {fmt(cartesFiltrees.reduce((t, c) => t + c.montant, 0))} F</span>
          <button onClick={imprimerCartes} className="px-3 py-1.5 rounded-lg" style={{ border: "1px solid #DDD3C4" }}>Imprimer cette liste</button>
        </div>
      )}
      <div className="space-y-2">
        {cartesFiltrees.length === 0 && <p className="text-sm" style={{ color: "#6B5D52" }}>Aucune carte ne correspond à cette recherche.</p>}
        {cartesFiltrees.map((c) => (
          <div key={c.id} className="flex items-center justify-between rounded-lg px-4 py-3" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
            <div>
              <p className="font-mono text-sm font-medium">{c.numero}</p>
              <p className="text-xs" style={{ color: "#6B5D52" }}>
                {c.client ? `${c.client.nomPrenoms}${c.client.telephone ? ` · ${c.client.telephone}` : " · téléphone non renseigné"}` : "Client inconnu"}
              </p>
              <p className="text-xs" style={{ color: "#6B5D52" }}>{c.createdAt ? `Créée le ${new Date(c.createdAt).toLocaleDateString("fr-FR")} · ` : ""}{c.dateValidite ? `Expire le ${new Date(c.dateValidite).toLocaleDateString("fr-FR")}` : "Sans expiration"}{!c.modePaiement ? " · Historique" : ""}</p>
            </div>
            <div className="flex items-center gap-3">
              <div className="text-right">
                <p className="font-mono text-sm">{fmt(c.montant)} F</p>
                <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: c.utilisee ? "#FBEAE7" : "#E9F0EA", color: c.utilisee ? "#B04A3B" : "#3F6B4A" }}>{c.utilisee ? "Utilisee" : "Disponible"}</span>
              </div>
              {estAdmin && c.modePaiement && (
                <button onClick={() => { if (window.confirm(`Marquer ${c.numero} comme carte historique ? Elle sera retirée du chiffre d'affaires du jour où elle a été créée.`)) corriger(c); }} className="text-xs px-2 py-1 rounded-lg" style={{ border: "1px solid #DDD3C4", color: "#6B5D52" }}>Marquer historique</button>
              )}
              {estAdmin && !c.utilisee && !c.origineVenteId && (
                <button onClick={() => { if (window.confirm(`Supprimer définitivement la carte ${c.numero} ? Cette action est irréversible.`)) supprimer(c); }} className="text-xs px-2 py-1 rounded-lg" style={{ border: "1px solid #B04A3B", color: "#B04A3B" }}>Supprimer</button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function AvoirsSection() {
  const [avoirs, setAvoirs] = useState([]);
  const [error, setError] = useState("");

  const load = useCallback(async () => { try { setAvoirs(await api.bonsValeur.list("AVOIR")); } catch (e) { setError(e.message); } }, []);
  useEffect(() => { load(); }, [load]);

  return (
    <div>
      {error && <p className="text-sm mb-4 px-3 py-2 rounded-lg" style={{ background: "#FBEAE7", color: "#8C3B2E" }}>{error}</p>}
      <p className="text-sm mb-4" style={{ color: "#6B5D52" }}>Les avoirs sont generes automatiquement lors d'un retour — cette liste est en lecture seule.</p>
      <div className="space-y-2">
        {avoirs.length === 0 && <p className="text-sm" style={{ color: "#6B5D52" }}>Aucun avoir pour le moment.</p>}
        {avoirs.map((a) => (
          <div key={a.id} className="flex items-center justify-between rounded-lg px-4 py-3" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
            <div>
              <p className="font-mono text-sm font-medium">{a.numero}</p>
              <p className="text-xs" style={{ color: "#6B5D52" }}>
                {a.client ? `${a.client.nomPrenoms}${a.client.telephone ? ` · ${a.client.telephone}` : " · téléphone non renseigné"}` : "Client inconnu"}
              </p>
              <p className="text-xs" style={{ color: "#6B5D52" }}>{a.dateValidite ? `Valide jusqu'au ${new Date(a.dateValidite).toLocaleDateString("fr-FR")}` : "Sans expiration"}</p>
            </div>
            <div className="text-right">
              <p className="font-mono text-sm">{fmt(a.montant)} F</p>
              {(() => { const expire = !a.utilisee && avoirExpire(a.dateValidite); return <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: a.utilisee ? "#FBEAE7" : expire ? "#F1EDE6" : "#E9F0EA", color: a.utilisee ? "#B04A3B" : expire ? "#6B5D52" : "#3F6B4A" }}>{a.utilisee ? "Utilise" : expire ? "Expire" : "Disponible"}</span>; })()}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// Un avoir « valable jusqu'au 15/12 » reste utilisable toute la journée du 15/12 (même règle que le serveur).
const avoirExpire = (dateValidite) => { if (!dateValidite) return false; const d = new Date(dateValidite); return Date.now() >= Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) + 86400000; };

// Regroupe les ventes à crédit par cliente (une seule ligne par fiche, toutes boutiques confondues) : total des crédits, total versé,
// reste à payer. Deux fiches différentes au même nom, toutes deux avec un crédit en cours, sont signalées « possible doublon ».
const nomSansAccent = (n) => String(n || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
function regrouperCreditsParCliente(ventes) {
  const groupes = new Map();
  for (const v of ventes) {
    const cle = v.client?.id || `inconnu-${v.id}`;
    const g = groupes.get(cle) || { cle, client: v.client || null, nom: v.client?.nomPrenoms || "Client inconnu", telephone: v.client?.telephone || null, ventes: [], total: 0, paye: 0, reste: 0, boutiques: new Set(), dernierAchat: null };
    g.ventes.push(v); g.total += v.total; g.paye += v.totalPaye; g.reste += v.resteAPayer; g.boutiques.add(v.boutique);
    if (!g.dernierAchat || new Date(v.date) > new Date(g.dernierAchat)) g.dernierAchat = v.date;
    groupes.set(cle, g);
  }
  const liste = [...groupes.values()];
  const parNom = new Map();
  for (const g of liste) { if (!g.client) continue; const k = nomSansAccent(g.nom); parNom.set(k, (parNom.get(k) || 0) + 1); }
  for (const g of liste) g.doublon = !!g.client && parNom.get(nomSansAccent(g.nom)) > 1;
  return liste.sort((a, b) => b.reste - a.reste);
}

function CreditSection({ estAdmin, onDone }) {
  const { fonctions: fonctionsCredit } = useAuth();
  const [controleReg, setControleReg] = useState(false);
  const [ventesCredit, setVentesCredit] = useState([]);
  const [boutiqueFiltre, setBoutiqueFiltre] = useState("");
  const [chargement, setChargement] = useState(true);
  const [venteSel, setVenteSel] = useState(null);
  const [mode, setMode] = useState("especes");
  const [banque, setBanque] = useState("");
  const [montant, setMontant] = useState("");
  const [carteNumero, setCarteNumero] = useState("");
  const [error, setError] = useState("");
  const [succes, setSucces] = useState("");
  const [recuReglement, setRecuReglement] = useState(null);
  const [vue, setVue] = useState("cliente"); // « cliente » (une ligne par cliente) ou « vente » (une ligne par achat)
  const [ouverts, setOuverts] = useState({});

  const chargerCredits = useCallback(async () => {
    setChargement(true);
    try {
      setVentesCredit(await api.ventes.creditListe(boutiqueFiltre ? { boutique: boutiqueFiltre } : {}));
    } catch (e) { setError(e.message); } finally { setChargement(false); }
  }, [boutiqueFiltre]);
  useEffect(() => { chargerCredits(); }, [chargerCredits]);

  // Recherche : nom de la cliente (sans accents ni majuscules), numéro de téléphone ou numéro de reçu.
  const [rechercheCredit, setRechercheCredit] = useState("");
  const qCredit = nomSansAccent(rechercheCredit);
  const qChiffres = rechercheCredit.replace(/\D/g, "");
  const ventesAffichees = !qCredit ? ventesCredit : ventesCredit.filter((v) =>
    nomSansAccent(v.client?.nomPrenoms).includes(qCredit) || nomSansAccent(v.numero).includes(qCredit) ||
    (qChiffres.length >= 3 && String(v.client?.telephone || "").replace(/\D/g, "").includes(qChiffres)));
  const nonSoldees = ventesAffichees.filter((v) => v.resteAPayer > 0);
  const soldees = ventesAffichees.filter((v) => v.resteAPayer <= 0);
  // Une cliente apparaît dans « non soldées » dès qu'un de ses achats à crédit a un reste à payer ; on lui montre alors tous ses crédits.
  const clientesNonSoldees = regrouperCreditsParCliente(ventesAffichees).filter((g) => g.reste > 0);
  const ouvrirReglement = (v) => {
    setVenteSel(v);
    setMontant(v.resteAPayer);
    setMode("especes");
    setCarteNumero("");
    setError("");
    setSucces("");
  };

  const enregistrerReglement = async () => {
    if (!montant || Number(montant) <= 0) { setError("Le montant doit etre positif."); return; }
    if (mode === "carte" && fonctionsCredit.banquesCarte && !banque) { setError("Paiement par carte : choisis la banque (BGFI, GT Bank…)."); return; }
    try {
      const resultat = await api.ventes.reglement(venteSel.id, {
        mode, montant: Number(montant), banque: mode === "carte" ? banque : undefined, carteNumero: (mode === "bon_achat" || mode === "avoir") ? carteNumero : undefined,
      });
      setRecuReglement(resultat);
      setVenteSel(null);
      chargerCredits();
      onDone();
    } catch (e) { setError(e.message); }
  };

  return (
    <div>
      {succes && <p className="text-sm mb-4 px-3 py-2 rounded-lg" style={{ background: "#E9F0EA", color: "#3F6B4A" }}>{succes}</p>}
      {estAdmin && (
        <div className="flex gap-2 mb-5">
          {[["", "Toutes les boutiques"], ["Angré", "Angré"], ["Koumassi", "Koumassi"]].map(([val, label]) => (
            <button key={val || "toutes"} onClick={() => setBoutiqueFiltre(val)} className="px-3 py-1.5 rounded-full text-xs font-medium"
              style={boutiqueFiltre === val ? { background: "#2B2320", color: "#FBF3EC" } : { background: "transparent", color: "#6B5D52", border: "1px solid #DDD3C4" }}>
              {label}
            </button>
          ))}
        </div>
      )}
      {chargement && <p className="text-sm" style={{ color: "#6B5D52" }}>Chargement…</p>}
      <div className="relative mb-3 max-w-md">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: "#6B5D52" }} />
        <input value={rechercheCredit} onChange={(e) => setRechercheCredit(e.target.value)} placeholder="Rechercher une cliente (nom, téléphone ou n° de reçu)"
          style={{ ...inputStyle, marginTop: 0, paddingLeft: 36 }} />
      </div>
      <div className="flex gap-2 mb-4">
        {[["cliente", "Par cliente"], ["vente", "Par achat"]].map(([val, label]) => (
          <button key={val} onClick={() => setVue(val)} className="px-3 py-1.5 rounded-full text-xs font-medium"
            style={vue === val ? { background: "#8C3B2E", color: "#FBF3EC" } : { background: "transparent", color: "#6B5D52", border: "1px solid #DDD3C4" }}>
            {label}
          </button>
        ))}
      </div>
      {!chargement && (
        <div className="rounded-2xl p-3 sm:p-4 mb-4 max-w-md" style={{ background: "#FBEAE7", border: "1px solid #E8C2BA" }}>
          <p className="text-xs" style={{ color: "#8C3B2E" }}>Total des crédits à encaisser</p>
          {(boutiqueFiltre || rechercheCredit) && <p className="text-xs" style={{ color: "#6B5D52" }}>{[boutiqueFiltre, rechercheCredit ? "selon la recherche" : ""].filter(Boolean).join(" · ")}</p>}
          <p className="font-display text-xl sm:text-2xl font-semibold whitespace-nowrap my-1" style={{ color: "#8C3B2E" }}>{fmt(nonSoldees.reduce((t, v) => t + v.resteAPayer, 0))} F</p>
          <div className="text-xs space-y-0.5 pt-2" style={{ color: "#6B5D52", borderTop: "1px solid #E8C2BA" }}>
            {[
              ["Clientes", clientesNonSoldees.length],
              ["Achats non soldés", nonSoldees.length],
              ["Vendu à crédit", `${fmt(nonSoldees.reduce((t, v) => t + v.total, 0))} F`],
              ["Déjà versé", `${fmt(nonSoldees.reduce((t, v) => t + v.totalPaye, 0))} F`],
            ].map(([libelle, valeur]) => (
              <div key={libelle} className="flex justify-between gap-3"><span>{libelle}</span><span className="font-medium whitespace-nowrap">{valeur}</span></div>
            ))}
          </div>
        </div>
      )}
      {!chargement && <p className="font-display font-semibold mb-3">Non soldees ({vue === "cliente" ? `${clientesNonSoldees.length} cliente(s) · ${nonSoldees.length} achat(s)` : nonSoldees.length})</p>}

      {vue === "cliente" && (
        <div className="space-y-2 mb-6">
          {clientesNonSoldees.length === 0 && <p className="text-sm" style={{ color: "#6B5D52" }}>{rechercheCredit ? "Aucune cliente ne correspond a cette recherche." : "Aucune vente a credit en attente de reglement."}</p>}
          {clientesNonSoldees.map((g) => {
            const ouvert = !!ouverts[g.cle];
            return (
              <div key={g.cle} className="rounded-xl" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
                <button type="button" onClick={() => setOuverts({ ...ouverts, [g.cle]: !ouvert })} className="w-full flex items-center justify-between p-4 flex-wrap gap-2 text-left">
                  <div>
                    <p className="text-sm font-medium">{g.nom}{g.doublon && <span className="ml-2 text-xs px-2 py-0.5 rounded-full" style={{ background: "#FBF1DC", color: "#8A6A1F" }}>Possible doublon : une autre fiche porte le même nom</span>}</p>
                    <p className="text-xs" style={{ color: "#6B5D52" }}>{g.telephone ? `${g.telephone} · ` : ""}{g.ventes.length} achat(s) a credit · {[...g.boutiques].join(" + ")} · dernier achat {new Date(g.dernierAchat).toLocaleDateString("fr-FR")}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs" style={{ color: "#6B5D52" }}>Total {fmt(g.total)} F · Verse {fmt(g.paye)} F</p>
                    <p className="text-sm font-semibold" style={{ color: "#B04A3B" }}>Reste {fmt(g.reste)} F {ouvert ? "▲" : "▼"}</p>
                  </div>
                </button>
                {ouvert && (
                  <div className="px-4 pb-4 space-y-2" style={{ borderTop: "1px solid #EFE7D9" }}>
                    {g.ventes.filter((v) => v.resteAPayer > 0 || true).map((v) => (
                      <div key={v.id} className="pt-3">
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <div>
                            <p className="font-mono text-sm font-medium">{v.numero}</p>
                            <p className="text-xs" style={{ color: "#6B5D52" }}>{new Date(v.date).toLocaleDateString("fr-FR")} · {v.boutique} · Total {fmt(v.total)} F · Verse {fmt(v.totalPaye)} F</p>
                          </div>
                          <div className="flex items-center gap-3">
                            <p className="text-sm font-semibold" style={{ color: v.resteAPayer > 0 ? "#B04A3B" : "#3F6B4A" }}>{v.resteAPayer > 0 ? `Reste ${fmt(v.resteAPayer)} F` : "Soldee"}</p>
                            {v.resteAPayer > 0 && <button onClick={() => ouvrirReglement(v)} className="px-3 py-1.5 rounded-lg text-xs font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC" }}>Enregistrer un reglement</button>}
                          </div>
                        </div>
                        {(v.paiements || []).length > 0 && (
                          <p className="text-xs mt-1" style={{ color: "#6B5D52" }}>Versements : {v.paiements.map((p) => `${fmt(p.montant)} F${p.createdAt ? ` (${new Date(p.createdAt).toLocaleDateString("fr-FR")})` : ""}`).join(" · ")}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

        <div className="space-y-2 mb-6" style={vue === "cliente" ? { display: "none" } : undefined}>
        {nonSoldees.length === 0 && <p className="text-sm" style={{ color: "#6B5D52" }}>{rechercheCredit ? "Aucune cliente ne correspond a cette recherche." : "Aucune vente a credit en attente de reglement."}</p>}
        {nonSoldees.map((v) => (
          <div key={v.id} className="flex items-center justify-between rounded-xl p-4 flex-wrap gap-2" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
            <div>
              <p className="font-mono text-sm font-medium">{v.numero}</p>
              <p className="text-xs" style={{ color: "#6B5D52" }}>{v.client?.nomPrenoms || "Client inconnu"} · {new Date(v.date).toLocaleDateString("fr-FR")} · {v.boutique}</p>
            </div>
            <div className="flex items-center gap-4">
              <div className="text-right">
                <p className="text-xs" style={{ color: "#6B5D52" }}>Total {fmt(v.total)} F · Paye {fmt(v.totalPaye)} F</p>
                <p className="text-sm font-semibold" style={{ color: "#B04A3B" }}>Reste {fmt(v.resteAPayer)} F</p>
              </div>
              <button onClick={() => ouvrirReglement(v)} className="px-3 py-1.5 rounded-lg text-xs font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC" }}>Enregistrer un reglement</button>
            </div>
          </div>
        ))}
      </div>

      <p className="font-display font-semibold mb-3">Soldees ({soldees.length})</p>
      <div className="space-y-2">
        {soldees.map((v) => (
          <div key={v.id} className="flex items-center justify-between rounded-xl p-4 flex-wrap gap-2" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
            <div>
              <p className="font-mono text-sm font-medium">{v.numero}</p>
              <p className="text-xs" style={{ color: "#6B5D52" }}>{v.client?.nomPrenoms || "Client inconnu"} · {new Date(v.date).toLocaleDateString("fr-FR")} · {v.boutique}</p>
            </div>
            <p className="text-sm font-semibold" style={{ color: "#3F6B4A" }}>Soldee · {fmt(v.total)} F</p>
          </div>
        ))}
      </div>

      {venteSel && (
        <div className="fixed inset-0 flex items-center justify-center p-4 z-10" style={{ background: "rgba(43,35,32,0.45)" }}>
          <div className="rounded-xl p-6 max-w-sm w-full" style={{ background: "#FFFDF9" }}>
            <div className="flex items-center justify-between mb-4">
              <p className="font-display font-semibold">Reglement — {venteSel.numero}</p>
              <button onClick={() => setVenteSel(null)}><X size={18} color="#6B5D52" /></button>
            </div>
            {error && <p className="text-sm mb-3 px-3 py-2 rounded-lg" style={{ background: "#FBEAE7", color: "#8C3B2E" }}>{error}</p>}
            <p className="text-xs mb-3" style={{ color: "#6B5D52" }}>Reste a payer : {fmt(venteSel.resteAPayer)} F</p>
            <Field label="Mode de paiement">
              <select value={mode} onChange={(e) => { const m = e.target.value; setMode(m); if (m === "bon_achat" || m === "avoir") setMontant(""); else setMontant(venteSel.resteAPayer); }} style={inputStyle}>
                {MODES_PAIEMENT.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
              </select>
              <ChoixBanque mode={mode} value={banque} onChange={setBanque} />
            </Field>
            <Field label="Montant (F CFA)">
              <input type="number" min="0" max={venteSel.resteAPayer} value={montant} onChange={(e) => setMontant(e.target.value)} style={inputStyle} />
            </Field>
            {(mode === "bon_achat" || mode === "avoir") && (
              <Field label={mode === "avoir" ? "Numero de l'avoir" : "Numero de la carte cadeau"}>
                <input value={carteNumero} onChange={(e) => setCarteNumero(e.target.value)} onBlur={async () => {
                  if (!carteNumero.trim()) return;
                  try { const bon = await api.bonsValeur.verifier(carteNumero.trim()); setMontant(Math.min(bon.montant, venteSel.resteAPayer)); } catch (e) { /* le message d'erreur sortira a la validation */ }
                }} style={inputStyle} />
              </Field>
            )}
            <button onClick={() => { if (!montant || Number(montant) <= 0) { setError("Le montant doit etre positif."); return; } if (mode === "carte" && fonctionsCredit.banquesCarte && !banque) { setError("Paiement par carte : choisis la banque (BGFI, GT Bank…)."); return; } if (fonctionsCredit.controlePaiements) { setError(""); setControleReg(true); } else enregistrerReglement(); }} className="mt-4 w-full px-4 py-2.5 rounded-lg text-sm font-medium" style={{ background: "#3F6B4A", color: "#F3F7F3" }}>Valider le reglement</button>
          </div>
          {controleReg && (
            <ControleReglement titre={`Règlement de la vente ${venteSel.numero}`} mode={mode} montant={montant} resteApres={Math.max(0, venteSel.resteAPayer - (Number(montant) || 0))}
              onChangerMode={(m) => setMode(m)} banque={banque} onChangerBanque={setBanque} onRetour={() => setControleReg(false)} onConfirmer={() => { setControleReg(false); enregistrerReglement(); }} />
          )}
        </div>
      )}

      {recuReglement && <RecuReglementModal recu={recuReglement} onClose={() => setRecuReglement(null)} />}
    </div>
  );
}

function RecuReglementModal({ recu, onClose }) {
  const infos = INFOS_BOUTIQUE[recu.venteBoutique] || {};
  const modeLabel = MODES_PAIEMENT.find((m) => m.id === recu.paiement.mode)?.label || recu.paiement.mode;
  return (
    <div className="fixed inset-0 flex items-center justify-center p-4 z-10" style={{ background: "rgba(43,35,32,0.45)" }}>
      <div className="print-area rounded-xl p-6 max-w-sm w-full max-h-[90vh] overflow-y-auto" style={{ background: "#FFFDF9", fontFamily: "'IBM Plex Mono', monospace" }}>
        <div className="flex items-center justify-between mb-4 no-print"><p className="font-display font-semibold">Reçu de règlement</p><button onClick={onClose}><X size={18} color="#6B5D52" /></button></div>

        <div className="text-center mb-3">
          <p className="font-display font-bold text-sm leading-tight">{infos.nom}</p>
          <p className="font-display font-bold text-sm leading-tight">{infos.ligne2}</p>
          <p className="text-xs mt-1" style={{ color: "#6B5D52" }}>{infos.adresse}</p>
          <p className="text-xs" style={{ color: "#6B5D52" }}>{infos.telephone}</p>
        </div>
        <div style={{ borderTop: "1px dashed #DDD3C4" }} className="my-2" />

        <p className="text-center font-display text-lg font-semibold">RÈGLEMENT DE CRÉDIT</p>
        <p className="text-center text-xs mb-4" style={{ color: "#6B5D52" }}>{new Date().toLocaleString("fr-FR")} · {recu.venteBoutique}</p>

        <div className="text-xs mb-2" style={{ color: "#6B5D52" }}>Vente d'origine : {recu.venteNumero}</div>
        {recu.clientNom && <div className="text-xs mb-3" style={{ color: "#6B5D52" }}>Client : {recu.clientNom}</div>}

        <div style={{ borderTop: "1px dashed #DDD3C4", borderBottom: "1px dashed #DDD3C4" }} className="py-3 space-y-2">
          <div className="flex justify-between text-sm"><span>Total de la vente</span><span>{fmt(recu.totalVente)} F</span></div>
          <div className="flex justify-between text-sm font-semibold" style={{ color: "#3F6B4A" }}><span>Montant réglé aujourd'hui</span><span>{fmt(recu.paiement.montant)} F</span></div>
          <div className="flex justify-between text-xs" style={{ color: "#6B5D52" }}><span>Mode de paiement</span><span>{modeLabel}</span></div>
        </div>

        <div className="flex justify-between font-semibold mt-3 text-sm" style={{ color: recu.resteApres > 0 ? "#B04A3B" : "#3F6B4A" }}>
          <span>{recu.resteApres > 0 ? "RESTE À PAYER" : "SOLDÉ"}</span>
          <span>{fmt(Math.max(0, recu.resteApres))} F</span>
        </div>

        <div style={{ borderTop: "1px dashed #DDD3C4" }} className="mt-3 pt-3">
          <p className="text-xs text-center whitespace-pre-line leading-relaxed" style={{ color: "#6B5D52" }}>{MESSAGE_FIN_TICKET}</p>
        </div>

        <button onClick={() => window.print()} className="no-print w-full mt-5 flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC", fontFamily: "'Inter', sans-serif" }}><Printer size={15} /> Imprimer</button>
      </div>
    </div>
  );
}

function CreancesHistoriquesSection({ boutique, clients, estAdmin, onDone }) {
  const { fonctions: fonctionsCreance } = useAuth();
  const [controleReg, setControleReg] = useState(false);
  const [creances, setCreances] = useState([]);
  const [chargement, setChargement] = useState(true);
  const [error, setError] = useState("");

  const [formOuvert, setFormOuvert] = useState(false);
  const [clientId, setClientId] = useState("");
  const [clientSearch, setClientSearch] = useState("");
  const [montantTotal, setMontantTotal] = useState("");
  const [montantDejaPaye, setMontantDejaPaye] = useState("");
  const [note, setNote] = useState("");

  const [creanceSel, setCreanceSel] = useState(null);
  const [mode, setMode] = useState("especes");
  const [montant, setMontant] = useState("");
  const [recu, setRecu] = useState(null);

  const load = useCallback(async () => {
    setChargement(true);
    try { setCreances(await api.creancesHistoriques.list({ boutique })); } catch (e) { setError(e.message); } finally { setChargement(false); }
  }, [boutique]);
  useEffect(() => { load(); }, [load]);

  const nonSoldees = creances.filter((c) => c.resteAPayer > 0);
  const soldees = creances.filter((c) => c.resteAPayer <= 0);

  const creer = async () => {
    if (!clientId) { setError("Choisis un client."); return; }
    if (!montantTotal) { setError("Le montant total est obligatoire."); return; }
    try {
      await api.creancesHistoriques.create({
        clientId, boutique, montantTotal: Number(montantTotal),
        montantDejaPaye: Number(montantDejaPaye) || 0, note,
      });
      setClientId(""); setClientSearch(""); setMontantTotal(""); setMontantDejaPaye(""); setNote(""); setFormOuvert(false);
      setError(""); load();
    } catch (e) { setError(e.message); }
  };

  const ouvrirReglement = (c) => {
    setCreanceSel(c);
    setMontant(c.resteAPayer);
    setMode("especes");
    setError("");
  };

  const enregistrerReglement = async () => {
    if (!montant || Number(montant) <= 0) { setError("Le montant doit etre positif."); return; }
    try {
      const resultat = await api.creancesHistoriques.reglement(creanceSel.id, { montant: Number(montant), mode, boutique });
      setRecu({ ...resultat, boutique });
      setCreanceSel(null);
      onDone?.();
      load();
    } catch (e) { setError(e.message); }
  };

  return (
    <div>
      {error && <p className="text-sm mb-4 px-3 py-2 rounded-lg" style={{ background: "#FBEAE7", color: "#8C3B2E" }}>{error}</p>}

      {estAdmin && (
        <div className="mb-6">
          {!formOuvert ? (
            <button onClick={() => setFormOuvert(true)} className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC" }}><Plus size={16} /> Ajouter une ancienne créance</button>
          ) : (
            <div className="rounded-xl p-5 max-w-md" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
              <p className="font-display font-semibold mb-3">Nouvelle créance historique</p>
              <Field label="Client">
                {clientId ? (
                  <div className="flex items-center justify-between mt-1 px-3 py-2 rounded-lg" style={{ background: "#F1E9DC" }}>
                    <span className="text-sm">{clients.find((c) => c.id === clientId)?.nomPrenoms}</span>
                    <button onClick={() => { setClientId(""); setClientSearch(""); }} style={{ color: "#B04A3B" }}><X size={14} /></button>
                  </div>
                ) : (
                  <div className="relative mt-1">
                    <input value={clientSearch} onChange={(e) => setClientSearch(e.target.value)} style={{ ...inputStyle, marginTop: 0, paddingLeft: "30px" }} placeholder="Rechercher…" />
                    <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2" color="#6B5D52" />
                    {clientSearch.trim() && (
                      <div className="absolute z-10 w-full mt-1 rounded-lg overflow-hidden max-h-40 overflow-y-auto" style={{ background: "#FFFFFF", border: "1px solid #DDD3C4" }}>
                        {clients.filter((c) => c.nomPrenoms.toLowerCase().includes(clientSearch.toLowerCase())).slice(0, 6).map((c) => (
                          <button key={c.id} onClick={() => { setClientId(c.id); setClientSearch(""); }} className="w-full text-left px-3 py-2 text-sm" style={{ background: "#FFFFFF" }}>{c.nomPrenoms}</button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Montant total de la dette (F CFA)"><input value={montantTotal} onChange={(e) => setMontantTotal(e.target.value.replace(/\D/g, ""))} style={inputStyle} /></Field>
                <Field label="Deja regle avant import (F CFA)"><input value={montantDejaPaye} onChange={(e) => setMontantDejaPaye(e.target.value.replace(/\D/g, ""))} style={inputStyle} /></Field>
              </div>
              <Field label="Note (optionnel)"><input value={note} onChange={(e) => setNote(e.target.value)} style={inputStyle} placeholder="Ex : reprise Abigescom" /></Field>
              <div className="flex gap-2 mt-4">
                <button onClick={() => setFormOuvert(false)} className="flex-1 px-4 py-2.5 rounded-lg text-sm font-medium" style={{ border: "1px solid #DDD3C4", color: "#6B5D52" }}>Annuler</button>
                <button onClick={creer} className="flex-1 px-4 py-2.5 rounded-lg text-sm font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC" }}>Enregistrer</button>
              </div>
            </div>
          )}
        </div>
      )}

      {chargement && <p className="text-sm" style={{ color: "#6B5D52" }}>Chargement...</p>}

      {!chargement && (
        <>
          <p className="font-display font-semibold mb-3">Non soldees ({nonSoldees.length})</p>
          <div className="space-y-2 mb-6">
            {nonSoldees.length === 0 && <p className="text-sm" style={{ color: "#6B5D52" }}>Aucune créance en attente.</p>}
            {nonSoldees.map((c) => (
              <div key={c.id} className="flex items-center justify-between rounded-xl p-4 flex-wrap gap-2" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
                <div>
                  <p className="font-medium text-sm">{c.client?.nomPrenoms || "Client inconnu"}</p>
                  <p className="text-xs" style={{ color: "#6B5D52" }}>{c.boutique}{c.note ? ` · ${c.note}` : ""}</p>
                </div>
                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <p className="text-xs" style={{ color: "#6B5D52" }}>Total {fmt(c.montantTotal)} F · Regle {fmt(c.totalRegle)} F</p>
                    <p className="text-sm font-semibold" style={{ color: "#B04A3B" }}>Reste {fmt(c.resteAPayer)} F</p>
                  </div>
                  <button onClick={() => ouvrirReglement(c)} className="px-3 py-1.5 rounded-lg text-xs font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC" }}>Enregistrer un reglement</button>
                </div>
              </div>
            ))}
          </div>

          <p className="font-display font-semibold mb-3">Soldees ({soldees.length})</p>
          <div className="space-y-2">
            {soldees.map((c) => (
              <div key={c.id} className="flex items-center justify-between rounded-xl p-4 flex-wrap gap-2" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
                <div>
                  <p className="font-medium text-sm">{c.client?.nomPrenoms || "Client inconnu"}</p>
                  <p className="text-xs" style={{ color: "#6B5D52" }}>{c.boutique}</p>
                </div>
                <p className="text-sm font-semibold" style={{ color: "#3F6B4A" }}>Soldee · {fmt(c.montantTotal)} F</p>
              </div>
            ))}
          </div>
        </>
      )}

      {creanceSel && (
        <div className="fixed inset-0 flex items-center justify-center p-4 z-10" style={{ background: "rgba(43,35,32,0.45)" }}>
          <div className="rounded-xl p-6 max-w-sm w-full" style={{ background: "#FFFDF9" }}>
            <div className="flex items-center justify-between mb-4">
              <p className="font-display font-semibold">Reglement — {creanceSel.client?.nomPrenoms}</p>
              <button onClick={() => setCreanceSel(null)}><X size={18} color="#6B5D52" /></button>
            </div>
            {error && <p className="text-sm mb-3 px-3 py-2 rounded-lg" style={{ background: "#FBEAE7", color: "#8C3B2E" }}>{error}</p>}
            <p className="text-xs mb-3" style={{ color: "#6B5D52" }}>Reste a payer : {fmt(creanceSel.resteAPayer)} F</p>
            <Field label="Mode de paiement">
              <select value={mode} onChange={(e) => setMode(e.target.value)} style={inputStyle}>
                {MODES_PAIEMENT.filter((m) => m.id !== "bon_achat" && m.id !== "avoir").map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
              </select>
            </Field>
            <Field label="Montant (F CFA)">
              <input type="number" min="0" max={creanceSel.resteAPayer} value={montant} onChange={(e) => setMontant(e.target.value)} style={inputStyle} />
            </Field>
            <button onClick={() => { if (!montant || Number(montant) <= 0) { setError("Le montant doit etre positif."); return; } if (fonctionsCreance.controlePaiements) { setError(""); setControleReg(true); } else enregistrerReglement(); }} className="mt-4 w-full px-4 py-2.5 rounded-lg text-sm font-medium" style={{ background: "#3F6B4A", color: "#F3F7F3" }}>Valider le reglement</button>
          </div>
          {controleReg && (
            <ControleReglement titre={"Règlement d'une créance historique"} mode={mode} montant={montant} resteApres={Math.max(0, creanceSel.resteAPayer - (Number(montant) || 0))}
              onChangerMode={(m) => setMode(m)} onRetour={() => setControleReg(false)} onConfirmer={() => { setControleReg(false); enregistrerReglement(); }} />
          )}
        </div>
      )}

      {recu && <CreanceRecuModal recu={recu} onClose={() => setRecu(null)} />}
    </div>
  );
}

function CreanceRecuModal({ recu, onClose }) {
  const infos = INFOS_BOUTIQUE[recu.boutique] || {};
  const modeLabel = MODES_PAIEMENT.find((m) => m.id === recu.reglement.mode)?.label || recu.reglement.mode;
  return (
    <div className="fixed inset-0 flex items-center justify-center p-4 z-10" style={{ background: "rgba(43,35,32,0.45)" }}>
      <div className="print-area rounded-xl p-6 max-w-sm w-full max-h-[90vh] overflow-y-auto" style={{ background: "#FFFDF9", fontFamily: "'IBM Plex Mono', monospace" }}>
        <div className="flex items-center justify-between mb-4 no-print"><p className="font-display font-semibold">Reçu de règlement</p><button onClick={onClose}><X size={18} color="#6B5D52" /></button></div>

        <div className="text-center mb-3">
          <p className="font-display font-bold text-sm leading-tight">{infos.nom}</p>
          <p className="font-display font-bold text-sm leading-tight">{infos.ligne2}</p>
          <p className="text-xs mt-1" style={{ color: "#6B5D52" }}>{infos.adresse}</p>
          <p className="text-xs" style={{ color: "#6B5D52" }}>{infos.telephone}</p>
        </div>
        <div style={{ borderTop: "1px dashed #DDD3C4" }} className="my-2" />

        <p className="text-center font-display text-lg font-semibold">RÈGLEMENT DE CRÉANCE</p>
        <p className="text-center text-xs mb-4" style={{ color: "#6B5D52" }}>{new Date().toLocaleString("fr-FR")} · {recu.boutique}</p>

        <div className="text-xs mb-3" style={{ color: "#6B5D52" }}>Client : {recu.clientNom}</div>

        <div style={{ borderTop: "1px dashed #DDD3C4", borderBottom: "1px dashed #DDD3C4" }} className="py-3 space-y-2">
          <div className="flex justify-between text-sm"><span>Montant total de la dette</span><span>{fmt(recu.montantTotal)} F</span></div>
          <div className="flex justify-between text-sm font-semibold" style={{ color: "#3F6B4A" }}><span>Montant réglé aujourd'hui</span><span>{fmt(recu.reglement.montant)} F</span></div>
          <div className="flex justify-between text-xs" style={{ color: "#6B5D52" }}><span>Mode de paiement</span><span>{modeLabel}</span></div>
        </div>

        <div className="flex justify-between font-semibold mt-3 text-sm" style={{ color: recu.resteApres > 0 ? "#B04A3B" : "#3F6B4A" }}>
          <span>{recu.resteApres > 0 ? "RESTE À PAYER" : "SOLDÉ"}</span>
          <span>{fmt(Math.max(0, recu.resteApres))} F</span>
        </div>

        <div style={{ borderTop: "1px dashed #DDD3C4" }} className="mt-3 pt-3">
          <p className="text-xs text-center whitespace-pre-line leading-relaxed" style={{ color: "#6B5D52" }}>{MESSAGE_FIN_TICKET}</p>
        </div>

        <button onClick={() => window.print()} className="no-print w-full mt-5 flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC", fontFamily: "'Inter', sans-serif" }}><Printer size={15} /> Imprimer</button>
      </div>
    </div>
  );
}
