import { MODES_PAIEMENT, fmt } from "../constants.js";
import { inputStyle } from "./Shared.jsx";
import ChoixBanque from "./ChoixBanque.jsx";

// Écran de contrôle avant d'enregistrer un règlement de crédit (interrupteur « controlePaiements »).
export const COULEURS_MODE = { especes: ["#E3F1E6", "#2F5A3A"], wave: ["#D9ECFB", "#0B5FA5"], mtn_money: ["#FFF1B8", "#6B5300"], orange_money: ["#FFE0C2", "#9A4A00"], moov_money: ["#D6F0F0", "#0B6B6D"], carte: ["#E8E0F4", "#4E3A86"] };

export default function ControleReglement({ titre, mode, montant, resteApres, banque, onChangerBanque, onChangerMode, onConfirmer, onRetour }) {
  const [fond, texte] = COULEURS_MODE[mode] || ["#EFE7D9", "#6B5D52"];
  const libre = mode === "bon_achat" || mode === "avoir";
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(43,35,32,0.6)" }}>
      <div className="rounded-2xl p-6 w-full max-w-lg max-h-[92vh] overflow-y-auto" style={{ background: "#FFFDF9" }}>
        <p className="font-display text-xl font-semibold mb-1">Contrôlez le règlement</p>
        <p className="text-sm mb-4" style={{ color: "#6B5D52" }}>{titre}. Vérifiez le moyen de paiement et le montant avant d'enregistrer.</p>
        <div className="rounded-xl p-4" style={{ background: fond, border: `2px solid ${texte}` }}>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <span className="font-display font-bold" style={{ color: texte, fontSize: "22px" }}>{MODES_PAIEMENT.find((m) => m.id === mode)?.label}</span>
            <span className="font-display font-bold" style={{ color: texte, fontSize: "22px" }}>{fmt(Number(montant) || 0)} F</span>
          </div>
          {!libre && (
            <div className="mt-3 flex items-center gap-2">
              <span className="text-xs" style={{ color: texte }}>Ce n'est pas le bon moyen ? Changer pour :</span>
              <select value={mode} onChange={(e) => onChangerMode(e.target.value)} style={{ ...inputStyle, marginTop: 0, width: "auto" }}>
                {MODES_PAIEMENT.filter((m) => m.id !== "bon_achat" && m.id !== "avoir").map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
              </select>
            </div>
          )}
          {onChangerBanque && <ChoixBanque mode={mode} value={banque} onChange={onChangerBanque} />}
        </div>
        {resteApres != null && <p className="text-sm mt-3" style={{ color: "#6B5D52" }}>Reste dû après ce règlement : <b>{fmt(resteApres)} F</b></p>}
        <p className="text-sm font-medium mt-4">La cliente a-t-elle bien versé ce montant, par ce moyen ?</p>
        <div className="flex gap-2 mt-3 flex-wrap">
          <button onClick={onConfirmer} className="flex-1 px-4 py-3 rounded-lg text-sm font-semibold" style={{ background: "#3F6B4A", color: "#F3F7F3", minWidth: "200px" }}>Oui, enregistrer le règlement</button>
          <button onClick={onRetour} className="px-4 py-3 rounded-lg text-sm" style={{ border: "1px solid #DDD3C4" }}>Retour</button>
        </div>
      </div>
    </div>
  );
}
