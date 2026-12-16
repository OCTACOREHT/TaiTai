/**
 * Fausses commandes pour prévisualiser la page Istorik en local.
 * Utilisées uniquement en développement avec l'URL /historique?demo=1
 */

export type MockOrderItem = {
  id: string;
  nom_plat: string;
  prix_unitaire: number;
  quantite: number;
  sous_total: number;
};

export type MockOrder = {
  id: string;
  numero_commande: string;
  canal: string;
  adresse_livraison: string | null;
  table_numero: string | null;
  statut: string;
  total: number;
  created_at: string;
  commande_items: MockOrderItem[];
};

const ago = (days: number, hour: number, minute = 0) => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
};

const item = (id: string, nom: string, prix: number, qte: number): MockOrderItem => ({
  id,
  nom_plat: nom,
  prix_unitaire: prix,
  quantite: qte,
  sous_total: prix * qte,
});

const order = (
  id: string,
  numero: string,
  canal: string,
  statut: string,
  created_at: string,
  items: MockOrderItem[],
  adresse: string | null = null,
): MockOrder => ({
  id,
  numero_commande: numero,
  canal,
  adresse_livraison: adresse,
  table_numero: null,
  statut,
  total: items.reduce((s, i) => s + i.sous_total, 0),
  created_at,
  commande_items: items,
});

export const MOCK_ORDERS: MockOrder[] = [
  order(
    "demo-1",
    "TT-2412-0187",
    "Livraison",
    "En route",
    ago(0, 12, 42),
    [
      item("d1a", "Griyo ak bannann peze", 850, 2),
      item("d1b", "Pikliz lakay", 150, 1),
      item("d1c", "Ji grenadya", 200, 2),
    ],
    "Rue Grégoire, Pétion-Ville",
  ),
  order(
    "demo-2",
    "TT-2412-0164",
    "A emporter",
    "En préparation",
    ago(0, 11, 15),
    [item("d2a", "Diri kole ak pwa, poul nan sòs", 750, 1), item("d2b", "Akra (6 moso)", 300, 1)],
  ),
  order(
    "demo-3",
    "TT-2412-0129",
    "Livraison",
    "Livré",
    ago(2, 19, 5),
    [
      item("d3a", "Tasso kabrit", 1100, 1),
      item("d3b", "Diri djondjon", 450, 1),
      item("d3c", "Bannann peze", 250, 1),
      item("d3d", "Kola Couronne", 125, 2),
    ],
    "Delmas 75, Port-au-Prince",
  ),
  order(
    "demo-4",
    "TT-2412-0098",
    "Salle",
    "Livré",
    ago(6, 13, 30),
    [item("d4a", "Soup joumou", 600, 2), item("d4b", "Pen ak manba", 150, 2)],
  ),
  order(
    "demo-5",
    "TT-2411-0911",
    "Livraison",
    "Annulee",
    ago(13, 20, 48),
    [item("d5a", "Lalo ak diri blan", 700, 1)],
    "Route de Frères, Pétion-Ville",
  ),
  order(
    "demo-6",
    "TT-2411-0874",
    "A emporter",
    "Livré",
    ago(21, 12, 10),
    [item("d6a", "Bègè TaïTaï", 650, 2), item("d6b", "Fri lakay", 200, 2), item("d6c", "Ji sitwon", 150, 2)],
  ),
];
