  
// ===== Tu tapes juste le nom, on s'occupe du chemin =====
// Ex : tu tapes "baleciage-img.jpeg" -> on transforme en "imgs/baleciage-img.jpeg" pour stocker
// Et pour afficher dans l'Admin, on transforme en "../imgs/baleciage-img.jpeg"
function corrigerPhoto(photo){
  if(!photo) return "";
  if(photo.startsWith("http")) return photo; // lien Storage, on ne touche pas
  if(photo.startsWith("data:")) return photo; // ancienne photo lourde, on ne touche pas
  if(photo.startsWith("../imgs/")) return photo; // déjà bon pour l'Admin

  // Tu as tapé juste le nom, sans imgs/ ?
  if(!photo.includes("/")){
    // On stocke toujours en "imgs/nom.jpg"
    // Pour AFFICHER dans l'Admin, on mettra "../" devant au moment de l'affichage
    return "imgs/" + photo;
  }

  // Tu as tapé "imgs/nom.jpg" et on est dans l'Admin ?
  if(window.location.pathname.includes("/admin/") && photo.startsWith("imgs/")){
    return "../" + photo;
  }
  return photo;
}
 
 
 
 
 
 
 // ===== ENVOYER UNE PHOTO DANS SUPABASE STORAGE =====
async function envoyerPhotoSurSupabase(fichier){
  if(!fichier) return null;
  // On donne un nom unique, pour ne pas écraser une autre photo
  const nomUnique = Date.now() + "_" + fichier.name;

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


 
 
 function brancherPhoto(num){
  const inputFile = document.getElementById(num === 1 ? 'photoInput' : 'photoInput' + num);
  const inputUrl = document.getElementById(num === 1 ? 'photoUrl' : 'photoUrl' + num);
  const preview = document.getElementById(num === 1 ? 'previewPhoto' : 'previewPhoto' + num);
  if(!inputFile) return;
  inputFile.addEventListener('change', e => {
  const file = e.target.files[0];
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
    const url = await envoyerPhotoSurSupabase(fichier);
    if(url) return url; // lien Storage, ex : https://...supabase.co/...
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
    // Tes photos : image = tes 4 photos ensemble
    // Si image est vide, on prend photo2, photo3, photo4 en secours
    images: (p.image && p.image.length ? p.image : [p.image?.[0], p.photo2, p.photo3, p.photo4].filter(Boolean)),
    photo: (p.image && p.image[0]) || "",
    tailles: p.tailles || [], // <-- AVEC un S, comme dans Supabase
    couleurs: p.couleurs || []
  };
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
    image: p.images, // tes 4 photos en un seul tableau
    tailles: p.tailles, // <-- AVEC un S
    couleurs: p.couleurs,
    // On remplit aussi photo2, photo3, photo4 pour que produit.html les voie
    photo2: p.images[1] || null,
    photo3: p.images[2] || null,
    photo4: p.images[3] || null
  };
}

// --- Charger les produits depuis Supabase ---
async function chargerProduits(){
  const { data, error } = await supabaseClient
    .from('produits')
    .select('*')
    .order('id', { ascending: false });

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
  return true; // <-- ça, c'est "ça a réussi"
}

// --- Supprimer dans Supabase ---
async function supprimerProduit(id){
  if(!confirm("Supprimer ce produit, Mr ?")) return;
  const { error } = await supabaseClient.from('produits').delete().eq('id', id);
  if(error) return alert(error.message);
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

const photo = await photoFinale(1, anciennesImages[0]);
const images = [
  await photoFinale(1, anciennesImages[0]),
  await photoFinale(2, anciennesImages[1]),
  await photoFinale(3, anciennesImages[2]),
  await photoFinale(4, anciennesImages[3]),
].filter(p => p !== '');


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

await sauvegarderProduit(nouveauProduit);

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







function modifierProduit(id){
  const p = getProduits().find(x=>x.id===id);
  if(!p) return;
  idEnCours = id;
  document.getElementById('nom').value = p.nom;
  document.getElementById('prix').value = p.prix;
  document.getElementById('stock').value = p.stock;
  document.getElementById('genre').value = p.genre;
  document.getElementById('description').value = p.description || "";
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








function supprimerProduit(id){
  if(!confirm("Supprimer ce produit ? Il disparaîtra aussi côté client.")) return;
  saveProduits(getProduits().filter(p=>p.id!==id));
  afficherProduits();
}
document.getElementById('btnAnnuler').addEventListener('click', ()=>{ idEnCours=null; form.reset(); preview.style.display='none'; document.getElementById('titreForm').textContent="+ Ajouter un produit"; document.getElementById('btnAnnuler').style.display='none'; });
document.getElementById('searchProduit').addEventListener('input', e=>{ recherche=e.target.value; afficherProduits(); });
document.querySelectorAll('.filter-btn').forEach(b=> b.addEventListener('click', ()=>{
  document.querySelectorAll('.filter-btn').forEach(x=>x.classList.remove('active')); b.classList.add('active');
  filtreActuel = b.dataset.filtre; afficherProduits();
}));

// Men let u mobile
const sidebar=document.getElementById('sidebar');
document.getElementById('btnMenu')?.addEventListener('click', ()=>{ sidebar.classList.add('open'); document.getElementById('overlay').classList.add('show'); });
function fermerMenu(){ sidebar.classList.remove('open'); document.getElementById('overlay').classList.remove('show'); }
document.getElementById('btnClose')?.addEventListener('click', fermerMenu);
document.getElementById('overlay')?.addEventListener('click', fermerMenu);
document.getElementById('btnLogout')?.addEventListener('click', ()=> window.location.href="../index.html");

document.getElementById('filtreSection').addEventListener('change', e=>{
  filtreActuel = "tous";
  const sectionChoisie = e.target.value;
  // On filtre directement ici
  const produits = getProduits();
  const liste = sectionChoisie === "tous" ? produits : produits.filter(p=>p.categorie === sectionChoisie);
  // On réutilise submit afficherProduits avec un petit hack : on stocke la section
  window.sectionFiltre = sectionChoisie;
  afficherProduits();
});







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

    // Si la grande section n'a pas de sous-section, on cache tout le menu
    // Ex : Nos polos, Nos tricots, Nos hauts... n'ont pas de sous-section
    if(catChoisie === "Nos chaussures" || catChoisie === "Accessoires"){
      selectSous.parentElement.style.display = "block";
      selectSous.style.display = "block";
    } else {
      selectSous.style.display = "none";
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