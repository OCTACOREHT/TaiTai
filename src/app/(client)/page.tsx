"use client";

import DishPhoto from "@/components/common/DishPhoto";
import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useCart } from "@/context/CartContext";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/lib/supabase-client";
import { MenuItem } from "@/types/restaurant";
import {
  ArrowRight,
  Star,
  Clock,
  Utensils,
  Heart,
  CalendarDays,
  Plus,
} from "lucide-react";
import { RestaurantStructuredData, BreadcrumbStructuredData } from "@/components/seo/StructuredData";

const categories = [
  { name: "Healthy", image: "/images/categories/healthy.png", tint: "from-[#eff9e6]" },
  { name: "Fast food", image: "/images/categories/fast-food.png", tint: "from-[#fff0db]" },
];

type ClientReview = {
  id: string;
  nom: string;
  note: number;
  commentaire: string;
  created_at: string;
};

const featuredDishes = [
  {
    name: "Poulet grille TaïTaï",
    category: "Griyay",
    price: 1450,
    image: "https://images.unsplash.com/photo-1598103442097-8b74394b95c7?w=600",
  },
  {
    name: "Bowl riz creole",
    category: "Espesyal",
    price: 1350,
    image: "https://images.unsplash.com/photo-1512058564366-18510be2db19?w=600",
  },
  {
    name: "Burger creole",
    category: "Begè",
    price: 1290,
    image: "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=600",
  },
];

featuredDishes.push(
  {
    name: "Pates fruits de mer",
    category: "Pat",
    price: 1890,
    image: "https://images.unsplash.com/photo-1563379926898-05f4575a45d8?w=600",
  },
  {
    name: "Jus passion maison",
    category: "Bwason",
    price: 550,
    image: "https://images.unsplash.com/photo-1621506289937-a8e4df240d0b?w=600",
  },
);

// Position des 3 cartes de plats dans l'éventail du hero (devant, gauche, droite)
const heroCardPos = [
  "left-1/2 top-[6%] z-30 -translate-x-1/2 -rotate-3",
  "left-[1%] top-[20%] z-10 -rotate-12 sm:left-[5%]",
  "right-[1%] top-[16%] z-20 rotate-[9deg] sm:right-[5%]",
];

const FR_DAYS = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];

export default function ClientHomePage() {
  const { addToCart } = useCart();
  const { user } = useAuth();
  const [homeDishes, setHomeDishes] = useState<MenuItem[]>([]);
  const [today, setToday] = useState("");

  // Jour actuel calculé côté navigateur (pour l'étiquette « Jodi a »)
  useEffect(() => {
    setToday(FR_DAYS[new Date().getDay()]);
  }, []);

  // Plats du hero : plat du jour d'abord, puis ceux qui ont une photo
  const heroDishes = [...homeDishes]
    .filter((d) => d.image_url)
    .sort((a, b) => Number(b.jour === today) - Number(a.jour === today))
    .slice(0, 3);

  // Structured data pour le SEO
  const restaurantSchema = {
    name: "TaïTaï Fast Food",
    description: "Le meilleur fast food créole de Port-au-Prince. Spécialités haïtiennes : poulet grillé, burgers créoles, pâtes, déjeuners.",
    image: "/images/og-image.jpg",
    servesCuisine: ["Créole", "Haïtienne", "Fast Food"],
    priceRange: "$$",
    address: {
      streetAddress: "Port-au-Prince",
      addressLocality: "Port-au-Prince",
      addressCountry: "HT",
    },
    telephone: "+509 1234-5678",
    openingHours: ["Mo-Su 11:00-23:00"],
  };

  const breadcrumbItems = [
    { name: "Accueil", item: "/" },
  ];
  const [reviews, setReviews] = useState<ClientReview[]>([]);
  const [reviewName, setReviewName] = useState("");
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewMessage, setReviewMessage] = useState("");
  const reviewsScrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = reviewsScrollRef.current;
    if (!el || reviews.length === 0) return;
    let pos = 0;
    let animId: number;
    const step = () => {
      pos += 0.5;
      const half = el.scrollWidth / 2;
      if (half > 0 && pos >= half) pos -= half;
      el.scrollLeft = pos;
      animId = requestAnimationFrame(step);
    };
    animId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(animId);
  }, [reviews]);

  useEffect(() => {
    async function fetchFeaturedDishes() {
      const { data, error } = await supabase
        .from("menu_items")
        .select("*")
        .eq("disponible", true)
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .limit(6);

      if (!error && data) {
        setHomeDishes(data as MenuItem[]);
      }
    }

    fetchFeaturedDishes();
  }, []);

  useEffect(() => {
    async function fetchReviews() {
      const { data, error } = await supabase
        .from("avis_clients")
        .select("id, nom, note, commentaire, created_at")
        .eq("active", true)
        .order("created_at", { ascending: false })
        .limit(6);

      if (!error && data) {
        setReviews(data as ClientReview[]);
      }
    }

    fetchReviews();
  }, []);

  useEffect(() => {
    if (user && !reviewName) {
      setReviewName(user.nom);
    }
  }, [user, reviewName]);

  const handleAddDish = (dish: MenuItem) => {
    addToCart(dish);
  };

  const handleSubmitReview = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setReviewMessage("");

    if (!user) {
      return;
    }

    const name = (user?.nom || reviewName).trim();
    const comment = reviewComment.trim();

    if (!name || !comment) {
      setReviewMessage("Tanpri mete non ou ak kòmantè a.");
      return;
    }

    setReviewSubmitting(true);
    const { data, error } = await supabase
      .from("avis_clients")
      .insert({
        client_user_id: user?.id ?? null,
        nom: name,
        note: reviewRating,
        commentaire: comment,
      })
      .select("id, nom, note, commentaire, created_at")
      .single();

    setReviewSubmitting(false);

    if (error || !data) {
      setReviewMessage("Nou pa ka voye avis la pou kounye a.");
      return;
    }

    setReviews((current) => [data as ClientReview, ...current].slice(0, 6));
    setReviewComment("");
    setReviewRating(5);
    setReviewMessage("Mèsi pou avis ou!");
  };

  return (
    <div className="space-y-24 pb-20">
      {/* Structured Data pour SEO */}
      <RestaurantStructuredData data={restaurantSchema} />
      <BreadcrumbStructuredData items={breadcrumbItems} />
      {/* Dégradé ouvert : orange chaud en haut, fondu dans le fond de la page en bas */}
      <section className="overflow-hidden rounded-t-[2rem] bg-gradient-to-b from-[#FFE3C2] via-[#FFF4E6] to-[#F9FAFB]">
        <div className="grid items-center gap-8 px-5 pt-8 sm:px-8 md:grid-cols-[1.05fr_1fr] md:gap-4 md:px-12 md:pt-12">
          {/* Texte */}
          <div className="space-y-6 md:pb-12">

            <h1 className="text-[2.4rem] font-black leading-[1.02] tracking-tight text-[#101828] sm:text-5xl lg:text-6xl">
              Bon manje lakay,
              <br />
              <span className="relative inline-block">
                rive cho
                <svg
                  aria-hidden
                  viewBox="0 0 200 12"
                  preserveAspectRatio="none"
                  className="absolute -bottom-1 left-0 h-3 w-full text-[#F4A640]"
                >
                  <path d="M2 8c40-6 80-7 196-3" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
                </svg>
              </span>{" "}
              devan <span className="whitespace-nowrap">pòt ou.</span>
            </h1>

            <p className="max-w-md text-base font-medium leading-relaxed text-[#475467] sm:text-lg">
              Dekouvri plat espesyal nou yo, prepare ak pasyon epi ak engredyan lakay. Nou pote bon gou rive jwenn ou rapid.
            </p>
          </div>

          {/* Plats en éventail */}
          <div className="relative h-[290px] sm:h-[360px] md:h-[400px]">
            <div aria-hidden className="absolute inset-x-[6%] bottom-0 top-[14%] rounded-t-[2.5rem] bg-gradient-to-b from-[#F4A640] via-[#F4A640]/70 to-[#F4A640]/0" />
            {heroDishes.length === 0
              ? [0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className={`absolute w-36 animate-pulse rounded-2xl bg-white/80 p-2 shadow-lg sm:w-48 ${heroCardPos[i]}`}
                  >
                    <div className="aspect-square rounded-xl bg-[#F3E2C7]" />
                    <div className="mt-2 h-4 w-3/4 rounded bg-[#F3E2C7]" />
                  </div>
                ))
              : heroDishes.map((dish, i) => (
                  <Link
                    key={dish.id}
                    href="/menu"
                    className={`absolute w-36 rounded-2xl bg-white p-2 shadow-[0_18px_40px_-12px_rgba(120,60,0,0.35)] transition duration-300 hover:z-40 hover:rotate-0 hover:scale-105 sm:w-48 ${heroCardPos[i]}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={dish.image_url || "/images/categories/fast-food.png"}
                      alt={dish.nom}
                      className="aspect-square w-full rounded-xl bg-[#FFF8EE] object-cover"
                      loading={i === 0 ? "eager" : "lazy"}
                    />
                    <div className="px-1 pb-1 pt-2">
                      {dish.jour === today && (
                        <span className="mb-1 inline-block rounded-md bg-[#101828] px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wide text-white">
                          Jodi a
                        </span>
                      )}
                      <p className="truncate text-sm font-bold text-[#101828]">{dish.nom}</p>
                      <p className="text-sm font-black text-[#C46A0E]">
                        {new Intl.NumberFormat("fr-FR").format(dish.prix)} HTG
                      </p>
                    </div>
                  </Link>
                ))}
          </div>
        </div>
      </section>

      <section className="space-y-12">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div className="space-y-3">
            <h2 className="text-3xl font-bold tracking-tight text-[#101828] sm:text-4xl">Espesyalite nou yo</h2>
            <p className="text-lg font-medium text-[#667085]">Goute pi bon manje lakay nou yo</p>
          </div>
          <Link href="/menu" className="group flex items-center gap-2 text-sm font-bold text-[#F4A640] transition hover:gap-3">
            Gade tout meni an
            <ArrowRight size={18} />
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-4 sm:gap-6 md:mx-0 md:grid-cols-2 md:justify-center">
          {categories.map((cat) => (
            <Link
              key={cat.name}
              href={`/menu?cat=${encodeURIComponent(cat.name)}`}
              className={`group flex min-w-0 flex-col items-center justify-between gap-2 rounded-3xl border border-gray-100 bg-gradient-to-b ${cat.tint} to-white p-3 text-center shadow-sm transition-shadow hover:shadow-md sm:p-5 md:flex-row-reverse md:bg-gradient-to-l md:px-6 md:text-left lg:px-8`}
            >
              <Image
                src={cat.image}
                alt=""
                width={160}
                height={160}
                sizes="(min-width: 1024px) 160px, (min-width: 640px) 128px, 112px"
                className="aspect-square w-28 max-w-full object-contain drop-shadow-md motion-safe:transition-transform motion-safe:group-hover:scale-105 sm:w-32 lg:w-40"
              />
              <span>
                <span className="block text-lg font-black text-[#101828] sm:text-xl lg:text-2xl">{cat.name}</span>
                <span className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[#586579] sm:text-sm">
                  Gade plat yo <ArrowRight size={14} aria-hidden />
                </span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section className="space-y-10">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div className="space-y-3">
            <h2 className="text-3xl font-bold tracking-tight text-[#101828] sm:text-4xl">Kèk plat popilè</h2>
            <p className="text-lg font-medium text-[#667085]">Chwazi youn nan plat kliyan yo renmen anpil.</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3">
          {(homeDishes.length > 0 ? homeDishes : []).map((dish) => {
            const outOfStock = (dish.stock_quantity ?? 0) <= 0;

            return (
              <div
                key={dish.id}
                className={`group flex min-w-0 flex-col overflow-hidden rounded-2xl sm:rounded-3xl border border-gray-100 bg-white transition-all duration-300 ${
                  outOfStock ? "opacity-60 grayscale" : "hover:border-transparent hover:shadow-xl"
                }`}
              >
                <DishPhoto
                  src={dish.image_url}
                  name={dish.nom}
                  category={dish.categorie}
                  price={dish.prix}
                  bestSeller={dish.best_seller}
                  outOfStock={outOfStock}
                />
                <div className="flex flex-1 flex-col space-y-2 px-2.5 pt-1 pb-3 sm:space-y-3 sm:px-4 sm:pb-4">
                  <div className="min-w-0 flex-1 space-y-2">
                    <h3 className="[overflow-wrap:anywhere] text-sm sm:text-lg font-bold leading-tight text-[#101828]">{dish.nom}</h3>
                    <p className="line-clamp-2 text-xs leading-relaxed font-medium text-[#667085]">{dish.description || ""}</p>
                  </div>
                  <div className="mt-auto flex items-center justify-between gap-1 pt-1">
                    <div className="flex min-w-0 flex-wrap items-center gap-1 text-[10px] sm:gap-2 sm:text-xs font-bold text-[#667085]">
                      <span className="inline-flex min-w-0 items-center gap-1 [overflow-wrap:anywhere] sm:gamax-sm:p-0 sm:p-1.5">
                        <div className="rounded-lg bg-gray-50 max-sm:p-0 sm:p-1.5 text-[#98A2B3]">
                          <Clock size={15} />
                        </div>
                        {dish.temps_prep} min
                      </span>
                      <span className="inline-flex min-w-0 items-center gap-1 [overflow-wrap:anywhere] sm:gamax-sm:p-0 sm:p-1.5">
                        <div className="rounded-lg bg-gray-50 max-sm:p-0 sm:p-1.5 text-[#F4A640]">
                          <CalendarDays size={15} />
                        </div>
                        {dish.jour || "Tout jou"}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleAddDish(dish)}
                      disabled={outOfStock}
                      title={outOfStock ? "Plat la pa disponib" : "Ajoute nan panye"}
                      className={`flex size-10 shrink-0 sm:size-12 items-center justify-center rounded-xl text-white shadow-lg transition-all duration-300 active:scale-90 ${
                        outOfStock
                          ? "cursor-not-allowed bg-gray-300 shadow-none"
                          : "bg-[#F4A640] shadow-[#F4A640]/20 hover:rotate-90 hover:bg-[#101828]"
                      }`}
                    >
                      <Plus size={24} strokeWidth={3} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex justify-center">
          <Link
            href="/menu"
            className="inline-flex items-center gap-3 rounded-2xl bg-[#101828] px-8 py-4 font-black text-white shadow-lg shadow-black/10 transition hover:bg-[#F4A640] active:scale-95"
          >
            Voir plus
            <ArrowRight size={18} strokeWidth={3} />
          </Link>
        </div>
      </section>

      <section className="space-y-8 overflow-hidden rounded-3xl border border-gray-100 bg-white p-6 shadow-sm lg:p-10">
        {/* En-tête centré */}
        <div className="space-y-3 text-center">
          <p className="text-sm font-black uppercase tracking-widest text-[#F4A640]">Avis kliyan</p>
          <h2 className="text-3xl font-black tracking-tight text-[#101828] sm:text-4xl">
            Koman sa te ye
          </h2>
          <p className="text-lg font-medium text-[#667085]">Kite yon komantè</p>
        </div>

        {/* Carousel auto-scroll */}
        {reviews.length > 0 ? (
          <div className="relative">
            {/* Flou gauche */}
            <div className="pointer-events-none absolute left-0 top-0 z-10 h-full w-28 bg-gradient-to-r from-white via-white/80 to-transparent" />
            {/* Flou droit */}
            <div className="pointer-events-none absolute right-0 top-0 z-10 h-full w-28 bg-gradient-to-l from-white via-white/80 to-transparent" />
            <div
              ref={reviewsScrollRef}
              className="flex gap-4 overflow-x-hidden py-2"
              style={{ scrollBehavior: "auto" }}
            >
              {[...reviews, ...reviews].map((review, idx) => (
                <article
                  key={`${review.id}-${idx}`}
                  className="min-w-[270px] max-w-[270px] shrink-0 rounded-2xl border border-gray-100 bg-[#F9FAFB] p-5 shadow-sm"
                >
                  <div className="mb-3 flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((v) => (
                      <Star
                        key={v}
                        className={`h-4 w-4 ${v <= review.note ? "fill-[#F4A640] text-[#F4A640]" : "text-gray-200"}`}
                      />
                    ))}
                  </div>
                  <p className="line-clamp-3 text-sm font-medium leading-relaxed text-[#475467]">
                    &ldquo;{review.commentaire}&rdquo;
                  </p>
                  <div className="mt-4 flex items-center gap-3 border-t border-gray-100 pt-4">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F4A640] text-xs font-black text-white">
                      {review.nom.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <p className="text-sm font-black text-[#101828]">{review.nom}</p>
                      <p className="text-xs font-medium text-[#98A2B3]">
                        {new Date(review.created_at).toLocaleDateString("fr-FR")}
                      </p>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex min-h-40 items-center justify-center rounded-2xl border border-dashed border-gray-200 bg-[#F9FAFB] text-center text-sm font-bold text-[#98A2B3]">
            Pa gen avis pou kounye a. Se pou ou premye moun ki bay nòt!
          </div>
        )}

        {/* Formulaire en bas */}
        {user ? (
          <form onSubmit={handleSubmitReview} className="space-y-4 rounded-2xl border border-gray-100 bg-[#F9FAFB] p-5 sm:p-6">
            <p className="text-sm font-black uppercase tracking-widest text-[#101828]">Lèsè yon avi</p>
            <input
              type="text"
              required
              value={reviewName}
              onChange={(event) => setReviewName(event.target.value)}
              disabled
              placeholder="Non ou"
              className="h-12 w-full rounded-xl border border-gray-200 bg-white px-4 text-sm font-bold text-[#101828] outline-none transition focus:border-[#F4A640] focus:ring-4 focus:ring-[#F4A640]/10 disabled:text-[#667085]"
            />
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setReviewRating(value)}
                  className="rounded-lg p-0.5 transition hover:scale-110"
                  aria-label={`${value} zetwal`}
                >
                  <Star
                    className={`h-7 w-7 ${value <= reviewRating ? "fill-[#F4A640] text-[#F4A640]" : "text-gray-300"}`}
                  />
                </button>
              ))}
              <span className="ml-2 text-sm font-black text-[#101828]">{reviewRating}/5</span>
            </div>
            <textarea
              required
              rows={3}
              value={reviewComment}
              onChange={(event) => setReviewComment(event.target.value)}
              placeholder="Ekri avis ou..."
              className="w-full resize-none rounded-xl border border-gray-200 bg-white p-4 text-sm font-semibold text-[#101828] outline-none transition focus:border-[#F4A640] focus:ring-4 focus:ring-[#F4A640]/10"
            />
            {reviewMessage ? (
              <p className="rounded-xl bg-white px-4 py-3 text-sm font-bold text-[#667085]">
                {reviewMessage}
              </p>
            ) : null}
            <button
              type="submit"
              disabled={reviewSubmitting}
              className="inline-flex items-center justify-center rounded-xl bg-[#101828] px-8 py-3.5 text-sm font-black text-white transition hover:bg-[#F4A640] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {reviewSubmitting ? "Ap voye..." : "Voye avis mwen"}
            </button>
          </form>
        ) : null}
      </section>

      <section className="grid gap-8 md:grid-cols-3">
        <div className="group space-y-6 rounded-3xl border border-gray-100 bg-white p-6 transition hover:shadow-xl sm:p-12">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-50 text-[#F4A640]">
            <Clock size={28} />
          </div>
          <h3 className="text-2xl font-bold text-[#101828]">Livrezon rapid</h3>
          <p className="leading-relaxed text-[#667085]">Ou pa bezwen tann lontan. Plat ou rive cho, nenpòt kote ou ye.</p>
        </div>
        <div className="group space-y-6 rounded-3xl border border-gray-100 bg-white p-6 transition hover:shadow-xl sm:p-12">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-green-50 text-green-600">
            <Utensils size={28} />
          </div>
          <h3 className="text-2xl font-bold text-[#101828]">Engredyan lokal</h3>
          <p className="leading-relaxed text-[#667085]">Nou chwazi bon pwodwi lokal pou bay manje fre ak bon kalite.</p>
        </div>
        <div className="group space-y-6 rounded-3xl border border-gray-100 bg-white p-6 transition hover:shadow-xl sm:p-12">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-500">
            <Heart size={28} />
          </div>
          <h3 className="text-2xl font-bold text-[#101828]">Kwit ak pasyon</h3>
          <p className="leading-relaxed text-[#667085]">Chak kòmann prepare ak swen pou respekte gou orijinal chak plat.</p>
        </div>
      </section>

      <section className="space-y-8 rounded-3xl bg-[#F4A640] p-6 text-center text-white shadow-xl shadow-[#F4A640]/30 sm:p-12">
        <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Ou pare po gou TaiTai la ?</h2>
        <p className="mx-auto max-w-xl text-lg font-medium opacity-90 sm:text-xl">
          Pase kòmann ou jodi a epi jwi yon eksperyans manje ou pap bliye.
        </p>
        <div className="flex justify-center">
          <Link
            href="/menu"
            className="rounded-2xl bg-white px-12 py-5 font-bold text-[#F4A640] shadow-lg transition hover:scale-105 active:scale-95"
          >
            Gade meni konplè a
          </Link>
        </div>
      </section>
    </div>
  );
}
