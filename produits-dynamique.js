 const ANCIENNE_VISITE = Number(localStorage.getItem("dn_derniere_visite_produits") || 0);
 
 // DN-STORE - Produits dynamiques - Supabase + fallback localStorage
function getProduitsAdmin(){
  try{ return JSON.parse(localStorage.getItem('dn_produits') || '[]'); }
  catch(e){ return []; }
}

// Tu AJOUTES celle-ci en dessous, Store
async function chargerDepuisSupabase() {
  try {
    const { data, error } = await supabase.from('produits').select('*');
    if (error) throw error;

    // On remplit le tiroir avec les produits de Supabase
    localStorage.setItem('dn_produits', JSON.stringify(data));
    console.log('Photocopie faite, tiroir rempli');
    return data;

  } catch(e) {
    // Pas d'Internet, on lit la photocopie
    console.log('Pas d\'Internet, on utilise la photocopie');
    return getProduitsAdmin();
  }
}

const MAP_SECTION = {
  "Nos polos": "polos",
  "Nos tricots": "tricots",
  "Nos hauts": "hauts",
  "Nos bas": "bas",
  "Nos costumes": "costumes",
  "Nos chaussures": "chaussures",
  "Accessoires": "accessoires",
  "polos": "polos",
  "tricots": "tricots",
  "hauts": "hauts",
  "bas": "bas",
  "costumes": "costumes",
  "chaussures": "chaussures",
  "accessoires": "accessoires"
};

function prixEnFC(prixUSD){ return Math.round(prixUSD * 2300); }

// On enlève "Nos", "Les", etc., pour que "Nos chaussures" devienne "chaussures"
function normaliserSection(c){
  const s = String(c || "").toLowerCase();
  if(s.includes("chaussure")) return "chaussures";
  if(s.includes("accessoire")) return "accessoires";
  if(s.includes("haut")) return "hauts";
  if(s.includes("bas")) return "bas";
  if(s.includes("costume")) return "costumes";
  if(s.includes("polo")) return "polos";
  return s.replace("nos ", "").replace("les ", "").trim();
}

// Si c'est un lien Supabase, on le garde tel quel, sinon on met imgs/ devant
function corrigerPhotoListe(photo){
  if(!photo) return 'imgs/default.jpg';
  //Je ne prend que la première photo avant la virgule, c'est la principale
  let p = String(photo).split(',')[0].trim();
  if(p.startsWith('http') || p.startsWith('data:') || p.startsWith('blob:')) return p;
  return 'imgs/' + p.replace('imgs/', '').replace(/^\/+/, '');
}

function creerArticleAdmin(p){
  const id = "admin-" + p.id;
  const prixUSD = Number(p.prix);
  const prixFC = prixEnFC(prixUSD).toLocaleString();
  const dispo = p.stock === 0 ? '<span style="color:#e63944;font-weight:700">RUPTURE</span>' : p.stock <= 5 ? `<span style="color:#f59e0b;font-weight:700">Plus que ${p.stock} en stock</span>` : `<span style="color:#16a34a">En stock</span>`;
  const estNouveau = ANCIENNE_VISITE > 0 && p.created_at && new Date(p.created_at).getTime() > ANCIENNE_VISITE;
  const tagNouveau = estNouveau ? '<span class="tag-nouveau">NOUVEAU</span>' : '';
  return `
  <article class="product-cart ${ estNouveau ? 'est-nouveau' : ''}" id="${id}" data-categorie="${normaliserSection(p.categorie)}" data-section="${normaliserSection(p.categorie)}" data-sous="${String(p.sous_categorie || "").toLowerCase()}">
    ${tagNouveau}
  <a href="produit.html?id=${id}"><img src="${corrigerPhotoListe(p.image || p.photo)}" alt="${p.nom}" onerror="this.onerror=null;this.src='imgs/default.jpg'"></a>
    <div class="product-info">
      <h3>${p.nom}</h3>
      <p class="desc">${p.description || ''}</p>
      <p style="font-size:12px;">${dispo}</p>
    </div>
    <div class="product-price">
      <span class="nouveau-prix">${prixUSD} $ / ${prixFC} FC</span>
    </div>
    <a href="produit.html?id=${id}" class="btn-voir">Voir les detailles</a>
    <button type="button" class="btn-heart" data-wish-id="${id}" data-nom="${p.nom}" data-prix="${prixUSD}" data-img="${corrigerPhotoListe(p.image || p.photo)}">
      <svg class="heart-outline" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#333" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-6.5-4.35-9-8.5A5.5 5.5 0 0 1 12 7a5.5 5.5 0 0 1 9 5.5c-2.5 4.15-9 8.5-9 8.5z"/></svg>
      <svg class="heart-filled" viewBox="0 0 24 24" width="18" height="18" fill="#e63946" style="display:none"><path d="M12 21s-6.5-4.35-9-8.5A5.5 5.5 0 0 1 12 7a5.5 5.5 0 0 1 9 5.5c-2.5 4.15-9 8.5-9 8.5z"/></svg>
    </button>
  </article>`;
}

function injecterListe(produits){
  if(!produits || produits.length === 0) return;
  produits.forEach(p => {
    const idSection = MAP_SECTION[p.categorie];
    if(!idSection) return;
    const section = document.getElementById(idSection);
    if(!section) return;
    const grid = section.querySelector('.products-grid');
    if(!grid) return;
    if(document.getElementById("admin-" + p.id)) return;
    grid.insertAdjacentHTML('beforeend', creerArticleAdmin(p));
  });
  // CORRECTION ICI, Mr : c'est refreshUI() qui existe dans dn.js, pas initPanier()
  if(typeof refreshUI === 'function') refreshUI();
}

async function injecterProduitsAdmin(){
  try{
    if(typeof supabaseClient !== 'undefined'){
      const { data, error } = await supabaseClient.from('produits').select('*').order('id', {ascending: false});
      if(!error && data && data.length > 0){
        injecterListe(data);
        return;
      }
    }
  }catch(e){ console.log("Supabase, on passe en local:", e); }
  injecterListe(getProduitsAdmin());
}

document.addEventListener('DOMContentLoaded', injecterProduitsAdmin);