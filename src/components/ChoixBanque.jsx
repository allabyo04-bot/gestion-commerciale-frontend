import { useEffect, useState } from "react";
import { api } from "../api.js";
import { useAuth } from "../context/AuthContext.jsx";
import { inputStyle } from "./Shared.jsx";

// Banques proposées pour un paiement par carte bancaire (interrupteur « banquesCarte »).
// La liste est gérée dans Administration : on la garde en mémoire pour ne pas la redemander à chaque ligne.
let cache = null;
export function oublierBanques() { cache = null; }

export function useBanques(actif) {
  const [banques, setBanques] = useState(cache || []);
  useEffect(() => {
    if (!actif || cache) return;
    api.banquesCarte.lister().then((l) => { cache = l; setBanques(l); }).catch(() => {});
  }, [actif]);
  return banques;
}

// Affiche le choix de la banque seulement si l'interrupteur est allumé et que le moyen est « carte ».
export default function ChoixBanque({ mode, value, onChange, style, className = "mt-2" }) {
  const { fonctions } = useAuth();
  const actif = !!fonctions?.banquesCarte && mode === "carte";
  const banques = useBanques(actif);
  if (!actif) return null;
  return (
    <div className={className}>
      <select value={value || ""} onChange={(e) => onChange(e.target.value)} style={{ ...inputStyle, marginTop: 0, ...(style || {}), borderColor: value ? undefined : "#B04A3B" }}>
        <option value="">Quelle banque ? (obligatoire)</option>
        {banques.map((b) => <option key={b.id} value={b.nom}>{b.nom}</option>)}
      </select>
    </div>
  );
}

// Vrai si l'interrupteur est allumé et qu'un paiement par carte n'a pas de banque.
export function banqueManquante(fonctions, paiements) {
  return !!fonctions?.banquesCarte && paiements.some((p) => p.mode === "carte" && !p.banque);
}
