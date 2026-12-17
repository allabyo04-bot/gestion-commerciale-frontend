import { useState, useEffect, useCallback } from "react";
import { ScrollText, Users as UsersIcon, Percent, Truck, MapPin } from "lucide-react";
import LieuxEtLivreurs from "./LieuxLivreursView.jsx";
import { api } from "../api.js";
import { fmt, FICHES_LIVRAISON_ACTIF } from "../constants.js";
import { ErrorBanner } from "../components/Shared.jsx";

const ACTION_LABELS = {
  PAIEMENT_MODE_CORRIGE: "Moyen de paiement corrigé",
  PAIEMENT_CORRIGE_AU_CONTROLE: "Moyen de paiement changé au contrôle",
  PAIEMENT_RETIRE: "Paiement retiré d'une vente à crédit",
  PRIX_MODIFIE: "Prix modifié",
  SUPPRESSION: "Suppression",
  CONNEXION: "Connexion",
  PIN_MODIFIE: "PIN modifié",
  ROLE_MODIFIE: "Rôle modifié",
  REPRISE_LIVRAISONS: "Reprise des livraisons",
  REPRISE_LIVRAISONS_ANNULEE: "Reprise annulée",
  CARTE_NON_RETENUE: "Carte de fidélité non retenue",
  ECART_STOCK_SIGNALE: "Écart de stock signalé",
  ECART_STOCK_CORRIGE: "Écart de stock corrigé",
  ECART_STOCK_REJETE: "Écart de stock rejeté",
  ARTICLES_REACTIVES: "Articles remis en vente",
  STOCK_VEILLE_REMIS_A_ZERO: "Stock des articles en veille remis à zéro",
  WHATSAPP_MODELES_SOUMIS: "Modèles WhatsApp soumis à Meta",
  STOCK_VEILLE_RESTAURE: "Stock des articles en veille remis en place (annulation)",
  COLLECTION_ATTRIBUEE: "Collection attribuée",
};
const ACTION_COLORS = {
  PAIEMENT_MODE_CORRIGE: { fg: "#A8823D", bg: "#FBF3E3" },
  PAIEMENT_CORRIGE_AU_CONTROLE: { fg: "#A8823D", bg: "#FBF3E3" },
  PAIEMENT_RETIRE: { fg: "#B04A3B", bg: "#F8E7E3" },
  PRIX_MODIFIE: { fg: "#A8823D", bg: "#FBF3E3" },
  SUPPRESSION: { fg: "#B04A3B", bg: "#FBEAE7" },
  CONNEXION: { fg: "#3F6B4A", bg: "#E9F0EA" },
  PIN_MODIFIE: { fg: "#6B5D52", bg: "#F1E9DC" },
  ROLE_MODIFIE: { fg: "#8C3B2E", bg: "#FBF3EC" },
  REPRISE_LIVRAISONS: { fg: "#3F6B4A", bg: "#E9F0EA" },
  REPRISE_LIVRAISONS_ANNULEE: { fg: "#B04A3B", bg: "#FBEAE7" },
  CARTE_NON_RETENUE: { fg: "#A8823D", bg: "#FBF3E3" },
  ECART_STOCK_SIGNALE: { fg: "#B04A3B", bg: "#FBEAE7" },
  ECART_STOCK_CORRIGE: { fg: "#3F6B4A", bg: "#E6F0E8" },
  ECART_STOCK_REJETE: { fg: "#6B5D52", bg: "#EFE8DB" },
};

function Onglets({ vue, setVue }) {
  const items = [
    ["JOURNAL", "Journal général", ScrollText],
    ["CLIENTS", "Fiches clients", UsersIcon],
    ["REMISES", "Remises par caissière", Percent],
    ...(FICHES_LIVRAISON_ACTIF ? [["LIVRAISONS", "Livraisons", Truck]] : []),
    ["LIEUX", "Lieux et livreurs", MapPin],
  ];
  return (
    <div className="flex gap-2 mb-5 flex-wrap">
      {items.map(([id, label, Icon]) => (
        <button key={id} type="button" onClick={() => setVue(id)}
          className="px-4 py-2 rounded-full text-sm font-medium flex items-center gap-1.5"
          style={vue === id ? { background: "#2B2320", color: "#FBF3EC" } : { background: "transparent", color: "#6B5D52", border: "1px solid #DDD3C4" }}>
          <Icon size={14} /> {label}
        </button>
      ))}
    </div>
  );
}

function FiltrePeriode({ dateDebut, setDateDebut, dateFin, setDateFin }) {
  return (
    <div className="flex flex-wrap items-end gap-3 mb-4">
      <div>
        <label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Du</label>
        <input type="date" value={dateDebut} onChange={(e) => setDateDebut(e.target.value)}
          className="px-3 py-1.5 rounded-lg text-sm" style={{ border: "1px solid #DDD3C4" }} />
      </div>
      <div>
        <label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Au</label>
        <input type="date" value={dateFin} onChange={(e) => setDateFin(e.target.value)}
          className="px-3 py-1.5 rounded-lg text-sm" style={{ border: "1px solid #DDD3C4" }} />
      </div>
    </div>
  );
}

export function JournalGeneral() {
  const [entrees, setEntrees] = useState(null);
  const [error, setError] = useState("");
  const [action, setAction] = useState("");
  const [dateDebut, setDateDebut] = useState("");
  const [dateFin, setDateFin] = useState("");

  const load = useCallback(async () => {
    try { setEntrees(await api.journalAudit.list({ action, dateDebut, dateFin })); }
    catch (e) { setError(e.message); }
  }, [action, dateDebut, dateFin]);
  useEffect(() => { load(); }, [load]);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <FiltrePeriode dateDebut={dateDebut} setDateDebut={setDateDebut} dateFin={dateFin} setDateFin={setDateFin} />
        <select value={action} onChange={(e) => setAction(e.target.value)}
          className="px-3 py-2 rounded-lg text-sm" style={{ border: "1px solid #DDD3C4" }}>
          <option value="">Toutes les actions</option>
          {Object.entries(ACTION_LABELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </div>
      {error && <ErrorBanner error={error} />}
      {entrees === null ? (
        <p className="text-sm" style={{ color: "#6B5D52" }}>Chargement...</p>
      ) : entrees.length === 0 ? (
        <p className="text-sm" style={{ color: "#6B5D52" }}>Rien à signaler pour cette période.</p>
      ) : (
        <div className="space-y-1.5">
          {entrees.map((e) => {
            const couleur = ACTION_COLORS[e.action] || { fg: "#6B5D52", bg: "#F1E9DC" };
            return (
              <div key={e.id} className="rounded-xl p-3 flex items-start justify-between gap-3 text-sm" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
                <div className="min-w-0">
                  <span className="text-xs px-2 py-0.5 rounded-full font-medium" style={{ background: couleur.bg, color: couleur.fg }}>
                    {ACTION_LABELS[e.action] || e.action}
                  </span>
                  <span className="ml-2">{e.cible}</span>
                  {e.detail && <span className="ml-1.5" style={{ color: "#6B5D52" }}>— {e.detail}</span>}
                  <div className="text-xs mt-1" style={{ color: "#6B5D52" }}>
                    Par {e.utilisateur?.prenom} {e.utilisateur?.nom}{e.boutique ? ` · ${e.boutique}` : ""}
                  </div>
                </div>
                <span className="text-xs shrink-0 whitespace-nowrap" style={{ color: "#6B5D52" }}>
                  {new Date(e.createdAt).toLocaleString("fr-FR")}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function FichesClients() {
  const [clients, setClients] = useState(null);
  const [error, setError] = useState("");
  const [dateDebut, setDateDebut] = useState("");
  const [dateFin, setDateFin] = useState("");
  const [sansTelephoneUniquement, setSansTelephoneUniquement] = useState(false);

  const load = useCallback(async () => {
    try { setClients(await api.journalAudit.fichesClients({ dateDebut, dateFin })); }
    catch (e) { setError(e.message); }
  }, [dateDebut, dateFin]);
  useEffect(() => { load(); }, [load]);

  const affiches = clients ? clients.filter((c) => !sansTelephoneUniquement || !c.telephone) : [];
  const nbSansTelephone = clients ? clients.filter((c) => !c.telephone).length : 0;

  return (
    <div>
      <FiltrePeriode dateDebut={dateDebut} setDateDebut={setDateDebut} dateFin={dateFin} setDateFin={setDateFin} />
      {(dateDebut || dateFin) && (
        <p className="text-xs mb-3" style={{ color: "#A8823D" }}>
          Les anciennes fiches (créées avant ce suivi, date de création inconnue) sont exclues d'un filtre par période — retire le filtre pour les revoir.
        </p>
      )}
      {error && <ErrorBanner error={error} />}
      {clients === null ? (
        <p className="text-sm" style={{ color: "#6B5D52" }}>Chargement...</p>
      ) : (
        <>
          {nbSansTelephone > 0 && (
            <label className="flex items-center gap-2 text-sm mb-3" style={{ color: "#B04A3B" }}>
              <input type="checkbox" checked={sansTelephoneUniquement} onChange={(e) => setSansTelephoneUniquement(e.target.checked)} />
              N'afficher que les {nbSansTelephone} fiche(s) sans numéro de téléphone (forcément anciennes — le champ est obligatoire depuis)
            </label>
          )}
          {affiches.length === 0 ? (
            <p className="text-sm" style={{ color: "#6B5D52" }}>Aucune fiche pour cette période.</p>
          ) : (
            <div className="space-y-1.5">
              {affiches.map((c) => (
                <div key={c.id} className="rounded-xl p-3 flex items-center justify-between gap-3 text-sm" style={{ background: "#FFFFFF", border: c.telephone ? "1px solid #EAE1D2" : "1px solid #B04A3B" }}>
                  <div>
                    <span className="font-medium">{c.nomPrenoms}</span>
                    <span className="ml-1.5 font-mono text-xs" style={{ color: "#6B5D52" }}>{c.code}</span>
                    {!c.telephone && <span className="ml-2 text-xs px-2 py-0.5 rounded-full" style={{ background: "#FBEAE7", color: "#B04A3B" }}>Sans téléphone</span>}
                    <div className="text-xs mt-1" style={{ color: "#6B5D52" }}>
                      Créée par {c.creePar ? `${c.creePar.prenom} ${c.creePar.nom}` : "inconnu (ancienne fiche, avant ce suivi)"}
                    </div>
                  </div>
                  <span className="text-xs shrink-0 whitespace-nowrap text-right" style={{ color: c.creePar ? "#6B5D52" : "#A8823D" }}>
                    {c.creePar ? new Date(c.createdAt).toLocaleDateString("fr-FR") : "Date inconnue"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

const virgulePct = (n) => (n == null ? "—" : `${String(n).replace(".", ",")} %`);
const NOMS_MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const libelleMois = (cle) => { const [a, m] = cle.split("-"); return `${NOMS_MOIS[Number(m) - 1]} ${a}`; };

export function RemisesParCaissiere() {
  const [lignes, setLignes] = useState(null);
  const [mois, setMois] = useState(null);
  const [error, setError] = useState("");
  const [dateDebut, setDateDebut] = useState("");
  const [dateFin, setDateFin] = useState("");
  const [boutique, setBoutique] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const [l, m] = await Promise.all([
        api.journalAudit.remisesParCaissiere({ dateDebut, dateFin, boutique }),
        api.journalAudit.remisesParMois({ dateDebut, dateFin, boutique }),
      ]);
      setLignes(l); setMois(m);
    } catch (e) { setError(e.message); }
  }, [dateDebut, dateFin, boutique]);
  useEffect(() => { load(); }, [load]);

  const tot = (lignes || []).reduce((t, l) => ({
    remises: t.remises + l.remisesAppliquees, ventes: t.ventes + l.ventesAvantRemise, demandes: t.demandes + l.montantTotal,
  }), { remises: 0, ventes: 0, demandes: 0 });
  const pctTotal = tot.ventes > 0 ? Math.round((tot.remises / tot.ventes) * 1000) / 10 : null;

  return (
    <div>
      <div className="flex flex-wrap items-end gap-3">
        <FiltrePeriode dateDebut={dateDebut} setDateDebut={setDateDebut} dateFin={dateFin} setDateFin={setDateFin} />
        <div className="mb-4">
          <label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Boutique</label>
          <select value={boutique} onChange={(e) => setBoutique(e.target.value)} className="px-3 py-1.5 rounded-lg text-sm" style={{ border: "1px solid #DDD3C4", background: "#fff" }}>
            <option value="">Toutes</option>
            <option value="Angré">Angré</option>
            <option value="Koumassi">Koumassi</option>
          </select>
        </div>
      </div>
      {error && <ErrorBanner error={error} />}
      {lignes === null ? (
        <p className="text-sm" style={{ color: "#6B5D52" }}>Chargement...</p>
      ) : lignes.length === 0 ? (
        <p className="text-sm" style={{ color: "#6B5D52" }}>Aucune vente ni demande de remise sur cette période.</p>
      ) : (
        <>
          <p className="text-sm mb-3">
            <span className="font-semibold">{fmt(tot.remises)} F</span> de remises réellement accordées sur <span className="font-semibold">{fmt(tot.ventes)} F</span> de ventes avant remise
            {pctTotal != null && <> : <span className="font-semibold" style={{ color: "#8C3B2E" }}>{virgulePct(pctTotal)}</span></>}.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm" style={{ minWidth: 860 }}>
              <thead>
                <tr style={{ color: "#6B5D52", borderBottom: "1px solid #EAE1D2" }}>
                  <th className="text-left py-2">Caissier(ère)</th>
                  <th className="text-right py-2">Ventes avant remise</th>
                  <th className="text-right py-2">Remises accordées</th>
                  <th className="text-right py-2">% des ventes</th>
                  <th className="text-right py-2" title="Quand elle accorde une remise, de combien en moyenne (en % du panier)">Taux moyen</th>
                  <th className="text-right py-2">Demandes</th>
                  <th className="text-right py-2" title="Somme de toutes les demandes, même refusées, en attente ou jamais utilisées">Montant demandé</th>
                  <th className="text-right py-2">Approuvées</th>
                  <th className="text-right py-2">Refusées</th>
                  <th className="text-right py-2">En attente</th>
                </tr>
              </thead>
              <tbody>
                {lignes.map((l, i) => (
                  <tr key={i} style={{ borderTop: "1px solid #EFE7D9" }}>
                    <td className="py-2">{l.caissier.prenom} {l.caissier.nom}</td>
                    <td className="text-right py-2 font-mono">{fmt(l.ventesAvantRemise)} F</td>
                    <td className="text-right py-2 font-mono font-semibold">{fmt(l.remisesAppliquees)} F</td>
                    <td className="text-right py-2 font-semibold" style={{ color: "#8C3B2E" }}>{virgulePct(l.pctDesVentes)}</td>
                    <td className="text-right py-2">{virgulePct(l.tauxMoyenSurRemises)}</td>
                    <td className="text-right py-2">{l.nombre}</td>
                    <td className="text-right py-2 font-mono" style={{ color: "#6B5D52" }}>{fmt(l.montantTotal)} F</td>
                    <td className="text-right py-2" style={{ color: "#3F6B4A" }}>{l.approuvees}</td>
                    <td className="text-right py-2" style={{ color: "#B04A3B" }}>{l.refusees}</td>
                    <td className="text-right py-2" style={{ color: "#A8823D" }}>{l.enAttente}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs mt-3 px-3 py-2 rounded-lg" style={{ background: "#FBF3E3", color: "#7A5F26" }}>
            <strong>Remises accordées</strong> : ce qui a réellement été retiré du prix sur les ventes validées. <strong>Montant demandé</strong> : la somme de toutes les demandes,
            y compris celles refusées, en attente ou qui n'ont jamais servi à une vente : il est donc plus élevé. Le <strong>pourcentage</strong> compare les remises accordées aux ventes
            de la même caissière avant remise (retours non déduits).
          </p>

          {mois && mois.length > 0 && (
            <div className="mt-6">
              <p className="text-xs font-mono uppercase tracking-wide mb-2" style={{ color: "#8C3B2E" }}>Mois par mois (toutes caissières)</p>
              <div className="overflow-x-auto">
                <table className="w-full text-sm" style={{ minWidth: 520 }}>
                  <thead>
                    <tr style={{ color: "#6B5D52", borderBottom: "1px solid #EAE1D2" }}>
                      <th className="text-left py-2">Mois</th>
                      <th className="text-right py-2">Ventes avant remise</th>
                      <th className="text-right py-2">Remises accordées</th>
                      <th className="text-right py-2">% des ventes</th>
                      <th className="text-right py-2">Ventes avec remise</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...mois].reverse().map((m) => (
                      <tr key={m.mois} style={{ borderTop: "1px solid #EFE7D9" }}>
                        <td className="py-2 capitalize">{libelleMois(m.mois)}</td>
                        <td className="text-right py-2 font-mono">{fmt(m.ventesAvantRemise)} F</td>
                        <td className="text-right py-2 font-mono">{fmt(m.remisesAppliquees)} F</td>
                        <td className="text-right py-2 font-semibold" style={{ color: "#8C3B2E" }}>{virgulePct(m.pctDesVentes)}</td>
                        <td className="text-right py-2">{m.nbVentesAvecRemise} / {m.nbVentes}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// Contrôle des livraisons : une livraison = une cliente. Combien sont saisies sans fiche cliente, combien
// contiennent beaucoup de paires (signe possible de regroupement), par boutique et par personne.
export function ControleLivraisons() {
  const jourIso = (d) => d.toISOString().slice(0, 10);
  const [dateDebut, setDateDebut] = useState(jourIso(new Date(Date.now() - 30 * 86400000)));
  const [dateFin, setDateFin] = useState(jourIso(new Date()));
  const [saisieSeuil, setSaisieSeuil] = useState("5");   // "gros bon" = à partir de 5 paires
  const [seuil, setSeuil] = useState(5);
  const [donnees, setDonnees] = useState(null);
  const [error, setError] = useState("");

  // Le seuil s'applique dès que la saisie est valide, sans devoir valider
  useEffect(() => {
    const v = parseInt(saisieSeuil, 10);
    if (!(v >= 2 && v <= 51) || v === seuil) return undefined;
    const t = setTimeout(() => setSeuil(v), 400);
    return () => clearTimeout(t);
  }, [saisieSeuil, seuil]);

  const load = useCallback(async () => {
    // le serveur compte "plus de N paires" : "à partir de 5" s'envoie donc 4
    try { setError(""); setDonnees(await api.controleLivraisons({ dateDebut, dateFin, seuil: String(seuil - 1) })); }
    catch (e) { setError(e.message); }
  }, [dateDebut, dateFin, seuil]);
  useEffect(() => { load(); }, [load]);

  const dateCourte = (d) => new Date(d).toLocaleDateString("fr-FR");
  const [correction, setCorrection] = useState(null);
  const [enCorrection, setEnCorrection] = useState(false);
  const chiffresDe = (t) => String(t || "").replace(/\D/g, "");
  const inversee = (b) => chiffresDe(b.clientNom).length >= 8 && !/[A-Za-zÀ-ÿ]/.test(b.clientNom || "") && chiffresDe(b.clientTelephone).length < 8;
  const corriger = async () => {
    setEnCorrection(true);
    try { setError(""); setCorrection(await api.corrigerInversionsLivraisons()); await load(); }
    catch (e) { setError(e.message); } finally { setEnCorrection(false); }
  };
  const carte = (titre, valeur, detail, alerte) => (
    <div className="rounded-xl p-4" style={{ background: "#FFFFFF", border: `1px solid ${alerte ? "#E3B9B0" : "#EAE1D2"}` }}>
      <p className="text-xs mb-1" style={{ color: "#6B5D52" }}>{titre}</p>
      <p className="font-display text-2xl font-semibold" style={{ color: alerte ? "#B04A3B" : "#2B2320" }}>{valeur}</p>
      {detail && <p className="text-xs mt-1" style={{ color: "#6B5D52" }}>{detail}</p>}
    </div>
  );
  const tableau = (titre, lignes, cle, libelle) => (
    <div className="mb-6">
      <p className="text-sm font-medium mb-2">{titre}</p>
      <div className="overflow-x-auto">
        <table className="w-full text-sm" style={{ minWidth: 560 }}>
          <thead>
            <tr style={{ color: "#6B5D52", borderBottom: "1px solid #EAE1D2" }}>
              <th className="text-left py-2">{libelle}</th>
              <th className="text-right py-2">Livraisons</th>
              <th className="text-right py-2">Sans fiche cliente</th>
              <th className="text-right py-2">{donnees.seuil + 1} paires ou plus</th>
              <th className="text-right py-2">Paires</th>
            </tr>
          </thead>
          <tbody>
            {lignes.map((l) => (
              <tr key={cle(l)} style={{ borderTop: "1px solid #EFE7D9" }}>
                <td className="py-2">{libelle === "Personne" ? `${l.nom} (${l.boutique})` : l.boutique}</td>
                <td className="text-right py-2">{l.nbBons}</td>
                <td className="text-right py-2" style={{ color: l.nbSansFiche ? "#B04A3B" : "#3F6B4A" }}>{l.nbSansFiche} ({l.pctSansFiche} %)</td>
                <td className="text-right py-2" style={{ color: l.nbGrosBons ? "#A8823D" : "#6B5D52" }}>{l.nbGrosBons}</td>
                <td className="text-right py-2">{l.nbPaires}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <div>
      <p className="text-sm mb-4" style={{ color: "#6B5D52" }}>
        Une livraison = une cliente. Voici combien de livraisons sont enregistrées sans fiche cliente, et combien contiennent beaucoup de paires (signe possible de regroupement de plusieurs clientes sur un seul bon).
      </p>
      <div className="flex flex-wrap items-end gap-3 mb-4">
        <FiltrePeriode dateDebut={dateDebut} setDateDebut={setDateDebut} dateFin={dateFin} setDateFin={setDateFin} />
        <div className="mb-4">
          <label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Gros bon = à partir de (paires)</label>
          <input type="number" min="2" max="51" value={saisieSeuil} onChange={(e) => setSaisieSeuil(e.target.value)}
            onBlur={() => { const v = parseInt(saisieSeuil, 10); if (!(v >= 2 && v <= 51)) setSaisieSeuil(String(seuil)); }}
            className="px-3 py-1.5 rounded-lg text-sm" style={{ border: "1px solid #DDD3C4", width: 110 }} />
        </div>
      </div>
      {error && <ErrorBanner error={error} />}
      {donnees === null ? (
        <p className="text-sm" style={{ color: "#6B5D52" }}>Chargement...</p>
      ) : donnees.total.nbBons === 0 ? (
        <p className="text-sm" style={{ color: "#6B5D52" }}>Aucune livraison sur cette période.</p>
      ) : (
        <>
          <div className="grid sm:grid-cols-3 gap-3 mb-5">
            {carte("Livraisons enregistrées", donnees.total.nbBons, `${donnees.total.nbPaires} paires au total`)}
            {carte("Sans fiche cliente", `${donnees.total.nbSansFiche} (${donnees.total.pctSansFiche} %)`, "Le numéro n'est pas rattaché à une fiche", donnees.total.nbSansFiche > 0)}
            {carte(`${donnees.seuil + 1} paires ou plus`, donnees.total.nbGrosBons, "À vérifier : regroupement possible", donnees.total.nbGrosBons > 0)}
          </div>
          <p className="text-xs mb-5" style={{ color: "#6B5D52" }}>
            Les livraisons enregistrées avant l'activation de la fiche automatique n'ont pas de fiche cliente : sur une période passée, ces chiffres reflètent l'ancien fonctionnement.
          </p>
          {tableau("Par boutique", donnees.parBoutique, (l) => l.boutique, "Boutique")}
          {tableau("Par personne qui a enregistré", donnees.parPersonne, (l) => `${l.nom}|${l.boutique}`, "Personne")}
          {donnees.sansFiche && (donnees.sansFiche.length > 0 || correction) && (
            <div className="mb-6">
              <p className="text-sm font-medium mb-2">Livraisons sans fiche cliente {donnees.sansFiche.length === 100 ? "(100 plus récentes)" : `(${donnees.sansFiche.length})`}</p>
              {donnees.sansFiche.some(inversee) && (
                <div className="mb-3 rounded-lg p-3 text-sm flex items-center gap-3 flex-wrap" style={{ background: "#FBF3E3", color: "#8A6A22" }}>
                  <span>{donnees.sansFiche.filter(inversee).length} livraison(s) ont le nom et le téléphone inversés.</span>
                  <button type="button" onClick={corriger} disabled={enCorrection} className="px-3 py-1.5 rounded-lg text-sm font-medium" style={{ background: "#2B2320", color: "#FBF3EC" }}>
                    {enCorrection ? "Correction…" : "Corriger et créer les fiches"}
                  </button>
                </div>
              )}
              {correction && (
                <p className="mb-3 text-sm" style={{ color: correction.echecs.length ? "#B04A3B" : "#3F6B4A" }}>
                  {correction.corriges.length} livraison(s) corrigée(s), fiches rattachées.{correction.echecs.length ? ` ${correction.echecs.length} échec(s) : ${correction.echecs.map((x) => x.numero).join(", ")}.` : ""}
                </p>
              )}
              <div className="overflow-x-auto">
                <table className="w-full text-sm" style={{ minWidth: 640 }}>
                  <thead>
                    <tr style={{ color: "#6B5D52", borderBottom: "1px solid #EAE1D2" }}>
                      <th className="text-left py-2">Bon</th><th className="text-left py-2">Date</th><th className="text-left py-2">Boutique</th>
                      <th className="text-left py-2">Enregistré par</th><th className="text-left py-2">Cliente</th>
                      <th className="text-left py-2">Téléphone saisi</th><th className="text-right py-2">Paires</th>
                    </tr>
                  </thead>
                  <tbody>
                    {donnees.sansFiche.map((b) => (
                      <tr key={b.numero} style={{ borderTop: "1px solid #EFE7D9" }}>
                        <td className="py-2 font-mono">{b.numero}</td>
                        <td className="py-2">{dateCourte(b.dateCreation)}</td>
                        <td className="py-2">{b.boutique}</td>
                        <td className="py-2">{b.creePar}</td>
                        <td className="py-2">{b.clientNom}</td>
                        <td className="py-2">{b.clientTelephone || <span style={{ color: "#B04A3B" }}>aucun</span>}</td>
                        <td className="text-right py-2">{b.nbPaires}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          {donnees.grosBons.length > 0 && (
            <div>
              <p className="text-sm font-medium mb-2">Livraisons de {donnees.seuil + 1} paires ou plus {donnees.grosBons.length === 100 ? "(100 premières)" : ""}</p>
              <div className="overflow-x-auto">
                <table className="w-full text-sm" style={{ minWidth: 640 }}>
                  <thead>
                    <tr style={{ color: "#6B5D52", borderBottom: "1px solid #EAE1D2" }}>
                      <th className="text-left py-2">Bon</th><th className="text-left py-2">Date</th><th className="text-left py-2">Boutique</th>
                      <th className="text-left py-2">Enregistré par</th><th className="text-left py-2">Cliente</th>
                      <th className="text-right py-2">Paires</th><th className="text-right py-2">Fiche</th>
                    </tr>
                  </thead>
                  <tbody>
                    {donnees.grosBons.map((b) => (
                      <tr key={b.numero} style={{ borderTop: "1px solid #EFE7D9" }}>
                        <td className="py-2 font-mono">{b.numero}</td>
                        <td className="py-2">{dateCourte(b.dateCreation)}</td>
                        <td className="py-2">{b.boutique}</td>
                        <td className="py-2">{b.creePar}</td>
                        <td className="py-2">{b.clientNom}</td>
                        <td className="text-right py-2 font-medium">{b.nbPaires}</td>
                        <td className="text-right py-2" style={{ color: b.avecFiche ? "#3F6B4A" : "#B04A3B" }}>{b.avecFiche ? "Oui" : "Non"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function JournalAuditSection() {
  const [vue, setVue] = useState("JOURNAL");

  return (
    <div>
      <h1 className="font-display text-2xl font-semibold mb-1">Journal d'audit</h1>
      <p className="text-sm mb-5" style={{ color: "#6B5D52" }}>
        Réservé à l'administrateur — pour repérer des tendances (pas pour un usage quotidien des caissières).
      </p>
      <Onglets vue={vue} setVue={setVue} />
      {vue === "JOURNAL" && <JournalGeneral />}
      {vue === "CLIENTS" && <FichesClients />}
      {vue === "REMISES" && <RemisesParCaissiere />}
      {vue === "LIVRAISONS" && FICHES_LIVRAISON_ACTIF && <ControleLivraisons />}
      {vue === "LIEUX" && <LieuxEtLivreurs />}
    </div>
  );
}
