/* ---------------------------------------------------------------------------
   ShopCredit development seed
   Phase 2: users, shops, memberships, platform settings, demo customer.
   Phase 3: customers. Phase 4: credit applications.
   Phase 5: credit accounts, repayment schedules, repayments + allocations.
   Phase 6: receipts + repayment notifications.
   Idempotent: safe to run repeatedly (upserts by fixed id/ref).
   Run: npm run db:seed
   --------------------------------------------------------------------------- */
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/lib/password";

const prisma = new PrismaClient();

const DAY = 86_400_000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY);

const DEMO_PASSWORD = "shopcredit"; // development-only demo password

type ShopSeed = {
  id: string;
  name: string;
  category: string;
  ownerId: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  rating: number;
  reviews: number;
  joinedDaysAgo: number;
  status: "ACTIVE" | "PENDING" | "SUSPENDED";
  description: string;
  rate: number;
  maxLimit: number;
  minTerm: number;
  maxTerm: number;
};

const shops: ShopSeed[] = [
  { id: "sh_1", name: "Mwangaza General Store", category: "Groceries & household", ownerId: "u_shop1", phone: "+255 762 011 000", email: "hello@mwangaza.co.tz", address: "14 Uhuru Road", city: "Ilala, Dar es Salaam", rating: 4.8, reviews: 214, joinedDaysAgo: 420, status: "ACTIVE", description: "A trusted neighbourhood store serving families across Riverside for twelve years. Household essentials, school supplies and everyday credit.", rate: 12, maxLimit: 5000, minTerm: 1, maxTerm: 6 },
  { id: "sh_2", name: "Green Basket Grocers", category: "Fresh produce", ownerId: "u_shop2", phone: "+255 758 012 224", email: "team@greenbasket.co.tz", address: "8 Nyerere Road", city: "Arusha Urban, Arusha", rating: 4.7, reviews: 168, joinedDaysAgo: 350, status: "ACTIVE", description: "Fresh produce and pantry staples sourced from local farms, with flexible credit for regular households.", rate: 10, maxLimit: 3000, minTerm: 1, maxTerm: 4 },
  { id: "sh_3", name: "Nia Beauty Supply", category: "Beauty & personal care", ownerId: "u_shop3", phone: "+255 754 013 331", email: "nia@niabeauty.co.tz", address: "22 Samora Avenue", city: "Ilala, Dar es Salaam", rating: 4.9, reviews: 96, joinedDaysAgo: 280, status: "ACTIVE", description: "Salon-grade beauty products, equipment and refills for professionals and everyday customers.", rate: 14, maxLimit: 4000, minTerm: 1, maxTerm: 6 },
  { id: "sh_4", name: "Riverside Hardware", category: "Hardware & building", ownerId: "u_shop4", phone: "+255 765 014 448", email: "desk@riversidehardware.co.tz", address: "3 Ali Hassan Mwinyi Road", city: "Arusha Urban, Arusha", rating: 4.6, reviews: 143, joinedDaysAgo: 300, status: "ACTIVE", description: "Building materials, tools and contractor supplies with credit terms sized for small projects.", rate: 11, maxLimit: 6000, minTerm: 1, maxTerm: 6 },
  { id: "sh_5", name: "Bloom & Co. Boutique", category: "Fashion & apparel", ownerId: "u_shop5", phone: "+255 768 015 555", email: "hello@bloomco.co.tz", address: "51 Msimbazi Street", city: "Ilala, Dar es Salaam", rating: 4.8, reviews: 187, joinedDaysAgo: 240, status: "ACTIVE", description: "Contemporary womenswear and tailoring, with layaway-style credit for seasonal collections.", rate: 13, maxLimit: 3500, minTerm: 1, maxTerm: 4 },
  { id: "sh_6", name: "Savanna Electronics", category: "Electronics & appliances", ownerId: "u_shop6", phone: "+255 762 016 662", email: "sales@savannaelectronics.co.tz", address: "9 Bibi Titi Mohamed Street", city: "Arusha Urban, Arusha", rating: 4.5, reviews: 132, joinedDaysAgo: 210, status: "ACTIVE", description: "Phones, computing and home appliances with transparent installment plans and warranty support.", rate: 15, maxLimit: 8000, minTerm: 2, maxTerm: 8 },
  { id: "sh_7", name: "The Daily Grind Cafe", category: "Food & beverage", ownerId: "u_shop7", phone: "+255 785 017 779", email: "counter@dailygrind.co.tz", address: "17 Mirambo Street", city: "Ilala, Dar es Salaam", rating: 4.7, reviews: 76, joinedDaysAgo: 190, status: "ACTIVE", description: "Coffee, bakery and small kitchen equipment for homes and home-based caterers.", rate: 12, maxLimit: 2500, minTerm: 1, maxTerm: 3 },
  { id: "sh_8", name: "Kito Books & Stationery", category: "Books & stationery", ownerId: "u_shop8", phone: "+255 715 018 886", email: "shop@kitobooks.co.tz", address: "6 Kenyatta Road", city: "Arusha Urban, Arusha", rating: 4.8, reviews: 88, joinedDaysAgo: 170, status: "ACTIVE", description: "School and office supplies, textbooks and reading sets with term-aligned credit.", rate: 9, maxLimit: 2000, minTerm: 1, maxTerm: 4 },
  { id: "sh_9", name: "Urban Threads", category: "Fashion & apparel", ownerId: "u_shop9", phone: "+255 784 019 993", email: "hi@urbanthreads.co.tz", address: "30 Kivukoni Road", city: "Tanga City, Tanga", rating: 4.4, reviews: 54, joinedDaysAgo: 120, status: "SUSPENDED", description: "Streetwear and sneakers. Temporarily paused while ownership verification is completed.", rate: 14, maxLimit: 3000, minTerm: 1, maxTerm: 4 },
  { id: "sh_10", name: "Mama Asha Kitchen Supplies", category: "Kitchen & home", ownerId: "u_shop10", phone: "+255 754 010 117", email: "orders@mamaasha.co.tz", address: "12 Nyerere Road", city: "Arusha Urban, Arusha", rating: 4.6, reviews: 67, joinedDaysAgo: 90, status: "ACTIVE", description: "Cookware, utensils and catering equipment for growing food businesses and family kitchens.", rate: 11, maxLimit: 4000, minTerm: 1, maxTerm: 6 }
];

const owners = [
  { id: "u_shop1", name: "Amina Yusuf", email: "owner@shopcredit.co.tz", phone: "+255 758 021 000", joinedDaysAgo: 395 },
  { id: "u_shop2", name: "Grace Bello", email: "grace.bello@shopcredit.co.tz", phone: "+255 762 022 224", joinedDaysAgo: 385 },
  { id: "u_shop3", name: "Linda Adeyemi", email: "linda.adeyemi@shopcredit.co.tz", phone: "+255 785 023 331", joinedDaysAgo: 360 },
  { id: "u_shop4", name: "Robert Mwangi", email: "robert.mwangi@shopcredit.co.tz", phone: "+255 715 024 448", joinedDaysAgo: 340 },
  { id: "u_shop5", name: "Sofia Njoroge", email: "sofia.njoroge@shopcredit.co.tz", phone: "+255 784 025 555", joinedDaysAgo: 390 },
  { id: "u_shop6", name: "Ahmed Khan", email: "ahmed.khan@shopcredit.co.tz", phone: "+255 758 026 662", joinedDaysAgo: 375 },
  { id: "u_shop7", name: "Clara Mensah", email: "clara.mensah@shopcredit.co.tz", phone: "+255 754 027 779", joinedDaysAgo: 325 },
  { id: "u_shop8", name: "Paul Otieno", email: "paul.otieno@shopcredit.co.tz", phone: "+255 765 028 886", joinedDaysAgo: 365 },
  { id: "u_shop9", name: "Nadia Bello", email: "nadia.bello@shopcredit.co.tz", phone: "+255 768 029 993", joinedDaysAgo: 250 },
  { id: "u_shop10", name: "Asha Mohamed", email: "asha.mohamed@shopcredit.co.tz", phone: "+255 785 020 117", joinedDaysAgo: 380 }
];

const attendants = [
  { id: "u_att1", name: "Grace Njeri", email: "attendant@shopcredit.co.tz", phone: "+255 784 031 117", shopId: "sh_1", status: "ACTIVE" as const, joinedDaysAgo: 180, permissions: { canIssueCredit: true, canRecordRepayment: true, canRegisterCustomer: true } },
  { id: "u_att2", name: "Mercy Wanjiku", email: "mercy.wanjiku@shopcredit.co.tz", phone: "+255 765 031 224", shopId: "sh_1", status: "ACTIVE" as const, joinedDaysAgo: 96, permissions: { canIssueCredit: false, canRecordRepayment: true, canRegisterCustomer: true } },
  { id: "u_att3", name: "Brian Otieno", email: "brian.otieno@shopcredit.co.tz", phone: "+255 785 031 331", shopId: "sh_2", status: "ACTIVE" as const, joinedDaysAgo: 140, permissions: { canIssueCredit: true, canRecordRepayment: true, canRegisterCustomer: false } },
  { id: "u_att4", name: "Tunde Bakare", email: "tunde.bakare@shopcredit.co.tz", phone: "+255 758 031 448", shopId: "sh_3", status: "INACTIVE" as const, joinedDaysAgo: 75, permissions: { canIssueCredit: false, canRecordRepayment: false, canRegisterCustomer: false } }
];

async function main(): Promise<void> {
  // Backstop: never write the demo dataset (shared demo password, fixture
  // accounts) into a production database. Explicit override for edge cases.
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_PROD_SEED !== "true") {
    console.error(
      "Seed refused: NODE_ENV=production. Demo credentials must never reach a live database " +
        "(set ALLOW_PROD_SEED=true to override deliberately)."
    );
    process.exit(1);
  }

  const passwordHash = await hashPassword(DEMO_PASSWORD);

  // Platform settings -------------------------------------------------------
  await prisma.platformSetting.upsert({
    where: { key: "platform" },
    update: {},
    create: {
      key: "platform",
      value: {
        name: "ShopCredit",
        supportEmail: "support@shopcredit.co.tz",
        supportPhone: "+255 715 010 000",
        defaultRate: 12,
        currency: "TZS",
        timezone: "Africa/Dar_es_Salaam",
        allowRegistrations: true,
        requireShopApproval: true,
        maintenanceMode: false,
        maxCreditLimit: 8000
      }
    }
  });

  // Admin -------------------------------------------------------------------
  await prisma.user.upsert({
    where: { id: "u_admin" },
    update: {},
    create: {
      id: "u_admin",
      email: "admin@shopcredit.co.tz",
      passwordHash,
      name: "Peter Okafor",
      phone: "+255 715 010 000",
      role: "ADMIN",
      status: "ACTIVE",
      createdAt: daysAgo(520)
    }
  });

  // Owners ------------------------------------------------------------------
  for (const o of owners) {
    await prisma.user.upsert({
      where: { id: o.id },
      update: {},
      create: {
        id: o.id,
        email: o.email,
        passwordHash,
        name: o.name,
        phone: o.phone,
        role: "SHOP",
        status: "ACTIVE",
        createdAt: daysAgo(o.joinedDaysAgo)
      }
    });
  }

  // Shops + owner memberships + shop settings -------------------------------
  for (const s of shops) {
    await prisma.shop.upsert({
      where: { id: s.id },
      update: {},
      create: {
        id: s.id,
        name: s.name,
        category: s.category,
        ownerId: s.ownerId,
        phone: s.phone,
        email: s.email,
        address: s.address,
        city: s.city,
        description: s.description,
        status: s.status,
        rating: s.rating,
        reviews: s.reviews,
        defaultRate: s.rate,
        maxLimit: s.maxLimit,
        minTerm: s.minTerm,
        maxTerm: s.maxTerm,
        joinedAt: daysAgo(s.joinedDaysAgo)
      }
    });

    await prisma.shopMembership.upsert({
      where: { shopId_userId: { shopId: s.id, userId: s.ownerId } },
      update: {},
      create: { shopId: s.id, userId: s.ownerId, role: "SHOP", status: "ACTIVE" }
    });

    const shopSettings: Record<string, { graceDays: number; smsAlerts: boolean; emailReceipts: boolean }> = {
      sh_1: { graceDays: 3, smsAlerts: true, emailReceipts: true },
      sh_2: { graceDays: 5, smsAlerts: false, emailReceipts: true },
      sh_5: { graceDays: 3, smsAlerts: true, emailReceipts: false }
    };
    const extra = shopSettings[s.id] ?? { graceDays: 3, smsAlerts: false, emailReceipts: true };

    await prisma.shopSetting.upsert({
      where: { shopId: s.id },
      update: {},
      create: {
        shopId: s.id,
        defaultRate: s.rate,
        maxLimit: s.maxLimit,
        graceDays: extra.graceDays,
        smsAlerts: extra.smsAlerts,
        emailReceipts: extra.emailReceipts
      }
    });
  }

  // Attendants ---------------------------------------------------------------
  for (const a of attendants) {
    await prisma.user.upsert({
      where: { id: a.id },
      update: {},
      create: {
        id: a.id,
        email: a.email,
        passwordHash,
        name: a.name,
        phone: a.phone,
        role: "ATTENDANT",
        status: a.status,
        createdAt: daysAgo(a.joinedDaysAgo)
      }
    });

    await prisma.shopMembership.upsert({
      where: { shopId_userId: { shopId: a.shopId, userId: a.id } },
      update: {},
      create: {
        shopId: a.shopId,
        userId: a.id,
        role: "ATTENDANT",
        status: a.status,
        permissions: a.permissions
      }
    });
  }

  // Demo customer portal user ---------------------------------------------
  await prisma.user.upsert({
    where: { id: "u_cust1" },
    update: {},
    create: {
      id: "u_cust1",
      email: "customer@shopcredit.co.tz",
      passwordHash,
      name: "Daniel Mwangi",
      phone: "+255 765 011 224",
      role: "CUSTOMER",
      status: "ACTIVE",
      createdAt: daysAgo(210)
    }
  });

  // Customers (mirrors assets/js/core/seed.js customerSeeds, ids + data) ----
  type CustomerSeed = {
    id: string;
    shopId: string;
    name: string;
    phone: string;
    email: string;
    address: string;
    occupation: string;
    creditLimit: number;
    joinedDaysAgo: number;
    userId?: string;
  };

  const customerSeeds: CustomerSeed[] = [
    { id: "c_1", shopId: "sh_1", userId: "u_cust1", name: "Daniel Mwangi", phone: "+255 765 011 224", email: "daniel.mwangi@gmail.com", address: "14 Mlimani Street, Ilala, Dar es Salaam", occupation: "Market trader", creditLimit: 1500, joinedDaysAgo: 210 },
    { id: "c_2", shopId: "sh_1", name: "Faith Achieng", phone: "+255 785 011 331", email: "faith.achieng@gmail.com", address: "9 Uhuru Road, Ilala, Dar es Salaam", occupation: "Primary school teacher", creditLimit: 900, joinedDaysAgo: 190 },
    { id: "c_3", shopId: "sh_1", name: "Samuel Kiptoo", phone: "+255 758 011 448", email: "samuel.kiptoo@gmail.com", address: "31 Samora Avenue, Ilala, Dar es Salaam", occupation: "Boda boda operator", creditLimit: 800, joinedDaysAgo: 150 },
    { id: "c_4", shopId: "sh_1", name: "Halima Noor", phone: "+255 768 011 555", email: "halima.noor@gmail.com", address: "7 Nyerere Road, Arusha Urban, Arusha", occupation: "Tailor", creditLimit: 1200, joinedDaysAgo: 260 },
    { id: "c_5", shopId: "sh_1", name: "John Mutua", phone: "+255 715 011 662", email: "john.mutua@gmail.com", address: "23 Ali Hassan Mwinyi Road, Arusha Urban, Arusha", occupation: "Building contractor", creditLimit: 2000, joinedDaysAgo: 310 },
    { id: "c_6", shopId: "sh_1", name: "Zawadi Auma", phone: "+255 754 011 779", email: "zawadi.auma@gmail.com", address: "2 Mirambo Street, Ilala, Dar es Salaam", occupation: "Cafe owner", creditLimit: 700, joinedDaysAgo: 140 },
    { id: "c_7", shopId: "sh_1", name: "Kevin Ochieng", phone: "+255 762 011 886", email: "kevin.ochieng@gmail.com", address: "18 Msimbazi Street, Ilala, Dar es Salaam", occupation: "Delivery rider", creditLimit: 1000, joinedDaysAgo: 170 },
    { id: "c_8", shopId: "sh_1", name: "Rehema Said", phone: "+255 784 011 993", email: "rehema.said@gmail.com", address: "40 Kivukoni Road, Tanga City, Tanga", occupation: "Boutique owner", creditLimit: 2500, joinedDaysAgo: 200 },
    { id: "c_9", shopId: "sh_2", name: "Peter Kamau", phone: "+255 765 012 000", email: "peter.kamau@gmail.com", address: "5 Kenyatta Road, Arusha Urban, Arusha", occupation: "Farmer", creditLimit: 1100, joinedDaysAgo: 180 },
    { id: "c_10", shopId: "sh_2", name: "Esther Nyambura", phone: "+255 785 012 117", email: "esther.nyambura@gmail.com", address: "12 Nyerere Road, Arusha Urban, Arusha", occupation: "Restaurant owner", creditLimit: 1800, joinedDaysAgo: 230 },
    { id: "c_11", shopId: "sh_2", name: "Yusuf Ali", phone: "+255 758 012 224", email: "yusuf.ali@gmail.com", address: "27 Bibi Titi Mohamed Street, Arusha Urban, Arusha", occupation: "Shopkeeper", creditLimit: 1400, joinedDaysAgo: 120 },
    { id: "c_12", shopId: "sh_3", name: "Lucy Wambui", phone: "+255 768 012 331", email: "lucy.wambui@gmail.com", address: "8 Samora Avenue, Ilala, Dar es Salaam", occupation: "Hairstylist", creditLimit: 1600, joinedDaysAgo: 260 },
    { id: "c_13", shopId: "sh_3", name: "Mark Odhiambo", phone: "+255 715 012 448", email: "mark.odhiambo@gmail.com", address: "19 Mirambo Street, Ilala, Dar es Salaam", occupation: "Barber", creditLimit: 850, joinedDaysAgo: 145 },
    { id: "c_14", shopId: "sh_4", name: "Sarah Njoki", phone: "+255 754 012 555", email: "sarah.njoki@gmail.com", address: "11 Ali Hassan Mwinyi Road, Arusha Urban, Arusha", occupation: "Carpenter", creditLimit: 2200, joinedDaysAgo: 200 },
    { id: "c_15", shopId: "sh_5", name: "Tunde Adeyemi", phone: "+255 762 012 662", email: "tunde.adeyemi@gmail.com", address: "3 Msimbazi Street, Ilala, Dar es Salaam", occupation: "Fashion designer", creditLimit: 1900, joinedDaysAgo: 175 },
    { id: "c_16", shopId: "sh_5", name: "Bilal Hassan", phone: "+255 784 012 779", email: "bilal.hassan@gmail.com", address: "22 Mirambo Street, Ilala, Dar es Salaam", occupation: "Photographer", creditLimit: 1200, joinedDaysAgo: 160 },
    { id: "c_17", shopId: "sh_6", name: "Naomi Chebet", phone: "+255 765 012 886", email: "naomi.chebet@gmail.com", address: "14 Bibi Titi Mohamed Street, Arusha Urban, Arusha", occupation: "Accountant", creditLimit: 2600, joinedDaysAgo: 190 },
    { id: "c_18", shopId: "sh_6", name: "Collins Wekesa", phone: "+255 785 012 993", email: "collins.wekesa@gmail.com", address: "6 Kivukoni Road, Tanga City, Tanga", occupation: "Music producer", creditLimit: 3000, joinedDaysAgo: 220 },
    { id: "c_19", shopId: "sh_7", name: "Aisha Mohamed", phone: "+255 758 013 000", email: "aisha.mohamed@gmail.com", address: "9 Mirambo Street, Ilala, Dar es Salaam", occupation: "Home caterer", creditLimit: 950, joinedDaysAgo: 130 },
    { id: "c_20", shopId: "sh_8", name: "Brian Kimani", phone: "+255 768 013 117", email: "brian.kimani@gmail.com", address: "3 Kenyatta Road, Arusha Urban, Arusha", occupation: "Student", creditLimit: 600, joinedDaysAgo: 100 },
    { id: "c_21", shopId: "sh_10", name: "Winnie Atieno", phone: "+255 715 013 224", email: "winnie.atieno@gmail.com", address: "16 Nyerere Road, Arusha Urban, Arusha", occupation: "Food vendor", creditLimit: 850, joinedDaysAgo: 80 },
    { id: "c_22", shopId: "sh_10", name: "David Maina", phone: "+255 754 013 331", email: "david.maina@gmail.com", address: "28 Samora Avenue, Ilala, Dar es Salaam", occupation: "Chef", creditLimit: 1300, joinedDaysAgo: 70 },
    { id: "c_23", shopId: "sh_1", name: "Fatuma Ali", phone: "+255 762 013 448", email: "fatuma.ali@gmail.com", address: "5 Uhuru Road, Ilala, Dar es Salaam", occupation: "Nurse", creditLimit: 1700, joinedDaysAgo: 165 },
    { id: "c_24", shopId: "sh_1", name: "George Ouma", phone: "+255 784 013 555", email: "george.ouma@gmail.com", address: "21 Msimbazi Street, Ilala, Dar es Salaam", occupation: "Mechanic", creditLimit: 1200, joinedDaysAgo: 90 },
    { id: "c_25", shopId: "sh_1", name: "Joyce Muthoni", phone: "+255 765 013 662", email: "joyce.muthoni@gmail.com", address: "7 Uhuru Road, Ilala, Dar es Salaam", occupation: "Boutique owner", creditLimit: 1500, joinedDaysAgo: 120 },
    { id: "c_26", shopId: "sh_1", name: "Ibrahim Yusuf", phone: "+255 785 013 779", email: "ibrahim.yusuf@gmail.com", address: "33 Ali Hassan Mwinyi Road, Arusha Urban, Arusha", occupation: "Hardware trader", creditLimit: 1100, joinedDaysAgo: 200 }
  ];

  for (const c of customerSeeds) {
    const nationalId = `ID-${884210 + Number(c.id.slice(2)) - 1}`;
    await prisma.customer.upsert({
      where: { id: c.id },
      update: {},
      create: {
        id: c.id,
        shopId: c.shopId,
        userId: c.userId ?? null,
        name: c.name,
        phone: c.phone,
        email: c.email,
        nationalId,
        address: c.address,
        occupation: c.occupation,
        creditLimit: c.creditLimit,
        joinedAt: daysAgo(c.joinedDaysAgo)
      }
    });
  }

  /* Credit applications (mirrors assets/js/core/seed.js appSeeds) ---------- */
  type ItemSeed = [name: string, qty: number, unitPrice: number];
  type AppSeed = {
    ref: string;
    shop: string;
    cust: string;
    type: "goods" | "cash";
    items?: ItemSeed[];
    amount?: number;
    term: number;
    status: "PENDING" | "APPROVED" | "REJECTED" | "DISBURSED";
    created: number; // days ago
    decided?: number;
    issued?: number;
    reason?: string;
    purpose: string;
  };

  const appSeeds: AppSeed[] = [
    { ref: "APP-2041", shop: "sh_1", cust: "c_2", type: "goods", items: [["Rice 25kg", 1, 72], ["Cooking oil 5L", 2, 30], ["Sugar 10kg", 1, 22], ["Maize flour 10kg", 3, 19]], term: 3, status: "PENDING", created: 2, purpose: "Monthly household restock" },
    { ref: "APP-2042", shop: "sh_1", cust: "c_3", type: "cash", amount: 800, term: 3, status: "PENDING", created: 1, purpose: "Motorcycle spare parts restock" },
    { ref: "APP-2043", shop: "sh_1", cust: "c_1", type: "cash", amount: 650, term: 3, status: "APPROVED", created: 10, decided: 8, purpose: "School fees balance" },
    { ref: "APP-2044", shop: "sh_1", cust: "c_4", type: "goods", items: [["Gas cooker", 1, 210], ["Gas cylinder", 1, 85], ["Delivery", 1, 15]], term: 2, status: "APPROVED", created: 6, decided: 5, purpose: "Kitchen upgrade for tailoring business" },
    { ref: "APP-2045", shop: "sh_1", cust: "c_5", type: "goods", items: [["Cement 50kg", 20, 12], ["Wall paint 20L", 6, 22], ["Brush set", 1, 35], ["Safety boots", 1, 55], ["Sandpaper pack", 3, 6], ["Toolbox", 1, 60]], term: 3, status: "DISBURSED", created: 25, decided: 24, issued: 20, purpose: "Contractor project materials" },
    { ref: "APP-2046", shop: "sh_1", cust: "c_6", type: "cash", amount: 300, term: 2, status: "REJECTED", created: 18, decided: 17, reason: "Limited repayment history with this shop.", purpose: "Café equipment repair" },
    { ref: "APP-2047", shop: "sh_1", cust: "c_7", type: "goods", items: [["Bicycle", 1, 480], ["Helmet", 1, 60], ["Lock", 1, 35], ["Pump", 1, 25]], term: 3, status: "DISBURSED", created: 80, decided: 79, issued: 75, purpose: "Delivery transport" },
    { ref: "APP-2048", shop: "sh_1", cust: "c_8", type: "cash", amount: 1200, term: 6, status: "PENDING", created: 0.2, purpose: "Boutique stock expansion" },
    { ref: "APP-2049", shop: "sh_1", cust: "c_1", type: "goods", items: [["Mattress", 1, 320], ["Bedsheets", 1, 45], ["Pillows", 2, 25]], term: 3, status: "DISBURSED", created: 100, decided: 99, issued: 95, purpose: "Home furnishing" },
    { ref: "APP-2050", shop: "sh_1", cust: "c_1", type: "cash", amount: 500, term: 2, status: "REJECTED", created: 33, decided: 32, reason: "Debt-to-income ratio above shop policy.", purpose: "Consolidate personal bills" },
    { ref: "APP-2051", shop: "sh_1", cust: "c_1", type: "goods", items: [["Office desk", 1, 240], ["Office chair", 1, 120], ["Desk lamp", 1, 35], ["Stationery bundle", 1, 45]], term: 3, status: "PENDING", created: 3, purpose: "Home office setup" },
    { ref: "APP-2052", shop: "sh_1", cust: "c_1", type: "cash", amount: 500, term: 6, status: "DISBURSED", created: 50, decided: 49, issued: 45, purpose: "Working capital for market stall" },
    { ref: "APP-2053", shop: "sh_1", cust: "c_23", type: "goods", items: [["Refrigerator 180L", 1, 620], ["Voltage stabilizer", 1, 80]], term: 3, status: "DISBURSED", created: 25, decided: 24, issued: 20, purpose: "Home appliance" },
    { ref: "APP-2054", shop: "sh_1", cust: "c_26", type: "cash", amount: 350, term: 2, status: "DISBURSED", created: 25, decided: 24, issued: 20, purpose: "Hardware stock top-up" },
    { ref: "APP-2055", shop: "sh_1", cust: "c_4", type: "goods", items: [["Mattress", 1, 275], ["Bedsheets", 1, 40]], term: 2, status: "DISBURSED", created: 37, decided: 36, issued: 32, purpose: "Bedroom refresh" },
    { ref: "APP-2056", shop: "sh_1", cust: "c_2", type: "cash", amount: 320, term: 2, status: "DISBURSED", created: 67, decided: 66, issued: 62, purpose: "Emergency travel" },
    { ref: "APP-2057", shop: "sh_2", cust: "c_9", type: "goods", items: [["Produce scale", 1, 120], ["Display crates", 6, 18], ["Packaging rolls", 3, 15]], term: 2, status: "PENDING", created: 2, purpose: "Market stall equipment" },
    { ref: "APP-2058", shop: "sh_2", cust: "c_10", type: "cash", amount: 700, term: 4, status: "DISBURSED", created: 30, decided: 29, issued: 25, purpose: "Restaurant expansion" },
    { ref: "APP-2059", shop: "sh_2", cust: "c_11", type: "goods", items: [["Display shelving", 1, 280], ["Price tags", 1, 30], ["Shopping baskets", 4, 25]], term: 2, status: "REJECTED", created: 12, decided: 11, reason: "Insufficient documentation for the requested limit.", purpose: "Shop fit-out" },
    { ref: "APP-2060", shop: "sh_2", cust: "c_9", type: "goods", items: [["Deep freezer", 1, 280], ["Crates", 6, 10]], term: 2, status: "DISBURSED", created: 55, decided: 54, issued: 50, purpose: "Cold storage for produce" },
    { ref: "APP-2061", shop: "sh_3", cust: "c_12", type: "goods", items: [["Salon chair", 1, 260], ["Hair dryer", 1, 180], ["Products bundle", 1, 140]], term: 3, status: "APPROVED", created: 5, decided: 4, purpose: "Salon equipment upgrade" },
    { ref: "APP-2062", shop: "sh_3", cust: "c_13", type: "cash", amount: 450, term: 3, status: "DISBURSED", created: 20, decided: 19, issued: 15, purpose: "Barber chair and tools" },
    { ref: "APP-2063", shop: "sh_4", cust: "c_14", type: "goods", items: [["Drill set", 1, 180], ["Aluminium ladder", 1, 140], ["Timber bundle", 1, 240], ["Fixings", 1, 90]], term: 3, status: "PENDING", created: 3, purpose: "Workshop tools" },
    { ref: "APP-2064", shop: "sh_5", cust: "c_15", type: "goods", items: [["Sewing machine", 1, 340], ["Fabric rolls", 5, 52], ["Threads", 10, 6]], term: 3, status: "APPROVED", created: 7, decided: 6, purpose: "Atelier expansion" },
    { ref: "APP-2065", shop: "sh_5", cust: "c_16", type: "cash", amount: 600, term: 3, status: "DISBURSED", created: 22, decided: 21, issued: 18, purpose: "Studio lighting kit" },
    { ref: "APP-2066", shop: "sh_6", cust: "c_17", type: "goods", items: [["Laptop", 1, 850], ["Printer", 1, 260], ["Router", 1, 90]], term: 4, status: "PENDING", created: 1, purpose: "Home office hardware" },
    { ref: "APP-2067", shop: "sh_6", cust: "c_18", type: "cash", amount: 900, term: 4, status: "DISBURSED", created: 40, decided: 39, issued: 35, purpose: "Recording equipment" },
    { ref: "APP-2068", shop: "sh_7", cust: "c_19", type: "goods", items: [["Coffee grinder", 1, 180], ["Cups", 24, 2], ["Coffee beans 5kg", 1, 120]], term: 2, status: "DISBURSED", created: 75, decided: 74, issued: 70, purpose: "Catering starter kit" },
    { ref: "APP-2069", shop: "sh_8", cust: "c_20", type: "goods", items: [["Textbook bundle", 1, 140], ["Study shelving", 1, 90]], term: 2, status: "APPROVED", created: 4, decided: 3, purpose: "School term preparation" },
    { ref: "APP-2070", shop: "sh_10", cust: "c_21", type: "cash", amount: 380, term: 2, status: "PENDING", created: 0.25, purpose: "Food stall supplies" },
    { ref: "APP-2071", shop: "sh_10", cust: "c_22", type: "goods", items: [["Cookware set", 1, 160], ["Utensil set", 1, 55], ["Storage jars", 3, 15]], term: 2, status: "DISBURSED", created: 16, decided: 15, issued: 12, purpose: "Kitchen equipment" }
  ];

  const shopRate: Record<string, number> = Object.fromEntries(shops.map((s) => [s.id, s.rate]));
  const shopOwner: Record<string, string> = Object.fromEntries(shops.map((s) => [s.id, s.ownerId]));
  const itemsTotal = (items: ItemSeed[]) =>
    items.reduce((sum, [, qty, price]) => sum + Math.round(qty * price * 100), 0) / 100;
  const addMonths = (d: Date, months: number) => {
    const x = new Date(d);
    x.setMonth(x.getMonth() + months);
    return x;
  };

  for (const [index, a] of appSeeds.entries()) {
    const amount = a.type === "goods" ? itemsTotal(a.items!) : a.amount!;
    const decidedAt = a.decided != null ? daysAgo(a.decided) : null;
    const issuedAt = a.issued != null ? daysAgo(a.issued) : null;
    const decided = decidedAt !== null;
    const channel = index % 3 === 0 ? "In shop" : "Customer portal"; // mirrors seed.js

    await prisma.creditApplication.upsert({
      where: { ref: a.ref },
      update: {},
      create: {
        ref: a.ref,
        shopId: a.shop,
        customerId: a.cust,
        type: a.type === "goods" ? "GOODS" : "CASH",
        amount: amount.toFixed(2),
        termMonths: a.term,
        interestRate: (shopRate[a.shop] ?? 12).toFixed(2),
        purpose: a.purpose,
        channel,
        status: a.status,
        decisionNote: a.reason ?? null,
        reviewedById: decided ? shopOwner[a.shop] : null,
        decidedAt,
        issuedAt,
        dueDate: issuedAt ? addMonths(issuedAt, a.term) : null,
        submittedById:
          channel === "In shop"
            ? shopOwner[a.shop]
            : (customerSeeds.find((c) => c.id === a.cust)?.userId ?? null),
        createdAt: daysAgo(a.created),
        items: a.items
          ? {
              create: a.items.map(([name, qty, unitPrice]) => ({
                name,
                quantity: qty,
                unitPrice: unitPrice.toFixed(2)
              }))
            }
          : undefined
      }
    });
  }

  /* Credit accounts, repayment schedules & repayments (Phase 5) ---------- */
  // Mirrors assets/js/core/seed.js accountSeeds: same refs, same apps, same
  // repayments. Statuses/nextDueDate are DERIVED from the schedule (the
  // frontend's fudged values are not copied). Receipts arrive in Phase 6.
  type PaySeed = [amount: number, daysAgo: number, method: "cash" | "mobile" | "bank"];
  type AccountSeed = { ref: string; app: string; payments: PaySeed[] };

  const accountSeeds: AccountSeed[] = [
    { ref: "ACC-3041", app: "APP-2049", payments: [[150, 80, "cash"], [150, 60, "mobile"], [127.45, 35, "cash"]] },
    { ref: "ACC-3042", app: "APP-2052", payments: [[90, 30, "mobile"], [90, 5, "cash"]] },
    { ref: "ACC-3043", app: "APP-2047", payments: [[150, 60, "cash"]] },
    { ref: "ACC-3044", app: "APP-2045", payments: [[180, 8, "mobile"]] },
    { ref: "ACC-3045", app: "APP-2054", payments: [[80, 5, "cash"]] },
    { ref: "ACC-3046", app: "APP-2055", payments: [[100, 10, "cash"]] },
    { ref: "ACC-3047", app: "APP-2056", payments: [[120, 40, "mobile"]] },
    { ref: "ACC-3048", app: "APP-2053", payments: [] },
    { ref: "ACC-3049", app: "APP-2058", payments: [[200, 10, "bank"]] },
    { ref: "ACC-3050", app: "APP-2060", payments: [[80, 20, "cash"]] },
    { ref: "ACC-3051", app: "APP-2062", payments: [[150, 4, "mobile"]] },
    { ref: "ACC-3052", app: "APP-2065", payments: [[150, 3, "cash"]] },
    { ref: "ACC-3053", app: "APP-2067", payments: [[200, 10, "bank"]] },
    { ref: "ACC-3054", app: "APP-2068", payments: [[180, 55, "cash"], [174.96, 34, "mobile"]] },
    { ref: "ACC-3055", app: "APP-2071", payments: [] }
  ];

  // Who recorded activity at each shop (mirrors seed.js attByShop).
  const recorderByShop: Record<string, string> = {
    sh_1: "u_att1", // Grace Njeri
    sh_2: "u_att3", // Brian Otieno
    sh_3: "u_att4", // Tunde Bakare
    sh_4: "u_shop4", sh_5: "u_shop5", sh_6: "u_shop6", sh_7: "u_shop7",
    sh_8: "u_shop8", sh_9: "u_shop9", sh_10: "u_shop10"
  };
  const methodEnum = { cash: "CASH", mobile: "MOBILE", bank: "BANK" } as const;
  const toCents = (v: unknown): number => Math.round(Number(v) * 100);
  const fromCents = (c: number): string => (c / 100).toFixed(2);
  const startOfToday = (): Date => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  };
  const dayZero = startOfToday();

  let payCounter = 6001; // first repayment becomes PAY-6001
  let receiptCounter = 7001; // first repayment receipt becomes RCT-7001
  for (const seed of accountSeeds) {
    const app = await prisma.creditApplication.findUnique({
      where: { ref: seed.app },
      include: { items: true }
    });
    if (!app || app.status !== "DISBURSED" || !app.issuedAt) {
      throw new Error(`Account seed ${seed.ref}: ${seed.app} is not a disbursed application.`);
    }

    const principalCents = toCents(app.amount);
    const rate = Number(app.interestRate);
    const term = app.termMonths;
    const interestCents = Math.round((principalCents * rate * term) / 1200); // flat interest
    const totalCents = principalCents + interestCents;
    const startDate = app.issuedAt;
    const monthlyCents = Math.round(totalCents / term);

    // Schedule: last installment absorbs the rounding remainder.
    const rows = Array.from({ length: term }, (_, i) => ({
      installment: i + 1,
      dueDate: addMonths(startDate, i + 1),
      amountDue: i === term - 1 ? totalCents - monthlyCents * (term - 1) : monthlyCents,
      amountPaid: 0,
      paidAt: null as Date | null
    }));

    // Apply repayments oldest first: pro-rata split (settle branch on the
    // final payment), earliest-first installment settlement - same rules as
    // accounts.service recordPayment.
    type SeededPayment = {
      ref: string;
      amount: number;
      method: (typeof methodEnum)[keyof typeof methodEnum];
      paidAt: Date;
      principal: number;
      interest: number;
      balanceAfter: number;
    };
    const payments: SeededPayment[] = [];
    let amountPaidCents = 0;
    let principalPaidCents = 0;

    for (const [amount, ago, method] of seed.payments) {
      const cents = Math.round(amount * 100);
      const balanceCents = totalCents - amountPaidCents;
      if (cents <= 0 || cents > balanceCents) {
        throw new Error(`Account seed ${seed.ref}: repayment ${amount} falls outside the balance.`);
      }
      const paidAt = daysAgo(ago);

      let principalPortion =
        cents >= balanceCents
          ? Math.max(0, principalCents - principalPaidCents)
          : Math.round((cents * principalCents) / totalCents);
      if (principalPortion > cents) principalPortion = cents;

      let remaining = cents;
      for (const row of rows) {
        if (remaining <= 0) break;
        const take = Math.min(remaining, row.amountDue - row.amountPaid);
        if (take <= 0) continue;
        row.amountPaid += take;
        remaining -= take;
        if (row.amountPaid >= row.amountDue) row.paidAt = paidAt;
      }

      amountPaidCents += cents;
      principalPaidCents += principalPortion;
      payments.push({
        ref: `PAY-${payCounter++}`,
        amount: cents,
        method: methodEnum[method],
        paidAt,
        principal: principalPortion,
        interest: cents - principalPortion,
        balanceAfter: totalCents - amountPaidCents
      });
    }

    const balanceCents = totalCents - amountPaidCents;
    const nextRow = rows.find((r) => r.amountPaid < r.amountDue);
    const nextDueDate = nextRow ? nextRow.dueDate : null;
    const status =
      balanceCents <= 0
        ? "PAID"
        : nextDueDate && nextDueDate.getTime() < dayZero.getTime()
          ? "OVERDUE"
          : amountPaidCents > 0
            ? "PARTIALLY_PAID"
            : "ACTIVE";

    const recorderId = recorderByShop[app.shopId] ?? null;
    const account = await prisma.creditAccount.upsert({
      where: { ref: seed.ref },
      update: {
        amountPaid: fromCents(amountPaidCents),
        balance: fromCents(balanceCents),
        status,
        nextDueDate
      },
      create: {
        ref: seed.ref,
        applicationId: app.id,
        shopId: app.shopId,
        customerId: app.customerId,
        type: app.type,
        principal: fromCents(principalCents),
        interestRate: Number(app.interestRate).toFixed(2),
        termMonths: term,
        totalPayable: fromCents(totalCents),
        amountPaid: fromCents(amountPaidCents),
        balance: fromCents(balanceCents),
        startDate,
        dueDate: addMonths(startDate, term),
        nextDueDate,
        status,
        issuedById: recorderId,
        notes: null,
        items: app.items.length
          ? {
              create: app.items.map((i) => ({
                name: i.name,
                quantity: i.quantity,
                unitPrice: i.unitPrice
              }))
            }
          : undefined
      }
    });

    for (const row of rows) {
      const rowStatus =
        row.amountPaid >= row.amountDue
          ? "PAID"
          : row.dueDate.getTime() < dayZero.getTime()
            ? "OVERDUE"
            : row.amountPaid > 0
              ? "PARTIALLY_PAID"
              : "PENDING";
      await prisma.repaymentSchedule.upsert({
        where: { accountId_installment: { accountId: account.id, installment: row.installment } },
        update: {
          amountDue: fromCents(row.amountDue),
          amountPaid: fromCents(row.amountPaid),
          status: rowStatus,
          paidAt: row.paidAt
        },
        create: {
          accountId: account.id,
          installment: row.installment,
          dueDate: row.dueDate,
          amountDue: fromCents(row.amountDue),
          amountPaid: fromCents(row.amountPaid),
          status: rowStatus,
          paidAt: row.paidAt
        }
      });
    }

    for (const p of payments) {
      const payment = await prisma.payment.upsert({
        where: { ref: p.ref },
        update: {
          amount: fromCents(p.amount),
          method: p.method,
          paidAt: p.paidAt,
          recordedById: recorderId
        },
        create: {
          ref: p.ref,
          accountId: account.id,
          shopId: app.shopId,
          customerId: app.customerId,
          amount: fromCents(p.amount),
          method: p.method,
          paidAt: p.paidAt,
          recordedById: recorderId
        }
      });
      // Allocation is rewritten so re-runs stay idempotent.
      await prisma.paymentAllocation.deleteMany({ where: { paymentId: payment.id } });
      await prisma.paymentAllocation.create({
        data: {
          paymentId: payment.id,
          accountId: account.id,
          principalPortion: fromCents(p.principal),
          interestPortion: fromCents(p.interest)
        }
      });

      const receiptRef = `RCT-${receiptCounter++}`;
      const receipt = await prisma.receipt.upsert({
        where: { paymentId: payment.id },
        update: {
          ref: receiptRef,
          accountId: account.id,
          shopId: app.shopId,
          customerId: app.customerId,
          amount: fromCents(p.amount),
          method: p.method,
          balanceAfter: fromCents(p.balanceAfter),
          issuedById: recorderId,
          issuedAt: p.paidAt
        },
        create: {
          ref: receiptRef,
          paymentId: payment.id,
          accountId: account.id,
          shopId: app.shopId,
          customerId: app.customerId,
          amount: fromCents(p.amount),
          method: p.method,
          balanceAfter: fromCents(p.balanceAfter),
          issuedById: recorderId,
          issuedAt: p.paidAt
        }
      });

      const notifications = [
        {
          id: `seed-payment-${p.ref.toLowerCase()}`,
          audience: "CUSTOMER" as const,
          customerId: app.customerId,
          shopId: app.shopId,
          title: "Payment received",
          body: `We received TZS ${fromCents(p.amount)} towards ${account.ref}. Remaining balance TZS ${fromCents(p.balanceAfter)}.`,
          type: "SUCCESS" as const,
          icon: "fa-hand-holding-dollar",
          href: `customer/credit-details.html?id=${account.id}`
        },
        {
          id: `seed-receipt-${p.ref.toLowerCase()}`,
          audience: "CUSTOMER" as const,
          customerId: app.customerId,
          shopId: app.shopId,
          title: "Receipt ready",
          body: `Receipt ${receipt.ref} for TZS ${fromCents(p.amount)} is available to view and print.`,
          type: "INFO" as const,
          icon: "fa-receipt",
          href: "customer/receipts.html"
        },
        {
          id: `seed-shop-payment-${p.ref.toLowerCase()}`,
          audience: "SHOP" as const,
          shopId: app.shopId,
          title: "Repayment received",
          body: `TZS ${fromCents(p.amount)} was recorded against ${account.ref} for ${customerSeeds.find((c) => c.id === app.customerId)?.name ?? "Customer"}.`,
          type: "SUCCESS" as const,
          icon: "fa-hand-holding-dollar",
          href: `shop/receipts.html?id=${receipt.id}`
        }
      ];
      for (const notification of notifications) {
        await prisma.notification.upsert({
          where: { id: notification.id },
          update: {
            shopId: notification.shopId,
            customerId: notification.customerId,
            title: notification.title,
            body: notification.body,
            type: notification.type,
            icon: notification.icon,
            href: notification.href
          },
          create: notification
        });
      }
    }
  }

  console.log("Seed complete:");
  console.log("  4 role demo logins (password: shopcredit)");
  console.log("    admin@shopcredit.co.tz | owner@shopcredit.co.tz");
  console.log("    attendant@shopcredit.co.tz | customer@shopcredit.co.tz");
  console.log(`  ${shops.length} shops, ${owners.length} owners, ${attendants.length} attendants`);
  console.log(`  ${customerSeeds.length} customers across ${new Set(customerSeeds.map((c) => c.shopId)).size} shops`);
  console.log(`  ${appSeeds.length} credit applications (${appSeeds.filter((a) => a.status === "PENDING").length} pending)`);
  console.log(`  ${accountSeeds.length} credit accounts with schedules (${payCounter - 6001} repayments, ${receiptCounter - 7001} receipts)`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
