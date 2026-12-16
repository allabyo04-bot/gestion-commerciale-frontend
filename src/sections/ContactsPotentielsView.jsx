import { useState, useEffect, useCallback, useRef } from "react";
import { api } from "../api.js";
import { fmt } from "../constants.js";
import { ErrorBanner, selectStyle } from "../components/Shared.jsx";

// Contacts potentiels (administratrice, interrupteur « contactsPotentiels ») : personnes qui ont contacté Djenie personnellement sur WhatsApp
// sans être dans la base clientes. Module séparé : import du fichier de contacts, liste, retrait. L'envoi se fait depuis « Campagnes WhatsApp ».
const carte = { background: "#FFFFFF", border: "1px solid #EAE1D2" };
const bouton = { background: "#8C3B2E", color: "#FBF3EC" };
const BOUTIQUES = { ANGRE: "Angré", KOUMASSI: "Koumassi", LES_DEUX: "Les deux boutiques" };

export default function ContactsPotentielsView() {
  const [resume, setResume] = useState(null);
  const [liste, setListe] = useState(null);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [boutique, setBoutique] = useState("");
  const [fichier, setFichier] = useState(null);
  const [apercu, setApercu] = useState(null);
  const [resultat, setResultat] = useState(null);
  const [enCours, setEnCours] = useState(false);
  const [error, setError] = useState("");
  const champFichier = useRef(null);

  const chargerResume = useCallback(() => { api.contactsPotentiels.resume().then(setResume).catch((e) => setError(e.message)); }, []);
  const chargerListe = useCallback(() => { api.contactsPotentiels.liste({ page, q, boutique }).then(setListe).catch((e) => setError(e.message)); }, [page, q, boutique]);
  useEffect(() => { chargerResume(); }, [chargerResume]);
  useEffect(() => { chargerListe(); }, [chargerListe]);
  useEffect(() => { setPage(1); }, [q, boutique]);

  const choisir = async (f) => {
    setFichier(f); setApercu(null); setResultat(null); setError("");
    if (!f) return;
    setEnCours(true);
    try { setApercu(await api.contactsPotentiels.importer(f, true)); } catch (e) { setError(e.message); } finally { setEnCours(false); }
  };
  const importer = async () => {
    setEnCours(true); setError("");
    try {
      const r = await api.contactsPotentiels.importer(fichier, false);
      setResultat(r); setApercu(null); setFichier(null); if (champFichier.current) champFichier.current.value = "";
      chargerResume(); chargerListe();
    } catch (e) { setError(e.message); } finally { setEnCours(false); }
  };
  const retirer = async (c) => {
    if (!window.confirm("Retirer ce contact de la liste ?")) return;
    try { await api.contactsPotentiels.retirer(c.id); chargerResume(); chargerListe(); } catch (e) { setError(e.message); }
  };

  return (
    <div className="space-y-4">
      <ErrorBanner error={error} onClose={() => setError("")} />
      <div className="rounded-xl p-4" style={carte}>
        <p className="text-sm font-medium mb-1">Prospects</p>
        <p className="text-xs" style={{ color: "#6B5D52" }}>Personnes qui ont contacté Djenie personnellement sur WhatsApp (renseignements, commandes…) sans figurer dans la base clientes. Cette liste est séparée de la base clientes ; une personne qui achète passe dans les clientes et n'est plus contactée comme contact potentiel.</p>
        {resume && (
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mt-3 text-sm">
            {[["Contacts enregistrés", resume.total], ["Jamais contactés", resume.parEtat?.jamais ?? 0], ["Contactés, sans réponse", resume.parEtat?.contacte ?? 0], ["Ont répondu", resume.parEtat?.repondu ?? 0], ["Devenus clientes", resume.parEtat?.cliente ?? 0], ["Ont répondu STOP", resume.refus]].map(([t, v]) => (
              <div key={t} className="rounded-lg p-3" style={{ background: "#F7F2EA" }}><p className="text-xs" style={{ color: "#6B5D52" }}>{t}</p><p className="text-lg font-semibold">{fmt(v)}</p></div>
            ))}
          </div>
        )}
        {resume?.devenuesClientes > 0 && <p className="text-xs mt-2" style={{ color: "#6B5D52" }}>{fmt(resume.devenuesClientes)} prospect(s) sont devenus clientes : ils ne recevront plus de campagne « contacts potentiels ».</p>}
        {resume && resume.total > 0 && <p className="text-xs mt-1" style={{ color: "#6B5D52" }}>Par boutique : {Object.entries(resume.parBoutique).map(([k, v]) => `${BOUTIQUES[k] || "Non précisée"} ${fmt(v)}`).join(" · ")}.</p>}
      </div>

      <div className="rounded-xl p-4" style={carte}>
        <p className="text-sm font-medium mb-1">Importer un fichier de contacts</p>
        <p className="text-xs mb-2" style={{ color: "#6B5D52" }}>Fichier Excel (.xlsx) avec les colonnes « Numéro international », « Nom » et « Boutique ». Rien n'est ajouté avant ta confirmation : le logiciel montre d'abord ce qu'il a trouvé. Les numéros déjà clientes, les doublons et les numéros invalides sont écartés.</p>
        <input ref={champFichier} type="file" accept=".xlsx" onChange={(e) => choisir(e.target.files?.[0] || null)} className="text-sm" />
        {enCours && <p className="text-xs mt-2" style={{ color: "#6B5D52" }}>Analyse en cours…</p>}
        {apercu && (
          <div className="mt-3 text-sm space-y-1">
            <p>{fmt(apercu.lignesLues)} ligne(s) lues dans le fichier.</p>
            <p>À ajouter : <b>{fmt(apercu.aAjouter)}</b> contact(s) (Angré {fmt(apercu.parBoutique.ANGRE)}, Koumassi {fmt(apercu.parBoutique.KOUMASSI)}, les deux boutiques {fmt(apercu.parBoutique.LES_DEUX)}{apercu.parBoutique.AUTRE ? `, non précisée ${fmt(apercu.parBoutique.AUTRE)}` : ""}).</p>
            <p>Écartés : {fmt(apercu.dejaClientes)} déjà clientes, {fmt(apercu.dejaPresents)} déjà dans cette liste, {fmt(apercu.doublonsDansFichier)} doublons dans le fichier, {fmt(apercu.numerosInvalides)} numéro(s) invalide(s).</p>
            <p>Parmi les contacts à ajouter, {fmt(apercu.avecNom)} ont un nom enregistré et {fmt(apercu.avecPrenom)} un prénom sûr (écrit « NOM Prénom »). Les autres recevront « chère cliente ».</p>
            <button onClick={importer} disabled={enCours || !apercu.aAjouter} className="mt-2 px-4 py-2 rounded-lg text-sm font-medium" style={{ ...bouton, opacity: enCours || !apercu.aAjouter ? 0.5 : 1 }}>Ajouter ces {fmt(apercu.aAjouter)} contacts</button>
          </div>
        )}
        {resultat && <p className="text-sm mt-3" style={{ color: "#3F6B4A" }}>{fmt(resultat.ajoutes)} contact(s) ajouté(s). Tu peux maintenant les viser dans « Campagnes WhatsApp » (choix du public).</p>}
      </div>

      <div className="rounded-xl p-4" style={carte}>
        <div className="flex flex-wrap items-end gap-3 mb-3 text-xs">
          <label>Rechercher (nom ou numéro)<br /><input value={q} onChange={(e) => setQ(e.target.value)} style={selectStyle} /></label>
          <label>Boutique<br /><select value={boutique} onChange={(e) => setBoutique(e.target.value)} style={selectStyle}><option value="">Toutes</option>{Object.entries(BOUTIQUES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        </div>
        {!liste ? <p className="text-xs" style={{ color: "#6B5D52" }}>Chargement…</p> : liste.total === 0 ? <p className="text-xs" style={{ color: "#6B5D52" }}>Aucun contact.</p> : (
          <>
            <div className="overflow-x-auto"><table className="w-full text-sm">
              <thead><tr style={{ color: "#6B5D52" }}>{["Numéro", "Nom", "Prénom utilisé", "Boutique", "État", ""].map((t) => <th key={t} className="text-left font-medium py-2 pr-3 whitespace-nowrap">{t}</th>)}</tr></thead>
              <tbody>{liste.lignes.map((c) => (
                <tr key={c.id} style={{ borderTop: "1px solid #EFE7D9" }}>
                  <td className="py-2 pr-3 whitespace-nowrap">+{c.telephone}</td><td className="pr-3">{c.nom || "—"}</td><td className="pr-3">{c.prenom || "chère cliente"}</td>
                  <td className="pr-3 whitespace-nowrap">{BOUTIQUES[c.boutique] || "—"}</td><td className="pr-3 whitespace-nowrap"><span style={{ color: { stop: "#A33B2E", cliente: "#3F6B4A", repondu: "#3F6B4A", contacte: "#8A6A1F", jamais: "#6B5D52" }[c.suivi?.etat] || "#6B5D52", fontWeight: 600 }}>{c.suivi?.libelle || "—"}</span>{c.suivi?.contacteLe && <span className="ml-2 text-xs" style={{ color: "#6B5D52" }}>1er message le {new Date(c.suivi.contacteLe).toLocaleDateString("fr-FR")}</span>}</td>
                  <td><button onClick={() => retirer(c)} className="text-xs underline" style={{ color: "#A33B2E" }}>Retirer</button></td>
                </tr>))}</tbody>
            </table></div>
            <div className="flex items-center gap-3 mt-3 text-xs" style={{ color: "#6B5D52" }}>
              <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="px-3 py-1.5 rounded-lg" style={{ border: "1px solid #DDD3C4", opacity: page <= 1 ? 0.4 : 1 }}>Précédent</button>
              <span>Page {page} sur {Math.max(1, Math.ceil(liste.total / liste.taille))} · {fmt(liste.total)} contact(s)</span>
              <button disabled={page >= Math.ceil(liste.total / liste.taille)} onClick={() => setPage(page + 1)} className="px-3 py-1.5 rounded-lg" style={{ border: "1px solid #DDD3C4", opacity: page >= Math.ceil(liste.total / liste.taille) ? 0.4 : 1 }}>Suivant</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
