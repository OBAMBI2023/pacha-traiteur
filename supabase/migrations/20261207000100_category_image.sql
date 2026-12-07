-- Photo de categorie (tuiles de la vitrine). Colonne + exposition via get_public_menu.
alter table public.restaurant_categories add column if not exists image_path text;
-- get_public_menu: ajout de 'image_path', c.image_path dans l'objet categories (applique en base le 2026-12-07).
