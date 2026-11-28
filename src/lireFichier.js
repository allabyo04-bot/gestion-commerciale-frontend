// Réduit les photos prises au téléphone (≈ 1600 px, JPEG) pour garder une base légère ; les PDF sont envoyés tels quels.
export function lireFichier(fichier) {
  return new Promise((resolve, reject) => {
    const lecteur = new FileReader();
    lecteur.onerror = () => reject(new Error("Lecture du fichier impossible."));
    lecteur.onload = () => {
      const url = String(lecteur.result);
      if (!fichier.type.startsWith("image/")) return resolve({ mime: fichier.type, donnees: url.split(",")[1] });
      const img = new Image();
      img.onerror = () => reject(new Error("Image illisible."));
      img.onload = () => {
        const echelle = Math.min(1, 1600 / Math.max(img.width, img.height));
        const c = document.createElement("canvas"); c.width = Math.round(img.width * echelle); c.height = Math.round(img.height * echelle);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        resolve({ mime: "image/jpeg", donnees: c.toDataURL("image/jpeg", 0.8).split(",")[1] });
      };
      img.src = url;
    };
    lecteur.readAsDataURL(fichier);
  });
}
