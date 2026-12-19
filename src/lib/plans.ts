// What each plan includes, shown on the pricing page and the Premium page.
export const FREE_FEATURES = [
  "Wedding website with six designs, your colors, fonts and photos",
  "Unlimited guests, households, plus-ones and children",
  "RSVP for every event, with meal choices and dietary needs",
  "Your own RSVP questions and a reply deadline",
  "Calendar and map links for your guests",
  "Save the dates, invitations and updates with personal RSVP links",
  "Reply tracking, a list of who to chase and spreadsheet export",
  "Guest password and hiding from search engines",
] as const;

export const PREMIUM_FEATURES = [
  { title: "Premium designs", body: "Emerald, Noir and Lavender, on top of the six free designs." },
  { title: "Your site, your names only", body: "The small \"Made with Nupitals\" line is removed from your guest site." },
  { title: "Seating chart", body: "Create tables, seat guests who are coming, fill tables automatically by household and export the plan." },
] as const;
