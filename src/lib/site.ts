import { asset } from "./storage";

export const site = {
  name: "DUNC",
  url: "https://drinkdunc.com",
  title: "DUNC — Sparkling Kombucha. Not another beverage.",
  description:
    "Small-batch sparkling kombucha brewed with real tea, botanicals and fruit. Three 250 ml cans: Mint Mojito, Passion Fruit and Spiced Jamun. Brewed in India.",
  whatsapp: "919901234981",
  instagram: "https://www.instagram.com/drinkdunc/",
  youtube: "https://www.youtube.com/@DrinkDunc",
  owner: "Magnapex Group LLP",
};

export const whatsappLink = (text: string) =>
  `https://wa.me/${site.whatsapp}?text=${encodeURIComponent(text)}`;

// The brewing steps. Their photos are in the site-assets storage bucket.
export const steps = [
  { title: "Tea", image: asset("steps/tea.webp"), alt: "Jamun and green leaves on a wet surface", body: "Organic green and black tea, brewed slow." },
  {
    title: "Brew", image: asset("steps/brew.webp"), alt: "Amber liquid splashing",
    body: "A kombucha culture turns sweetness into acidity over days.",
  },
  { title: "Time", image: asset("steps/time.webp"), alt: "Fine bubbles rising through green", body: "Days, not seconds. That is where the dry finish comes from." },
  { title: "Flavour", image: asset("steps/flavour.webp"), alt: "Cut lime, mint leaves and ice", body: "Botanicals, herbs and one hero flavour syrup." },
  { title: "Sparkle & seal", image: asset("steps/seal.webp"), alt: "Top of a sealed DUNC can", body: "Natural carbonation, chilled and sealed in the can." },
];

// The questions on the home page. Edit the copy here.
export const faqs = [
  {
    q: "What is DUNC?",
    a: "A modern, non-alcoholic sparkling kombucha. Real brewed tea, a live kombucha culture, botanicals and fruit, in a 250 ml can.",
  },
  { q: "How much sugar is in a can?", a: "Less than 4 g per 250 ml serve. Nothing artificial goes in." },
  {
    q: "Where do you deliver?",
    a: "We take orders in Bengaluru and Jalandhar right now. More cities follow when the online store opens.",
  },
  {
    q: "How do I order?",
    a: "Add cans to your cart, enter your delivery address at checkout and pay online by UPI, card or netbanking.",
  },
  { q: "How should I serve it?", a: "Cold. Chill the can to 4–6°C and drink it straight, or pour it over ice." },
  {
    q: "Is DUNC a health drink?",
    a: "No. DUNC makes no medical, therapeutic or curative claims. It is a drink we brew for flavour.",
  },
];
