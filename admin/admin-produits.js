  
// ===== Tu tapes juste le nom, on s'occupe du chemin =====
 function corrigerPhoto(photo){
  if(!photo) return "";
  if(photo.startsWith("http")) return photo; // lien Storage, on ne touche pas
  if(photo.startsWith("data:")) return photo; // ancienne photo lourde, on ne touche pas
  if(photo.startsWith("../imgs/")) return photo; // déjà bon pour l'Admin

  const estDansAdmin = window.location.pathname.includes("/admin/");
  const prefixe = estDansAdmin ? "../imgs/" : "imgs/";

  // Tu as tapé juste le nom, sans imgs/ : "rdc.jpg"
  if(!photo.includes("/")){
    // On stocke toujours en "imgs/nom.jpg", pour AFFICHER dans l'Admin, on mettra "../" devant
    return prefixe + photo;
  }

  // Tu as tapé "imgs/nom.jpg" et on est dans l'Admin ?
  if(estDansAdmin && photo.startsWith("imgs/")){
    return "../" + photo;
  }

  return photo;
}
 
 
 
 
 
 
 // ===== ENVOYER UNE PHOTO DANS SUPABASE STORAGE =====
async function envoyerPhotoSurSupabase(fichier){
  if(!fichier) return null;
  // On donne un nom unique, pour ne pas écraser une autre photo
  const nomPropre = fichier.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const nomUnique = Date.now() + "_" + nomPropre;

  // 1. On envoie le fichier dans le bucket "produits"
  const { error } = await supabaseClient.storage
    .from('produits')
    .upload(nomUnique, fichier);

  if(error){ alert("Erreur envoi photo : " + error.message); return null; }

  // 2. On récupère le lien public de la photo
  const { data } = supabaseClient.storage
    .from('produits')
    .getPublicUrl(nomUnique);

  return data.publicUrl; // Ex : https://...supabase.co/storage/v1/object/public/produits/123_baleciage...
}
 
 
 
 
 
 
 // Compresse une photo : max 800px, qualité 70% -> passe de 3Mo à ~80Ko
function compresserImage(file, callback){
  const reader = new FileReader();
  reader.onload = ev => {
    const img = new Image();
    img.onload = () => {
      const max = 800;
      let w = img.width, h = img.height;
      if(w > max || h > max){
        const ratio = Math.min(max / w, max / h);
        w = Math.round(w * ratio);
        h = Math.round(h * ratio);
      }
      const canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      canvas.getContext('2d').drawImage(img, 0, 0, w, h);
      // jpeg 0.7 = petite taille mais toujours belle pour DN-Store
      callback(canvas.toDataURL('image/jpeg', 0.7));
    };
    img.src = ev.target.result;
  };
  reader.readAsDataURL(file);
}





// On compresse pour ENVOYER, pas juste pour l'aperçu : 800px max, qualité 0.7
function compresserPourEnvoi(file){
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = ev => {
      const img = new Image();
      img.onload = () => {
        const max = 800;
        let w = img.width, h = img.height;
        if(w > max || h > max){
          const ratio = Math.min(max / w, max / h);
          w = Math.round(w * ratio); h = Math.round(h * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        canvas.toBlob((blob) => {
          // On garde le même nom, mais avec la petite taille
          resolve(new File([blob], file.name, { type: 'image/jpeg' }));
        }, 'image/jpeg', 0.7);
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });
}
  


 
 
 function brancherPhoto(num){
  const inputFile = document.getElementById(num === 1 ? 'photoInput' : 'photoInput' + num);
  const inputUrl = document.getElementById(num === 1 ? 'photoUrl' : 'photoUrl' + num);
  const preview = document.getElementById(num === 1 ? 'previewPhoto' : 'previewPhoto' + num);
  if(!inputFile) return;
  inputFile.addEventListener('change', e => {
  const file = e.target.files[0];
  const nomSpan = document.getElementById('nomFichier' + num);
  if(nomSpan) nomSpan.textContent = file.name; 
  if(!file) return;

  // On compresse la photo pour ne pas remplir le stockage
  compresserImage(file, (petiteImage) => {
    preview.src = petiteImage;
    preview.style.display = 'block';
  });
});
  if(inputUrl) inputUrl.addEventListener('input', () => { preview.src = corrigerPhoto(inputUrl.value); preview.style.display = inputUrl.value ? 'block' : 'none'; });
}
brancherPhoto(1); brancherPhoto(2); brancherPhoto(3); brancherPhoto(4);

function getPhoto(num){
  const inputUrl = document.getElementById(num === 1 ? 'photoUrl' : 'photoUrl' + num);
  return inputUrl ? inputUrl.value.trim() : '';
}





async function photoFinale(num, ancienne){
  const inputFile = document.getElementById(num === 1 ? 'photoInput' : 'photoInput' + num);
  const fichier = inputFile ? inputFile.files[0] : null;
  if(fichier){
    const petitFichier = await compresserPourEnvoi(fichier); // 3mo à 80ko
    const url = await envoyerPhotoSurSupabase(petitFichier);
    if(url) return url;
  }
  return getPhoto(num) || ancienne || ""; // sinon, juste le nom que tu as tapé
}






// DN-STORE - ADMIN PRODUITS - communique avec admin.html taille via dn_produits $
// ===== ADMIN-PRODUITS branché Supabase - On garde ton système =====
// supabaseClient vient de ../supabase-config.js

let produits = [];
let idEnCours = null;
function getProduits(){ return produits; }
function saveProduits(){/* On ne sauvegarde plus dans le tiroir, c'est supabase qui le fait */ }

// --- On traduit Supabase -> Ton Admin ---
// Supabase : taille (sans s), image (tableau)
// Admin : tailles (avec s), images
// ===== TRADUCTION CORRIGÉE - Avec les vrais noms Supabase =====
function fromDB(p){
  return {
    id: p.id,
    nom: p.nom,
    prix: p.prix,
    stock: p.stock,
    categorie: p.categorie,
    sous_categorie: p.sous_categorie || "",
    genre: p.genre,
    description: p.description || "",
    // Si image est un texte "rdc.jpg", on le met en tableau, si c'est déjà un tableau, on le garde
    images: (Array.isArray(p.image) ? p.image : (p.image ? String(p.image).split(',') : [])).map(nom => String(nom).trim()).filter(Boolean),
    photo: (Array.isArray(p.image) ? p.image[0] : p.image) || "",
    tailles: p.tailles || [],
    couleurs: p.couleurs || []
  };
}

// ===== ADMIN : Pour afficher l'aperçu même si tu tapes juste le nom, sans imgs/ =====
function pourAfficher(nom){
  if(!nom) return "";
  nom = String(nom).trim();
  if(nom.startsWith("http") || nom.startsWith("data:") || nom.startsWith("imgs/")) return nom;
  // Sinon, c'est juste le nom comme "rdc.jpg", on remet imgs/ devant pour l'affichage
  return "imgs/" + nom.replace(/^\/+/, "");
}
  

function toDB(p){
  return {
    nom: p.nom,
    prix: p.prix,
    stock: p.stock,
    categorie: p.categorie,
    sous_categorie: p.sous_categorie || null,
    genre: p.genre,
    description: p.description,
    image: (p.images || []).map(nom => String(nom).trim()).filter(Boolean), // tes 4 photos en un seul tableau
    tailles: p.tailles, // <-- AVEC un S
    couleurs: p.couleurs,
  };
}

// --- Charger les produits depuis Supabase ---
async function chargerProduits(){
  const { data, error } = await supabaseClient
    .from('produits')
    .select('*')
    .order('id', { ascending: false });
  localStorage.setItem('dn_produits', JSON.stringify(data));

  if(error){ console.log(error); alert("Erreur Supabase : " + error.message); return; }
  produits = data.map(fromDB);
  afficherProduits();
}

// --- Sauvegarder : Ajouter ou Modifier dans Supabase ---
async function sauvegarderProduit(produit){
  let result;
  if(idEnCours){
    result = await supabaseClient.from('produits').update(toDB(produit)).eq('id', idEnCours);
  } else {
    result = await supabaseClient.from('produits').insert([toDB(produit)]);
  }
  if(result.error){
    alert("Erreur Supabase : " + result.error.message);
    return false; // <-- ça, c'est important, on dit "ça a échoué"
  }
  await chargerProduits();
  //==== BADGE vert : Nouveau produit ====
  // On le met seulement quand c'est un ajout, pas quand c'est une modification
  if(!idEnCours){
    localStorage.setItem("dn_dernier_produit_id", produit.id ? produit.id.toString() : Date.now().toString());
  }
  return true; // <-- ça, c'est "ça a réussi"
}

// --- Supprimer dans Supabase ---
async function supprimerProduit(id){
  if(!confirm("Supprimer ce produit, Mr ?")) return;
  // 1. On enlève "admin-" devant, et on remet en nombre, parce que Supabase veut "43", pas "admin-43"
  const vraiId = String(id).replace("admin-", "");
  const idPourSupabase = isNaN(Number(vraiId)) ? vraiId : Number(vraiId);
  // 2. On supprime dans Supabase avec le vrai id
  const { error } = await supabaseClient.from('produits').delete().eq('id', idPourSupabase);
  if(error) return alert(error.message);
  // 3. On recharge depuis Supabase, pour voir que c'est bien parti
  await chargerProduits();
}

// Au lancement, on charge depuis Supabase, pas depuis le tiroir
chargerProduits();

let filtreActuel = "tous";
let recherche = "";
let photoBase64 = "";

const form = document.getElementById('formProduit');
const photoInput = document.getElementById('photoInput');
const preview = document.getElementById('previewPhoto');

photoInput.addEventListener('change', (e)=>{
  const file = e.target.files[0];
  if(!file) return;
  const reader = new FileReader();
  reader.onload = ()=>{ photoBase64 = reader.result; preview.src = photoBase64; preview.style.display='block'; };
  reader.readAsDataURL(file);
});






function getCouleursCochees(){
  return [...document.querySelectorAll('input[name="couleur"]:checked')].map(i=>i.value);
}

form.addEventListener('submit', async (e)=>{
  e.preventDefault();
  const nom = document.getElementById('nom').value.trim();
  const categorie = document.getElementById('categorie').value;
  const sous_categorie = document.getElementById('sousCategorie')?.value || "";
  const genre = document.getElementById('genre').value;
  if(!categorie){alert("Choisis d'abord la section"); return;}
  const prix = Number(document.getElementById('prix').value);
  const stock = Number(document.getElementById('stock').value);
  const description = document.getElementById('description').value.trim();
  const photoUrl = document.getElementById('photoUrl').value.trim();
  const ancienProduit = idEnCours ? getProduits().find(x => x.id === idEnCours) : null;
  const anciennesImages = ancienProduit ? (ancienProduit.images || [ancienProduit.photo, ancienProduit.photo2, ancienProduit.photo3, ancienProduit.photo4]) : [];
  //Si pas de nouvelles photos, on garde l'ancienne
  // // ===== Si tu as choisi un FICHIER, on l'envoie dans Storage, sinon on garde le nom tapé =====

// On prend le bouton du formulaire, peu importe son type ou son id
const btn = form.querySelector('button');
const texteOriginal = btn ? btn.textContent : "";
if(btn){ btn.disabled = true; btn.textContent = "Envoi en cours..."; }
  
const images = (await Promise.all([
  await photoFinale(1, anciennesImages[0]),
  await photoFinale(2, anciennesImages[1]),
  await photoFinale(3, anciennesImages[2]),
  await photoFinale(4, anciennesImages[3]),
])).filter(p => p !== '').map(nom => String(nom).trim()); //On ne coupe plus imgs/ on garde le lien tel quel const ok

const photo = images[0] || ""; // La principale c'est la première

  if(!nom || !prix || stock < 0){ alert("Remplis nom, prix et stock"); return; }

  let produits = getProduits();

 // === VALIDATION - on lit directement ce qui est coché à l'écran ===
const nbTaillesCochees = document.querySelectorAll('#tailles input:checked').length;
const nbCouleursCochees = document.querySelectorAll('input[name="couleur"]:checked').length;

if(categorie !== "Accessoires" && nbTaillesCochees === 0){
  alert("Mr, choisis au moins une taille avant d'enregistrer !");
  return;
}
if(categorie !== "Accessoires" && nbCouleursCochees === 0){
  alert("Mr, choisis au moins une couleur avant d'enregistrer !");
  return;
}
// === FIN VALIDATION ===


  // ===== NOUVEAU : On envoie dans Supabase, on garde ton système =====
const nouveauProduit = {
 sous_categorie, categorie, genre, nom, prix, stock, description,
  photo, images,
  tailles: getTaillesCochees(),
  couleurs: getCouleursCochees()
};

// On remet le titre normal
document.getElementById('titreForm').textContent = "+ Ajouter un produit";
document.getElementById('btnAnnuler').style.display = 'none';

form.reset();

afficherTaillesPourSection(""); //on vide les tailles
// On cache les 4 aperçus, pas seulement la Photo 1
['previewPhoto','previewPhoto2','previewPhoto3','previewPhoto4'].forEach(id => {
  const img = document.getElementById(id);
  if(img){ img.src = ""; img.style.display = 'none'; }
});
photoBase64 = "";

// On vide aussi les 4 boutons "Choisir un fichier"
['photoInput','photoInput2','photoInput3','photoInput4'].forEach(id => {
  const f = document.getElementById(id);
  if(f) f.value = "";
});

const ok = await sauvegarderProduit(nouveauProduit);
if(btn){ btn.disabled = false; btn.textContent = texteOriginal; }
if(!ok) return; // Si ça a échoué, on s'arrête, on n'affiche pas "Succès"

idEnCours = null;
alert("Produit enregistré dans Supabase ! Va voir produits.html, il est là.");

});






function afficherProduits(){
  const produits = getProduits();
  const rupture = produits.filter(p=>p.stock===0).length;
  const critique = produits.filter(p=>p.stock>0 && p.stock<=5).length;
  document.getElementById('resumeProduits').textContent = `${produits.length} produit(s) - ${rupture} en rupture - ${critique} en critique`;

  let liste = produits.filter(p => p.nom.toLowerCase().includes(recherche.toLowerCase()));
  if(window.sectionFiltre && window.sectionFiltre !== "tous"){
    liste = liste.filter(p => p.categorie === window.sectionFiltre);
  }
  if(filtreActuel==="rupture") liste = liste.filter(p=>p.stock===0);
  if(filtreActuel==="critique") liste = liste.filter(p=>p.stock>0 && p.stock<=5);

  const zone = document.getElementById('listeProduitsPage');
  if(liste.length===0){ zone.innerHTML = `<div class="empty">Aucun produit. Ajoute ton premier produit à gauche.</div>`; return; }

  zone.innerHTML = liste.map(p=>{
    let badge = p.stock===0 ? `<span class="badge badge-rupture">Rupture</span>` : p.stock<=5 ? `<span class="badge badge-critique">Critique : ${p.stock}</span>` : `<span class="badge badge-ok">En stock : ${p.stock}</span>`;
    return `<div class="ligne" style="gap:10px">
      <img src="${corrigerPhoto(p.photo)}" style="width:52px;height:52px;object-fit:cover;border-radius:10px" onerror="this.src='https://via.placeholder.com/52'">
      <div style="flex:1"><span style="font-size:11px;background:#f1f3f6;padding:3px 8px;border-radius:20px>${p.categorie || 'Sans section'}</span><br><b>${p.nom}</b><small>${Number(p.prix)} $ / ${(Number(p.prix) * 2300).toLocaleString()} $ - Tailles: ${(p.tailles||[]).join(', ') || ' - '} - Couleurs: ${(p.couleurs||[]).join(', ') || ' - '}</small><br><small>${p.description||''}</small></div>
      <div style="display:flex;flex-direction:column;gap:6px;align-items:flex-end">${badge}
        <div><button onclick="modifierProduit(${p.id})" style="padding:6px 10px;border-radius:8px;border:1px solid #ddd;cursor:pointer">Modifier</button>
        <button onclick="supprimerProduit(${p.id})" style="padding:6px 10px;border-radius:8px;border:none;background:#fee2e2;color:#991b1b;cursor:pointer">Supprimer</button></div>
      </div>
    </div>`;
  }).join('');
}







//Si la case existe on met. si elle n'existe pas on continue
function mettre(id, valeur){
  const el = document.getElementById(id);
  if(el) el.value = valeur || "";
}

function modifierProduit(id){
  const p = getProduits().find(x=>x.id===id);
  if(!p) return;
  idEnCours = id;
  mettre('nom', p.nom);
  mettre('categorie', p.categorie);
  mettre('sousCategorie', p.sous_categorie);
  mettre('genre', p.genre);
  mettre('prix', p.prix);
  mettre('ancienPrix', p.ancien);
  mettre('description', p.description);
  mettre('stock', p.stock);
  // On récupère les 4 photos, soit dans photo/photo2..., soit dans images[]
const ph1 = p.photo || (p.images && p.images[0]) || "";
const ph2 = p.photo2 || (p.images && p.images[1]) || "";
const ph3 = p.photo3 || (p.images && p.images[2]) || "";
const ph4 = p.photo4 || (p.images && p.images[3]) || "";

// Si c'est un data: trop long, on ne le met pas dans le champ texte, juste en aperçu
document.getElementById('photoUrl').value  = ph1.startsWith('data:') ? "" : ph1;
document.getElementById('photoUrl2').value = ph2.startsWith('data:') ? "" : ph2;
document.getElementById('photoUrl3').value = ph3.startsWith('data:') ? "" : ph3;
document.getElementById('photoUrl4').value = ph4.startsWith('data:') ? "" : ph4;

// On affiche les 4 aperçus
const previews = [
  ['previewPhoto', ph1],
  ['previewPhoto2', ph2],
  ['previewPhoto3', ph3],
  ['previewPhoto4', ph4],
];
previews.forEach(([id, src]) => {
  const img = document.getElementById(id);
  if(img){
    if(src){ img.src = corrigerPhoto(src); img.style.display = 'block'; }
    else { img.style.display = 'none'; }
  }
});

  // On affiche d'abord les bonnes tailles pour sa section, puis on coche
  afficherTaillesPourSection(p.categorie, p.tailles || []);
  document.getElementById('categorie').value = p.categorie;
  document.querySelectorAll('input[name="couleur"]').forEach(i=> i.checked = (p.couleurs||[]).includes(i.value));
  document.getElementById('titreForm').textContent = "Modifier : " + p.nom;
  document.getElementById('btnAnnuler').style.display = 'block';
  window.scrollTo({top:0, behavior:'smooth'});
}








 


// TAILLES PAR SECTION - DN-STORE btnAnnuler
const TAILLES_PAR_SECTION = {
  "Nos polos": ["XS","S","M","L","XL","XXL","XXXL"],
  "Nos tricots": ["S","M","L","XL","XXL"],
  "Nos hauts": ["S","M","L","XL","XXL"],
  "Nos bas": ["28","30","32","34","36","38","40","42"],
  "Nos costumes": ["S","M","L","XL","XXL","38","40","42","44","46","48"],
  "Nos chaussures": ["38","39","40","41","42","43","44","45"],
  "Accessoires": ["Taille unique"]
};

function afficherTaillesPourSection(section, taillesDejaCochees = []){
  const zone = document.getElementById('tailles');
  if(!section || !TAILLES_PAR_SECTION[section]){
    zone.innerHTML = `<small style="color:#888">Choisis d'abord la section en haut, les tailles vont apparaître ici.</small>`;
    return;
  }
  zone.innerHTML = TAILLES_PAR_SECTION[section].map(t => 
    `<label><input type="checkbox" value="${t}" ${taillesDejaCochees.includes(t) ? 'checked' : ''}> ${t}</label>`
  ).join('');
}

function getTaillesCochees(){
  return [...document.querySelectorAll('#tailles input:checked')].map(i=>i.value);
}

// Quand tu changes de section, les tailles changent toutes seules
document.getElementById('categorie').addEventListener('change', (e)=>{
  afficherTaillesPourSection(e.target.value);
});
// BOUTON ANNULER - quand on annule une modification, on nettoie TOUT
document.getElementById('btnAnnuler').addEventListener('click', () => {
  form.reset();
  idEnCours = null;

  // 1. On cache les 4 aperçus
  ['previewPhoto','previewPhoto2','previewPhoto3','previewPhoto4'].forEach(id => {
    const img = document.getElementById(id);
    if(img){ img.src = ""; img.style.display = 'none'; }
  });
  photoBase64 = "";

  // 2. On vide les 4 "Choisir un fichier"
  ['photoInput','photoInput2','photoInput3','photoInput4'].forEach(id => {
    const f = document.getElementById(id);
    if(f) f.value = "";
  });

  // 3. On vide les tailles et les couleurs
  afficherTaillesPourSection("");
  document.querySelectorAll('input[name="couleur"]').forEach(i => i.checked = false);
  document.querySelectorAll('input[name="taille"]').forEach(i => i.checked = false);

  // 4. On remet le titre normal et on cache le bouton Annuler
  document.getElementById('titreForm').textContent = "Ajouter un produit";
  document.getElementById('btnAnnuler').style.display = 'none';

  window.scrollTo({top:0, behavior:'smooth'});
});
  





// ===== SOUS-SECTION : On ne montre que celles de la grande section choisie =====
const selectCat = document.getElementById("categorie");
const selectSous = document.getElementById("sousCategorie");

if(selectCat && selectSous){
  selectCat.addEventListener("change", () => {
    const catChoisie = selectCat.value;

    // On cache toutes les sous-sections d'abord
    selectSous.querySelectorAll("option").forEach(opt => {
      if(!opt.value) return; // on garde "-- Choisir --"
      // Si la sous-section appartient à la grande section choisie, on la montre, sinon on la cache
      opt.style.display = (opt.dataset.parent === catChoisie) ? "block" : "none";
    });

    // On remet à zéro
    selectSous.value = "";

    // Maintenant TOUTES les sections ont des sous-sections, on montre toujours le petit champ
const champSous = document.getElementById("champSousCategorie");
if(champSous) champSous.style.display = "block";
selectSous.style.display = "block";

// Sécurité : si vraiment une section n'a pas encore de sous-section, on cache JUSTE le petit champ, pas tout le formulaire
let nbVisibles = 0;
selectSous.querySelectorAll("option").forEach(opt => {
  if(opt.value !== "" && opt.style.display !== "none") nbVisibles++;
});
if(nbVisibles === 0 && champSous){
  champSous.style.display = "none";
}
  });
}





// Sur mobile < 900px : quand on tape dans la recherche, on cache le formulaire
const champRecherche = document.getElementById('searchProduit');
const boxForm = document.getElementById('boxForm');

if (champRecherche && boxForm) {
  champRecherche.addEventListener('input', () => {
    const enTrainDeChercher = champRecherche.value.trim() !== '';
    const surMobile = window.innerWidth < 900;

    if (enTrainDeChercher && surMobile) {
      boxForm.classList.add('cache-pour-recherche');
    } else {
      boxForm.classList.remove('cache-pour-recherche');
    }
  });

  window.addEventListener('resize', () => {
    if (window.innerWidth >= 900) {
      boxForm.classList.remove('cache-pour-recherche');
    }
  });
}

afficherProduits();

// --- BRANCHEMENT DES FILTRES, Store : Rupture / Critique / Section ---
// 1. Les boutons Rupture / Critique
document.querySelectorAll('.filter-btn[data-filtre]').forEach(btn => {
  btn.addEventListener('click', () => {
    const choix = btn.dataset.filtre; // "rupture" ou "critique" ou "tous"

    // Si on reclique sur le même, on enlève le filtre
    filtreActuel = (filtreActuel === choix) ? "tous" : choix;

    // On met le bouton actif en couleur, pour voir lequel est choisi
    document.querySelectorAll('.filter-btn[data-filtre]').forEach(b => b.classList.remove('actif'));
    if(filtreActuel !== "tous") btn.classList.add('actif');

    afficherProduits();
  });
});

// 2. Le select des sections
document.getElementById('filtreSection')?.addEventListener('change', (e) => {
  window.sectionFiltre = e.target.value; // "tous" ou "Nos chaussures", etc.
  afficherProduits();
});

// 3. La recherche, si tu as un champ recherche
document.getElementById('searchProduit')?.addEventListener('input', (e) => {
  recherche = e.target.value;
  afficherProduits();
});

// MENU MOBILE - HAMBURGER
const sidebar = document.getElementById('sidebar');
const btnMenu = document.getElementById('btnMenu');
const btnClose = document.getElementById('btnClose');
const overlay = document.getElementById('overlay');

btnMenu?.addEventListener('click', () => {
  sidebar.classList.add('open');
  overlay.classList.add('show');
});
function fermerMenu(){
  sidebar.classList.remove('open');
  overlay.classList.remove('show');
}
btnClose?.addEventListener('click', fermerMenu);
overlay?.addEventListener('click', fermerMenu);

// Quand on clique sur un lien du menu sur mobile, on ferme le menu
document.querySelectorAll('.sidebar nav a').forEach(lien => {
  lien.addEventListener('click', fermerMenu);
});