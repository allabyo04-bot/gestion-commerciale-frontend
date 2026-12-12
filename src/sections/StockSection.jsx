import { useState, useEffect, useCallback, useMemo, useRef, Fragment } from "react";
import { Plus, Pencil, Trash2, Package, Tag, ChevronRight, X, Search, PauseCircle } from "lucide-react";
import { api } from "../api.js";
import { FAMILLES, BOUTIQUES, POINTURES, fmt } from "../constants.js";
import { usePointures, LIBELLE_PUBLIC } from "../publics.js";
import { Field, ConfirmModal, ErrorBanner, inputStyle, selectStyle } from "../components/Shared.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import CategoriesSiteView from "./CategoriesSiteView.jsx";
import { useCaracteristiques, FiltresCaracteristiques, correspondAuxFiltres, BadgesCaracteristiques, ChampsCaracteristiques, GestionCaracteristiques } from "./CaracteristiquesViews.jsx";

const FAMILLE_COLORS = { Chaussure: { bg: "#8C3B2E", fg: "#FBF3EC" }, Sac: { bg: "#A8823D", fg: "#2B2320" }, "Article d'entretien": { bg: "#5C7A5E", fg: "#FBF3EC" } };

function stockQty(article, boutique, pointure) {
  const item = article.stocks?.find((s) => s.boutique === boutique && s.pointure === (pointure || null));
  return item?.quantite || 0;
}
function totalStock(article) {
  return (article.stocks || []).reduce((s, i) => s + i.quantite, 0);
}
function totalStockBoutique(article, boutique) {
  return (article.stocks || []).filter((s) => s.boutique === boutique).reduce((s2, i) => s2 + i.quantite, 0);
}
// Profil « consultation » rattaché à une boutique : il ne voit que le stock de SA boutique (le serveur n'envoie d'ailleurs pas l'autre).
function useBoutiquesVisibles() {
  const { user, permissions } = useAuth();
  const limite = !user?.role?.systeme && permissions?.stockLecture && !permissions?.stock && BOUTIQUES.includes(user?.boutique);
  return limite ? [user.boutique] : BOUTIQUES;
}
function uidLocal() { return `tmp_${Date.now()}_${Math.floor(Math.random() * 10000)}`; }

export default function StockSection() {
  const { user, fonctions, permissions } = useAuth();
  const estAdmin = !!user?.role?.systeme;
  const lot5 = !!fonctions?.lot5;
  const stockCol = !!fonctions?.stockCollections;
  const fonctionsSite = fonctions;
  // Profil « consultation du stock » : voit l'état du stock et le stock par collection, sans rien pouvoir modifier.
  const peutModifier = estAdmin || !!permissions?.stock;
  const carac = useCaracteristiques(lot5);
  const [filtresCarac, setFiltresCarac] = useState({});
  const [tab, setTab] = useState(estAdmin || permissions?.stock ? "articles" : "etat-stock");
  const [articles, setArticles] = useState(null);
  const [brands, setBrands] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modalArticle, setModalArticle] = useState(null);
  const [stockEditor, setStockEditor] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [confirmVeille, setConfirmVeille] = useState(false);
  const [veilleEnCours, setVeilleEnCours] = useState(false);
  const [newBrand, setNewBrand] = useState("");
  const [filterFamille, setFilterFamille] = useState("Tous");
  const [filterBrand, setFilterBrand] = useState("Toutes");
  const [searchArticle, setSearchArticle] = useState("");
  const [mouvements, setMouvements] = useState([]);
  const [loadingMouvements, setLoadingMouvements] = useState(false);
  const [articleFiltreId, setArticleFiltreId] = useState("");
  const [articleFiltreSearch, setArticleFiltreSearch] = useState("");
  const [mvtDateDebut, setMvtDateDebut] = useState("");
  const [mvtDateFin, setMvtDateFin] = useState("");
  const [mvtType, setMvtType] = useState("");

  const loadMouvements = useCallback(async (articleId) => {
    setLoadingMouvements(true);
    try {
      const params = {
        ...(articleId ? { articleId } : {}),
        ...(mvtDateDebut ? { dateDebut: mvtDateDebut } : {}),
        ...(mvtDateFin ? { dateFin: mvtDateFin } : {}),
        ...(mvtType ? { type: mvtType } : {}),
      };
      const m = await api.articles.historiqueMouvements(params);
      setMouvements(m);
    } catch (e) { setError(e.message); } finally { setLoadingMouvements(false); }
  }, [mvtDateDebut, mvtDateFin, mvtType]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [a, b] = await Promise.all([api.articles.list(), api.brands.list()]);
      setArticles(a);
      setBrands(b);
    } catch (e) { setError(e.message); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
useEffect(() => { if (tab === "historique") loadMouvements(articleFiltreId); }, [tab, loadMouvements, articleFiltreId]);

  const [infoVeille, setInfoVeille] = useState("");
  const mettreToutEnVeille = async () => {
    setVeilleEnCours(true);
    try {
      const res = await api.articles.desactiverTous();
      setConfirmVeille(false);
      await load();
      setError("");
      setInfoVeille(`${res.desactives} article(s) mis en veille. Ils redeviendront visibles automatiquement dès qu'ils seront réimportés, ou en cliquant sur "Réactiver" sur leur fiche.`);
    } catch (e) { setError(e.message); } finally { setVeilleEnCours(false); }
  };

  const brandName = (id) => brands.find((b) => b.id === id)?.nom || "—";

  const addBrand = async () => {
    const nom = newBrand.trim();
    if (!nom) return;
    try { await api.brands.create(nom); setNewBrand(""); load(); } catch (e) { setError(e.message); }
  };
  const deleteBrand = async (id) => {
    try { await api.brands.remove(id); load(); } catch (e) { setError(e.message); }
  };

  const openNewArticle = () => setModalArticle({ isNew: true, designation: "", famille: "Chaussure", marqueId: "", prixVente: "" });
  const openEditArticle = (a) => setModalArticle({ ...a, isNew: false, caracValeurs: { ...(carac.liens.get(a.id) || {}) } });

  const submitArticle = async (form, continuer = false) => {
    if (!form.designation.trim() || !form.marqueId || !form.prixVente) { setError("Désignation, marque et prix de vente sont obligatoires."); return; }
    try {
      let articleId = form.id;
      if (form.isNew) articleId = (await api.articles.create(form)).id;
      else await api.articles.update(form.id, { designation: form.designation, prixVente: form.prixVente, actif: form.actif, ...(lot5 && estAdmin ? { prixAchat: form.prixAchat, prixAchatEuro: form.prixAchatEuro, prixAchatDollar: form.prixAchatDollar, prixAchatTauxDollar: form.prixAchatTauxDollar } : {}) });
      if (lot5 && form.caracValeurs && Object.keys(form.caracValeurs).length) { await api.caracteristiques.setArticle(articleId, form.caracValeurs); await carac.recharger(); }
      setError("");
      if (continuer && form.isNew) {
        // Série : on repart d'un formulaire vide en gardant famille, public, marque et collection.
        const defCol = carac.defs.find((d) => d.nom.trim().toLowerCase() === "collection");
        const garde = defCol && form.caracValeurs?.[defCol.id] ? { [defCol.id]: form.caracValeurs[defCol.id] } : {};
        setModalArticle({ isNew: true, designation: "", famille: form.famille, publicCible: form.publicCible, marqueId: form.marqueId, prixVente: "", caracValeurs: garde, _serie: (modalArticle?._serie || 0) + 1, _dernier: form.designation.trim(), _cle: Date.now() });
      } else setModalArticle(null);
      load();
    } catch (e) {
      // Désignation déjà existante : on demande confirmation avant de créer un second article du même nom.
      if (e.status === 409 && e.data?.doublon) {
        const liste = (e.data.articles || []).map((a) => `• ${a.designation} — ${a.marque} (${a.reference}), ${a.paires} paire(s)${a.actif === false ? ", en veille" : ""}`).join("\n");
        const suite = e.data.nombre > (e.data.articles || []).length ? `\n… et ${e.data.nombre - e.data.articles.length} autre(s).` : "";
        if (window.confirm(`Un article de même désignation existe déjà :\n\n${liste}${suite}\n\nCréer quand même un nouvel article ?`)) return submitArticle({ ...form, confirmerDoublon: true }, continuer);
        setError("Création annulée : cette désignation existe déjà.");
        return;
      }
      setError(e.message);
    }
  };

  const removeArticle = async (a) => {
    try { await api.articles.remove(a.id); setConfirmDelete(null); load(); } catch (e) { setError(e.message); }
  };

  const updateStock = async (articleId, boutique, pointure, quantite) => {
    try { await api.articles.updateStock(articleId, boutique, pointure, quantite); load(); } catch (e) { setError(e.message); }
  };
const ajouterStock = async (articleId, boutique, pointure, quantite) => {
    try { await api.articles.ajouterStock(articleId, boutique, pointure, quantite); load(); } catch (e) { setError(e.message); }
  };

  const virementStock = async (articleId, boutiqueSource, boutiqueDestination, pointure, quantite) => {
    try { await api.articles.virementStock(articleId, boutiqueSource, boutiqueDestination, pointure, quantite); load(); } catch (e) { setError(e.message); }
  };
 const filteredArticles = useMemo(() => (articles || []).filter((a) => {
    if (filterFamille !== "Tous" && a.famille !== filterFamille) return false;
    if (filterBrand !== "Toutes" && a.marqueId !== filterBrand) return false;
    if (lot5 && !correspondAuxFiltres(carac, a.id, filtresCarac)) return false;
    if (searchArticle.trim()) {
      const q = searchArticle.trim().toLowerCase();
      if (!a.designation.toLowerCase().includes(q) && !a.reference.toLowerCase().includes(q)) return false;
    }
    return true;
  }), [articles, filterFamille, filterBrand, searchArticle, lot5, carac, filtresCarac]);

  const editingArticle = stockEditor ? articles.find((a) => a.id === stockEditor) : null;

  return (
    <div>
      <ErrorBanner error={error} onClose={() => setError("")} />
      <div className="flex gap-6 items-start">
        <div className="flex flex-col gap-2 shrink-0" style={{ width: "200px" }}>
          {(peutModifier
            ? [["articles", "Articles"], ["marques", "Marques (sous-familles)"], ["virements", "Virements"], ["historique", "Historique des mouvements"], ["etat-stock", "État du stock"], ...(stockCol ? [["recherche", "Rechercher un article"], ["compter", "Compter une marque"], ["ecarts", "Écarts signalés"], ["collections", "Stock par collection"]] : []), ...(estAdmin && stockCol ? [["veille", "Articles en veille"]] : []), ["import", "Import"], ["inventaire", "Inventaire (Excel)"], ["soldes", "Soldes"], ["reception", "Réception"], ...(lot5 && estAdmin ? [["caracteristiques", "Caractéristiques"]] : []), ...(estAdmin && fonctionsSite?.siteEcommerce ? [["categories-site", "Catégories du site"]] : [])]
            : [["etat-stock", "État du stock"], ...(stockCol ? [["recherche", "Rechercher un article"], ["compter", "Compter une marque"], ["ecarts", "Écarts signalés"], ["collections", "Stock par collection"]] : [])]
          ).map(([id, label]) => (
            <button key={id} onClick={() => setTab(id)} className="px-4 py-2 rounded-lg text-sm font-medium text-left" style={tab === id ? { background: "#2B2320", color: "#FBF3EC" } : { background: "transparent", color: "#6B5D52", border: "1px solid #DDD3C4" }}>{label}</button>
          ))}
        </div>

        <div className="flex-1 min-w-0">

      {loading && <p className="text-sm" style={{ color: "#6B5D52" }}>Chargement…</p>}

      {!loading && tab === "articles" && (
        <div>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div className="flex gap-2 flex-wrap items-center">
              <div className="relative">
                <input value={searchArticle} onChange={(e) => setSearchArticle(e.target.value)} placeholder="Rechercher un article ou une référence…" style={{ ...selectStyle, paddingLeft: "32px", minWidth: "240px" }} />
                <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2" color="#6B5D52" />
              </div>
              <select value={filterFamille} onChange={(e) => setFilterFamille(e.target.value)} style={selectStyle}>
                <option>Tous</option>{FAMILLES.map((f) => <option key={f}>{f}</option>)}
              </select>
              <select value={filterBrand} onChange={(e) => setFilterBrand(e.target.value)} style={selectStyle}>
                <option value="Toutes">Toutes les marques</option>{brands.map((b) => <option key={b.id} value={b.id}>{b.nom}</option>)}
              </select>
            </div>
            <div className="flex items-center gap-2">
              {estAdmin && (
                <button onClick={() => setConfirmVeille(true)} className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium" style={{ border: "1px solid #B04A3B", color: "#B04A3B" }}>
                  <PauseCircle size={16} /> Tout mettre en veille
                </button>
              )}
              <button onClick={openNewArticle} className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC" }}>
                <Plus size={16} /> Nouvel article
              </button>
            </div>
          </div>
          <FiltresCaracteristiques carac={carac} famille={filterFamille} filtres={filtresCarac} setFiltres={setFiltresCarac} />
          {infoVeille && (
            <p className="text-xs mb-4 px-3 py-2 rounded-lg" style={{ background: "#E9F0EA", color: "#3F6B4A" }}>{infoVeille}</p>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            {filteredArticles.map((a) => {
              const fc = FAMILLE_COLORS[a.famille];
              const total = totalStock(a);
              return (
                <div key={a.id} className="stitch card-hover rounded-xl p-5" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2", opacity: a.actif === false ? 0.6 : 1 }}>
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-full flex items-center justify-center shrink-0" style={{ background: "#F1E9DC" }}><Package size={18} color="#8C3B2E" /></div>
                      <div>
                        <p className="font-medium leading-tight">{a.designation}</p>
                        <p className="text-xs font-mono mt-0.5" style={{ color: "#6B5D52" }}>{a.reference}</p>
                      </div>
                    </div>
                    <p className="font-display font-semibold text-sm" style={{ color: "#8C3B2E" }}>{fmt(a.prixVente)} F</p>
                  </div>
                  <div className="flex items-center gap-2 mt-4 flex-wrap">
                    <span className="text-xs px-2.5 py-1 rounded-full font-medium" style={{ background: fc.bg, color: fc.fg }}>{a.famille}</span>
                    <span className="text-xs px-2.5 py-1 rounded-full flex items-center gap-1" style={{ background: "#F1E9DC", color: "#6B5D52" }}><Tag size={11} /> {brandName(a.marqueId)}</span>
                    {a.collection && <span className="text-xs px-2.5 py-1 rounded-full" style={{ background: "#F6EFE0", color: "#8C3B2E" }}>{a.collection}</span>}
                    {fonctions?.publics && a.famille === "Chaussure" && a.publicCible && a.publicCible !== "FEMME" && <span className="text-xs px-2.5 py-1 rounded-full" style={{ background: "#EEF1F8", color: "#3F4F7A" }}>{LIBELLE_PUBLIC[a.publicCible]}</span>}
                    <span className="text-xs px-2.5 py-1 rounded-full font-mono" style={{ background: total > 0 ? "#E9F0EA" : "#FBEAE7", color: total > 0 ? "#3F6B4A" : "#B04A3B" }}>{total} en stock</span>
                    {a.actif === false && (
                      <span className="text-xs px-2.5 py-1 rounded-full font-medium flex items-center gap-1" style={{ background: "#DDD3C4", color: "#6B5D52" }}><PauseCircle size={11} /> En veille</span>
                    )}
                  </div>
                  <BadgesCaracteristiques carac={carac} article={a} />
                  <p className="text-xs mt-1.5 font-mono" style={{ color: "#A89A87" }}>
                    {BOUTIQUES.map((b) => `${b} ${totalStockBoutique(a, b)}`).join("  ·  ")}
                  </p>
                  <div className="flex items-center justify-between mt-4 pt-4" style={{ borderTop: "1px solid #EFE7D9" }}>
                    <button onClick={() => setStockEditor(a.id)} className="text-xs font-medium flex items-center gap-1" style={{ color: "#8C3B2E" }}>Gérer le stock <ChevronRight size={13} /></button>
                    <div className="flex gap-3">
                      <button onClick={() => openEditArticle(a)} style={{ color: "#8C3B2E" }}><Pencil size={16} /></button>
                      <button onClick={() => setConfirmDelete(a)} style={{ color: "#B04A3B" }}><Trash2 size={16} /></button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {!loading && tab === "caracteristiques" && lot5 && estAdmin && <GestionCaracteristiques carac={carac} onError={setError} />}

      {!loading && tab === "marques" && (
        <div>
          <div className="flex items-center gap-2 mb-6">
            <input value={newBrand} onChange={(e) => setNewBrand(e.target.value)} placeholder="Nom de la marque" className="flex-1 px-3 py-2 rounded-lg text-sm outline-none" style={{ border: "1px solid #DDD3C4", background: "#FFFFFF" }} onKeyDown={(e) => e.key === "Enter" && addBrand()} />
            <button onClick={addBrand} className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC" }}><Plus size={16} /> Ajouter</button>
          </div>
          <div className="grid sm:grid-cols-3 gap-3">
            {brands.map((b) => (
              <div key={b.id} className="flex items-center justify-between rounded-lg px-4 py-3" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
                <p className="font-medium text-sm">{b.nom}</p>
                <button onClick={() => deleteBrand(b.id)} style={{ color: "#B04A3B" }}><Trash2 size={15} /></button>

              </div>
            ))}
          </div>
        </div>
      )}
{!loading && tab === "historique" && (
        <div>
          <div className="flex items-center gap-3 mb-3 flex-wrap">
            <p className="text-sm" style={{ color: "#6B5D52" }}>Filtrer par article :</p>
            {articleFiltreId ? (
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg" style={{ background: "#F1E9DC" }}>
                <span className="text-sm">{(articles || []).find((a) => a.id === articleFiltreId)?.designation}</span>
                <button onClick={() => { setArticleFiltreId(""); setArticleFiltreSearch(""); }} style={{ color: "#B04A3B" }}><X size={14} /></button>
              </div>
            ) : (
              <div className="relative" style={{ minWidth: "280px" }}>
                <input value={articleFiltreSearch} onChange={(e) => setArticleFiltreSearch(e.target.value)} placeholder="Tous les articles — taper pour filtrer…" style={{ ...selectStyle, paddingLeft: "30px", width: "100%" }} />
                <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2" color="#6B5D52" />
                {articleFiltreSearch.trim() && (
                  <div className="absolute z-10 w-full mt-1 rounded-lg overflow-hidden max-h-56 overflow-y-auto" style={{ background: "#FFFFFF", border: "1px solid #DDD3C4" }}>
                    {(articles || []).filter((a) => a.designation.toLowerCase().includes(articleFiltreSearch.toLowerCase()) || a.reference.toLowerCase().includes(articleFiltreSearch.toLowerCase())).slice(0, 20).map((a) => (
                      <button key={a.id} onClick={() => { setArticleFiltreId(a.id); setArticleFiltreSearch(""); }} className="w-full text-left px-3 py-2 text-sm" style={{ background: "#FFFFFF" }}>
                        {a.designation} · {a.reference}
                      </button>
                    ))}
                    {(articles || []).filter((a) => a.designation.toLowerCase().includes(articleFiltreSearch.toLowerCase()) || a.reference.toLowerCase().includes(articleFiltreSearch.toLowerCase())).length === 0 && (
                      <div className="px-3 py-2 text-sm" style={{ color: "#6B5D52" }}>Aucun article trouvé.</div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex items-end gap-3 mb-5 flex-wrap">
            <div>
              <label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Du</label>
              <input type="date" value={mvtDateDebut} onChange={(e) => setMvtDateDebut(e.target.value)} style={selectStyle} />
            </div>
            <div>
              <label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Au</label>
              <input type="date" value={mvtDateFin} onChange={(e) => setMvtDateFin(e.target.value)} style={selectStyle} />
            </div>
            <div>
              <label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Type</label>
              <select value={mvtType} onChange={(e) => setMvtType(e.target.value)} style={selectStyle}>
                <option value="">Tous les types</option>
                <option value="Ajout">Ajout (mise en stock / import)</option>
                <option value="Correction">Correction (inventaire)</option>
                <option value="Virement">Virement entre boutiques</option>
                <option value="Vente">Vente</option>
                <option value="Retour">Retour</option>
                <option value="Echange">Échange</option>
                <option value="SortieLivraison">Sortie livraison</option>
                <option value="RetourLivraison">Retour livraison</option>
              </select>
            </div>
            <button onClick={() => loadMouvements(articleFiltreId)} className="px-4 py-2 rounded-lg text-sm font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC" }}>Filtrer</button>
            {(mvtDateDebut || mvtDateFin || mvtType) && (
              <button onClick={() => { setMvtDateDebut(""); setMvtDateFin(""); setMvtType(""); }} className="text-xs" style={{ color: "#6B5D52" }}>Réinitialiser les filtres</button>
            )}
          </div>

          <div className="flex items-center gap-2 mb-4 flex-wrap">
            <span className="text-xs" style={{ color: "#6B5D52" }}>Raccourcis :</span>
            {[["Entrées aujourd'hui", 0], ["Entrées hier", 1]].map(([libelle, recul]) => (
              <button key={libelle} onClick={() => { const d = new Date(); d.setDate(d.getDate() - recul); const j = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; setMvtDateDebut(j); setMvtDateFin(j); setMvtType("Ajout"); }} className="px-3 py-1.5 rounded-full text-xs font-medium" style={{ background: "#F1E9DC", color: "#8C3B2E", border: "1px solid #DDD3C4" }}>{libelle}</button>
            ))}
          </div>

          {mvtType === "Ajout" && !loadingMouvements && (() => {
            const entrees = mouvements.filter((m) => m.type === "Ajout");
            const total = entrees.reduce((t, m) => t + m.quantite, 0);
            const nbArticles = new Set(entrees.map((m) => m.articleId)).size;
            return (
              <div className="rounded-xl p-4 mb-5" style={{ background: "#F1E9DC" }}>
                <p className="text-xs font-mono uppercase tracking-wide mb-2" style={{ color: "#8C3B2E" }}>Entrées en stock sur la période</p>
                {entrees.length === 0 ? (
                  <p className="text-sm">Aucune entrée en stock sur cette période.</p>
                ) : (
                  <div className="flex gap-6 flex-wrap">
                    {BOUTIQUES.map((b) => (
                      <div key={b}>
                        <p className="text-xs" style={{ color: "#6B5D52" }}>{b}</p>
                        <p className="font-display text-lg font-semibold">{entrees.filter((m) => m.boutique === b).reduce((t, m) => t + m.quantite, 0)} paires</p>
                      </div>
                    ))}
                    <div>
                      <p className="text-xs" style={{ color: "#6B5D52" }}>Total</p>
                      <p className="font-display text-lg font-semibold" style={{ color: "#8C3B2E" }}>{total} paires · {nbArticles} article(s)</p>
                    </div>
                  </div>
                )}
                {mouvements.length >= 500 && <p className="text-xs mt-2" style={{ color: "#B04A3B" }}>Les 500 mouvements les plus récents sont comptés : réduis la période pour un total exact.</p>}
              </div>
            );
          })()}

          {articleFiltreId && (() => {
            const art = (articles || []).find((a) => a.id === articleFiltreId);
            if (!art) return null;
            return (
              <div className="rounded-xl p-4 mb-5" style={{ background: "#F1E9DC" }}>
                <p className="text-xs font-mono uppercase tracking-wide mb-2" style={{ color: "#8C3B2E" }}>Stock actuel — {art.designation}</p>
                <div className="flex gap-6 flex-wrap">
                  {BOUTIQUES.map((b) => (
                    <div key={b}>
                      <p className="text-xs" style={{ color: "#6B5D52" }}>{b}</p>
                      <p className="font-display text-lg font-semibold">
                        {(art.stocks || []).filter((s) => s.boutique === b).reduce((s, i) => s + i.quantite, 0)}
                      </p>
                    </div>
                  ))}
                  <div>
                    <p className="text-xs" style={{ color: "#6B5D52" }}>Total</p>
                    <p className="font-display text-lg font-semibold" style={{ color: "#8C3B2E" }}>{totalStock(art)}</p>
                  </div>
                </div>
              </div>
            );
          })()}

          {loadingMouvements && <p className="text-sm" style={{ color: "#6B5D52" }}>Chargement…</p>}
          {!loadingMouvements && (
            <div className="rounded-2xl overflow-hidden" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
              <table className="w-full text-sm">
                <thead>
                  <tr style={{ background: "#F1E9DC", color: "#6B5D52" }}>
                    <th className="text-left px-4 py-2">Date</th>
                    <th className="text-left px-4 py-2">Article</th>
                    <th className="text-left px-4 py-2">Type</th>
                    <th className="text-left px-4 py-2">Boutique</th>
                    <th className="text-left px-4 py-2">Pointure</th>
                    <th className="text-right px-4 py-2">Quantité</th>
                    <th className="text-right px-4 py-2">Avant → Après</th>
                    <th className="text-left px-4 py-2">Par</th>
                  </tr>
                </thead>
                <tbody>
                  {mouvements.map((m) => (
                    <tr key={m.id} style={{ borderTop: "1px solid #EFE7D9" }}>
                      <td className="px-4 py-2">{new Date(m.date).toLocaleString("fr-FR")}</td>
                      <td className="px-4 py-2">{m.article?.designation}</td>
                      <td className="px-4 py-2">{m.type}</td>
                      <td className="px-4 py-2">{m.type === "Virement" ? `${m.boutiqueSource} → ${m.boutique}` : m.boutique}</td>
                      <td className="px-4 py-2">{m.pointure ? `T${m.pointure}` : "—"}</td>
                      <td className="text-right px-4 py-2">{m.quantite}</td>
                      <td className="text-right px-4 py-2">{m.quantiteAvant} → {m.quantiteApres}</td>
                      <td className="px-4 py-2">{m.effectuePar?.prenom} {m.effectuePar?.nom}</td>
                    </tr>
                  ))}
                  {mouvements.length === 0 && (
                    <tr><td colSpan={8} className="px-4 py-6 text-center" style={{ color: "#6B5D52" }}>Aucun mouvement enregistré pour l'instant.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {!loading && tab === "virements" && <VirementsSection articles={articles || []} onDone={load} />}
      {!loading && tab === "recherche" && stockCol && <RechercheStock articles={articles || []} brands={brands} />}
      {!loading && tab === "compter" && stockCol && <CompterMarque articles={articles || []} brands={brands} />}
      {!loading && tab === "ecarts" && stockCol && <EcartsSignales estAdmin={estAdmin} onChanged={load} />}
      {!loading && tab === "collections" && stockCol && <StockParCollection />}
      {!loading && tab === "veille" && estAdmin && stockCol && <ArticlesEnVeille onChanged={load} />}
      {tab === "categories-site" && estAdmin && fonctionsSite?.siteEcommerce && <CategoriesSiteView />}
      {!loading && tab === "etat-stock" && <EtatStockSection articles={articles || []} brands={brands} estAdmin={estAdmin} />}
      {tab === "import" && <ImportSection brands={brands} onImported={load} />}
      {tab === "inventaire" && <InventaireSection brands={brands} onApplique={load} stockCol={stockCol} />}
      {tab === "soldes" && <SoldesSection brands={brands} />}
      {tab === "reception" && <ReceptionSection articles={articles} onApplique={load} />}
        </div>
      </div>
      {modalArticle && <ArticleModal key={modalArticle._cle || "m"} article={modalArticle} brands={brands} carac={carac} erreur={error} onError={setError} onCancel={() => { setModalArticle(null); setError(""); }} onSubmit={submitArticle} onMarqueCreee={(b) => setBrands((l) => (l.some((x) => x.id === b.id) ? l : [...l, b].sort((x, y) => x.nom.localeCompare(y.nom, "fr"))))} />}
      {editingArticle && (
        <StockEditorModal
          article={editingArticle}
          onClose={() => setStockEditor(null)}
          onCorriger={(b, p, q) => updateStock(editingArticle.id, b, p, q)}
          onAjouter={(b, p, q) => ajouterStock(editingArticle.id, b, p, q)}
          onVirement={(bs, bd, p, q) => virementStock(editingArticle.id, bs, bd, p, q)}
        />
      )}
      {confirmDelete && (
        <ConfirmModal title="Supprimer cet article ?" message={`${confirmDelete.designation} sera retiré du stock.`} onCancel={() => setConfirmDelete(null)} onConfirm={() => removeArticle(confirmDelete)} />
      )}
      {confirmVeille && (
        <ConfirmModal
          title="Mettre tout le catalogue en veille ?"
          message={`Tous les articles actifs (les deux boutiques confondues) deviendront invisibles à la vente. L'historique des ventes déjà réalisées n'est pas touché. Ils redeviendront visibles automatiquement dès que Djenie les réimportera via Excel. ${veilleEnCours ? "Mise en veille en cours..." : ""}`}
          onCancel={() => setConfirmVeille(false)}
          onConfirm={mettreToutEnVeille}
        />
      )}
    </div>
  );
}

// Marque à saisie assistée : on tape les premières lettres ; une marque absente se crée après confirmation (jamais de doublon).
export function ChampMarque({ brands, valeur, onChoisir, onCreee, onError, enAttente }) {
  const choisie = brands.find((b) => b.id === valeur);
  const [texte, setTexte] = useState(choisie?.nom || "");
  const [ouvert, setOuvert] = useState(false);
  const [enCours, setEnCours] = useState(false);
  useEffect(() => { setTexte(brands.find((b) => b.id === valeur)?.nom || ""); }, [valeur]); // eslint-disable-line react-hooks/exhaustive-deps
  const norm = (t) => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").toLowerCase().trim();
  const q = norm(texte);
  const propositions = brands.filter((b) => !q || norm(b.nom).includes(q)).slice(0, 8);
  const exacte = brands.find((b) => norm(b.nom) === q);
  const peutCreer = !!q && !exacte;
  useEffect(() => { if (enAttente) enAttente.current.marque = peutCreer ? texte.trim() : ""; return () => { if (enAttente) delete enAttente.current.marque; }; }, [peutCreer, texte]); // eslint-disable-line react-hooks/exhaustive-deps
  const prendre = (b) => { setTexte(b.nom); setOuvert(false); onChoisir(b.id); };
  const creer = async () => {
    const nom = texte.trim().replace(/\s+/g, " ").toUpperCase();
    if (!window.confirm(`Créer la marque « ${nom} » ?\n\nVérifie l'orthographe : la marque ne pourra plus être modifiée sur les articles créés avec elle.`)) return;
    setOuvert(false); setEnCours(true);
    try { const b = await api.brands.create(nom); onCreee(b); onChoisir(b.id); setTexte(b.nom); }
    catch (e) { if (e.status === 409 && e.data?.existante) { onCreee(e.data.existante); prendre(e.data.existante); onError(`La marque existe déjà : « ${e.data.existante.nom} » a été sélectionnée.`); } else onError(e.message); }
    finally { setEnCours(false); }
  };
  return (
    <div className="relative">
      <input value={texte} disabled={enCours} onChange={(e) => { setTexte(e.target.value); setOuvert(true); if (!e.target.value.trim() && valeur) onChoisir(""); }} onFocus={() => setOuvert(true)} onBlur={() => setTimeout(() => setOuvert(false), 150)}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (exacte) prendre(exacte); else if (propositions.length === 1) prendre(propositions[0]); else if (peutCreer) creer(); } }}
        placeholder="Taper pour chercher…" autoComplete="off" style={inputStyle} />
      {!ouvert && peutCreer && <p className="text-xs mt-1" style={{ color: "#B3261E" }}>⚠ Marque « {texte.trim()} » inconnue : appuie sur Entrée pour la créer.</p>}
      {ouvert && (propositions.length > 0 || peutCreer) && (
        <div className="absolute z-20 w-full mt-1 rounded-lg overflow-hidden" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2", maxHeight: "220px", overflowY: "auto" }}>
          {propositions.map((b) => <button key={b.id} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => prendre(b)} className="w-full text-left px-3 py-2 text-sm" style={{ borderTop: "1px solid #EFE7D9" }}>{b.nom}</button>)}
          {peutCreer && <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={creer} className="w-full text-left px-3 py-2 text-sm font-medium" style={{ borderTop: "1px solid #EFE7D9", color: "#3F6B4A" }}>➕ Créer la marque « {texte.trim().toUpperCase()} »</button>}
        </div>
      )}
    </div>
  );
}

function ArticleModal({ article, brands, carac, erreur, onError, onCancel, onSubmit, onMarqueCreee }) {
  const { actif: publicsActifs, publics } = usePointures();
  const { user: utilisateur, fonctions: fonctionsFiche } = useAuth();
  const voitAchat = !!fonctionsFiche?.lot5 && !!utilisateur?.role?.systeme; // prix d'achat : réservé à l'administratrice
  const lot5Actif = !!fonctionsFiche?.lot5;
  const lire = (cle) => { try { return localStorage.getItem(cle) || ""; } catch { return ""; } };
  const ecrire = (cle, v) => { try { localStorage.setItem(cle, v); } catch { /* sans importance */ } };
  const defCollection = carac.defs.find((d) => d.nom.trim().toLowerCase() === "collection");
  const virgule = (v) => (v != null ? String(v).replace(".", ",") : "");
  const [form, setForm] = useState(() => {
    const f = { ...article, prixAchat: article.prixAchat != null ? String(article.prixAchat) : "", prixAchatEuro: virgule(article.prixAchatEuro), prixAchatDollar: virgule(article.prixAchatDollar),
      prixAchatTauxDollar: article.prixAchatTauxDollar != null ? virgule(article.prixAchatTauxDollar) : (article.isNew ? lire("tauxDollar") : "") };
    // Nouvel article : la collection choisie pour le précédent est reprise d'office (elle vaut pour toute la série).
    if (article.isNew && lot5Actif && defCollection) {
      const retenue = lire("derniereCollection").toLowerCase();
      const v = retenue ? defCollection.valeurs.find((x) => x.actif && x.valeur.toLowerCase() === retenue) : null;
      if (v) f.caracValeurs = { ...(f.caracValeurs || {}), [defCollection.id]: v.id };
    }
    return f;
  });
  // Devise du prix d'achat : une seule saisie à la fois (F CFA, euros ou dollars).
  const [devise, setDevise] = useState(() => (article.prixAchatDollar != null ? "USD" : article.prixAchatEuro != null ? "EUR" : article.isNew ? (lire("deviseAchat") || "F") : "F"));
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const nombre = (v) => Number(String(v).replace(",", "."));
  const changerDevise = (d) => { setDevise(d); ecrire("deviseAchat", d); setForm((f) => ({ ...f, prixAchat: "", prixAchatEuro: "", prixAchatDollar: "" })); };
  const saisirMontant = (brut) => {
    if (devise === "F") return setForm((f) => ({ ...f, prixAchat: brut.replace(/\D/g, ""), prixAchatEuro: "", prixAchatDollar: "" }));
    const v = brut.replace(/[^0-9.,]/g, ""), n = nombre(v);
    if (devise === "EUR") return setForm((f) => ({ ...f, prixAchatEuro: v, prixAchatDollar: "", prixAchat: v !== "" && Number.isFinite(n) ? String(Math.round(n * 655.957)) : "" }));
    setForm((f) => { const t = nombre(f.prixAchatTauxDollar); return { ...f, prixAchatDollar: v, prixAchatEuro: "", prixAchat: v !== "" && Number.isFinite(n) && Number.isFinite(t) && t > 0 ? String(Math.round(n * t)) : "" }; });
  };
  const saisirTaux = (brut) => {
    const v = brut.replace(/[^0-9.,]/g, ""), t = nombre(v), d = nombre(form.prixAchatDollar);
    setForm((f) => ({ ...f, prixAchatTauxDollar: v, prixAchat: f.prixAchatDollar !== "" && Number.isFinite(d) && Number.isFinite(t) && t > 0 ? String(Math.round(d * t)) : "" }));
  };
  const enAttente = useRef({}); // valeurs de caractéristiques tapées mais pas encore créées
  const valider = (continuer = false) => {
    const oubliee = Object.entries(enAttente.current).find(([, t]) => t);
    if (oubliee) { onError(`« ${oubliee[1]} » n'existe pas encore dans la liste : appuie sur Entrée dans le champ (ou clique sur « ➕ Créer ») avant d'enregistrer.`); return; }
    if (form.prixAchatTauxDollar && devise === "USD") ecrire("tauxDollar", String(form.prixAchatTauxDollar));
    if (form.isNew && defCollection) {
      const v = form.caracValeurs?.[defCollection.id] ? defCollection.valeurs.find((x) => x.id === form.caracValeurs[defCollection.id]) : null;
      if (v) ecrire("derniereCollection", v.valeur);
    }
    onSubmit(form, continuer);
  };
  // Sur Mac la barre de défilement est invisible au repos : on affiche un bandeau tant qu'il reste des champs plus bas.
  const zoneRef = useRef(null);
  const [resteEnBas, setResteEnBas] = useState(false);
  const mesurer = useCallback(() => {
    const z = zoneRef.current;
    if (z) setResteEnBas(z.scrollHeight - z.scrollTop - z.clientHeight > 12);
  }, []);
  useEffect(() => {
    mesurer();
    const t = setTimeout(mesurer, 300);
    window.addEventListener("resize", mesurer);
    return () => { clearTimeout(t); window.removeEventListener("resize", mesurer); };
  });
  const achatF = Number(form.prixAchat), venteF = Number(form.prixVente);
  const margeF = form.prixAchat !== "" && venteF > 0 ? venteF - achatF : null;
  const serie = article._serie > 0; // on enchaîne les articles : ce qui est conservé clignote un instant
  const flash = serie ? "flash-serie" : "";
  const montantAchat = devise === "F" ? form.prixAchat : devise === "EUR" ? form.prixAchatEuro : form.prixAchatDollar;
  return (
    <div className="fixed inset-0 flex items-center justify-center p-4 z-10" style={{ background: "rgba(43,35,32,0.45)" }}>
      <div className="rounded-xl max-w-3xl w-full max-h-[92vh] flex flex-col" style={{ background: "#FFFDF9" }}>
        <div className="flex items-center justify-between px-6 pt-5 pb-3">
          <p className="font-display text-lg font-semibold">{form.isNew ? "Nouvel article" : "Modifier l'article"}</p>
          <button onClick={onCancel}><X size={18} color="#6B5D52" /></button>
        </div>
        <div className="relative flex-1 min-h-0 flex flex-col">
        <div ref={zoneRef} onScroll={mesurer} className="px-6 overflow-y-auto flex-1 defilement-visible">
          {erreur && <div className="rounded-lg p-3 mb-3 text-sm" style={{ background: "#FBE9E5", color: "#8A3326" }}>{erreur}</div>}
          {serie && <div className="rounded-lg p-3 mb-3 text-sm" style={{ background: "#EAF4EA", color: "#2F5A3A" }}>✓ Article n° {article._serie} enregistré{article._dernier ? ` (${article._dernier})` : ""}. On continue la série : <strong>famille, public, collection et marque sont conservés</strong> (surlignés ci-dessous). Change-les si besoin.</div>}
          {!form.isNew && <Field label="Référence"><div style={{ ...inputStyle, background: "#F1E9DC", color: "#6B5D52" }}>{form.reference}</div></Field>}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-3">
            <div className={flash}>
              <Field label="Famille">
                <select value={form.famille} onChange={(e) => set("famille", e.target.value)} style={inputStyle} disabled={!form.isNew}>
                  {FAMILLES.map((f) => <option key={f}>{f}</option>)}
                </select>
              </Field>
            </div>
            {publicsActifs && form.famille === "Chaussure" ? (
              <div className={flash}>
                <Field label="Public">
                  <select value={form.publicCible || "FEMME"} onChange={(e) => set("publicCible", e.target.value)} style={inputStyle} disabled={!form.isNew}>
                    {publics.map((p) => <option key={p.id} value={p.id}>{p.libelle}</option>)}
                  </select>
                </Field>
              </div>
            ) : <div />}
            <div className={flash}>
              {lot5Actif && <ChampsCaracteristiques carac={carac} famille={form.famille} valeurs={form.caracValeurs || {}} onChange={(v) => set("caracValeurs", v)} onError={onError} seulement="Collection" titre={null} compact colonnes={1} enAttente={enAttente} />}
            </div>
          </div>
          {lot5Actif && form.isNew && !serie && <p className="text-xs -mt-1 mb-2" style={{ color: "#6B5D52" }}>La collection choisie est reprise pour les prochains articles, jusqu'à ce que tu la changes.</p>}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-3">
            <Field label="Désignation"><input value={form.designation} onChange={(e) => set("designation", e.target.value)} style={inputStyle} autoFocus={serie} /></Field>
            <div className={flash}>
              <Field label="Marque">
                {form.isNew
                  ? <ChampMarque brands={brands} valeur={form.marqueId} onChoisir={(id) => set("marqueId", id)} onCreee={onMarqueCreee} onError={onError} enAttente={enAttente} />
                  : <select value={form.marqueId} style={inputStyle} disabled>
                    <option value="">— Choisir —</option>{brands.map((b) => <option key={b.id} value={b.id}>{b.nom}</option>)}
                  </select>}
              </Field>
            </div>
            <Field label="Prix de vente (F CFA)"><input value={form.prixVente} onChange={(e) => set("prixVente", e.target.value.replace(/\D/g, ""))} style={inputStyle} inputMode="numeric" /></Field>
          </div>
          {voitAchat && (
            <div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-3">
                <Field label="Prix d'achat en">
                  <select value={devise} onChange={(e) => changerDevise(e.target.value)} style={inputStyle}>
                    <option value="F">F CFA</option><option value="EUR">Euros (€)</option><option value="USD">Dollars ($)</option>
                  </select>
                </Field>
                <Field label={`Montant (${devise === "F" ? "F CFA" : devise === "EUR" ? "€" : "$"})`}><input value={montantAchat} onChange={(e) => saisirMontant(e.target.value)} style={inputStyle} inputMode={devise === "F" ? "numeric" : "decimal"} /></Field>
                {devise === "USD" ? <Field label="Taux du dollar (F pour 1 $)"><input value={form.prixAchatTauxDollar} onChange={(e) => saisirTaux(e.target.value)} style={inputStyle} inputMode="decimal" placeholder="Ex. 590" /></Field>
                  : <Field label="Prix d'achat en francs"><div style={{ ...inputStyle, background: "#F1E9DC", color: "#3A332E" }}>{form.prixAchat !== "" ? `${fmt(achatF)} F` : "—"}</div></Field>}
              </div>
              <p className="text-xs mb-2 -mt-1" style={{ color: margeF === null ? "#6B5D52" : margeF >= 0 ? "#3F6B3A" : "#B3261E" }}>
                {devise === "USD" && form.prixAchat !== "" ? `= ${fmt(achatF)} F · ` : ""}{margeF !== null ? `Marge : ${fmt(margeF)} F — taux de marque ${Math.round((margeF / venteF) * 1000) / 10} %` : "Visible uniquement par l'administratrice. 1 € = 655,957 F. En dollars, saisis le taux du jour (repris pour l'article suivant)."}
              </p>
            </div>
          )}
          <ChampsCaracteristiques carac={carac} famille={form.famille} valeurs={form.caracValeurs || {}} onChange={(v) => set("caracValeurs", v)} onError={onError} sauf={["Collection", ...(publicsActifs && form.famille === "Chaussure" ? ["Genre"] : [])]} colonnes={3} enAttente={enAttente} />
          {!form.isNew && (
            <p className="text-xs mt-3" style={{ color: "#6B5D52" }}>La famille et la marque ne sont pas modifiables après création (ça changerait la structure du stock déjà en place).</p>
          )}
          <div className="h-3" />
        </div>
        {resteEnBas && (
          <button type="button" onClick={() => zoneRef.current?.scrollTo({ top: zoneRef.current.scrollHeight, behavior: "smooth" })} className="absolute bottom-0 left-0 right-0 py-2 text-sm font-medium text-center" style={{ background: "linear-gradient(to top, #FFFDF9 70%, rgba(255,253,249,0))", color: "#8C3B2E" }}>
            ↓ Il reste des champs plus bas — clique ici ou fais défiler
          </button>
        )}
        </div>
        <div className="flex flex-wrap justify-end gap-3 px-6 py-4" style={{ borderTop: "1px solid #EFE7D9" }}>
          <button onClick={onCancel} className="px-4 py-2 rounded-lg text-sm" style={{ color: "#6B5D52" }}>Annuler</button>
          {form.isNew && <button onClick={() => valider(true)} className="px-4 py-2 rounded-lg text-sm font-medium" style={{ border: "1px solid #8C3B2E", color: "#8C3B2E" }}>Enregistrer et créer un autre</button>}
          <button onClick={() => valider(false)} className="px-4 py-2 rounded-lg text-sm font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC" }}>Enregistrer</button>
        </div>
      </div>
    </div>
  );
}
function StockEditorModal({ article, onClose, onCorriger, onAjouter, onVirement }) {
  const { pointuresDe } = usePointures();
  const POINTURES = pointuresDe(article); // échelle du public de l'article
  const [mode, setMode] = useState("corriger");
  const [boutique, setBoutique] = useState(BOUTIQUES[0]);
  const [boutiqueDestination, setBoutiqueDestination] = useState(BOUTIQUES[1] || BOUTIQUES[0]);
  const isChaussure = article.famille === "Chaussure";
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [envoi, setEnvoi] = useState(false);

  const [values, setValues] = useState(() => {
    const init = {};
    if (isChaussure) POINTURES.forEach((p) => { init[`${boutique}__${p}`] = mode === "corriger" ? stockQty(article, boutique, p) : 0; });
    else init[`${boutique}__`] = mode === "corriger" ? stockQty(article, boutique, null) : 0;
    return init;
  });

  const key = (b, p) => `${b}__${p || ""}`;
  const getValue = (b, p) => (key(b, p) in values ? values[key(b, p)] : 0);
  const setValue = (b, p, v) => setValues((prev) => ({ ...prev, [key(b, p)]: v }));

  const changerMode = (m) => {
    setMode(m);
    setError("");
    const init = {};
    if (isChaussure) POINTURES.forEach((p) => { init[key(boutique, p)] = m === "corriger" ? stockQty(article, boutique, p) : 0; });
    else init[key(boutique, null)] = m === "corriger" ? stockQty(article, boutique, null) : 0;
    setValues(init);
  };

  const changerBoutique = (b) => {
    setBoutique(b);
    if (b === boutiqueDestination) {
      const autre = BOUTIQUES.find((x) => x !== b);
      if (autre) setBoutiqueDestination(autre);
    }
    const init = {};
    if (isChaussure) POINTURES.forEach((p) => { init[key(b, p)] = mode === "corriger" ? stockQty(article, b, p) : 0; });
    else init[key(b, null)] = mode === "corriger" ? stockQty(article, b, null) : 0;
    setValues(init);
  };

  const soumettreCorriger = async () => {
    if (envoi) return;
    setEnvoi(true);
    setError("");
    try {
      if (isChaussure) {
        for (const p of POINTURES) await onCorriger(boutique, p, getValue(boutique, p));
      } else {
        await onCorriger(boutique, null, getValue(boutique, null));
      }
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e) { setError(e.message); } finally { setEnvoi(false); }
  };

  const soumettreAjouter = async () => {
    if (envoi) return;
    setEnvoi(true);
    setError("");
    try {
      if (isChaussure) {
        for (const p of POINTURES) {
          const q = Number(getValue(boutique, p)) || 0;
          if (q > 0) await onAjouter(boutique, p, q);
        }
      } else {
        const q = Number(getValue(boutique, null)) || 0;
        if (q > 0) await onAjouter(boutique, null, q);
      }
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
      changerMode("ajouter");
    } catch (e) { setError(e.message); } finally { setEnvoi(false); }
  };

  const soumettreVirement = async () => {
    if (envoi) return;
    setEnvoi(true);
    setError("");
    try {
      if (isChaussure) {
        for (const p of POINTURES) {
          const q = Number(getValue(boutique, p)) || 0;
          if (q > 0) await onVirement(boutique, boutiqueDestination, p, q);
        }
      } else {
        const q = Number(getValue(boutique, null)) || 0;
        if (q > 0) await onVirement(boutique, boutiqueDestination, null, q);
      }
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
      changerMode("virement");
    } catch (e) { setError(e.message); } finally { setEnvoi(false); }
  };

  const total = isChaussure
    ? POINTURES.reduce((s, p) => s + (Number(getValue(boutique, p)) || 0), 0)
    : Number(getValue(boutique, null)) || 0;

  return (
    <div className="fixed inset-0 flex items-center justify-center p-4 z-10" style={{ background: "rgba(43,35,32,0.45)" }}>
      <div className="rounded-xl p-6 max-w-lg w-full max-h-[90vh] overflow-y-auto" style={{ background: "#FFFDF9" }}>
        <div className="flex items-center justify-between mb-1">
          <p className="font-display text-lg font-semibold">{article.designation}</p>
          <button onClick={onClose}><X size={18} color="#6B5D52" /></button>
        </div>
        <p className="text-xs font-mono mb-5" style={{ color: "#6B5D52" }}>{article.reference}</p>

        <div className="flex gap-2 mb-5">
          {[["corriger", "Corriger (inventaire)"], ["ajouter", "Ajouter du stock"], ["virement", "Virement"]].map(([id, label]) => (
            <button key={id} onClick={() => changerMode(id)} className="px-3 py-1.5 rounded-full text-xs font-medium"
              style={mode === id ? { background: "#8C3B2E", color: "#FBF3EC" } : { background: "transparent", color: "#6B5D52", border: "1px solid #DDD3C4" }}>
              {label}
            </button>
          ))}
        </div>

        {mode === "virement" ? (
          <div className="flex items-center gap-2 mb-5">
            <select value={boutique} onChange={(e) => changerBoutique(e.target.value)} className="px-3 py-1.5 rounded-lg text-sm" style={{ border: "1px solid #DDD3C4" }}>
              {BOUTIQUES.map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
            <span className="text-sm" style={{ color: "#6B5D52" }}>vers</span>
            <select value={boutiqueDestination} onChange={(e) => setBoutiqueDestination(e.target.value)} className="px-3 py-1.5 rounded-lg text-sm" style={{ border: "1px solid #DDD3C4" }}>
              {BOUTIQUES.filter((b) => b !== boutique).map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
          </div>
        ) : (
          <div className="flex gap-2 mb-5">
            {BOUTIQUES.map((b) => (
              <button key={b} onClick={() => changerBoutique(b)} className="px-3 py-1.5 rounded-full text-xs font-medium" style={boutique === b ? { background: "#2B2320", color: "#FBF3EC" } : { background: "transparent", color: "#6B5D52", border: "1px solid #DDD3C4" }}>{b}</button>
            ))}
          </div>
        )}

        {error && <p className="text-sm mb-4" style={{ color: "#B04A3B" }}>{error}</p>}

        {isChaussure ? (
          <div>
            <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
              {POINTURES.map((p) => {
                const dispoSource = stockQty(article, boutique, p);
                return (
                  <div key={p} className="text-center">
                    <p className="text-xs font-mono mb-1" style={{ color: "#8C3B2E" }}>T{p}</p>
                    {mode === "virement" && (
                      <p className="text-xs mb-1" style={{ color: dispoSource > 0 ? "#3F6B4A" : "#B04A3B" }}>
                        {dispoSource} dispo.
                      </p>
                    )}
                    <input
                      className="qty-input"
                      type="number"
                      min="0"
                      max={mode === "virement" ? dispoSource : undefined}
                      value={getValue(boutique, p)}
                      onChange={(e) => {
                        const v = mode === "virement" ? Math.min(Number(e.target.value) || 0, dispoSource) : e.target.value;
                        setValue(boutique, p, v);
                      }}
                    />
                  </div>
                );
              })}
            </div>
            <div className="flex items-center justify-between mt-5 pt-4" style={{ borderTop: "1px solid #EFE7D9" }}>
              <p className="text-xs font-mono uppercase tracking-wide" style={{ color: "#8C3B2E" }}>
                {mode === "corriger" ? `Total pour ${boutique}` : mode === "ajouter" ? "Total à ajouter" : "Total à transférer"}
              </p>
              <p className="font-display text-xl font-semibold">{total}</p>
            </div>
          </div>
        ) : (
          <div>
            <p className="text-xs font-mono mb-1" style={{ color: "#8C3B2E" }}>Quantité</p>
            <input className="qty-input" style={{ width: "80px" }} type="number" min="0" value={getValue(boutique, null)} onChange={(e) => setValue(boutique, null, e.target.value)} />
          </div>
        )}

        <button
          onClick={mode === "corriger" ? soumettreCorriger : mode === "ajouter" ? soumettreAjouter : soumettreVirement}
          disabled={envoi}
          className="w-full mt-5 px-4 py-2.5 rounded-lg text-sm font-medium"
          style={{ background: saved ? "#3F6B4A" : envoi ? "#B8A88F" : "#8C3B2E", color: "#FBF3EC", opacity: envoi ? 0.7 : 1 }}>
          {saved ? "Enregistré ✓" : mode === "corriger" ? `Enregistrer le stock pour ${boutique}` : mode === "ajouter" ? `Ajouter au stock de ${boutique}` : `Transférer vers ${boutiqueDestination}`}
        </button>
      </div>
    </div>
  );
}

// Une ligne de stock est "basse" si elle passe SOUS le seuil fixe, OU sous le pourcentage de son
// stock initial (quand celui-ci est connu — voir StockItem.quantiteInitiale). Un article qui n'a
// jamais été réapprovisionné depuis l'ajout de ce suivi n'a que le seuil fixe qui s'applique.
function ligneEnStockBas(stockItem, parametres) {
  if (!parametres) return false;
  if (stockItem.quantite <= parametres.seuilFixe) return true;
  if (stockItem.quantiteInitiale != null && stockItem.quantiteInitiale > 0) {
    return stockItem.quantite <= (stockItem.quantiteInitiale * parametres.seuilPourcentage) / 100;
  }
  return false;
}
function articleEnStockBas(article, parametres) {
  return (article.stocks || []).some((s) => ligneEnStockBas(s, parametres));
}

function ReglagesStockBas({ parametres, onMaj }) {
  const [seuilFixe, setSeuilFixe] = useState(parametres.seuilFixe);
  const [seuilPourcentage, setSeuilPourcentage] = useState(parametres.seuilPourcentage);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");
  const modifie = seuilFixe !== parametres.seuilFixe || seuilPourcentage !== parametres.seuilPourcentage;

  const enregistrer = async () => {
    setEnvoi(true); setErreur("");
    try {
      const maj = await api.articles.majParametresStock(seuilFixe, seuilPourcentage);
      onMaj(maj);
    } catch (e) { setErreur(e.message); } finally { setEnvoi(false); }
  };

  return (
    <div className="rounded-2xl p-4 mb-5 flex flex-wrap items-end gap-4" style={{ background: "#FFFDF9", border: "1px solid #EAE1D2" }}>
      <div>
        <label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Alerte si quantité ≤</label>
        <input type="number" min="0" value={seuilFixe} onChange={(e) => setSeuilFixe(parseInt(e.target.value, 10) || 0)}
          className="w-24" style={inputStyle} />
      </div>
      <div>
        <label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Ou si quantité ≤ ce % du stock initial</label>
        <input type="number" min="0" max="100" value={seuilPourcentage} onChange={(e) => setSeuilPourcentage(parseInt(e.target.value, 10) || 0)}
          className="w-24" style={inputStyle} />
      </div>
      {modifie && (
        <button onClick={enregistrer} disabled={envoi} className="px-4 py-2 rounded-lg text-sm font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC" }}>
          {envoi ? "Enregistrement..." : "Enregistrer"}
        </button>
      )}
      {erreur && <p className="text-xs w-full" style={{ color: "#B04A3B" }}>{erreur}</p>}
    </div>
  );
}

// Un article est "bientôt épuisé" quand il reste 3 paires ou moins, deux boutiques confondues.
const SEUIL_BIENTOT_EPUISE = 3;

function EtatStockSection({ articles, brands = [], estAdmin }) {
  const BOUTIQUES = useBoutiquesVisibles();
  const [filtreFamille, setFiltreFamille] = useState("Tous");
  const [filtreQuantite, setFiltreQuantite] = useState("tous");
  const [filtreActif, setFiltreActif] = useState("tous");
  const [filtreCollection, setFiltreCollection] = useState("");
  const collectionsEtat = useMemo(() => [...new Set(articles.map((a) => a.collection).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr", { numeric: true })), [articles]);
  const dansCollection = (a) => !filtreCollection || (filtreCollection === "__aucune" ? !a.collection : a.collection === filtreCollection);
  const [parametresStock, setParametresStock] = useState(null);
  const [marqueOuverte, setMarqueOuverte] = useState(null);
  const [reassortOuvert, setReassortOuvert] = useState(false);
  const [detailOuvert, setDetailOuvert] = useState(false);
  const [groupesOuverts, setGroupesOuverts] = useState({}); // ex. { "Chaussure": true, "Chaussure:absent": true }
  const basculer = (cle) => setGroupesOuverts((g) => ({ ...g, [cle]: !g[cle] }));

  useEffect(() => { api.articles.parametresStock().then(setParametresStock).catch(() => {}); }, []);

  const filtered = articles.filter((a) => {
    if (!dansCollection(a)) return false;
    if (filtreFamille !== "Tous" && a.famille !== filtreFamille) return false;
    if (filtreQuantite === "nulle" && totalStock(a) !== 0) return false;
    if (filtreQuantite === "stock" && totalStock(a) === 0) return false;
    if (filtreQuantite === "bas" && !articleEnStockBas(a, parametresStock)) return false;
    if (filtreActif === "actifs" && a.actif === false) return false;
    if (filtreActif === "veille" && a.actif !== false) return false;
    return true;
  });

  // Même logique que "filtered" ci-dessus, mais sans le filtre famille — chaque encart applique
  // ensuite sa propre famille par-dessus, pour que "Actifs uniquement" / "En veille uniquement"
  // se reflète aussi dans les encarts, pas seulement dans le tableau détaillé en dessous.
  const articlesPourEncarts = articles.filter((a) => {
    if (!dansCollection(a)) return false;
    if (filtreQuantite === "nulle" && totalStock(a) !== 0) return false;
    if (filtreQuantite === "stock" && totalStock(a) === 0) return false;
    if (filtreQuantite === "bas" && !articleEnStockBas(a, parametresStock)) return false;
    if (filtreActif === "actifs" && a.actif === false) return false;
    if (filtreActif === "veille" && a.actif !== false) return false;
    return true;
  });

  const totalPourBoutiqueEtFamille = (b, f) =>
    articlesPourEncarts.filter((a) => a.famille === f).reduce((s, a) => s + (a.stocks || []).filter((si) => si.boutique === b).reduce((s2, i) => s2 + i.quantite, 0), 0);

  // Stock par marque : mêmes filtres que ci-dessus (famille, quantité, actifs/veille).
  const lignesParMarque = (() => {
    const parMarque = new Map();
    for (const a of articlesPourEncarts) {
      if (filtreFamille !== "Tous" && a.famille !== filtreFamille) continue;
      const ligne = parMarque.get(a.marqueId) || { nom: brands.find((b) => b.id === a.marqueId)?.nom || "Sans marque", articles: 0, parBoutique: {}, parPointure: {}, total: 0 };
      ligne.articles += 1;
      for (const si of a.stocks || []) {
        ligne.parBoutique[si.boutique] = (ligne.parBoutique[si.boutique] || 0) + si.quantite;
        const cle = si.pointure || "—";
        const pt = ligne.parPointure[cle] || (ligne.parPointure[cle] = {});
        pt[si.boutique] = (pt[si.boutique] || 0) + si.quantite;
        ligne.total += si.quantite;
      }
      parMarque.set(a.marqueId, ligne);
    }
    return [...parMarque.values()].sort((x, y) => y.total - x.total || x.nom.localeCompare(y.nom));
  })();
  const totalGeneralMarques = lignesParMarque.reduce((s, l) => s + l.total, 0);

  // Réassort entre boutiques — articles ACTIFS uniquement (un article en veille ne se réassortit pas).
  // Comme la boutique fonctionne par collection, on ne cherche pas à "racheter" : on repère ce qui peut être
  // déplacé d'une boutique à l'autre, et ce qui va bientôt être épuisé.
  const reassort = (() => {
    const res = {};
    for (const f of FAMILLES) res[f] = { absent: [], pointures: [], bientot: [] };
    for (const a of articles) {
      if (a.actif === false || !res[a.famille]) continue;
      const q = {}; const tot = {};
      for (const b of BOUTIQUES) { q[b] = {}; tot[b] = 0; }
      for (const si of a.stocks || []) {
        if (!q[si.boutique] || si.quantite <= 0) continue;
        const cle = si.pointure || "—";
        q[si.boutique][cle] = (q[si.boutique][cle] || 0) + si.quantite;
        tot[si.boutique] += si.quantite;
      }
      const totalArticle = BOUTIQUES.reduce((t, b) => t + tot[b], 0);
      if (totalArticle > 0 && totalArticle <= SEUIL_BIENTOT_EPUISE) res[a.famille].bientot.push({ article: a, total: totalArticle, tot, q });
      for (const src of BOUTIQUES) for (const dst of BOUTIQUES) {
        if (src === dst) continue;
        if (tot[src] > 0 && tot[dst] === 0) {
          res[a.famille].absent.push({ article: a, src, dst, quantite: tot[src], pointures: q[src] });
        } else if (tot[src] > 0 && tot[dst] > 0) {
          const manquantes = Object.keys(q[src]).filter((pt) => !(q[dst][pt] > 0));
          if (manquantes.length > 0) res[a.famille].pointures.push({ article: a, src, dst, pointures: Object.fromEntries(manquantes.map((pt) => [pt, q[src][pt]])) });
        }
      }
    }
    return res;
  })();
  const texteTailles = (obj) => Object.keys(obj).sort((x, y) => (parseFloat(x) || 999) - (parseFloat(y) || 999)).map((pt) => `${pt === "—" ? "sans pointure" : `T${pt}`}×${obj[pt]}`).join(", ");
  const nbReassortTotal = FAMILLES.reduce((t, f) => t + reassort[f].absent.length + reassort[f].pointures.length + reassort[f].bientot.length, 0);

  const totalFamille = (f) => articlesPourEncarts.filter((a) => a.famille === f).reduce((s, a) => s + totalStock(a), 0);

  return (
    <div>
      <div className="flex gap-2 mb-3">
        {["Tous", ...FAMILLES].map((f) => (
          <button key={f} onClick={() => setFiltreFamille(f)} className="px-4 py-2 rounded-full text-sm font-medium"
            style={filtreFamille === f ? { background: "#2B2320", color: "#FBF3EC" } : { background: "transparent", color: "#6B5D52", border: "1px solid #DDD3C4" }}>
            {f}
          </button>
        ))}
      </div>
      <div className="flex gap-2 mb-3">
        {[["tous", "Tout"], ["stock", "En stock"], ["nulle", "Quantité nulle"]].map(([id, label]) => (
          <button key={id} onClick={() => setFiltreQuantite(id)} className="px-4 py-2 rounded-full text-sm font-medium"
            style={filtreQuantite === id ? { background: "#8C3B2E", color: "#FBF3EC" } : { background: "transparent", color: "#6B5D52", border: "1px solid #DDD3C4" }}>
            {label}
          </button>
        ))}
      </div>
      {collectionsEtat.length > 0 && (
        <div className="mb-3 flex items-center gap-2 flex-wrap">
          <span className="text-sm" style={{ color: "#6B5D52" }}>Collection :</span>
          <select value={filtreCollection} onChange={(e) => setFiltreCollection(e.target.value)} style={{ ...selectStyle, width: "auto", marginTop: 0 }}>
            <option value="">Toutes les collections</option>{collectionsEtat.map((c) => <option key={c} value={c}>{c}</option>)}<option value="__aucune">Sans collection</option>
          </select>
        </div>
      )}
      <div className="flex gap-2 mb-5">
        {[["tous", "Actifs + en veille"], ["actifs", "Actifs uniquement"], ["veille", "En veille uniquement"]].map(([id, label]) => (
          <button key={id} onClick={() => setFiltreActif(id)} className="px-4 py-2 rounded-full text-sm font-medium"
            style={filtreActif === id ? { background: "#6B5D52", color: "#FBF3EC" } : { background: "transparent", color: "#6B5D52", border: "1px solid #DDD3C4" }}>
            {label}
          </button>
        ))}
      </div>

      <div className="grid sm:grid-cols-2 gap-4 mb-6">
        {FAMILLES.map((f) => (
          <div key={f} className="rounded-2xl p-4" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
            <p className="text-xs font-mono uppercase tracking-wide mb-2" style={{ color: "#8C3B2E" }}>
              {f}s en stock{filtreActif === "actifs" ? " (actifs)" : filtreActif === "veille" ? " (en veille)" : ""}
            </p>
            <div className="flex gap-6 items-end">
              {BOUTIQUES.map((b) => (
                <div key={b}>
                  <p className="text-xs" style={{ color: "#6B5D52" }}>{b}</p>
                  <p className="font-display text-lg font-semibold">{totalPourBoutiqueEtFamille(b, f)}</p>
                </div>
              ))}
              <div>
                <p className="text-xs" style={{ color: "#6B5D52" }}>Total</p>
                <p className="font-display text-xl font-semibold" style={{ color: "#8C3B2E" }}>{totalFamille(f)}</p>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="rounded-2xl overflow-hidden mb-6" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
        <p className="text-xs font-mono uppercase tracking-wide px-4 pt-3 pb-2" style={{ color: "#8C3B2E" }}>
          Stock par marque (clique sur une marque pour voir les pointures){filtreFamille !== "Tous" ? ` — ${filtreFamille}s` : ""}{filtreActif === "actifs" ? " (actifs)" : filtreActif === "veille" ? " (en veille)" : ""}
        </p>
        <table className="w-full text-sm">
          <thead>
            <tr style={{ background: "#F1E9DC", color: "#6B5D52" }}>
              <th className="text-left px-4 py-2">Marque</th>
              <th className="text-right px-4 py-2">Articles</th>
              {BOUTIQUES.map((b) => <th key={b} className="text-right px-4 py-2">{b}</th>)}
              <th className="text-right px-4 py-2">Total</th>
            </tr>
          </thead>
          <tbody>
            {lignesParMarque.map((l) => {
              const ouverte = marqueOuverte === l.nom;
              const pointures = Object.keys(l.parPointure)
                .filter((k) => BOUTIQUES.some((b) => l.parPointure[k][b] > 0))
                .sort((x, y) => (parseFloat(x) || 999) - (parseFloat(y) || 999));
              return (
                <Fragment key={l.nom}>
                  <tr onClick={() => setMarqueOuverte(ouverte ? null : l.nom)} className="cursor-pointer" style={{ borderTop: "1px solid #EFE7D9", background: ouverte ? "#FAF6EE" : undefined }}>
                    <td className="px-4 py-2">{ouverte ? "▾" : "▸"} {l.nom}</td>
                    <td className="text-right px-4 py-2" style={{ color: "#6B5D52" }}>{l.articles}</td>
                    {BOUTIQUES.map((b) => <td key={b} className="text-right px-4 py-2">{l.parBoutique[b] || 0}</td>)}
                    <td className="text-right px-4 py-2 font-semibold">{l.total}</td>
                  </tr>
                  {ouverte && (
                    <tr style={{ background: "#FAF6EE" }}>
                      <td colSpan={3 + BOUTIQUES.length} className="px-4 pb-3 pt-1">
                        {pointures.length === 0 ? <p className="text-xs" style={{ color: "#6B5D52" }}>Aucune paire en stock.</p> : (
                          <table className="text-xs" style={{ minWidth: 280 }}>
                            <thead>
                              <tr style={{ color: "#6B5D52" }}>
                                <th className="text-left pr-6 py-1">Pointure</th>
                                {BOUTIQUES.map((b) => <th key={b} className="text-right px-4 py-1">{b}</th>)}
                                <th className="text-right pl-4 py-1">Total</th>
                              </tr>
                            </thead>
                            <tbody>
                              {pointures.map((pt) => (
                                <tr key={pt} style={{ borderTop: "1px solid #EFE7D9" }}>
                                  <td className="pr-6 py-1 font-medium">{pt === "—" ? "Sans pointure" : `T${pt}`}</td>
                                  {BOUTIQUES.map((b) => <td key={b} className="text-right px-4 py-1">{l.parPointure[pt][b] || 0}</td>)}
                                  <td className="text-right pl-4 py-1 font-semibold">{BOUTIQUES.reduce((t, b) => t + (l.parPointure[pt][b] || 0), 0)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
            {lignesParMarque.length === 0 && (
              <tr><td colSpan={3 + BOUTIQUES.length} className="px-4 py-4 text-center" style={{ color: "#6B5D52" }}>Aucune marque.</td></tr>
            )}
            {lignesParMarque.length > 0 && (
              <tr style={{ borderTop: "2px solid #DDD3C4", background: "#FAF6EE" }}>
                <td className="px-4 py-2 font-semibold">Total</td>
                <td className="text-right px-4 py-2" style={{ color: "#6B5D52" }}>{lignesParMarque.reduce((s, l) => s + l.articles, 0)}</td>
                {BOUTIQUES.map((b) => <td key={b} className="text-right px-4 py-2 font-semibold">{lignesParMarque.reduce((s, l) => s + (l.parBoutique[b] || 0), 0)}</td>)}
                <td className="text-right px-4 py-2 font-semibold" style={{ color: "#8C3B2E" }}>{totalGeneralMarques}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="rounded-2xl overflow-hidden mb-6" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
        <button type="button" onClick={() => setReassortOuvert(!reassortOuvert)} className="w-full flex items-center justify-between px-4 py-3 text-left">
          <span className="text-xs font-mono uppercase tracking-wide" style={{ color: "#8C3B2E" }}>{reassortOuvert ? "▾" : "▸"} Réassort entre boutiques</span>
          <span className="text-xs" style={{ color: "#6B5D52" }}>{nbReassortTotal} à regarder · articles actifs</span>
        </button>
        {reassortOuvert && (
          <div style={{ borderTop: "1px solid #EFE7D9" }}>
            {FAMILLES.map((f) => {
              const r = reassort[f];
              const nb = r.absent.length + r.pointures.length + r.bientot.length;
              const ouverte = !!groupesOuverts[f];
              const sections = [
                ["absent", "À transférer — article absent d'une boutique", r.absent, (l) => (
                  <>De <strong>{l.src}</strong> vers <strong>{l.dst}</strong> : {l.quantite} paire(s) <span style={{ color: "#6B5D52" }}>({texteTailles(l.pointures)})</span></>
                )],
                ["pointures", "À transférer — pointures manquantes dans une boutique", r.pointures, (l) => (
                  <>De <strong>{l.src}</strong> vers <strong>{l.dst}</strong> : <span style={{ color: "#6B5D52" }}>{texteTailles(l.pointures)}</span></>
                )],
                ["bientot", `Bientôt épuisés (${SEUIL_BIENTOT_EPUISE} paires ou moins en tout)`, r.bientot, (l) => (
                  <>{l.total} paire(s) en tout : {BOUTIQUES.map((b) => `${b} ${l.tot[b]}`).join(" · ")} <span style={{ color: "#6B5D52" }}>({texteTailles(Object.assign({}, ...BOUTIQUES.map((b) => l.q[b])))})</span></>
                )],
              ];
              return (
                <div key={f} style={{ borderTop: "1px solid #EFE7D9" }}>
                  <button type="button" onClick={() => basculer(f)} className="w-full flex items-center justify-between px-4 py-2 text-left text-sm font-medium" style={{ background: ouverte ? "#FAF6EE" : undefined }}>
                    <span>{ouverte ? "▾" : "▸"} {f}s</span>
                    <span className="text-xs font-normal" style={{ color: "#6B5D52" }}>{nb} à regarder</span>
                  </button>
                  {ouverte && (
                    <div className="px-4 pb-3" style={{ background: "#FAF6EE" }}>
                      {nb === 0 && <p className="text-xs py-2" style={{ color: "#6B5D52" }}>Rien à signaler.</p>}
                      {sections.map(([cle, titre, lignes, rendu]) => lignes.length > 0 && (
                        <div key={cle} className="mt-2">
                          <button type="button" onClick={() => basculer(`${f}:${cle}`)} className="text-xs font-medium text-left" style={{ color: "#8C3B2E" }}>
                            {groupesOuverts[`${f}:${cle}`] ? "▾" : "▸"} {titre} ({lignes.length})
                          </button>
                          {groupesOuverts[`${f}:${cle}`] && (
                            <ul className="mt-1">
                              {lignes.map((l, i) => (
                                <li key={`${l.article.id}-${i}`} className="text-xs py-1" style={{ borderTop: "1px solid #EFE7D9" }}>
                                  <span className="font-medium">{l.article.designation}</span> <span className="font-mono" style={{ color: "#6B5D52" }}>· {l.article.reference}</span>
                                  <br />{rendu(l)}
                                </li>
                              ))}
                            </ul>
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
      </div>

      <div className="rounded-2xl overflow-hidden" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
        <button type="button" onClick={() => setDetailOuvert(!detailOuvert)} className="w-full flex items-center justify-between px-4 py-3 text-left">
          <span className="text-xs font-mono uppercase tracking-wide" style={{ color: "#8C3B2E" }}>{detailOuvert ? "▾" : "▸"} Détail article par article</span>
          <span className="text-xs" style={{ color: "#6B5D52" }}>{filtered.length} article(s)</span>
        </button>
        {detailOuvert && (
        <table className="w-full text-sm" style={{ borderTop: "1px solid #EFE7D9" }}>
          <thead>
            <tr style={{ background: "#F1E9DC", color: "#6B5D52" }}>
              <th className="text-left px-4 py-2">Article</th>
              <th className="text-left px-4 py-2">Famille</th>
              {BOUTIQUES.map((b) => <th key={b} className="text-right px-4 py-2">{b}</th>)}
              <th className="text-right px-4 py-2">Total</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((a) => {
              return (
              <tr key={a.id} style={{ borderTop: "1px solid #EFE7D9" }}>
                <td className="px-4 py-2">
                  {a.designation} <span className="font-mono text-xs" style={{ color: "#6B5D52" }}>· {a.reference}</span>
                  {a.actif === false && <span className="text-xs ml-2 px-2 py-0.5 rounded-full" style={{ background: "#DDD3C4", color: "#6B5D52" }}>En veille</span>}
                </td>
                <td className="px-4 py-2">{a.famille}</td>
                {BOUTIQUES.map((b) => {
                  const stockLigne = (a.stocks || []).filter((s) => s.boutique === b);
                  const total = stockLigne.reduce((s, i) => s + i.quantite, 0);
                  return <td key={b} className="text-right px-4 py-2">{total}</td>;
                })}
                <td className="text-right px-4 py-2 font-semibold">{totalStock(a)}</td>
              </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr><td colSpan={2 + BOUTIQUES.length + 1} className="px-4 py-6 text-center" style={{ color: "#6B5D52" }}>Aucun article.</td></tr>
            )}
          </tbody>
        </table>
        )}
      </div>
   </div>
  );
}

function VirementsSection({ articles, onDone }) {
  const [articleId, setArticleId] = useState("");
  const [search, setSearch] = useState("");
  const [boutiqueSource, setBoutiqueSource] = useState(BOUTIQUES[0]);
  const [boutiqueDestination, setBoutiqueDestination] = useState(BOUTIQUES[1] || BOUTIQUES[0]);
  const [values, setValues] = useState({});
  const [error, setError] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [saved, setSaved] = useState(false);

  const article = articles.find((a) => a.id === articleId);
  const { pointuresDe } = usePointures();
  const POINTURES = pointuresDe(article);
  const isChaussure = article?.famille === "Chaussure";

  const choisirArticle = (a) => {
    setArticleId(a.id);
    setSearch("");
    setValues({});
    setError("");
  };

  const changerSource = (b) => {
    setBoutiqueSource(b);
    if (b === boutiqueDestination) {
      const autre = BOUTIQUES.find((x) => x !== b);
      if (autre) setBoutiqueDestination(autre);
    }
    setValues({});
  };

  const getValue = (p) => values[p || ""] || 0;
  const setValue = (p, v, dispo) => setValues((prev) => ({ ...prev, [p || ""]: Math.min(Number(v) || 0, dispo) }));

  const total = isChaussure
    ? POINTURES.reduce((s, p) => s + getValue(p), 0)
    : getValue(null);

  const soumettre = async () => {
    if (!article) return;
    if (total <= 0) { setError("Indique au moins une quantité à transférer."); return; }
    setEnvoi(true);
    setError("");
    try {
      if (isChaussure) {
        for (const p of POINTURES) {
          const q = getValue(p);
          if (q > 0) await api.articles.virementStock(article.id, boutiqueSource, boutiqueDestination, p, q);
        }
      } else {
        const q = getValue(null);
        if (q > 0) await api.articles.virementStock(article.id, boutiqueSource, boutiqueDestination, null, q);
      }
      setSaved(true);
      setValues({});
      onDone();
      setTimeout(() => setSaved(false), 2000);
    } catch (e) { setError(e.message); } finally { setEnvoi(false); }
  };

  const resultats = search.trim()
    ? articles.filter((a) => a.designation.toLowerCase().includes(search.toLowerCase()) || a.reference.toLowerCase().includes(search.toLowerCase())).slice(0, 20)
    : [];

  return (
    <div className="max-w-2xl">
      <div className="rounded-2xl p-5" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
        <p className="font-display text-lg font-semibold mb-4">Transférer du stock entre boutiques</p>

        <div className="mb-4">
          <label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Article</label>
          {article ? (
            <div className="flex items-center justify-between px-3 py-2 rounded-lg" style={{ background: "#F1E9DC" }}>
              <span className="text-sm">{article.designation} · {article.reference}</span>
              <button onClick={() => { setArticleId(""); setValues({}); }} style={{ color: "#B04A3B" }}><X size={14} /></button>
            </div>
          ) : (
            <div className="relative">
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher un article…" style={{ ...selectStyle, paddingLeft: "32px", width: "100%" }} />
              <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2" color="#6B5D52" />
              {search.trim() && (
                <div className="absolute z-10 w-full mt-1 rounded-lg overflow-hidden max-h-56 overflow-y-auto" style={{ background: "#FFFFFF", border: "1px solid #DDD3C4" }}>
                  {resultats.map((a) => (
                    <button key={a.id} onClick={() => choisirArticle(a)} className="w-full text-left px-3 py-2 text-sm" style={{ background: "#FFFFFF" }}>
                      {a.designation} · {a.reference} <span style={{ color: "#6B5D52" }}>({totalStock(a)} en stock)</span>
                    </button>
                  ))}
                  {resultats.length === 0 && <div className="px-3 py-2 text-sm" style={{ color: "#6B5D52" }}>Aucun article trouvé.</div>}
                </div>
              )}
            </div>
          )}
        </div>

        {article && (
          <>
            <div className="flex items-center gap-2 mb-5">
              <select value={boutiqueSource} onChange={(e) => changerSource(e.target.value)} className="px-3 py-1.5 rounded-lg text-sm" style={{ border: "1px solid #DDD3C4" }}>
                {BOUTIQUES.map((b) => <option key={b} value={b}>{b}</option>)}
              </select>
              <span className="text-sm" style={{ color: "#6B5D52" }}>vers</span>
              <select value={boutiqueDestination} onChange={(e) => setBoutiqueDestination(e.target.value)} className="px-3 py-1.5 rounded-lg text-sm" style={{ border: "1px solid #DDD3C4" }}>
                {BOUTIQUES.filter((b) => b !== boutiqueSource).map((b) => <option key={b} value={b}>{b}</option>)}
              </select>
            </div>

            {error && <p className="text-sm mb-4" style={{ color: "#B04A3B" }}>{error}</p>}

            {isChaussure ? (
              <div>
                <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                  {POINTURES.map((p) => {
                    const dispo = stockQty(article, boutiqueSource, p);
                    return (
                      <div key={p} className="text-center">
                        <p className="text-xs font-mono mb-1" style={{ color: "#8C3B2E" }}>T{p}</p>
                        <p className="text-xs mb-1" style={{ color: dispo > 0 ? "#3F6B4A" : "#B04A3B" }}>{dispo} dispo.</p>
                        <input className="qty-input" type="number" min="0" max={dispo} value={getValue(p)} onChange={(e) => setValue(p, e.target.value, dispo)} />
                      </div>
                    );
                  })}
                </div>
                <div className="flex items-center justify-between mt-5 pt-4" style={{ borderTop: "1px solid #EFE7D9" }}>
                  <p className="text-xs font-mono uppercase tracking-wide" style={{ color: "#8C3B2E" }}>Total à transférer</p>
                  <p className="font-display text-xl font-semibold">{total}</p>
                </div>
              </div>
            ) : (
              <div>
                <p className="text-xs font-mono mb-1" style={{ color: "#8C3B2E" }}>
                  Disponible à {boutiqueSource} : {stockQty(article, boutiqueSource, null)}
                </p>
                <input className="qty-input" style={{ width: "80px" }} type="number" min="0" max={stockQty(article, boutiqueSource, null)} value={getValue(null)} onChange={(e) => setValue(null, e.target.value, stockQty(article, boutiqueSource, null))} />
              </div>
            )}

            <button onClick={soumettre} disabled={envoi}
              className="w-full mt-5 px-4 py-2.5 rounded-lg text-sm font-medium"
              style={{ background: saved ? "#3F6B4A" : envoi ? "#B8A88F" : "#8C3B2E", color: "#FBF3EC", opacity: envoi ? 0.7 : 1 }}>
              {saved ? "Transféré ✓" : `Transférer vers ${boutiqueDestination}`}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function ImportSection({ brands, onImported }) {
  const { fonctions: fonctionsImport } = useAuth();
  const [marqueId, setMarqueId] = useState(brands?.[0]?.id || "");
  const [famille, setFamille] = useState("Chaussure");
  const [modeQuantite, setModeQuantite] = useState("pointure");
  const [boutique, setBoutique] = useState("");
  const [fichier, setFichier] = useState(null);
  const [apercu, setApercu] = useState(null);
  const [lignesEdit, setLignesEdit] = useState([]);
  const [chargement, setChargement] = useState(false);
  const [erreur, setErreur] = useState("");
  const [resultat, setResultat] = useState(null);
  const [collection, setCollection] = useState("");
  const [nouveauxArticles, setNouveauxArticles] = useState(false);

  // Suggestion de mode par defaut selon la famille choisie — reste modifiable manuellement,
  // pour les familles a venir (bijoux, etc.) qui n'ont pas forcement besoin de pointures.
  useEffect(() => {
    setModeQuantite(famille === "Chaussure" ? "pointure" : "simple");
  }, [famille]);

  useEffect(() => {
    if (resultat || erreur) window.scrollTo({ top: 0, behavior: "smooth" });
  }, [resultat, erreur]);

  const analyser = async () => {
    if (!fichier || !marqueId) { setErreur("Choisis une marque et un fichier."); return; }
    if (!boutique) { setErreur("Choisis la boutique concernée par cet arrivage."); return; }
    setChargement(true); setErreur(""); setResultat(null);
    try {
      const fd = new FormData();
      fd.append("fichier", fichier);
      fd.append("marqueId", marqueId);
      fd.append("famille", famille);
      fd.append("modeQuantite", modeQuantite);
      fd.append("boutique", boutique);
      const res = await api.articles.importApercu(fd);
      setApercu(res);
      setLignesEdit(res.lignes.map((l) => ({ ...l, prixVente: l.ecartPrix ? l.ancienPrix : (l.nouveauPrix ?? l.ancienPrix) })));
    } catch (e) { setErreur(e.message); } finally { setChargement(false); }
  };

  const confirmer = async () => {
    setChargement(true); setErreur("");
    try {
      const res = await api.articles.importConfirmer({
        marqueId, famille, modeQuantite, boutique, collection: collection.trim() || undefined,
        lignes: lignesEdit.map((l) => ({ designation: l.designation, articleId: nouveauxArticles ? undefined : l.articleId, prixVente: nouveauxArticles ? (l.nouveauPrix ?? l.prixVente) : l.prixVente, quantites: l.quantites })),
      });
      setResultat(res);
      setApercu(null);
      setFichier(null);
      setCollection(""); setNouveauxArticles(false);
      onImported();
    } catch (e) { setErreur(e.message); } finally { setChargement(false); }
  };

  const choisirPrix = (idx, prix) => {
    setLignesEdit((prev) => prev.map((l, i) => (i === idx ? { ...l, prixVente: prix } : l)));
  };

  return (
    <div>
      <div className="rounded-2xl p-5 mb-6" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
        <p className="font-display text-lg font-semibold mb-4">Importer un arrivage (mise en stock)</p>
        <ChampCollection valeur={collection} onChange={setCollection} />
        {fonctionsImport?.stockCollections && (
          <label className="flex items-start gap-2 text-sm mb-4 cursor-pointer"><input type="checkbox" checked={nouveauxArticles} onChange={(e) => setNouveauxArticles(e.target.checked)} className="mt-1" /><span><strong>Ce sont de nouveaux articles</strong> : ne pas les ajouter aux articles existants du même nom. À cocher quand une marque revient dans une nouvelle collection, pour que l'ancien stock et le nouveau restent séparés.</span></label>
        )}
        <div className="grid sm:grid-cols-4 gap-3 mb-4">
          <div>
            <label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Marque</label>
            <select value={marqueId} onChange={(e) => setMarqueId(e.target.value)} style={selectStyle}>
              <option value="">— Choisir —</option>
              {brands.map((b) => <option key={b.id} value={b.id}>{b.nom}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Famille</label>
            <select value={famille} onChange={(e) => setFamille(e.target.value)} style={selectStyle}>
              {FAMILLES.map((f) => <option key={f}>{f}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Colonnes du fichier</label>
            <select value={modeQuantite} onChange={(e) => setModeQuantite(e.target.value)} style={selectStyle}>
              <option value="pointure">Par pointure (T{POINTURES[0]} à T{POINTURES[POINTURES.length - 1]})</option>
              <option value="simple">Quantité simple (un seul total)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Boutique</label>
            <select value={boutique} onChange={(e) => setBoutique(e.target.value)} style={selectStyle}>
              <option value="">— Choisir —</option>
              {BOUTIQUES.map((b) => <option key={b}>{b}</option>)}
            </select>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <input type="file" accept=".xls,.xlsx" onChange={(e) => setFichier(e.target.files?.[0] || null)} className="text-sm" />
          <button onClick={analyser} disabled={chargement || !fichier} className="px-4 py-2 rounded-lg text-sm font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC", opacity: chargement || !fichier ? 0.6 : 1 }}>
            {chargement ? "Analyse..." : "Analyser le fichier"}
          </button>
        </div>
        <p className="text-xs mt-2" style={{ color: "#6B5D52" }}>
          {modeQuantite === "pointure" ? `Colonnes attendues : REFERENCES, T${POINTURES[0]} à T${POINTURES[POINTURES.length - 1]}, PRIX DE VENTE.` : "Colonnes attendues : REFERENCES, QUANTITE, PRIX DE VENTE."}
          {" "}Le choix "Colonnes du fichier" est indépendant de la famille — utile si un nouveau type de produit (bijoux, etc.) n'a pas besoin de pointures.
        </p>
      </div>

      {erreur && <p className="text-sm mb-4 p-3 rounded-lg" style={{ color: "#B04A3B", background: "#FBEAE7" }}>⚠ {erreur}</p>}

      {resultat && (
        <div className="rounded-2xl p-5 mb-6" style={{ background: "#E9F0EA", border: "1px solid #C9DECD" }}>
          <p className="font-medium text-sm" style={{ color: "#3F6B4A" }}>
            Import terminé : {resultat.articlesCreees} article(s) créé(s), {resultat.articlesMisesAJour} prix mis à jour, {resultat.mouvements} mouvement(s) de stock enregistré(s).
          </p>
        </div>
      )}

      {apercu && (
        <div>
          <div className="flex items-center gap-4 mb-4 flex-wrap">
            <p className="text-sm" style={{ color: "#6B5D52" }}>
              <strong>{apercu.marque}</strong> · {apercu.famille} · {apercu.boutique} — {apercu.nbNouveaux} nouveau(x), {apercu.nbExistants} existant(s)
              {apercu.nbEcartsPrix > 0 && <span style={{ color: "#B04A3B" }}> · {apercu.nbEcartsPrix} écart(s) de prix à valider</span>}
            </p>
          </div>

          <div className="rounded-2xl overflow-hidden mb-5" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
            <table className="w-full text-sm">
              <thead>
                <tr style={{ background: "#F1E9DC", color: "#6B5D52" }}>
                  <th className="text-left px-4 py-2">Désignation</th>
                  <th className="text-left px-4 py-2">Statut</th>
                  <th className="text-right px-4 py-2">Quantité à ajouter</th>
                  <th className="text-right px-4 py-2">Prix</th>
                </tr>
              </thead>
              <tbody>
                {lignesEdit.map((l, i) => (
                  <tr key={i} style={{ borderTop: "1px solid #EFE7D9" }}>
                    <td className="px-4 py-2">{l.designation}</td>
                    <td className="px-4 py-2">
                      {l.existant
                        ? <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: "#F1E9DC", color: "#6B5D52" }}>Existant</span>
                        : <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: "#8C3B2E", color: "#FBF3EC" }}>Nouveau</span>}
                    </td>
                    <td className="text-right px-4 py-2">{l.quantiteTotale}</td>
                    <td className="text-right px-4 py-2">
                      {l.ecartPrix ? (
                        <div className="flex items-center justify-end gap-2">
                          <span className="text-xs" style={{ color: "#B04A3B" }}>{l.ancienPrix} F → {l.nouveauPrix} F</span>
                          <select value={l.prixVente} onChange={(e) => choisirPrix(i, Number(e.target.value))} className="text-xs px-2 py-1 rounded" style={{ border: "1px solid #DDD3C4" }}>
                            <option value={l.ancienPrix}>Garder {l.ancienPrix} F</option>
                            <option value={l.nouveauPrix}>Prendre {l.nouveauPrix} F</option>
                          </select>
                        </div>
                      ) : (
                        <span>{l.prixVente ? `${l.prixVente} F` : "—"}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end gap-3">
            <button onClick={() => { setApercu(null); setFichier(null); }} className="px-4 py-2 rounded-lg text-sm" style={{ color: "#6B5D52" }}>Annuler</button>
            <button onClick={confirmer} disabled={chargement} className="px-4 py-2 rounded-lg text-sm font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC", opacity: chargement ? 0.6 : 1 }}>
              {chargement ? "Import en cours..." : "Confirmer l'import"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
// ------------------------------------------------------------
// INVENTAIRE (export/import Excel) — comme les anciennes habitudes clients (Abigescom) :
// on télécharge une feuille Excel avec le stock système, on la remplit à la main pendant
// le comptage physique, puis on la réimporte pour appliquer les écarts.
// ------------------------------------------------------------
function InventaireSection({ brands, onApplique, stockCol }) {
  const [avecVeille, setAvecVeille] = useState(false);
  const [boutique, setBoutique] = useState(BOUTIQUES[0]);
  const [marqueId, setMarqueId] = useState("");
  const [famille, setFamille] = useState("");
  const [telechargement, setTelechargement] = useState(false);

  const [fichier, setFichier] = useState(null);
  const [apercu, setApercu] = useState(null);
  const [notes, setNotes] = useState("");
  const [chargement, setChargement] = useState(false);
  const [erreur, setErreur] = useState("");
  const [resultat, setResultat] = useState(null);

  useEffect(() => {
    if (resultat || erreur) window.scrollTo({ top: 0, behavior: "smooth" });
  }, [resultat, erreur]);

  const telecharger = async () => {
    setTelechargement(true); setErreur("");
    try {
      await api.inventaire.export({ boutique, marqueId: marqueId || undefined, famille: famille || undefined, avecVeille });
    } catch (e) { setErreur(e.message); } finally { setTelechargement(false); }
  };

  const analyser = async () => {
    if (!fichier) { setErreur("Choisis le fichier Excel rempli à réimporter."); return; }
    setChargement(true); setErreur(""); setResultat(null);
    try {
      const fd = new FormData();
      fd.append("fichier", fichier);
      fd.append("boutique", boutique);
      const res = await api.inventaire.apercu(fd);
      setApercu(res);
    } catch (e) { setErreur(e.message); } finally { setChargement(false); }
  };

  const confirmer = async () => {
    setChargement(true); setErreur("");
    try {
      const lignesAAppliquer = apercu.lignes
        .filter((l) => l.statut === "OK" && l.ecart !== 0)
        .map((l) => ({ articleId: l.articleId, pointure: l.pointure, quantiteComptee: l.quantiteComptee }));
      const res = await api.inventaire.confirmer({ boutique, notes: notes || undefined, lignes: lignesAAppliquer });
      setResultat(res);
      setApercu(null);
      setFichier(null);
      setNotes("");
      onApplique();
    } catch (e) { setErreur(e.message); } finally { setChargement(false); }
  };

  const badgeStatut = (statut) => {
    const styles = {
      OK: { background: "#E9F0EA", color: "#3F6B4A", label: "OK" },
      INTROUVABLE: { background: "#FBEAE7", color: "#B04A3B", label: "Référence introuvable" },
      ERREUR: { background: "#FBEAE7", color: "#B04A3B", label: "Erreur" },
      IGNOREE: { background: "#F1E9DC", color: "#6B5D52", label: "Ignorée (vide)" },
    };
    const s = styles[statut] || styles.ERREUR;
    return <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: s.background, color: s.color }}>{s.label}</span>;
  };

  return (
    <div>
      <div className="rounded-2xl p-5 mb-6" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
        <p className="font-display text-lg font-semibold mb-1">1. Télécharger la feuille de comptage</p>
        <p className="text-xs mb-4" style={{ color: "#6B5D52" }}>
          Génère un fichier Excel avec chaque article (et pointure) de la sélection, son stock système, et une colonne "Stock Compté" à remplir pendant l'inventaire physique. Ne modifie rien en base.
        </p>
        <div className="grid sm:grid-cols-3 gap-3 mb-4">
          <div>
            <label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Boutique</label>
            <select value={boutique} onChange={(e) => setBoutique(e.target.value)} style={selectStyle}>
              {BOUTIQUES.map((b) => <option key={b}>{b}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Marque (optionnel)</label>
            <select value={marqueId} onChange={(e) => setMarqueId(e.target.value)} style={selectStyle}>
              <option value="">Toutes les marques</option>
              {brands.map((b) => <option key={b.id} value={b.id}>{b.nom}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Famille (optionnel)</label>
            <select value={famille} onChange={(e) => setFamille(e.target.value)} style={selectStyle}>
              <option value="">Toutes les familles</option>
              {FAMILLES.map((f) => <option key={f}>{f}</option>)}
            </select>
          </div>
        </div>
        {stockCol && (
          <label className="flex items-center gap-2 text-sm mb-3" style={{ color: "#6B5D52" }}>
            <input type="checkbox" checked={avecVeille} onChange={(e) => setAvecVeille(e.target.checked)} />
            Inclure les articles en veille qui ont du stock (statut « En veille »)
          </label>
        )}
        <button onClick={telecharger} disabled={telechargement} className="px-4 py-2 rounded-lg text-sm font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC", opacity: telechargement ? 0.6 : 1 }}>
          {telechargement ? "Génération..." : "⬇ Télécharger la feuille Excel"}
        </button>
      </div>

      <div className="rounded-2xl p-5 mb-6" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
        <p className="font-display text-lg font-semibold mb-1">2. Réimporter le fichier rempli</p>
        <p className="text-xs mb-4" style={{ color: "#6B5D52" }}>
          Ne touche pas aux colonnes Référence et Pointure — seule la colonne "Stock Compté" doit être remplie. Les lignes laissées vides sont ignorées (le stock système reste inchangé).
        </p>
        <div className="flex items-center gap-3">
          <input type="file" accept=".xls,.xlsx" onChange={(e) => setFichier(e.target.files?.[0] || null)} className="text-sm" />
          <button onClick={analyser} disabled={chargement || !fichier} className="px-4 py-2 rounded-lg text-sm font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC", opacity: chargement || !fichier ? 0.6 : 1 }}>
            {chargement ? "Analyse..." : "Analyser le fichier"}
          </button>
        </div>
      </div>

      {erreur && <p className="text-sm mb-4 p-3 rounded-lg" style={{ color: "#B04A3B", background: "#FBEAE7" }}>⚠ {erreur}</p>}

      {resultat && (
        <div className="rounded-2xl p-5 mb-6" style={{ background: "#E9F0EA", border: "1px solid #C9DECD" }}>
          <p className="font-medium text-sm" style={{ color: "#3F6B4A" }}>
            Inventaire appliqué : {resultat.corrections} correction(s) enregistrée(s), {resultat.inchanges} article(s) déjà juste(s).
            {resultat.erreurs?.length > 0 && ` ${resultat.erreurs.length} erreur(s).`}
          </p>
        </div>
      )}

      {apercu && (
        <div>
          <div className="flex items-center gap-4 mb-4 flex-wrap">
            <p className="text-sm" style={{ color: "#6B5D52" }}>
              {apercu.nombreLignes} ligne(s) lue(s) — {apercu.nombreOk} reconnue(s), {apercu.nombreEcarts} écart(s) à corriger
              {apercu.nombreIntrouvables > 0 && <span style={{ color: "#B04A3B" }}> · {apercu.nombreIntrouvables} référence(s) introuvable(s)</span>}
              {apercu.nombreErreurs > 0 && <span style={{ color: "#B04A3B" }}> · {apercu.nombreErreurs} ligne(s) en erreur</span>}
            </p>
          </div>

          <div className="rounded-2xl overflow-hidden mb-5" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
            <table className="w-full text-sm">
              <thead>
                <tr style={{ background: "#F1E9DC", color: "#6B5D52" }}>
                  <th className="text-left px-4 py-2">Référence</th>
                  <th className="text-left px-4 py-2">Désignation</th>
                  <th className="text-left px-4 py-2">Pointure</th>
                  <th className="text-right px-4 py-2">Stock système</th>
                  <th className="text-right px-4 py-2">Stock compté</th>
                  <th className="text-right px-4 py-2">Écart</th>
                  <th className="text-left px-4 py-2">Statut</th>
                </tr>
              </thead>
              <tbody>
                {apercu.lignes.map((l, i) => (
                  <tr key={i} style={{ borderTop: "1px solid #EFE7D9" }}>
                    <td className="px-4 py-2">{l.reference || "—"}</td>
                    <td className="px-4 py-2">{l.designation || "—"}</td>
                    <td className="px-4 py-2">{l.pointure || "—"}</td>
                    <td className="text-right px-4 py-2">{l.statut === "OK" ? l.stockActuel : "—"}</td>
                    <td className="text-right px-4 py-2">{l.statut === "OK" ? l.quantiteComptee : "—"}</td>
                    <td className="text-right px-4 py-2" style={{ color: l.ecart > 0 ? "#3F6B4A" : l.ecart < 0 ? "#B04A3B" : "#6B5D52", fontWeight: 600 }}>
                      {l.statut === "OK" ? (l.ecart > 0 ? `+${l.ecart}` : l.ecart) : "—"}
                    </td>
                    <td className="px-4 py-2">{badgeStatut(l.statut)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mb-4">
            <label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Motif / notes (optionnel)</label>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} style={selectStyle} placeholder="Ex : Inventaire mensuel du 2 août" />
          </div>

          <div className="flex justify-end gap-3">
            <button onClick={() => { setApercu(null); setFichier(null); }} className="px-4 py-2 rounded-lg text-sm" style={{ color: "#6B5D52" }}>Annuler</button>
            <button onClick={confirmer} disabled={chargement || apercu.nombreEcarts === 0} className="px-4 py-2 rounded-lg text-sm font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC", opacity: chargement || apercu.nombreEcarts === 0 ? 0.6 : 1 }}>
              {chargement ? "Application..." : `Confirmer l'inventaire (${apercu.nombreEcarts} écart(s))`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------
// SOLDES (remises groupées temporaires) — sélection multiple d'articles filtrés par
// marque/famille, application d'un pourcentage ou d'un montant en une seule action.
// Les prix d'origine sont restaurés automatiquement à la date de fin (côté serveur).
// ------------------------------------------------------------
function SoldesSection({ brands }) {
  const [marqueId, setMarqueId] = useState("");
  const [famille, setFamille] = useState("");
  const [recherche, setRecherche] = useState("");
  const [articles, setArticles] = useState([]);
  const [selection, setSelection] = useState(new Set());
  const [chargementArticles, setChargementArticles] = useState(false);

  const [nom, setNom] = useState("");
  const [type, setType] = useState("POURCENTAGE");
  const [valeur, setValeur] = useState("");
  const [dateFin, setDateFin] = useState("");
  const [envoiEnCours, setEnvoiEnCours] = useState(false);
  const [erreur, setErreur] = useState("");
  const [resultat, setResultat] = useState(null);

  const [campagnes, setCampagnes] = useState([]);
  const [chargementCampagnes, setChargementCampagnes] = useState(false);

  const chargerArticles = useCallback(async () => {
    setChargementArticles(true); setErreur("");
    try {
      const a = await api.soldes.listerArticles({ marqueId: marqueId || undefined, famille: famille || undefined });
      setArticles(a);
      setSelection(new Set());
    } catch (e) { setErreur(e.message); } finally { setChargementArticles(false); }
  }, [marqueId, famille]);

  const chargerCampagnes = useCallback(async () => {
    setChargementCampagnes(true);
    try { setCampagnes(await api.soldes.lister()); } catch (e) { setErreur(e.message); } finally { setChargementCampagnes(false); }
  }, []);

  useEffect(() => { chargerArticles(); }, [chargerArticles]);
  useEffect(() => { chargerCampagnes(); }, [chargerCampagnes]);

  const toggleArticle = (id) => {
    setSelection((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };
  const articlesSelectionnables = articles.filter((a) => !a.dejaEnSolde);
  const articlesAffiches = recherche.trim()
    ? articles.filter((a) => {
        const q = recherche.trim().toLowerCase();
        return a.designation.toLowerCase().includes(q) || a.reference.toLowerCase().includes(q);
      })
    : articles;
  const toutSelectionner = () => setSelection(new Set(articlesSelectionnables.map((a) => a.id)));
  const toutDeselectionner = () => setSelection(new Set());

  const previsualiserPrix = (prixVente) => {
    if (!valeur || Number(valeur) <= 0) return prixVente;
    if (type === "POURCENTAGE") return Math.max(0, Math.round(prixVente - (prixVente * Number(valeur)) / 100));
    return Math.max(0, prixVente - Number(valeur));
  };

  const appliquer = async () => {
    if (selection.size === 0) { setErreur("Sélectionne au moins un article."); return; }
    if (!valeur || Number(valeur) <= 0) { setErreur("Indique une valeur de remise valide."); return; }
    if (type === "POURCENTAGE" && Number(valeur) > 100) { setErreur("Un pourcentage ne peut pas dépasser 100."); return; }
    if (!dateFin) { setErreur("Choisis une date de fin."); return; }
    setEnvoiEnCours(true); setErreur(""); setResultat(null);
    try {
      const campagne = await api.soldes.creer({
        nom: nom || undefined, type, valeur: Number(valeur),
        dateFin: new Date(`${dateFin}T23:59:59`).toISOString(),
        articleIds: Array.from(selection),
      });
      setResultat(campagne);
      setNom(""); setValeur(""); setDateFin("");
      chargerArticles();
      chargerCampagnes();
    } catch (e) { setErreur(e.message); } finally { setEnvoiEnCours(false); }
  };

  const terminerMaintenant = async (campagne) => {
    const confirme = window.confirm(`Terminer maintenant les soldes "${campagne.nom || campagne.numero}" ? Les prix d'origine seront restaurés immédiatement.`);
    if (!confirme) return;
    try {
      await api.soldes.terminer(campagne.id);
      chargerCampagnes();
      chargerArticles();
    } catch (e) { setErreur(e.message); }
  };

  return (
    <div>
      <div className="rounded-2xl p-5 mb-6" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
        <p className="font-display text-lg font-semibold mb-1">Nouvelle campagne de soldes</p>
        <p className="text-xs mb-4" style={{ color: "#6B5D52" }}>
          Filtre les articles concernés, sélectionne-les, choisis une remise et une date de fin — les prix reviendront automatiquement à la normale ce jour-là.
        </p>

        <div className="grid sm:grid-cols-3 gap-3 mb-4">
          <div>
            <label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Marque (filtre)</label>
            <select value={marqueId} onChange={(e) => setMarqueId(e.target.value)} style={selectStyle}>
              <option value="">Toutes les marques</option>
              {brands.map((b) => <option key={b.id} value={b.id}>{b.nom}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Famille (filtre)</label>
            <select value={famille} onChange={(e) => setFamille(e.target.value)} style={selectStyle}>
              <option value="">Toutes les familles</option>
              {FAMILLES.map((f) => <option key={f}>{f}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Rechercher un article</label>
            <div className="relative">
              <input value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Référence ou désignation…" style={{ ...selectStyle, paddingLeft: "30px" }} />
              <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2" color="#6B5D52" />
            </div>
          </div>
        </div>

        {erreur && <p className="text-sm mb-4 p-3 rounded-lg" style={{ color: "#B04A3B", background: "#FBEAE7" }}>⚠ {erreur}</p>}
        {resultat && (
          <p className="text-sm mb-4 p-3 rounded-lg" style={{ color: "#3F6B4A", background: "#E9F0EA" }}>
            Campagne "{resultat.nom || resultat.numero}" créée : {resultat.lignes.length} article(s) mis en soldes.
          </p>
        )}

        {chargementArticles ? (
          <p className="text-sm" style={{ color: "#6B5D52" }}>Chargement…</p>
        ) : (
          <>
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs" style={{ color: "#6B5D52" }}>{selection.size} sélectionné(s) sur {articlesSelectionnables.length} éligible(s) ({articles.length - articlesSelectionnables.length} déjà en soldes exclu(s))</p>
              <div className="flex gap-2">
                <button type="button" onClick={toutSelectionner} className="text-xs px-2 py-1 rounded" style={{ border: "1px solid #DDD3C4", color: "#6B5D52" }}>Tout sélectionner</button>
                <button type="button" onClick={toutDeselectionner} className="text-xs px-2 py-1 rounded" style={{ border: "1px solid #DDD3C4", color: "#6B5D52" }}>Tout désélectionner</button>
              </div>
            </div>
            <div className="rounded-2xl overflow-hidden mb-4" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2", maxHeight: "320px", overflowY: "auto" }}>
              <table className="w-full text-sm">
                <thead>
                  <tr style={{ background: "#F1E9DC", color: "#6B5D52" }}>
                    <th className="text-left px-3 py-2"></th>
                    <th className="text-left px-3 py-2">Article</th>
                    <th className="text-left px-3 py-2">Marque</th>
                    <th className="text-right px-3 py-2">Prix actuel</th>
                    <th className="text-right px-3 py-2">Prix soldé prévu</th>
                  </tr>
                </thead>
                <tbody>
                  {articlesAffiches.map((a) => (
                    <tr key={a.id} style={{ borderTop: "1px solid #EFE7D9", opacity: a.dejaEnSolde ? 0.5 : 1 }}>
                      <td className="px-3 py-2">
                        <input type="checkbox" disabled={a.dejaEnSolde} checked={selection.has(a.id)} onChange={() => toggleArticle(a.id)} />
                      </td>
                      <td className="px-3 py-2">
                        {a.designation} <span style={{ color: "#6B5D52" }}>({a.reference})</span>
                        {a.dejaEnSolde && <span className="text-xs ml-2" style={{ color: "#B04A3B" }}>(déjà en soldes — {a.campagneActive})</span>}
                      </td>
                      <td className="px-3 py-2">{a.marque}</td>
                      <td className="text-right px-3 py-2">{fmt(a.prixVente)} F</td>
                      <td className="text-right px-3 py-2" style={{ color: "#8C3B2E", fontWeight: 600 }}>
                        {selection.has(a.id) ? `${fmt(previsualiserPrix(a.prixVente))} F` : "—"}
                      </td>
                    </tr>
                  ))}
                  {articlesAffiches.length === 0 && (
                    <tr><td colSpan={5} className="px-3 py-4 text-center text-sm" style={{ color: "#6B5D52" }}>{recherche.trim() ? "Aucun article ne correspond à cette recherche." : "Aucun article pour ce filtre."}</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        <div className="grid sm:grid-cols-4 gap-3 mb-4">
          <div>
            <label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Nom (optionnel)</label>
            <input value={nom} onChange={(e) => setNom(e.target.value)} style={selectStyle} placeholder="Ex : Soldes Août" />
          </div>
          <div>
            <label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Type</label>
            <select value={type} onChange={(e) => setType(e.target.value)} style={selectStyle}>
              <option value="POURCENTAGE">Pourcentage (%)</option>
              <option value="MONTANT">Montant (F)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Valeur</label>
            <input type="number" min="0" value={valeur} onChange={(e) => setValeur(e.target.value)} style={selectStyle} placeholder={type === "POURCENTAGE" ? "Ex : 20" : "Ex : 5000"} />
          </div>
          <div>
            <label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Date de fin</label>
            <input type="date" value={dateFin} onChange={(e) => setDateFin(e.target.value)} style={selectStyle} />
          </div>
        </div>

        <button onClick={appliquer} disabled={envoiEnCours || selection.size === 0} className="px-4 py-2 rounded-lg text-sm font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC", opacity: envoiEnCours || selection.size === 0 ? 0.6 : 1 }}>
          {envoiEnCours ? "Application..." : `Appliquer les soldes (${selection.size} article(s))`}
        </button>
      </div>

      <div className="rounded-2xl p-5" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
        <p className="font-display text-lg font-semibold mb-4">Campagnes de soldes</p>
        {chargementCampagnes ? (
          <p className="text-sm" style={{ color: "#6B5D52" }}>Chargement…</p>
        ) : campagnes.length === 0 ? (
          <p className="text-sm" style={{ color: "#6B5D52" }}>Aucune campagne pour l'instant.</p>
        ) : (
          <div className="rounded-2xl overflow-hidden" style={{ border: "1px solid #EAE1D2" }}>
            <table className="w-full text-sm">
              <thead>
                <tr style={{ background: "#F1E9DC", color: "#6B5D52" }}>
                  <th className="text-left px-4 py-2">Campagne</th>
                  <th className="text-left px-4 py-2">Remise</th>
                  <th className="text-left px-4 py-2">Articles</th>
                  <th className="text-left px-4 py-2">Fin</th>
                  <th className="text-left px-4 py-2">Statut</th>
                  <th className="text-right px-4 py-2"></th>
                </tr>
              </thead>
              <tbody>
                {campagnes.map((c) => (
                  <tr key={c.id} style={{ borderTop: "1px solid #EFE7D9" }}>
                    <td className="px-4 py-2">{c.nom || c.numero}</td>
                    <td className="px-4 py-2">{c.type === "POURCENTAGE" ? `- ${c.valeur}%` : `- ${fmt(c.valeur)} F`}</td>
                    <td className="px-4 py-2">{c.nombreArticles}</td>
                    <td className="px-4 py-2">{new Date(c.dateFin).toLocaleDateString("fr-FR")}</td>
                    <td className="px-4 py-2">
                      {c.statut === "ACTIVE"
                        ? <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: "#E9F0EA", color: "#3F6B4A" }}>Active</span>
                        : <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: "#F1E9DC", color: "#6B5D52" }}>Terminée{c.terminaisonAnticipee ? " (anticipée)" : ""}</span>}
                    </td>
                    <td className="text-right px-4 py-2">
                      {c.statut === "ACTIVE" && (
                        <button onClick={() => terminerMaintenant(c)} className="text-xs px-2 py-1 rounded" style={{ border: "1px solid #DDD3C4", color: "#B04A3B" }}>
                          Terminer maintenant
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------
// RÉCEPTION — arrivage fournisseur, façon Archange Bébé : fournisseur, référence du bon de
// livraison, recherche d'article, prix d'achat, notes. Pas de date de péremption (spécifique
// aux cosmétiques d'Archange Bébé, non pertinent pour des chaussures/sacs).
// ------------------------------------------------------------
function ReceptionSection({ articles, onApplique }) {
  const [boutique, setBoutique] = useState("");
  const [fournisseur, setFournisseur] = useState("");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [collection, setCollection] = useState("");

  const [rechercheArticle, setRechercheArticle] = useState("");
  const [articleChoisi, setArticleChoisi] = useState(null);
  const { pointuresDe } = usePointures();
  const POINTURES = pointuresDe(articleChoisi);
  const [pointureChoisie, setPointureChoisie] = useState("");
  const [quantiteChoisie, setQuantiteChoisie] = useState("");
  const [prixAchatChoisi, setPrixAchatChoisi] = useState("");
  const [prixEuroChoisi, setPrixEuroChoisi] = useState("");
  const { user: utilisateurRec, fonctions: fonctionsRec } = useAuth();
  const saisieEuro = !!fonctionsRec?.lot7 && !!utilisateurRec?.role?.systeme;

  const [lignes, setLignes] = useState([]);
  const [envoiEnCours, setEnvoiEnCours] = useState(false);
  const [erreur, setErreur] = useState("");
  const [resultat, setResultat] = useState(null);

  const [receptions, setReceptions] = useState([]);
  const [chargementHistorique, setChargementHistorique] = useState(false);

  const chargerHistorique = useCallback(async () => {
    setChargementHistorique(true);
    try { setReceptions(await api.receptions.lister(boutique)); } catch (e) { setErreur(e.message); } finally { setChargementHistorique(false); }
  }, [boutique]);
  useEffect(() => { chargerHistorique(); }, [chargerHistorique]);

  const resultatsRecherche = useMemo(() => {
    const q = rechercheArticle.trim().toLowerCase();
    if (!q) return [];
    return (articles || []).filter((a) => a.designation.toLowerCase().includes(q) || a.reference.toLowerCase().includes(q)).slice(0, 8);
  }, [articles, rechercheArticle]);

  const choisirArticle = (a) => {
    setArticleChoisi(a);
    setRechercheArticle("");
    setPointureChoisie("");
    setQuantiteChoisie("");
    setPrixAchatChoisi(a.prixAchat != null ? String(a.prixAchat) : "");
    setPrixEuroChoisi(a.prixAchatEuro != null ? String(a.prixAchatEuro) : "");
  };

  const ajouterLigne = () => {
    if (!articleChoisi) { setErreur("Choisis un article."); return; }
    if (articleChoisi.famille === "Chaussure" && !pointureChoisie) { setErreur("Choisis une pointure."); return; }
    const quantite = parseInt(quantiteChoisie, 10);
    if (!quantite || quantite <= 0) { setErreur("Indique une quantité valide."); return; }
    setLignes([...lignes, {
      id: uidLocal(), articleId: articleChoisi.id, designation: articleChoisi.designation,
      pointure: articleChoisi.famille === "Chaussure" ? pointureChoisie : "",
      quantite, prixAchat: prixAchatChoisi ? Number(prixAchatChoisi) : null, prixAchatEuro: saisieEuro && prixEuroChoisi ? Number(String(prixEuroChoisi).replace(",", ".")) : null,
    }]);
    setArticleChoisi(null); setPointureChoisie(""); setQuantiteChoisie(""); setPrixAchatChoisi(""); setPrixEuroChoisi("");
    setErreur("");
  };
  const retirerLigne = (id) => setLignes(lignes.filter((l) => l.id !== id));

  const enregistrer = async () => {
    if (lignes.length === 0) { setErreur("Ajoute au moins une ligne à la réception."); return; }
    if (!boutique) { setErreur("Choisis la boutique concernée par cette réception."); return; }
    setEnvoiEnCours(true); setErreur(""); setResultat(null);
    try {
      const rec = await api.receptions.creer({
        fournisseur: fournisseur || undefined, reference: reference || undefined, boutique, notes: notes || undefined, collection: collection.trim() || undefined,
        lignes: lignes.map(({ articleId, pointure, quantite, prixAchat, prixAchatEuro }) => ({ articleId, pointure, quantite, prixAchat, prixAchatEuro })),
      });
      setResultat(rec);
      setLignes([]); setFournisseur(""); setReference(""); setNotes(""); setCollection("");
      chargerHistorique();
      onApplique();
    } catch (e) { setErreur(e.message); } finally { setEnvoiEnCours(false); }
  };

  return (
    <div>
      <div className="rounded-2xl p-5 mb-6" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
        <p className="font-display text-lg font-semibold mb-4">Nouvelle réception</p>
        <ChampCollection valeur={collection} onChange={setCollection} />

        <div className="grid sm:grid-cols-3 gap-3 mb-4">
          <div>
            <label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Boutique</label>
            <select value={boutique} onChange={(e) => setBoutique(e.target.value)} style={selectStyle}>
              <option value="">— Choisir —</option>
              {BOUTIQUES.map((b) => <option key={b}>{b}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Fournisseur (optionnel)</label>
            <input value={fournisseur} onChange={(e) => setFournisseur(e.target.value)} style={selectStyle} placeholder="Ex : Hispanitas Import" />
          </div>
          <div>
            <label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Référence bon de livraison (optionnel)</label>
            <input value={reference} onChange={(e) => setReference(e.target.value)} style={selectStyle} placeholder="Ex : BL-2026-045" />
          </div>
        </div>

        <div className="rounded-xl p-4 mb-4" style={{ background: "#FAF7F2", border: "1px solid #EFE7D9" }}>
          <p className="text-sm font-medium mb-3">Ajouter un article</p>
          <div className="relative mb-3">
            <input value={rechercheArticle} onChange={(e) => { setRechercheArticle(e.target.value); setArticleChoisi(null); }} placeholder="Rechercher par désignation ou référence…" style={{ ...selectStyle, paddingLeft: "32px" }} />
            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2" color="#6B5D52" />
            {resultatsRecherche.length > 0 && (
              <div className="absolute z-10 w-full mt-1 rounded-lg overflow-hidden" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2", maxHeight: "220px", overflowY: "auto" }}>
                {resultatsRecherche.map((a) => (
                  <button key={a.id} type="button" onClick={() => choisirArticle(a)} className="w-full text-left px-3 py-2 text-sm" style={{ borderTop: "1px solid #EFE7D9" }}>
                    {a.designation} <span style={{ color: "#6B5D52" }}>({a.reference})</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {articleChoisi && (
            <div className="grid sm:grid-cols-4 gap-3 items-end">
              <div className="sm:col-span-1">
                <p className="text-xs mb-1" style={{ color: "#6B5D52" }}>Article</p>
                <p className="text-sm font-medium">{articleChoisi.designation}</p>
              </div>
              {articleChoisi.famille === "Chaussure" && (
                <div>
                  <label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Pointure</label>
                  <select value={pointureChoisie} onChange={(e) => setPointureChoisie(e.target.value)} style={selectStyle}>
                    <option value="">—</option>
                    {POINTURES.map((p) => <option key={p} value={p}>T{p}</option>)}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Quantité</label>
                <input type="number" min="1" value={quantiteChoisie} onChange={(e) => setQuantiteChoisie(e.target.value)} style={selectStyle} />
              </div>
              <div>
                <label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Prix d'achat (optionnel)</label>
                <input type="number" min="0" value={prixAchatChoisi} onChange={(e) => setPrixAchatChoisi(e.target.value)} style={selectStyle} disabled={saisieEuro && !!prixEuroChoisi} />
              </div>
              {saisieEuro && (
                <div>
                  <label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>ou prix facturé en € {prixEuroChoisi ? `(= ${Math.round(Number(String(prixEuroChoisi).replace(",", ".")) * 655.957).toLocaleString("fr-FR")} F)` : ""}</label>
                  <input type="text" inputMode="decimal" value={prixEuroChoisi} onChange={(e) => setPrixEuroChoisi(e.target.value)} style={selectStyle} placeholder="ex. 40" />
                </div>
              )}
              <button onClick={ajouterLigne} className="px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap" style={{ background: "#8C3B2E", color: "#FBF3EC" }}>Ajouter à la réception</button>
            </div>
          )}
        </div>

        {erreur && <p className="text-sm mb-4 p-3 rounded-lg" style={{ color: "#B04A3B", background: "#FBEAE7" }}>⚠ {erreur}</p>}
        {resultat && (
          <p className="text-sm mb-4 p-3 rounded-lg" style={{ color: "#3F6B4A", background: "#E9F0EA" }}>
            Réception enregistrée : {resultat.lignes.length} ligne(s), stock mis à jour.
          </p>
        )}

        {lignes.length > 0 && (
          <div className="rounded-2xl overflow-hidden mb-4" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
            <table className="w-full text-sm">
              <thead>
                <tr style={{ background: "#F1E9DC", color: "#6B5D52" }}>
                  <th className="text-left px-4 py-2">Article</th>
                  <th className="text-left px-4 py-2">Pointure</th>
                  <th className="text-right px-4 py-2">Quantité</th>
                  <th className="text-right px-4 py-2">Prix d'achat</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {lignes.map((l) => (
                  <tr key={l.id} style={{ borderTop: "1px solid #EFE7D9" }}>
                    <td className="px-4 py-2">{l.designation}</td>
                    <td className="px-4 py-2">{l.pointure ? `T${l.pointure}` : "—"}</td>
                    <td className="text-right px-4 py-2">{l.quantite}</td>
                    <td className="text-right px-4 py-2">{l.prixAchat != null ? `${fmt(l.prixAchat)} F` : "—"}</td>
                    <td className="text-right px-4 py-2"><button onClick={() => retirerLigne(l.id)} style={{ color: "#B04A3B" }}><X size={14} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mb-4">
          <label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Notes (optionnel)</label>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} style={selectStyle} placeholder="Ex : Colis reçu incomplet, 2 paires manquantes signalées au fournisseur" />
        </div>

        <button onClick={enregistrer} disabled={envoiEnCours || lignes.length === 0} className="px-4 py-2 rounded-lg text-sm font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC", opacity: envoiEnCours || lignes.length === 0 ? 0.6 : 1 }}>
          {envoiEnCours ? "Enregistrement..." : `Enregistrer la réception (${lignes.length} ligne(s))`}
        </button>
      </div>

      <div className="rounded-2xl p-5" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
        <p className="font-display text-lg font-semibold mb-4">Historique des réceptions — {boutique}</p>
        {chargementHistorique ? (
          <p className="text-sm" style={{ color: "#6B5D52" }}>Chargement…</p>
        ) : receptions.length === 0 ? (
          <p className="text-sm" style={{ color: "#6B5D52" }}>Aucune réception enregistrée pour l'instant.</p>
        ) : (
          <div className="space-y-3">
            {receptions.map((r) => (
              <div key={r.id} className="rounded-xl p-4" style={{ background: "#FAF7F2", border: "1px solid #EFE7D9" }}>
                <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
                  <p className="text-sm font-medium">
                    {r.fournisseur || "Fournisseur non précisé"} {r.reference ? `· ${r.reference}` : ""}
                  </p>
                  <p className="text-xs" style={{ color: "#6B5D52" }}>{new Date(r.dateReception).toLocaleDateString("fr-FR")} · {r.effectuePar?.prenom} {r.effectuePar?.nom}</p>
                </div>
                <div className="text-xs space-y-1" style={{ color: "#6B5D52" }}>
                  {r.lignes.map((l) => (
                    <div key={l.id} className="flex justify-between">
                      <span>{l.article?.designation}{l.pointure ? ` T${l.pointure}` : ""} ×{l.quantite}</span>
                      <span>{l.prixAchat != null ? `${fmt(l.prixAchat)} F / unité` : ""}</span>
                    </div>
                  ))}
                </div>
                {r.notes && <p className="text-xs mt-2 italic" style={{ color: "#6B5D52" }}>{r.notes}</p>}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// Collection de l'arrivage (lot 5) : à l'import ou à la réception, les articles concernés sont rattachés à cette collection.
function ChampCollection({ valeur, onChange }) {
  const { fonctions } = useAuth();
  const [noms, setNoms] = useState([]);
  useEffect(() => {
    if (!fonctions?.stockCollections) return;
    api.articles.stockParCollection().then((r) => setNoms((r.collections || []).map((c) => c.nom).filter((n) => n !== "Sans collection"))).catch(() => {});
  }, [fonctions?.stockCollections]);
  if (!fonctions?.stockCollections) return null;
  return (
    <div className="mb-4">
      <label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Collection de cet arrivage (facultatif)</label>
      <input list="liste-collections" value={valeur} onChange={(e) => onChange(e.target.value)} placeholder="Ex. Collection décembre 2026" style={inputStyle} />
      <datalist id="liste-collections">{noms.map((n) => <option key={n} value={n} />)}</datalist>
      <p className="text-xs mt-1" style={{ color: "#6B5D52" }}>Les articles de cet arrivage sont rattachés à cette collection (sauf ceux qui en ont déjà une). On la retrouve ensuite dans « Stock par collection ».</p>
    </div>
  );
}

// Nombre de paires par collection, puis par marque et par boutique.
function StockParCollection() {
  const { user } = useAuth();
  const BV = useBoutiquesVisibles();
  const estAdmin = !!user?.role?.systeme;
  const [data, setData] = useState(null);
  const [erreur, setErreur] = useState("");
  const [ouvertes, setOuvertes] = useState({});
  const [vue, setVue] = useState("actifs"); // actifs | veille | tous
  const charger = useCallback(() => { api.articles.stockParCollection().then(setData).catch((e) => setErreur(e.message)); }, []);
  useEffect(() => { charger(); }, [charger]);
  // Donne un nom au stock déjà en place (ex. « Collection octobre 2026 ») avant l'arrivée d'une nouvelle collection.
  const rattacher = async (marque) => {
    const nom = window.prompt(marque ? `Nom de la collection à donner aux articles ${marque.nom} qui n'en ont pas :` : "Nom de la collection à donner à tous les articles qui n'en ont pas :");
    if (!nom || !nom.trim()) return;
    try { const r = await api.articles.rattacherCollection({ collection: nom.trim(), ...(marque ? { marqueId: marque.id } : {}) }); setErreur(""); charger(); window.alert(`${r.rattaches} article(s) rattaché(s) à « ${nom.trim()} ».`); } catch (e) { setErreur(e.message); }
  };
  if (erreur) return <p className="text-sm" style={{ color: "#B04A3B" }}>{erreur}</p>;
  if (!data) return <p className="text-sm" style={{ color: "#6B5D52" }}>Chargement…</p>;
  const carte = { background: "#FFFFFF", border: "1px solid #EAE1D2" };
  // Chiffres selon la vue choisie : articles actifs, articles en veille, ou tous.
  const vals = (o) => {
    const va = o.veilleAngre || 0, vk = o.veilleKoumassi || 0;
    const angre = vue === "veille" ? va : vue === "actifs" ? o.angre - va : o.angre;
    const koumassi = vue === "veille" ? vk : vue === "actifs" ? o.koumassi - vk : o.koumassi;
    return { angre, koumassi, paires: angre + koumassi };
  };
  const collections = data.collections.map((c) => ({ ...c, v: vals(c), marques: c.marques.map((m) => ({ ...m, v: vals(m) })).filter((m) => m.v.paires > 0 || vue === "tous") })).filter((c) => c.v.paires > 0 || vue === "tous");
  const tot = collections.reduce((t, c) => ({ angre: t.angre + c.v.angre, koumassi: t.koumassi + c.v.koumassi }), { angre: 0, koumassi: 0 });
  const veilleTotal = data.collections.reduce((t, c) => t + (c.veilleAngre || 0) + (c.veilleKoumassi || 0), 0);
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-3 no-print">
        {[["actifs", "Articles actifs"], ["veille", "Articles en veille"], ["tous", "Tous"]].map(([id, lib]) => (
          <button key={id} type="button" onClick={() => setVue(id)} className="px-3 py-1.5 rounded-full text-sm font-medium"
            style={vue === id ? { background: "#8C3B2E", color: "#FBF3EC" } : { border: "1px solid #DDD3C4", color: "#6B5D52" }}>{lib}</button>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <p className="text-sm"><strong>{fmt(tot.angre + tot.koumassi)}</strong> paires {vue === "veille" ? "en veille" : vue === "actifs" ? "en stock (articles actifs)" : "en stock (actifs et en veille)"}{BV.includes("Angré") && <> · Angré <strong>{fmt(tot.angre)}</strong></>}{BV.includes("Koumassi") && <> · Koumassi <strong>{fmt(tot.koumassi)}</strong></>}</p>
        <button onClick={() => window.print()} className="px-3 py-1.5 rounded-lg text-xs font-medium no-print" style={{ border: "1px solid #DDD3C4" }}>Imprimer</button>
      </div>
      {veilleTotal > 0 && vue !== "tous" && <p className="text-xs mb-4 px-3 py-2 rounded-lg" style={{ background: "#FDF3E3", color: "#A8823D" }}>{vue === "actifs" ? `${fmt(veilleTotal)} paires sont dans des articles en veille (non comptées ici ; choisis « Articles en veille » pour les voir).` : "Ces paires sont dans des articles en veille : elles ne sont pas vendables en caisse."}</p>}
      {collections.length === 0 && <p className="text-sm" style={{ color: "#6B5D52" }}>Aucun stock enregistré.</p>}
      <div className="space-y-3">
        {collections.map((c) => (
          <div key={c.nom} className="rounded-2xl" style={carte}>
            <button onClick={() => setOuvertes((o) => ({ ...o, [c.nom]: !o[c.nom] }))} className="w-full text-left px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <span className="font-medium">{c.nom} <span className="text-xs font-normal" style={{ color: "#6B5D52" }}>· {c.marques.length} marque{c.marques.length > 1 ? "s" : ""}</span></span>
              <span className="text-sm"><strong>{fmt(c.v.paires)}</strong> paires <span className="text-xs" style={{ color: "#6B5D52" }}>({BV.map((b) => `${b} ${fmt(b === "Angré" ? c.v.angre : c.v.koumassi)}`).join(" · ")})</span></span>
            </button>
            {(ouvertes[c.nom] || false) && (
              <div className="px-4 pb-4 overflow-x-auto" style={{ borderTop: "1px solid #EFE7D9" }}>
                <table className="w-full text-sm mt-2" style={{ minWidth: 420 }}>
                  <thead><tr className="text-left text-xs" style={{ color: "#6B5D52" }}><th className="py-1">Marque</th><th className="py-1 text-right">Modèles</th>{BV.map((b) => <th key={b} className="py-1 text-right">{b}</th>)}<th className="py-1 text-right">Total</th></tr></thead>
                  <tbody>{c.marques.map((m) => (
                    <tr key={m.nom} style={{ borderTop: "1px solid #F4EEE3" }}><td className="py-1">{m.nom}{estAdmin && c.nom === "Sans collection" && <button onClick={() => rattacher(m)} className="ml-2 text-xs underline" style={{ color: "#8C3B2E" }}>Nommer la collection</button>}</td><td className="py-1 text-right">{fmt(m.modeles)}</td>{BV.map((b) => <td key={b} className="py-1 text-right">{fmt(b === "Angré" ? m.v.angre : m.v.koumassi)}</td>)}<td className="py-1 text-right font-medium">{fmt(m.v.paires)}</td></tr>
                  ))}</tbody>
                </table>
                {estAdmin && c.nom === "Sans collection" && <button onClick={() => rattacher(null)} className="mt-3 px-3 py-1.5 rounded-lg text-xs font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC" }}>Nommer la collection de tous ces articles</button>}
              </div>
            )}
          </div>
        ))}
      </div>
      {!data.caracteristiqueConfiguree && <p className="text-xs mt-4" style={{ color: "#6B5D52" }}>Aucune collection n'est encore attribuée : choisis la collection à l'import ou à la réception, ou dans la fiche de chaque article.</p>}
    </div>
  );
}

// Articles en veille qui ont encore du stock en base : ni comptés à l'ancien inventaire, ni vendables en caisse.
function ArticlesEnVeille({ onChanged }) {
  const [data, setData] = useState(null);
  const [erreur, setErreur] = useState("");
  const [confirmer, setConfirmer] = useState(false);
  const [info, setInfo] = useState("");
  const [zero, setZero] = useState(null); // { code } quand la fenêtre de remise à zéro est ouverte
  const [sauvegardes, setSauvegardes] = useState([]);
  const [resto, setResto] = useState(null); // { lotId, code, erreur } fenêtre de restauration
  const charger = useCallback(() => { api.articles.enVeille().then(setData).catch((e) => setErreur(e.message)); api.articles.sauvegardesVeille().then(setSauvegardes).catch(() => {}); }, []);
  useEffect(() => { charger(); }, [charger]);
  const restaurer = async () => {
    try { const r = await api.articles.restaurerVeille(resto.lotId, resto.code); setResto(null); setInfo(`Stock remis en place : ${fmt(r.paires)} paire(s) sur ${fmt(r.lignes)} ligne(s).`); charger(); onChanged(); } catch (e) { setResto((z) => ({ ...z, erreur: e.message })); }
  };
  const remettreAZero = async () => {
    try { const r = await api.articles.remettreAZeroVeille(zero.code); setZero(null); setInfo(`Stock remis à zéro : ${fmt(r.paires)} paire(s) sur ${fmt(r.lignes)} ligne(s).`); charger(); onChanged(); } catch (e) { setZero((z) => ({ ...z, erreur: e.message })); }
  };
  const reactiver = async () => {
    setConfirmer(false);
    try { const r = await api.articles.reactiverAvecStock(); setInfo(`${r.reactives} article(s) remis en vente.`); charger(); onChanged(); } catch (e) { setErreur(e.message); }
  };
  if (erreur) return <p className="text-sm" style={{ color: "#B04A3B" }}>{erreur}</p>;
  if (!data) return <p className="text-sm" style={{ color: "#6B5D52" }}>Chargement…</p>;
  const total = data.paires.angre + data.paires.koumassi;
  return (
    <div>
      <div className="rounded-2xl p-4 mb-4" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
        <p className="text-sm mb-1"><strong>{fmt(data.nbArticlesEnVeille)}</strong> article{data.nbArticlesEnVeille > 1 ? "s" : ""} en veille, dont <strong>{fmt(data.nbAvecStock)}</strong> avec du stock en base.</p>
        <p className="text-sm"><strong>{fmt(total)}</strong> paires concernées · Angré {fmt(data.paires.angre)} · Koumassi {fmt(data.paires.koumassi)}</p>
        <p className="text-xs mt-2" style={{ color: "#6B5D52" }}>Un article en veille n'est pas proposé en caisse. S'il a du stock, ces paires peuvent expliquer un écart entre le stock de la base et le comptage physique.</p>
        {data.nbAvecStock > 0 && <button onClick={() => setConfirmer(true)} className="mt-3 px-4 py-2 rounded-lg text-sm font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC" }}>Remettre en vente les {fmt(data.nbAvecStock)} articles qui ont du stock</button>}
        {data.nbAvecStock > 0 && <button onClick={() => setZero({ code: "" })} className="mt-3 ml-0 sm:ml-2 px-4 py-2 rounded-lg text-sm font-medium" style={{ border: "1px solid #E3C4BD", color: "#B04A3B" }}>Ce stock n'existe plus : le remettre à zéro</button>}
        {info && <p className="text-xs mt-2" style={{ color: "#3F6B4A" }}>{info}</p>}
      </div>
      {sauvegardes.length > 0 && (
        <div className="rounded-2xl p-4 mb-4" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
          <p className="text-sm font-medium mb-2">Parachute : remises à zéro déjà faites</p>
          {sauvegardes.map((l) => (
            <div key={l.lotId} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm" style={{ borderTop: "1px solid #F1EADD" }}>
              <span>{new Date(l.date).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })} · <strong>{fmt(l.paires)}</strong> paires sur {fmt(l.lignes)} lignes {l.restaure && <em style={{ color: "#3F6B4A" }}>· remis en place</em>}</span>
              {!l.restaure && <button onClick={() => setResto({ lotId: l.lotId, code: "" })} className="px-3 py-1.5 rounded-lg text-sm font-medium" style={{ border: "1px solid #DDD3C4", color: "#8C3B2E" }}>Annuler la remise à zéro</button>}
            </div>
          ))}
        </div>
      )}
      {resto && (
        <div className="fixed inset-0 flex items-center justify-center p-4 z-20" style={{ background: "rgba(43,35,32,0.45)" }}>
          <div className="rounded-xl p-6 max-w-md w-full" style={{ background: "#FFFDF9" }}>
            <p className="font-display text-lg font-semibold mb-2">Remettre le stock comme avant ?</p>
            <p className="text-sm mb-3" style={{ color: "#6B5D52" }}>Les quantités sauvegardées avant la remise à zéro seront rajoutées au stock des articles en veille. Chaque ligne est notée dans l'historique des mouvements. Une sauvegarde ne se restaure qu'une fois.</p>
            <label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Code de confirmation</label>
            <input type="password" autoComplete="off" value={resto.code} onChange={(e) => setResto({ ...resto, code: e.target.value, erreur: "" })} style={selectStyle} />
            {resto.erreur && <p className="text-xs mt-2" style={{ color: "#B04A3B" }}>{resto.erreur}</p>}
            <div className="flex gap-2 mt-4">
              <button onClick={restaurer} disabled={!resto.code} className="px-4 py-2 rounded-lg text-sm font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC", opacity: resto.code ? 1 : 0.5 }}>Remettre en place</button>
              <button onClick={() => setResto(null)} className="px-4 py-2 rounded-lg text-sm" style={{ border: "1px solid #DDD3C4", color: "#6B5D52" }}>Fermer</button>
            </div>
          </div>
        </div>
      )}
      {zero && (
        <div className="fixed inset-0 flex items-center justify-center p-4 z-20" style={{ background: "rgba(43,35,32,0.45)" }}>
          <div className="rounded-xl p-6 max-w-md w-full" style={{ background: "#FFFDF9" }}>
            <p className="font-display text-lg font-semibold mb-2">Remettre ce stock à zéro ?</p>
            <p className="text-sm mb-3" style={{ color: "#6B5D52" }}>Les <strong>{fmt(total)}</strong> paires des articles en veille ({fmt(data.nbAvecStock)} articles) passeront à 0 dans les deux boutiques. Chaque ligne est notée dans l'historique des mouvements comme une correction. Une photo du stock est gardée avant : tu pourras tout remettre en place avec le bouton « Annuler la remise à zéro » qui apparaîtra sur cet écran.</p>
            <label className="block text-xs mb-1" style={{ color: "#6B5D52" }}>Code de confirmation</label>
            <input type="password" autoComplete="off" value={zero.code} onChange={(e) => setZero({ ...zero, code: e.target.value, erreur: "" })} style={selectStyle} />
            {zero.erreur && <p className="text-xs mt-2" style={{ color: "#B04A3B" }}>{zero.erreur}</p>}
            <div className="flex gap-2 mt-4">
              <button onClick={remettreAZero} disabled={!zero.code} className="px-4 py-2 rounded-lg text-sm font-medium" style={{ background: "#B04A3B", color: "#FBF3EC", opacity: zero.code ? 1 : 0.5 }}>Remettre à zéro</button>
              <button onClick={() => setZero(null)} className="px-4 py-2 rounded-lg text-sm" style={{ border: "1px solid #DDD3C4", color: "#6B5D52" }}>Annuler</button>
            </div>
          </div>
        </div>
      )}
      {data.lignes.length > 0 && (
        <div className="rounded-2xl overflow-x-auto" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
          <table className="w-full text-sm" style={{ minWidth: 560 }}>
            <thead><tr className="text-left text-xs" style={{ color: "#6B5D52" }}><th className="px-4 py-2">Article</th><th className="px-4 py-2">Marque</th><th className="px-4 py-2 text-right">Angré</th><th className="px-4 py-2 text-right">Koumassi</th></tr></thead>
            <tbody>{data.lignes.map((l) => (
              <tr key={l.id} style={{ borderTop: "1px solid #EFE7D9" }}><td className="px-4 py-2">{l.designation} <span className="text-xs" style={{ color: "#6B5D52" }}>{l.reference}</span></td><td className="px-4 py-2">{l.marque}</td><td className="px-4 py-2 text-right">{fmt(l.angre)}</td><td className="px-4 py-2 text-right">{fmt(l.koumassi)}</td></tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {confirmer && <ConfirmModal title="Remettre en vente ?" message={`Les ${data.nbAvecStock} articles en veille qui ont du stock seront de nouveau proposés en caisse. Rien n'est supprimé.`} confirmLabel="Remettre en vente" onConfirm={reactiver} onCancel={() => setConfirmer(false)} />}
    </div>
  );
}

// Recherche d'un article en consultation : par marque, collection ou nom ; stock par boutique et par pointure ; comptage physique.
function RechercheStock({ articles, brands }) {
  const BOUTIQUES = useBoutiquesVisibles();
  const [q, setQ] = useState("");
  const [marqueId, setMarqueId] = useState("");
  const [collection, setCollection] = useState("");
  const [choisiId, setChoisiId] = useState(null);
  const collections = useMemo(() => [...new Set(articles.map((a) => a.collection).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr", { numeric: true })), [articles]);
  const filtres = useMemo(() => {
    const t = q.trim().toLowerCase();
    return articles.filter((a) => {
      if (marqueId && a.marqueId !== marqueId) return false;
      if (collection === "__aucune") { if (a.collection) return false; } else if (collection && a.collection !== collection) return false;
      if (t && !a.designation.toLowerCase().includes(t) && !a.reference.toLowerCase().includes(t)) return false;
      return true;
    });
  }, [articles, q, marqueId, collection]);
  const filtreActif = !!(q.trim() || marqueId || collection);
  const totalAng = filtres.reduce((s, a) => s + totalStockBoutique(a, "Angré"), 0);
  const totalKou = filtres.reduce((s, a) => s + totalStockBoutique(a, "Koumassi"), 0);
  const choisi = articles.find((a) => a.id === choisiId);
  const nomMarque = (id) => brands.find((b) => b.id === id)?.nom || "";
  return (
    <div>
      <div className="flex flex-wrap gap-2 mb-4">
        <div className="relative">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nom de l'article ou référence…" style={{ ...selectStyle, paddingLeft: "32px", minWidth: "240px" }} />
          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2" color="#6B5D52" />
        </div>
        <select value={marqueId} onChange={(e) => setMarqueId(e.target.value)} style={selectStyle}><option value="">Toutes les marques</option>{brands.map((b) => <option key={b.id} value={b.id}>{b.nom}</option>)}</select>
        <select value={collection} onChange={(e) => setCollection(e.target.value)} style={selectStyle}><option value="">Toutes les collections</option>{collections.map((c) => <option key={c} value={c}>{c}</option>)}<option value="__aucune">Sans collection</option></select>
      </div>
      <p className="text-sm mb-4">{filtreActif ? "Sélection" : "Tout le stock"} : <strong>{fmt(filtres.length)}</strong> article{filtres.length > 1 ? "s" : ""} · <strong>{fmt(totalAng + totalKou)}</strong> paires{BOUTIQUES.map((b) => <span key={b}> · {b} <strong>{fmt(b === "Angré" ? totalAng : totalKou)}</strong></span>)}</p>
      <div className="grid lg:grid-cols-2 gap-4 items-start">
        <div className="space-y-2">
          {filtres.slice(0, 60).map((a) => (
            <button key={a.id} onClick={() => setChoisiId(a.id)} className="w-full text-left rounded-xl px-4 py-3" style={{ background: choisiId === a.id ? "#F6EFE0" : "#FFFFFF", border: "1px solid #EAE1D2", opacity: a.actif === false ? 0.6 : 1 }}>
              <p className="text-sm font-medium">{a.designation}{a.actif === false && <span className="text-xs ml-2 px-2 py-0.5 rounded-full" style={{ background: "#DDD3C4", color: "#6B5D52" }}>En veille</span>}</p>
              <p className="text-xs" style={{ color: "#6B5D52" }}>{nomMarque(a.marqueId)}{a.collection ? ` · ${a.collection}` : ""} · {a.reference}</p>
              <p className="text-xs mt-1">{BOUTIQUES.map((b, i) => <span key={b}>{i > 0 ? " · " : ""}{b} <strong>{totalStockBoutique(a, b)}</strong></span>)}</p>
            </button>
          ))}
          {filtres.length > 60 && <p className="text-xs" style={{ color: "#6B5D52" }}>Les 60 premiers résultats sont affichés : précise la recherche.</p>}
          {filtres.length === 0 && <p className="text-sm" style={{ color: "#6B5D52" }}>Aucun article ne correspond.</p>}
        </div>
        {choisi && <DetailStockArticle key={choisi.id} article={choisi} marque={nomMarque(choisi.marqueId)} />}
      </div>
    </div>
  );
}

// Stock d'un article par pointure et par boutique, ce qui a été enregistré en entrée, et comptage physique sans modification du stock.
function DetailStockArticle({ article, marque }) {
  const BOUTIQUES = useBoutiquesVisibles();
  const { user } = useAuth();
  const boutiqueParDefaut = BOUTIQUES.includes(user?.boutique) ? user.boutique : BOUTIQUES[0];
  const [entrees, setEntrees] = useState(null);
  const [boutique, setBoutique] = useState(boutiqueParDefaut);
  const [saisie, setSaisie] = useState({});
  const [resultat, setResultat] = useState(null);
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);
  useEffect(() => { api.articles.entrees(article.id).then(setEntrees).catch(() => setEntrees([])); }, [article.id]);
  useEffect(() => { setSaisie({}); setTotalSaisi(""); setResultat(null); setErreur(""); }, [boutique]);
  const pointures = useMemo(() => {
    const ensemble = new Set((article.stocks || []).map((s) => s.pointure || ""));
    return [...ensemble].sort((a, b) => (parseFloat(a) || 0) - (parseFloat(b) || 0));
  }, [article]);
  const lib = (p) => (p === "TOTAL" ? "Total" : p || "Unique");
  const qte = (b, p) => (article.stocks || []).filter((s) => s.boutique === b && (s.pointure || "") === p).reduce((t, s) => t + s.quantite, 0);
  const jourFr = (d) => new Date(d).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" });
  const [totalSaisi, setTotalSaisi] = useState("");
  const enregistrerTotal = async () => {
    if (totalSaisi === "") { setErreur("Saisis le total de paires comptées."); return; }
    setEnvoi(true); setErreur("");
    try { setResultat(await api.articles.comptage(article.id, { boutique, total: Number(totalSaisi) })); } catch (e) { setErreur(e.message); } finally { setEnvoi(false); }
  };
  const enregistrer = async () => {
    const lignes = pointures.filter((p) => saisie[p] !== undefined && saisie[p] !== "").map((p) => ({ pointure: p, compte: Number(saisie[p]) }));
    if (lignes.length === 0) { setErreur("Saisis au moins une quantité comptée."); return; }
    setEnvoi(true); setErreur("");
    try { setResultat(await api.articles.comptage(article.id, { boutique, lignes })); } catch (e) { setErreur(e.message); } finally { setEnvoi(false); }
  };
  return (
    <div className="rounded-2xl p-4" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
      <p className="font-medium">{article.designation}</p>
      <p className="text-xs mb-3" style={{ color: "#6B5D52" }}>{marque}{article.collection ? ` · ${article.collection}` : ""} · {article.reference}</p>
      <table className="w-full text-sm mb-4">
        <thead><tr className="text-left text-xs" style={{ color: "#6B5D52" }}><th className="py-1">Pointure</th>{BOUTIQUES.map((b) => <th key={b} className="py-1 text-right">{b}</th>)}</tr></thead>
        <tbody>
          {pointures.map((p) => (<tr key={p} style={{ borderTop: "1px solid #F4EEE3" }}><td className="py-1">{lib(p)}</td>{BOUTIQUES.map((b) => <td key={b} className="py-1 text-right" style={{ opacity: qte(b, p) === 0 ? 0.4 : 1 }}>{qte(b, p)}</td>)}</tr>))}
          <tr style={{ borderTop: "1px solid #DDD3C4" }}><td className="py-1 font-medium">Total</td>{BOUTIQUES.map((b) => <td key={b} className="py-1 text-right font-medium">{totalStockBoutique(article, b)}</td>)}</tr>
        </tbody>
      </table>

      <p className="text-sm font-medium mb-1">Stock enregistré dans le logiciel</p>
      {entrees === null && <p className="text-xs" style={{ color: "#6B5D52" }}>Chargement…</p>}
      {entrees && entrees.length === 0 && <p className="text-xs mb-3" style={{ color: "#6B5D52" }}>Aucune entrée enregistrée.</p>}
      {entrees && entrees.length > 0 && (
        <div className="mb-4 max-h-44 overflow-y-auto text-xs">
          {entrees.map((m) => (
            <p key={m.id} className="py-0.5" style={{ borderTop: "1px solid #F4EEE3" }}>
              {jourFr(m.date)} · {m.type === "Virement" ? `virement ${m.boutiqueSource} → ${m.boutique}` : `${m.type === "Ajout" ? "entrée" : "correction"} à ${m.boutique}`} · {m.pointure ? `pointure ${m.pointure}` : "stock"} : <strong>{m.type === "Correction" ? `${m.quantiteAvant} → ${m.quantiteApres}` : `+${m.quantite}`}</strong>{m.par ? ` · ${m.par}` : ""}
            </p>
          ))}
        </div>
      )}

      <p className="text-sm font-medium mb-1">Je compte les paires que j'ai vraiment</p>
      <p className="text-xs mb-2" style={{ color: "#6B5D52" }}>Ton comptage ne change pas le stock. S'il y a un écart avec le logiciel, il est signalé à l'administratrice.</p>
      <div className="flex items-center gap-2 mb-2"><span className="text-xs">Boutique</span><select value={boutique} onChange={(e) => setBoutique(e.target.value)} style={selectStyle}>{BOUTIQUES.map((b) => <option key={b}>{b}</option>)}</select></div>
      {pointures.length > 1 && (
        <div className="mb-3 p-3 rounded-lg" style={{ background: "#FAF5EA" }}>
          <p className="text-xs mb-1"><strong>Comptage rapide</strong> : le total de paires de cet article, sans le détail.</p>
          <div className="flex items-center gap-2">
            <input type="number" min="0" inputMode="numeric" value={totalSaisi} onChange={(e) => { setTotalSaisi(e.target.value); setResultat(null); }} className="w-20 px-2 py-1 rounded text-center" style={{ border: "1px solid #DDD3C4" }} />
            <button onClick={enregistrerTotal} disabled={envoi} className="px-3 py-1.5 rounded-lg text-xs font-medium" style={{ background: "#6B5D52", color: "#FBF3EC" }}>Valider le total</button>
          </div>
          <p className="text-xs mt-1" style={{ color: "#6B5D52" }}>S'il y a un écart, compte ensuite pointure par pointure ci-dessous pour le préciser.</p>
        </div>
      )}
      <p className="text-xs mb-1" style={{ color: "#6B5D52" }}>Ou compte pointure par pointure :</p>
      <div className="flex flex-wrap gap-2 mb-3">
        {pointures.map((p) => (
          <label key={p} className="text-xs text-center"><span className="block mb-0.5">{lib(p)}</span><input type="number" min="0" inputMode="numeric" value={saisie[p] ?? ""} onChange={(e) => { setSaisie({ ...saisie, [p]: e.target.value }); setResultat(null); }} className="w-14 px-1 py-1 rounded text-center" style={{ border: "1px solid #DDD3C4" }} /></label>
        ))}
      </div>
      <button onClick={enregistrer} disabled={envoi} className="px-4 py-2 rounded-lg text-sm font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC" }}>{envoi ? "Enregistrement…" : "Enregistrer mon comptage"}</button>
      {erreur && <p className="text-xs mt-2" style={{ color: "#B04A3B" }}>{erreur}</p>}
      {resultat && (
        <div className="mt-3 text-sm">
          <table className="w-full"><thead><tr className="text-left text-xs" style={{ color: "#6B5D52" }}><th className="py-1">Pointure</th><th className="py-1 text-right">Logiciel</th><th className="py-1 text-right">Compté</th><th className="py-1 text-right">Écart</th></tr></thead>
            <tbody>{resultat.lignes.map((l) => (<tr key={l.pointure} style={{ borderTop: "1px solid #F4EEE3" }}><td className="py-1">{lib(l.pointure)}</td><td className="py-1 text-right">{l.systeme}</td><td className="py-1 text-right">{l.compte}</td><td className="py-1 text-right font-medium" style={{ color: l.ecart === 0 ? "#3F6B4A" : "#B04A3B" }}>{l.ecart > 0 ? `+${l.ecart}` : l.ecart}</td></tr>))}</tbody></table>
          <p className="text-xs mt-2" style={{ color: resultat.nbEcarts ? "#B04A3B" : "#3F6B4A" }}>{resultat.nbEcarts ? `${resultat.nbEcarts} écart(s) signalé(s) à l'administratrice. Le stock n'a pas été modifié.` : "Aucun écart : le logiciel et ton comptage concordent."}</p>
        </div>
      )}
    </div>
  );
}


// Comptage rapide d'une marque entière : un total de paires par article, dans une seule page.
function CompterMarque({ articles, brands }) {
  const BOUTIQUES = useBoutiquesVisibles();
  const { user } = useAuth();
  const estAdminUser = !!user?.role?.systeme;
  const [boutique, setBoutique] = useState(BOUTIQUES.includes(user?.boutique) ? user.boutique : BOUTIQUES[0]);
  const [marqueId, setMarqueId] = useState("");
  const [collection, setCollection] = useState("");
  const [saisie, setSaisie] = useState({});
  const [resultat, setResultat] = useState(null);
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const collections = useMemo(() => [...new Set(articles.map((a) => a.collection).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr", { numeric: true })), [articles]);
  const lignes = useMemo(() => {
    if (!marqueId) return [];
    return articles
      .filter((a) => a.actif !== false && a.marqueId === marqueId && (!collection || (collection === "__aucune" ? !a.collection : a.collection === collection)))
      .sort((a, b) => a.designation.localeCompare(b.designation, "fr", { numeric: true }));
  }, [articles, marqueId, collection]);
  useEffect(() => { setSaisie({}); setResultat(null); setErreur(""); }, [boutique, marqueId, collection]);
  const nbSaisis = Object.values(saisie).filter((v) => v !== "" && v !== undefined).length;
  const totalLogiciel = lignes.reduce((t, a) => t + totalStockBoutique(a, boutique), 0);
  const totalCompte = lignes.reduce((t, a) => t + (saisie[a.id] === "" || saisie[a.id] === undefined ? 0 : Number(saisie[a.id])), 0);
  const envoyer = async () => {
    const l = lignes.filter((a) => saisie[a.id] !== "" && saisie[a.id] !== undefined).map((a) => ({ articleId: a.id, compte: Number(saisie[a.id]) }));
    if (!l.length) { setErreur("Saisis au moins une quantité comptée."); return; }
    setEnvoi(true); setErreur("");
    try { setResultat(await api.articles.comptageMarque({ boutique, lignes: l })); } catch (e) { setErreur(e.message); } finally { setEnvoi(false); }
  };
  return (
    <div>
      <p className="text-sm mb-3" style={{ color: "#6B5D52" }}>Compte les paires d'une marque dans ta boutique : un total par article. Laisse vide les articles que tu n'as pas comptés. Ton comptage ne change pas le stock : les écarts sont signalés dans « Écarts signalés ».</p>
      <div className="flex flex-wrap gap-2 mb-4">
        <select value={boutique} onChange={(e) => setBoutique(e.target.value)} style={selectStyle} disabled={!estAdminUser && BOUTIQUES.includes(user?.boutique)}>{BOUTIQUES.map((b) => <option key={b}>{b}</option>)}</select>
        <select value={marqueId} onChange={(e) => setMarqueId(e.target.value)} style={selectStyle}><option value="">Choisis une marque</option>{brands.map((b) => <option key={b.id} value={b.id}>{b.nom}</option>)}</select>
        {collections.length > 0 && <select value={collection} onChange={(e) => setCollection(e.target.value)} style={selectStyle}><option value="">Toutes les collections</option>{collections.map((c) => <option key={c} value={c}>{c}</option>)}<option value="__aucune">Sans collection</option></select>}
      </div>
      {!marqueId && <p className="text-sm" style={{ color: "#6B5D52" }}>Choisis une marque pour afficher ses articles.</p>}
      {marqueId && lignes.length === 0 && <p className="text-sm" style={{ color: "#6B5D52" }}>Aucun article actif pour cette sélection.</p>}
      {lignes.length > 0 && (
        <div className="rounded-2xl p-4" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs" style={{ color: "#6B5D52" }}><th className="py-1">Article</th><th className="py-1 text-right">Logiciel</th><th className="py-1 text-right" style={{ width: "100px" }}>Compté</th><th className="py-1 text-right" style={{ width: "60px" }}>Écart</th></tr></thead>
            <tbody>
              {lignes.map((a) => {
                const sys = totalStockBoutique(a, boutique), v = saisie[a.id];
                const ecart = v === "" || v === undefined ? null : Number(v) - sys;
                return (
                  <tr key={a.id} style={{ borderTop: "1px solid #F4EEE3" }}>
                    <td className="py-1.5">{a.designation}<span className="block text-xs" style={{ color: "#6B5D52" }}>{a.reference}{a.collection ? ` · ${a.collection}` : ""}</span></td>
                    <td className="py-1.5 text-right">{sys}</td>
                    <td className="py-1.5 text-right"><input type="number" min="0" inputMode="numeric" value={v ?? ""} onChange={(e) => { setSaisie({ ...saisie, [a.id]: e.target.value }); setResultat(null); }} className="w-20 px-2 py-1 rounded text-center" style={{ border: "1px solid #DDD3C4" }} /></td>
                    <td className="py-1.5 text-right font-medium" style={{ color: ecart === null ? "#6B5D52" : ecart === 0 ? "#3F6B4A" : "#B04A3B" }}>{ecart === null ? "" : ecart > 0 ? `+${ecart}` : ecart}</td>
                  </tr>
                );
              })}
              <tr style={{ borderTop: "1px solid #DDD3C4" }}><td className="py-1.5 font-medium">Total</td><td className="py-1.5 text-right font-medium">{totalLogiciel}</td><td className="py-1.5 text-right font-medium">{totalCompte}</td><td /></tr>
            </tbody>
          </table>
          <div className="mt-3 flex items-center gap-3">
            <button onClick={envoyer} disabled={envoi || nbSaisis === 0} className="px-4 py-2 rounded-lg text-sm font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC", opacity: envoi || nbSaisis === 0 ? 0.6 : 1 }}>{envoi ? "Enregistrement…" : `Enregistrer mon comptage (${nbSaisis} article${nbSaisis > 1 ? "s" : ""})`}</button>
            {erreur && <span className="text-xs" style={{ color: "#B04A3B" }}>{erreur}</span>}
          </div>
          {resultat && <p className="text-sm mt-3" style={{ color: resultat.nbEcarts ? "#B04A3B" : "#3F6B4A" }}>{resultat.nbEcarts ? `${resultat.nbEcarts} écart(s) signalé(s) sur ${resultat.nbArticles} article(s) comptés. Le stock n'a pas été modifié.` : `${resultat.nbArticles} article(s) comptés : aucun écart.`}</p>}
        </div>
      )}
    </div>
  );
}

// Écarts constatés par les comptages. L'administratrice les corrige (le stock est mis à jour) ou les rejette ; les responsables les consultent.
function EcartsSignales({ estAdmin, onChanged }) {
  const [vue, setVue] = useState("OUVERT");
  const [donnees, setDonnees] = useState(null);
  const [choisis, setChoisis] = useState([]);
  const [erreur, setErreur] = useState("");
  const [message, setMessage] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const charger = () => api.articles.ecarts(vue).then((d) => { setDonnees(d); setChoisis([]); }).catch((e) => setErreur(e.message));
  useEffect(() => { setDonnees(null); setErreur(""); charger(); }, [vue]);
  const jourFr = (d) => new Date(d).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" });
  const traiter = async (ids, action) => {
    if (!ids.length) return;
    if (action === "corriger" && !window.confirm(`Corriger le stock pour ${ids.length} écart(s) ? Le stock du logiciel sera mis à jour (la différence constatée est appliquée).`)) return;
    setEnvoi(true); setErreur(""); setMessage("");
    try {
      const r = await api.articles.traiterEcarts({ ids, action });
      setMessage(`${r.traites} écart(s) ${action === "corriger" ? "corrigé(s)" : "rejeté(s)"}.${r.ignores.length ? ` ${r.ignores.length} non corrigé(s) : écart sur le total, fais compter par pointure.` : ""}`);
      await charger(); onChanged && onChanged();
    } catch (e) { setErreur(e.message); } finally { setEnvoi(false); }
  };
  const lib = (p) => (p === "TOTAL" ? "Total" : p ? `Pointure ${p}` : "Stock");
  const etiquette = { OUVERT: ["À traiter", "#B04A3B", "#FBEAE7"], CORRIGE: ["Corrigé", "#3F6B4A", "#E6F0E8"], REJETE: ["Rejeté", "#6B5D52", "#EFE8DB"], RESOLU: ["Résolu", "#6B5D52", "#EFE8DB"] };
  const liste = donnees?.ecarts || [];
  const ouverts = liste.filter((e) => e.statut === "OUVERT");
  const toutCocher = choisis.length === ouverts.length && ouverts.length > 0;
  return (
    <div>
      <div className="flex gap-2 mb-4">
        {[["OUVERT", `À traiter${donnees ? ` (${donnees.nbOuverts})` : ""}`], ["TRAITES", "Déjà traités"]].map(([id, label]) => (
          <button key={id} onClick={() => setVue(id)} className="px-3 py-1.5 rounded-lg text-sm" style={{ background: vue === id ? "#2B211B" : "#FFFFFF", color: vue === id ? "#FBF3EC" : "#2B211B", border: "1px solid #DDD3C4" }}>{label}</button>
        ))}
      </div>
      <p className="text-sm mb-3" style={{ color: "#6B5D52" }}>Un écart apparaît quand le stock compté en boutique n'est pas celui du logiciel. {estAdmin ? "« Corriger » met le stock du logiciel d'accord avec le comptage ; « Rejeter » garde le stock tel quel." : "Seule l'administratrice peut corriger ou rejeter."}</p>
      {erreur && <p className="text-sm mb-2" style={{ color: "#B04A3B" }}>{erreur}</p>}
      {message && <p className="text-sm mb-2" style={{ color: "#3F6B4A" }}>{message}</p>}
      {donnees === null && !erreur && <p className="text-sm" style={{ color: "#6B5D52" }}>Chargement…</p>}
      {donnees && liste.length === 0 && <p className="text-sm" style={{ color: "#6B5D52" }}>{vue === "OUVERT" ? "Aucun écart à traiter." : "Aucun écart traité."}</p>}
      {liste.length > 0 && (
        <div className="rounded-2xl p-4" style={{ background: "#FFFFFF", border: "1px solid #EAE1D2" }}>
          {estAdmin && vue === "OUVERT" && (
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <label className="text-sm flex items-center gap-2"><input type="checkbox" checked={toutCocher} onChange={() => setChoisis(toutCocher ? [] : ouverts.map((e) => e.id))} />Tout sélectionner</label>
              <button disabled={envoi || !choisis.length} onClick={() => traiter(choisis, "corriger")} className="px-3 py-1.5 rounded-lg text-sm font-medium" style={{ background: "#8C3B2E", color: "#FBF3EC", opacity: envoi || !choisis.length ? 0.5 : 1 }}>Corriger la sélection ({choisis.length})</button>
              <button disabled={envoi || !choisis.length} onClick={() => traiter(choisis, "rejeter")} className="px-3 py-1.5 rounded-lg text-sm" style={{ border: "1px solid #DDD3C4", opacity: envoi || !choisis.length ? 0.5 : 1 }}>Rejeter la sélection</button>
            </div>
          )}
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs" style={{ color: "#6B5D52" }}>{estAdmin && vue === "OUVERT" && <th className="py-1" style={{ width: "28px" }} />}<th className="py-1">Article</th><th className="py-1">Boutique</th><th className="py-1 text-right">Logiciel</th><th className="py-1 text-right">Compté</th><th className="py-1 text-right">Écart</th><th className="py-1">Par</th>{vue === "OUVERT" && estAdmin ? <th className="py-1" /> : <th className="py-1">Statut</th>}</tr></thead>
            <tbody>
              {liste.map((e) => {
                const ecart = e.stockCompte - e.stockSysteme;
                const change = e.statut === "OUVERT" && e.stockActuel !== e.stockSysteme;
                const [txt, fg, bg] = etiquette[e.statut] || etiquette.RESOLU;
                return (
                  <tr key={e.id} style={{ borderTop: "1px solid #F4EEE3", verticalAlign: "top" }}>
                    {estAdmin && vue === "OUVERT" && <td className="py-1.5"><input type="checkbox" checked={choisis.includes(e.id)} onChange={() => setChoisis(choisis.includes(e.id) ? choisis.filter((x) => x !== e.id) : [...choisis, e.id])} /></td>}
                    <td className="py-1.5">{e.designation}<span className="block text-xs" style={{ color: "#6B5D52" }}>{e.marque} · {e.reference} · {lib(e.pointure)}</span>{change && <span className="block text-xs" style={{ color: "#B07A1F" }}>Le stock a bougé depuis le comptage (maintenant {e.stockActuel}).</span>}</td>
                    <td className="py-1.5">{e.boutique}</td>
                    <td className="py-1.5 text-right">{e.stockSysteme}</td>
                    <td className="py-1.5 text-right">{e.stockCompte}</td>
                    <td className="py-1.5 text-right font-medium" style={{ color: "#B04A3B" }}>{ecart > 0 ? `+${ecart}` : ecart}</td>
                    <td className="py-1.5 text-xs">{e.compteParNom}<span className="block" style={{ color: "#6B5D52" }}>{jourFr(e.date)}</span></td>
                    {vue === "OUVERT" && estAdmin ? (
                      <td className="py-1.5 text-right whitespace-nowrap">
                        <button disabled={envoi || e.pointure === "TOTAL"} title={e.pointure === "TOTAL" ? "Écart sur le total : fais compter par pointure" : ""} onClick={() => traiter([e.id], "corriger")} className="px-2 py-1 rounded text-xs font-medium mr-1" style={{ background: "#8C3B2E", color: "#FBF3EC", opacity: envoi || e.pointure === "TOTAL" ? 0.4 : 1 }}>Corriger</button>
                        <button disabled={envoi} onClick={() => traiter([e.id], "rejeter")} className="px-2 py-1 rounded text-xs" style={{ border: "1px solid #DDD3C4" }}>Rejeter</button>
                      </td>
                    ) : (
                      <td className="py-1.5"><span className="text-xs px-2 py-0.5 rounded-full" style={{ background: bg, color: fg }}>{txt}</span>{e.traiteParNom && <span className="block text-xs mt-0.5" style={{ color: "#6B5D52" }}>{e.traiteParNom}</span>}</td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
          {vue === "OUVERT" && estAdmin && liste.some((e) => e.pointure === "TOTAL") && <p className="text-xs mt-3" style={{ color: "#6B5D52" }}>Les écarts « Total » ne se corrigent pas d'un clic : la responsable doit recompter l'article pointure par pointure (Rechercher un article), ou tu les rejettes.</p>}
        </div>
      )}
    </div>
  );
}
