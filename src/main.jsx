import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import FichePublique from "./FichePublique.jsx";
import "./index.css";

// La page « Compléter ma fiche » (lien personnel envoyé à une cliente) s'ouvre sans connexion : on l'affiche avant l'application.
const parametre = new URLSearchParams(window.location.search).get("fiche");
const m = /^[A-Za-z0-9_-]{8,64}$/.test(parametre || "") ? [null, parametre] : /^\/fiche\/([A-Za-z0-9_-]{8,64})\/?$/.exec(window.location.pathname);

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    {m ? <FichePublique jeton={m[1]} /> : <App />}
  </React.StrictMode>
);
