import { useEffect, useState } from "react";
import { fichePublique } from "./api.js";
import { COMMUNES } from "./constants.js";

// Page personnelle « Compléter ma fiche » : ouverte depuis le lien reçu sur WhatsApp, sans connexion, pensée pour un téléphone.
// Ne contient aucune donnée de la boutique : seulement le prénom de la personne et les champs à remplir.
const C = { fond: "#FAF7F2", carte: "#FFFFFF", bord: "#EAE1D2", texte: "#2B2320", doux: "#6B5D52", accent: "#8C3B2E", erreur: "#B04A3B", ok: "#3F6B4A" };
const champ = { width: "100%", padding: "12px 12px", borderRadius: 10, border: `1px solid #DDD3C4`, fontSize: 16, background: "#fff", color: C.texte };
const JOURS = Array.from({ length: 31 }, (_, i) => String(i + 1));

function Etiquette({ children, obligatoire }) {
  return <label style={{ display: "block", fontSize: 13, color: C.doux, margin: "14px 0 6px" }}>{children}{obligatoire ? " *" : ""}</label>;
}

export default function FichePublique({ jeton }) {
  const [page, setPage] = useState(null);
  const [erreur, setErreur] = useState("");
  const [form, setForm] = useState({ nomPrenoms: "", jourAnniv: "", moisAnniv: "", commune: "", quartier: "", pointure: "", accepteOffres: false, accepteRecus: true });
  const [envoi, setEnvoi] = useState(false);
  const [fini, setFini] = useState(false);

  useEffect(() => {
    fichePublique.lire(jeton).then((d) => {
      setPage(d);
      if (d.valeurs) setForm((f) => ({ ...f, commune: d.valeurs.commune || "", pointure: d.valeurs.pointure || "", quartier: d.valeurs.quartier || "" }));
    }).catch((e) => setErreur(e.message));
  }, [jeton]);

  const maj = (k) => (e) => setForm({ ...form, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const envoyer = async (e) => {
    e.preventDefault(); setErreur(""); setEnvoi(true);
    try { await fichePublique.envoyer(jeton, form); setFini(true); } catch (err) { setErreur(err.message); } finally { setEnvoi(false); }
  };

  const enveloppe = (contenu) => (
    <div style={{ minHeight: "100vh", background: C.fond, display: "flex", justifyContent: "center", padding: "24px 14px" }}>
      <div style={{ width: "100%", maxWidth: 440 }}>
        <p className="font-display" style={{ textAlign: "center", fontSize: 22, color: C.texte, margin: "0 0 4px" }}>La Pointure Españole</p>
        <p style={{ textAlign: "center", fontSize: 12, color: C.doux, margin: "0 0 18px" }}>Angré · Koumassi</p>
        <div style={{ background: C.carte, border: `1px solid ${C.bord}`, borderRadius: 14, padding: 20 }}>{contenu}</div>
      </div>
    </div>
  );

  if (fini) return enveloppe(<><p className="font-display" style={{ fontSize: 20, color: C.ok, margin: "0 0 8px" }}>Merci !</p><p style={{ fontSize: 15, color: C.texte, margin: 0 }}>Vos informations ont bien été enregistrées. À très bientôt dans nos boutiques.</p></>);
  if (erreur && !page) return enveloppe(<p style={{ fontSize: 15, color: C.erreur, margin: 0 }}>{erreur}</p>);
  if (!page) return enveloppe(<p style={{ fontSize: 14, color: C.doux, margin: 0 }}>Chargement…</p>);
  if (page.dejaComplete) return enveloppe(<><p className="font-display" style={{ fontSize: 20, color: C.ok, margin: "0 0 8px" }}>Déjà complétée</p><p style={{ fontSize: 15, color: C.texte, margin: 0 }}>Votre fiche a déjà été complétée. Merci !</p></>);

  const a = (nom) => page.champs.includes(nom);
  const prospect = page.type === "PROSPECT";
  return enveloppe(
    <form onSubmit={envoyer}>
      <p className="font-display" style={{ fontSize: 19, color: C.texte, margin: "0 0 6px" }}>Bonjour{page.prenom ? ` ${page.prenom}` : ""} 😊</p>
      <p style={{ fontSize: 14, color: C.doux, margin: 0 }}>{prospect ? "Dites-nous qui vous êtes pour que nous puissions mieux vous servir." : "Merci de compléter votre fiche pour que nous puissions mieux vous servir."} Cela prend moins d'une minute.</p>

      {(a("nom") || prospect) && <><Etiquette obligatoire>Nom et prénoms</Etiquette><input style={champ} value={form.nomPrenoms} onChange={maj("nomPrenoms")} autoComplete="name" placeholder="Ex. KOUASSI Ange Marie" /></>}
      {a("anniversaire") && <>
        <Etiquette obligatoire={!prospect}>Date de votre anniversaire</Etiquette>
        <div style={{ display: "flex", gap: 10 }}>
          <select style={{ ...champ, flex: 1 }} value={form.jourAnniv} onChange={maj("jourAnniv")}><option value="">Jour</option>{JOURS.map((j) => <option key={j}>{j}</option>)}</select>
          <select style={{ ...champ, flex: 2 }} value={form.moisAnniv} onChange={maj("moisAnniv")}><option value="">Mois</option>{page.mois.map((m) => <option key={m}>{m}</option>)}</select>
        </div>
        <p style={{ fontSize: 12, color: C.doux, margin: "6px 0 0" }}>Pour vous souhaiter un joyeux anniversaire. Pas besoin de l'année.</p>
      </>}
      {a("commune") && <>
        <Etiquette obligatoire={!prospect}>Commune</Etiquette>
        <select style={champ} value={form.commune} onChange={maj("commune")}><option value="">Choisir…</option>{COMMUNES.map((c) => <option key={c}>{c}</option>)}<option>Autre</option></select>
        <Etiquette>Quartier (facultatif)</Etiquette>
        <input style={champ} value={form.quartier} onChange={maj("quartier")} />
      </>}
      {a("pointure") && <>
        <Etiquette obligatoire={!prospect}>Votre pointure</Etiquette>
        <select style={champ} value={form.pointure} onChange={maj("pointure")}><option value="">Choisir…</option>{page.pointures.map((p) => <option key={p}>{p}</option>)}</select>
      </>}

      <div style={{ margin: "18px 0 6px", padding: 12, background: "#F7F1E7", borderRadius: 10 }}>
        <label style={{ display: "flex", gap: 10, fontSize: 14, color: C.texte, alignItems: "flex-start" }}><input type="checkbox" checked={form.accepteOffres} onChange={maj("accepteOffres")} style={{ marginTop: 3, width: 18, height: 18 }} /><span>J'accepte de recevoir le catalogue, les nouveautés et les offres de La Pointure Españole sur WhatsApp.</span></label>
        <label style={{ display: "flex", gap: 10, fontSize: 14, color: C.texte, alignItems: "flex-start", marginTop: 10 }}><input type="checkbox" checked={form.accepteRecus} onChange={maj("accepteRecus")} style={{ marginTop: 3, width: 18, height: 18 }} /><span>J'accepte de recevoir mes reçus d'achat sur WhatsApp.</span></label>
        <p style={{ fontSize: 12, color: C.doux, margin: "10px 0 0" }}>Vous pouvez vous désinscrire à tout moment en répondant STOP.</p>
      </div>

      {erreur && <p style={{ fontSize: 14, color: C.erreur, margin: "10px 0 0" }}>{erreur}</p>}
      <button type="submit" disabled={envoi} style={{ width: "100%", marginTop: 16, padding: "14px 0", borderRadius: 10, border: "none", background: C.accent, color: "#FBF3EC", fontSize: 16, fontWeight: 600, opacity: envoi ? 0.6 : 1 }}>{envoi ? "Envoi…" : "Enregistrer mes informations"}</button>
    </form>
  );
}
