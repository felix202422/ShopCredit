/* ==========================================================================
   ShopCredit — deterministic seed
   A multi-shop credit book: shops, customers, applications,
   goods/cash credit accounts, repayments, receipts, notifications + logs.
   ========================================================================== */

(function () {
  var SC = window.SC;
  var D = SC;

  function goods(list) {
    return list.map(function (it) {
      return { name: it[0], qty: it[1], unitPrice: it[2] };
    });
  }
  function itemsTotal(items) {
    return SC.round2((items || []).reduce(function (s, i) {
      return s + Number(i.qty) * Number(i.unitPrice);
    }, 0));
  }
  function stamp(daysAgoCount) {
    var d = new Date();
    d.setDate(d.getDate() - Number(daysAgoCount || 0));
    d.setHours(9 + (SC.hashCode(String(daysAgoCount)) % 8), (SC.hashCode("m" + daysAgoCount) % 60), 0, 0);
    return d.toISOString();
  }
  function at(days, hour, min) {
    var d = new Date();
    d.setDate(d.getDate() - Number(days || 0));
    d.setHours(hour || 10, min || 0, 0, 0);
    return d.toISOString();
  }

  SC.seed = {};

  SC.seed.build = function () {
    var today = new Date();
    var iso = SC.iso;

    /* Shops ------------------------------------------------------------- */
    var shopSeeds = [
      {
        id: "sh_1", name: "Mwangaza General Store", category: "Groceries & household",
        ownerId: "u_shop1", phone: "+255 762 011 000", email: "hello@mwangaza.co.tz",
        address: "14 Uhuru Road", city: "Ilala, Dar es Salaam", rating: 4.8, reviews: 214,
        joined: 420, status: "active",
        description: "A trusted neighbourhood store serving families across Riverside for twelve years. Household essentials, school supplies and everyday credit.",
        rate: 12, maxLimit: 5000, minTerm: 1, maxTerm: 6
      },
      {
        id: "sh_2", name: "Green Basket Grocers", category: "Fresh produce",
        ownerId: "u_shop2", phone: "+255 758 012 224", email: "team@greenbasket.co.tz",
        address: "8 Nyerere Road", city: "Arusha Urban, Arusha", rating: 4.7, reviews: 168,
        joined: 350, status: "active",
        description: "Fresh produce and pantry staples sourced from local farms, with flexible credit for regular households.",
        rate: 10, maxLimit: 3000, minTerm: 1, maxTerm: 4
      },
      {
        id: "sh_3", name: "Nia Beauty Supply", category: "Beauty & personal care",
        ownerId: "u_shop3", phone: "+255 754 013 331", email: "nia@niabeauty.co.tz",
        address: "22 Samora Avenue", city: "Ilala, Dar es Salaam", rating: 4.9, reviews: 96,
        joined: 280, status: "active",
        description: "Salon-grade beauty products, equipment and refills for professionals and everyday customers.",
        rate: 14, maxLimit: 4000, minTerm: 1, maxTerm: 6
      },
      {
        id: "sh_4", name: "Riverside Hardware", category: "Hardware & building",
        ownerId: "u_shop4", phone: "+255 765 014 448", email: "desk@riversidehardware.co.tz",
        address: "3 Ali Hassan Mwinyi Road", city: "Arusha Urban, Arusha", rating: 4.6, reviews: 143,
        joined: 300, status: "active",
        description: "Building materials, tools and contractor supplies with credit terms sized for small projects.",
        rate: 11, maxLimit: 6000, minTerm: 1, maxTerm: 6
      },
      {
        id: "sh_5", name: "Bloom & Co. Boutique", category: "Fashion & apparel",
        ownerId: "u_shop5", phone: "+255 768 015 555", email: "hello@bloomco.co.tz",
        address: "51 Msimbazi Street", city: "Ilala, Dar es Salaam", rating: 4.8, reviews: 187,
        joined: 240, status: "active",
        description: "Contemporary womenswear and tailoring, with layaway-style credit for seasonal collections.",
        rate: 13, maxLimit: 3500, minTerm: 1, maxTerm: 4
      },
      {
        id: "sh_6", name: "Savanna Electronics", category: "Electronics & appliances",
        ownerId: "u_shop6", phone: "+255 762 016 662", email: "sales@savannaelectronics.co.tz",
        address: "9 Bibi Titi Mohamed Street", city: "Arusha Urban, Arusha", rating: 4.5, reviews: 132,
        joined: 210, status: "active",
        description: "Phones, computing and home appliances with transparent installment plans and warranty support.",
        rate: 15, maxLimit: 8000, minTerm: 2, maxTerm: 8
      },
      {
        id: "sh_7", name: "The Daily Grind Café", category: "Food & beverage",
        ownerId: "u_shop7", phone: "+255 785 017 779", email: "counter@dailygrind.co.tz",
        address: "17 Mirambo Street", city: "Ilala, Dar es Salaam", rating: 4.7, reviews: 76,
        joined: 190, status: "active",
        description: "Coffee, bakery and small kitchen equipment for homes and home-based caterers.",
        rate: 12, maxLimit: 2500, minTerm: 1, maxTerm: 3
      },
      {
        id: "sh_8", name: "Kito Books & Stationery", category: "Books & stationery",
        ownerId: "u_shop8", phone: "+255 715 018 886", email: "shop@kitobooks.co.tz",
        address: "6 Kenyatta Road", city: "Arusha Urban, Arusha", rating: 4.8, reviews: 88,
        joined: 170, status: "active",
        description: "School and office supplies, textbooks and reading sets with term-aligned credit.",
        rate: 9, maxLimit: 2000, minTerm: 1, maxTerm: 4
      },
      {
        id: "sh_9", name: "Urban Threads", category: "Fashion & apparel",
        ownerId: "u_shop9", phone: "+255 784 019 993", email: "hi@urbanthreads.co.tz",
        address: "30 Kivukoni Road", city: "Tanga City, Tanga", rating: 4.4, reviews: 54,
        joined: 120, status: "suspended",
        description: "Streetwear and sneakers. Temporarily paused while ownership verification is completed.",
        rate: 14, maxLimit: 3000, minTerm: 1, maxTerm: 4
      },
      {
        id: "sh_10", name: "Mama Asha Kitchen Supplies", category: "Kitchen & home",
        ownerId: "u_shop10", phone: "+255 754 010 117", email: "orders@mamaasha.co.tz",
        address: "12 Nyerere Road", city: "Arusha Urban, Arusha", rating: 4.6, reviews: 67,
        joined: 90, status: "active",
        description: "Cookware, utensils and catering equipment for growing food businesses and family kitchens.",
        rate: 11, maxLimit: 4000, minTerm: 1, maxTerm: 6
      }
    ];

    var shops = shopSeeds.map(function (s) {
      return {
        id: s.id, name: s.name, category: s.category, ownerId: s.ownerId,
        phone: s.phone, email: s.email, address: s.address, city: s.city,
        description: s.description, rating: s.rating, reviews: s.reviews,
        joinedAt: D.daysAgo(s.joined), status: s.status,
        terms: { rate: s.rate, maxLimit: s.maxLimit, minTerm: s.minTerm, maxTerm: s.maxTerm },
        initials: SC.initials(s.name)
      };
    });

    /* Users ------------------------------------------------------------- */
    var ownerSeeds = [
      ["u_shop1", "Amina Yusuf", "owner@shopcredit.co.tz", "sh_1", "+255 758 021 000", 1],
      ["u_shop2", "Grace Bello", "grace.bello@shopcredit.co.tz", "sh_2", "+255 762 022 224", 3],
      ["u_shop3", "Linda Adeyemi", "linda.adeyemi@shopcredit.co.tz", "sh_3", "+255 785 023 331", 8],
      ["u_shop4", "Robert Mwangi", "robert.mwangi@shopcredit.co.tz", "sh_4", "+255 715 024 448", 12],
      ["u_shop5", "Sofia Njoroge", "sofia.njoroge@shopcredit.co.tz", "sh_5", "+255 784 025 555", 2],
      ["u_shop6", "Ahmed Khan", "ahmed.khan@shopcredit.co.tz", "sh_6", "+255 758 026 662", 5],
      ["u_shop7", "Clara Mensah", "clara.mensah@shopcredit.co.tz", "sh_7", "+255 754 027 779", 15],
      ["u_shop8", "Paul Otieno", "paul.otieno@shopcredit.co.tz", "sh_8", "+255 765 028 886", 7],
      ["u_shop9", "Nadia Bello", "nadia.bello@shopcredit.co.tz", "sh_9", "+255 768 029 993", 30],
      ["u_shop10", "Asha Mohamed", "asha.mohamed@shopcredit.co.tz", "sh_10", "+255 785 020 117", 4]
    ];

    var users = ownerSeeds.map(function (o) {
      return {
        id: o[0], role: "shop", name: o[1], email: o[2], password: SC.DEFAULT_PASSWORD,
        shopId: o[3], phone: o[4], status: "active",
        joinedAt: D.daysAgo(400 - o[5] * 5), lastActive: at(o[5], 11, 20)
      };
    });

    users.push(
      {
        id: "u_admin", role: "admin", name: "Peter Okafor", email: "admin@shopcredit.co.tz",
        password: SC.DEFAULT_PASSWORD, phone: "+255 715 010 000", status: "active",
        joinedAt: D.daysAgo(520), lastActive: at(0, 8, 45)
      },
      {
        id: "u_att1", role: "attendant", name: "Grace Njeri", email: "attendant@shopcredit.co.tz",
        password: SC.DEFAULT_PASSWORD, shopId: "sh_1", phone: "+255 784 031 117",
        status: "active", joinedAt: D.daysAgo(180), lastActive: at(0, 9, 15)
      },
      {
        id: "u_att2", role: "attendant", name: "Mercy Wanjiku", email: "mercy.wanjiku@shopcredit.co.tz",
        password: SC.DEFAULT_PASSWORD, shopId: "sh_1", phone: "+255 765 031 224",
        status: "active", joinedAt: D.daysAgo(96), lastActive: at(1, 16, 40)
      },
      {
        id: "u_att3", role: "attendant", name: "Brian Otieno", email: "brian.otieno@shopcredit.co.tz",
        password: SC.DEFAULT_PASSWORD, shopId: "sh_2", phone: "+255 785 031 331",
        status: "active", joinedAt: D.daysAgo(140), lastActive: at(0, 10, 5)
      },
      {
        id: "u_att4", role: "attendant", name: "Tunde Bakare", email: "tunde.bakare@shopcredit.co.tz",
        password: SC.DEFAULT_PASSWORD, shopId: "sh_3", phone: "+255 758 031 448",
        status: "inactive", joinedAt: D.daysAgo(75), lastActive: at(34, 14, 10)
      },
      {
        id: "u_cust1", role: "customer", name: "Daniel Mwangi", email: "customer@shopcredit.co.tz",
        password: SC.DEFAULT_PASSWORD, phone: "+255 765 011 224", customerId: "c_1",
        status: "active", joinedAt: D.daysAgo(210), lastActive: at(0, 7, 55)
      }
    );

    /* Customers --------------------------------------------------------- */
    var customerSeeds = [
      ["c_1", "Daniel Mwangi", "+255 765 011 224", "daniel.mwangi@gmail.com", "ID-884210", "14 Mlimani Street, Ilala, Dar es Salaam", "Market trader", 1500, ["sh_1"], 210],
      ["c_2", "Faith Achieng", "+255 785 011 331", "faith.achieng@gmail.com", "ID-884211", "9 Uhuru Road, Ilala, Dar es Salaam", "Primary school teacher", 900, ["sh_1"], 190],
      ["c_3", "Samuel Kiptoo", "+255 758 011 448", "samuel.kiptoo@gmail.com", "ID-884212", "31 Samora Avenue, Ilala, Dar es Salaam", "Boda boda operator", 800, ["sh_1"], 150],
      ["c_4", "Halima Noor", "+255 768 011 555", "halima.noor@gmail.com", "ID-884213", "7 Nyerere Road, Arusha Urban, Arusha", "Tailor", 1200, ["sh_1"], 260],
      ["c_5", "John Mutua", "+255 715 011 662", "john.mutua@gmail.com", "ID-884214", "23 Ali Hassan Mwinyi Road, Arusha Urban, Arusha", "Building contractor", 2000, ["sh_1"], 310],
      ["c_6", "Zawadi Auma", "+255 754 011 779", "zawadi.auma@gmail.com", "ID-884215", "2 Mirambo Street, Ilala, Dar es Salaam", "Café owner", 700, ["sh_1"], 140],
      ["c_7", "Kevin Ochieng", "+255 762 011 886", "kevin.ochieng@gmail.com", "ID-884216", "18 Msimbazi Street, Ilala, Dar es Salaam", "Delivery rider", 1000, ["sh_1"], 170],
      ["c_8", "Rehema Said", "+255 784 011 993", "rehema.said@gmail.com", "ID-884217", "40 Kivukoni Road, Tanga City, Tanga", "Boutique owner", 2500, ["sh_1"], 200],
      ["c_9", "Peter Kamau", "+255 765 012 000", "peter.kamau@gmail.com", "ID-884218", "5 Kenyatta Road, Arusha Urban, Arusha", "Farmer", 1100, ["sh_2"], 180],
      ["c_10", "Esther Nyambura", "+255 785 012 117", "esther.nyambura@gmail.com", "ID-884219", "12 Nyerere Road, Arusha Urban, Arusha", "Restaurant owner", 1800, ["sh_2"], 230],
      ["c_11", "Yusuf Ali", "+255 758 012 224", "yusuf.ali@gmail.com", "ID-884220", "27 Bibi Titi Mohamed Street, Arusha Urban, Arusha", "Shopkeeper", 1400, ["sh_2"], 120],
      ["c_12", "Lucy Wambui", "+255 768 012 331", "lucy.wambui@gmail.com", "ID-884221", "8 Samora Avenue, Ilala, Dar es Salaam", "Hairstylist", 1600, ["sh_3"], 260],
      ["c_13", "Mark Odhiambo", "+255 715 012 448", "mark.odhiambo@gmail.com", "ID-884222", "19 Mirambo Street, Ilala, Dar es Salaam", "Barber", 850, ["sh_3"], 145],
      ["c_14", "Sarah Njoki", "+255 754 012 555", "sarah.njoki@gmail.com", "ID-884223", "11 Ali Hassan Mwinyi Road, Arusha Urban, Arusha", "Carpenter", 2200, ["sh_4"], 200],
      ["c_15", "Tunde Adeyemi", "+255 762 012 662", "tunde.adeyemi@gmail.com", "ID-884224", "3 Msimbazi Street, Ilala, Dar es Salaam", "Fashion designer", 1900, ["sh_5"], 175],
      ["c_16", "Bilal Hassan", "+255 784 012 779", "bilal.hassan@gmail.com", "ID-884225", "22 Mirambo Street, Ilala, Dar es Salaam", "Photographer", 1200, ["sh_5"], 160],
      ["c_17", "Naomi Chebet", "+255 765 012 886", "naomi.chebet@gmail.com", "ID-884226", "14 Bibi Titi Mohamed Street, Arusha Urban, Arusha", "Accountant", 2600, ["sh_6"], 190],
      ["c_18", "Collins Wekesa", "+255 785 012 993", "collins.wekesa@gmail.com", "ID-884227", "6 Kivukoni Road, Tanga City, Tanga", "Music producer", 3000, ["sh_6"], 220],
      ["c_19", "Aisha Mohamed", "+255 758 013 000", "aisha.mohamed@gmail.com", "ID-884228", "9 Mirambo Street, Ilala, Dar es Salaam", "Home caterer", 950, ["sh_7"], 130],
      ["c_20", "Brian Kimani", "+255 768 013 117", "brian.kimani@gmail.com", "ID-884229", "3 Kenyatta Road, Arusha Urban, Arusha", "Student", 600, ["sh_8"], 100],
      ["c_21", "Winnie Atieno", "+255 715 013 224", "winnie.atieno@gmail.com", "ID-884230", "16 Nyerere Road, Arusha Urban, Arusha", "Food vendor", 850, ["sh_10"], 80],
      ["c_22", "David Maina", "+255 754 013 331", "david.maina@gmail.com", "ID-884231", "28 Samora Avenue, Ilala, Dar es Salaam", "Chef", 1300, ["sh_10"], 70],
      ["c_23", "Fatuma Ali", "+255 762 013 448", "fatuma.ali@gmail.com", "ID-884232", "5 Uhuru Road, Ilala, Dar es Salaam", "Nurse", 1700, ["sh_1"], 165],
      ["c_24", "George Ouma", "+255 784 013 555", "george.ouma@gmail.com", "ID-884233", "21 Msimbazi Street, Ilala, Dar es Salaam", "Mechanic", 1200, ["sh_1"], 90],
      ["c_25", "Joyce Muthoni", "+255 765 013 662", "joyce.muthoni@gmail.com", "ID-884234", "7 Uhuru Road, Ilala, Dar es Salaam", "Boutique owner", 1500, ["sh_1"], 120],
      ["c_26", "Ibrahim Yusuf", "+255 785 013 779", "ibrahim.yusuf@gmail.com", "ID-884235", "33 Ali Hassan Mwinyi Road, Arusha Urban, Arusha", "Hardware trader", 1100, ["sh_1"], 200]
    ];

    var customers = customerSeeds.map(function (c) {
      return {
        id: c[0], name: c[1], phone: c[2], email: c[3], nationalId: c[4],
        address: c[5], occupation: c[6], creditLimit: c[7], shopIds: c[8].slice(),
        joinedAt: D.daysAgo(c[9]), status: "active",
        userId: c[0] === "c_1" ? "u_cust1" : null,
        notes: ""
      };
    });

    /* Applications ------------------------------------------------------ */
    var ownerOf = {
      sh_1: "Amina Yusuf", sh_2: "Grace Bello", sh_3: "Linda Adeyemi", sh_4: "Robert Mwangi",
      sh_5: "Sofia Njoroge", sh_6: "Ahmed Khan", sh_7: "Clara Mensah", sh_8: "Paul Otieno",
      sh_9: "Nadia Bello", sh_10: "Asha Mohamed"
    };

    var appSeeds = [
      { ref: "APP-2041", shop: "sh_1", cust: "c_2", type: "goods", items: goods([["Rice 25kg", 1, 72], ["Cooking oil 5L", 2, 30], ["Sugar 10kg", 1, 22], ["Maize flour 10kg", 3, 19]]), term: 3, status: "pending", created: 2, purpose: "Monthly household restock" },
      { ref: "APP-2042", shop: "sh_1", cust: "c_3", type: "cash", amount: 800, term: 3, status: "pending", created: 1, purpose: "Motorcycle spare parts restock" },
      { ref: "APP-2043", shop: "sh_1", cust: "c_1", type: "cash", amount: 650, term: 3, status: "approved", created: 10, decided: 8, purpose: "School fees balance" },
      { ref: "APP-2044", shop: "sh_1", cust: "c_4", type: "goods", items: goods([["Gas cooker", 1, 210], ["Gas cylinder", 1, 85], ["Delivery", 1, 15]]), term: 2, status: "approved", created: 6, decided: 5, purpose: "Kitchen upgrade for tailoring business" },
      { ref: "APP-2045", shop: "sh_1", cust: "c_5", type: "goods", items: goods([["Cement 50kg", 20, 12], ["Wall paint 20L", 6, 22], ["Brush set", 1, 35], ["Safety boots", 1, 55], ["Sandpaper pack", 3, 6], ["Toolbox", 1, 60]]), term: 3, status: "disbursed", created: 25, decided: 24, issued: 20, purpose: "Contractor project materials" },
      { ref: "APP-2046", shop: "sh_1", cust: "c_6", type: "cash", amount: 300, term: 2, status: "rejected", created: 18, decided: 17, reason: "Limited repayment history with this shop.", purpose: "Café equipment repair" },
      { ref: "APP-2047", shop: "sh_1", cust: "c_7", type: "goods", items: goods([["Bicycle", 1, 480], ["Helmet", 1, 60], ["Lock", 1, 35], ["Pump", 1, 25]]), term: 3, status: "disbursed", created: 80, decided: 79, issued: 75, purpose: "Delivery transport" },
      { ref: "APP-2048", shop: "sh_1", cust: "c_8", type: "cash", amount: 1200, term: 6, status: "pending", created: 0.2, purpose: "Boutique stock expansion" },
      { ref: "APP-2049", shop: "sh_1", cust: "c_1", type: "goods", items: goods([["Mattress", 1, 320], ["Bedsheets", 1, 45], ["Pillows", 2, 25]]), term: 3, status: "disbursed", created: 100, decided: 99, issued: 95, purpose: "Home furnishing" },
      { ref: "APP-2050", shop: "sh_1", cust: "c_1", type: "cash", amount: 500, term: 2, status: "rejected", created: 33, decided: 32, reason: "Debt-to-income ratio above shop policy.", purpose: "Consolidate personal bills" },
      { ref: "APP-2051", shop: "sh_1", cust: "c_1", type: "goods", items: goods([["Office desk", 1, 240], ["Office chair", 1, 120], ["Desk lamp", 1, 35], ["Stationery bundle", 1, 45]]), term: 3, status: "pending", created: 3, purpose: "Home office setup" },
      { ref: "APP-2052", shop: "sh_1", cust: "c_1", type: "cash", amount: 500, term: 6, status: "disbursed", created: 50, decided: 49, issued: 45, purpose: "Working capital for market stall" },
      { ref: "APP-2053", shop: "sh_1", cust: "c_23", type: "goods", items: goods([["Refrigerator 180L", 1, 620], ["Voltage stabilizer", 1, 80]]), term: 3, status: "disbursed", created: 25, decided: 24, issued: 20, purpose: "Home appliance" },
      { ref: "APP-2054", shop: "sh_1", cust: "c_26", type: "cash", amount: 350, term: 2, status: "disbursed", created: 25, decided: 24, issued: 20, purpose: "Hardware stock top-up" },
      { ref: "APP-2055", shop: "sh_1", cust: "c_4", type: "goods", items: goods([["Mattress", 1, 275], ["Bedsheets", 1, 40]]), term: 2, status: "disbursed", created: 37, decided: 36, issued: 32, purpose: "Bedroom refresh" },
      { ref: "APP-2056", shop: "sh_1", cust: "c_2", type: "cash", amount: 320, term: 2, status: "disbursed", created: 67, decided: 66, issued: 62, purpose: "Emergency travel" },

      { ref: "APP-2057", shop: "sh_2", cust: "c_9", type: "goods", items: goods([["Produce scale", 1, 120], ["Display crates", 6, 18], ["Packaging rolls", 3, 15]]), term: 2, status: "pending", created: 2, purpose: "Market stall equipment" },
      { ref: "APP-2058", shop: "sh_2", cust: "c_10", type: "cash", amount: 700, term: 4, status: "disbursed", created: 30, decided: 29, issued: 25, purpose: "Restaurant expansion" },
      { ref: "APP-2059", shop: "sh_2", cust: "c_11", type: "goods", items: goods([["Display shelving", 1, 280], ["Price tags", 1, 30], ["Shopping baskets", 4, 25]]), term: 2, status: "rejected", created: 12, decided: 11, reason: "Insufficient documentation for the requested limit.", purpose: "Shop fit-out" },
      { ref: "APP-2060", shop: "sh_2", cust: "c_9", type: "goods", items: goods([["Deep freezer", 1, 280], ["Crates", 6, 10]]), term: 2, status: "disbursed", created: 55, decided: 54, issued: 50, purpose: "Cold storage for produce" },

      { ref: "APP-2061", shop: "sh_3", cust: "c_12", type: "goods", items: goods([["Salon chair", 1, 260], ["Hair dryer", 1, 180], ["Products bundle", 1, 140]]), term: 3, status: "approved", created: 5, decided: 4, purpose: "Salon equipment upgrade" },
      { ref: "APP-2062", shop: "sh_3", cust: "c_13", type: "cash", amount: 450, term: 3, status: "disbursed", created: 20, decided: 19, issued: 15, purpose: "Barber chair and tools" },

      { ref: "APP-2063", shop: "sh_4", cust: "c_14", type: "goods", items: goods([["Drill set", 1, 180], ["Aluminium ladder", 1, 140], ["Timber bundle", 1, 240], ["Fixings", 1, 90]]), term: 3, status: "pending", created: 3, purpose: "Workshop tools" },

      { ref: "APP-2064", shop: "sh_5", cust: "c_15", type: "goods", items: goods([["Sewing machine", 1, 340], ["Fabric rolls", 5, 52], ["Threads", 10, 6]]), term: 3, status: "approved", created: 7, decided: 6, purpose: "Atelier expansion" },
      { ref: "APP-2065", shop: "sh_5", cust: "c_16", type: "cash", amount: 600, term: 3, status: "disbursed", created: 22, decided: 21, issued: 18, purpose: "Studio lighting kit" },

      { ref: "APP-2066", shop: "sh_6", cust: "c_17", type: "goods", items: goods([["Laptop", 1, 850], ["Printer", 1, 260], ["Router", 1, 90]]), term: 4, status: "pending", created: 1, purpose: "Home office hardware" },
      { ref: "APP-2067", shop: "sh_6", cust: "c_18", type: "cash", amount: 900, term: 4, status: "disbursed", created: 40, decided: 39, issued: 35, purpose: "Recording equipment" },

      { ref: "APP-2068", shop: "sh_7", cust: "c_19", type: "goods", items: goods([["Coffee grinder", 1, 180], ["Cups", 24, 2], ["Coffee beans 5kg", 1, 120]]), term: 2, status: "disbursed", created: 75, decided: 74, issued: 70, purpose: "Catering starter kit" },

      { ref: "APP-2069", shop: "sh_8", cust: "c_20", type: "goods", items: goods([["Textbook bundle", 1, 140], ["Study shelving", 1, 90]]), term: 2, status: "approved", created: 4, decided: 3, purpose: "School term preparation" },

      { ref: "APP-2070", shop: "sh_10", cust: "c_21", type: "cash", amount: 380, term: 2, status: "pending", created: 0.25, purpose: "Food stall supplies" },
      { ref: "APP-2071", shop: "sh_10", cust: "c_22", type: "goods", items: goods([["Cookware set", 1, 160], ["Utensil set", 1, 55], ["Storage jars", 3, 15]]), term: 2, status: "disbursed", created: 16, decided: 15, issued: 12, purpose: "Kitchen equipment" }
    ];

    var apps = appSeeds.map(function (a, index) {
      var amount = a.type === "goods" ? itemsTotal(a.items) : a.amount;
      var decidedAt = a.decided != null ? stamp(a.decided) : null;
      var issuedAt = a.issued != null ? stamp(a.issued) : null;
      return {
        id: "app_" + (index + 1),
        ref: a.ref,
        shopId: a.shop,
        customerId: a.cust,
        type: a.type,
        amount: amount,
        termMonths: a.term,
        interestRate: (shops.find(function (s) { return s.id === a.shop; }) || { terms: { rate: 12 } }).terms.rate,
        purpose: a.purpose,
        items: a.items || null,
        channel: index % 3 === 0 ? "In shop" : "Customer portal",
        status: a.status,
        createdAt: a.created != null ? stamp(a.created) : stamp(1),
        decidedAt: decidedAt,
        decisionNote: a.reason || "",
        reviewedBy: ["approved", "rejected", "disbursed"].indexOf(a.status) >= 0 ? ownerOf[a.shop] : "",
        issuedAt: issuedAt,
        dueDate: issuedAt ? SC.addMonths(SC.iso(issuedAt), a.term) : null
      };
    });

    /* Credit accounts --------------------------------------------------- */
    function findApp(ref) { return apps.find(function (a) { return a.ref === ref; }); }

    var accountSeeds = [
      { ref: "ACC-3041", app: "APP-2049", started: 95, status: "closed", nextDue: null, payments: [[150, 80, "cash"], [150, 60, "mobile"], [127.45, 35, "cash"]] },
      { ref: "ACC-3042", app: "APP-2052", started: 45, status: "active", nextDue: 15, payments: [[90, 30, "mobile"], [90, 5, "cash"]] },
      { ref: "ACC-3043", app: "APP-2047", started: 75, status: "overdue", nextDue: -12, payments: [[150, 60, "cash"]] },
      { ref: "ACC-3044", app: "APP-2045", started: 20, status: "active", nextDue: 10, payments: [[180, 8, "mobile"]] },
      { ref: "ACC-3045", app: "APP-2054", started: 20, status: "active", nextDue: 10, payments: [[80, 5, "cash"]] },
      { ref: "ACC-3046", app: "APP-2055", started: 32, status: "active", nextDue: 18, payments: [[100, 10, "cash"]] },
      { ref: "ACC-3047", app: "APP-2056", started: 62, status: "overdue", nextDue: -2, payments: [[120, 40, "mobile"]] },
      { ref: "ACC-3048", app: "APP-2053", started: 20, status: "active", nextDue: 10, payments: [] },
      { ref: "ACC-3049", app: "APP-2058", started: 25, status: "active", nextDue: 20, payments: [[200, 10, "bank"]] },
      { ref: "ACC-3050", app: "APP-2060", started: 50, status: "overdue", nextDue: -5, payments: [[80, 20, "cash"]] },
      { ref: "ACC-3051", app: "APP-2062", started: 15, status: "active", nextDue: 25, payments: [[150, 4, "mobile"]] },
      { ref: "ACC-3052", app: "APP-2065", started: 18, status: "active", nextDue: 12, payments: [[150, 3, "cash"]] },
      { ref: "ACC-3053", app: "APP-2067", started: 35, status: "active", nextDue: 15, payments: [[200, 10, "bank"]] },
      { ref: "ACC-3054", app: "APP-2068", started: 70, status: "closed", nextDue: null, payments: [[180, 55, "cash"], [174.96, 34, "mobile"]] },
      { ref: "ACC-3055", app: "APP-2071", started: 12, status: "active", nextDue: 18, payments: [] }
    ];

    var repayments = [];
    var receipts = [];
    var payCounter = 6001;
    var receiptCounter = 7001;
    var attByShop = {
      sh_1: "Grace Njeri", sh_2: "Brian Otieno", sh_3: "Tunde Bakare",
      sh_4: "Robert Mwangi", sh_5: "Sofia Njoroge", sh_6: "Ahmed Khan",
      sh_7: "Clara Mensah", sh_8: "Paul Otieno", sh_9: "Nadia Bello", sh_10: "Asha Mohamed"
    };

    var accounts = accountSeeds.map(function (seed, index) {
      var app = findApp(seed.app);
      var shop = shops.find(function (s) { return s.id === app.shopId; });
      var customer = customers.find(function (c) { return c.id === app.customerId; });
      var total = SC.finance.totalPayable(app.amount, app.interestRate, app.termMonths);
      var paid = SC.sum(seed.payments, function (p) { return p[0]; });
      var startDate = D.daysAgo(seed.started);
      var account = {
        id: "acct_" + (index + 1),
        ref: seed.ref,
        applicationId: app.id,
        shopId: app.shopId,
        customerId: app.customerId,
        type: app.type,
        principal: app.amount,
        interestRate: app.interestRate,
        termMonths: app.termMonths,
        totalPayable: total,
        amountPaid: SC.round2(paid),
        balance: SC.round2(total - paid),
        startDate: startDate,
        dueDate: SC.addMonths(startDate, app.termMonths),
        nextDueDate: seed.nextDue == null ? null : (seed.nextDue < 0 ? D.daysAgo(Math.abs(seed.nextDue)) : D.daysFromNow(seed.nextDue)),
        status: seed.status,
        items: app.items,
        purpose: app.purpose,
        issuedBy: attByShop[app.shopId],
        issuedAt: app.issuedAt || stamp(seed.started),
        notes: ""
      };

      seed.payments.forEach(function (p, pIndex) {
        var amount = p[0];
        var principalPortion = SC.round2(amount * (app.amount / total));
        var interestPortion = SC.round2(amount - principalPortion);
        var date = D.daysAgo(p[1]);
        var payId = "pay_" + (payCounter - 6000);
        var recId = "rcpt_" + (receiptCounter - 7000);
        var payRef = "PAY-" + payCounter;
        var recRef = "RCT-" + receiptCounter;
        var method = p[2];
        repayments.push({
          id: payId, ref: payRef, accountId: account.id, customerId: account.customerId,
          shopId: account.shopId, amount: amount, principalPortion: principalPortion,
          interestPortion: interestPortion, method: method, date: date,
          recordedBy: attByShop[account.shopId], note: "",
          receiptId: recId
        });
        receipts.push({
          id: recId, ref: recRef, repaymentId: payId, accountId: account.id,
          customerId: account.customerId, shopId: account.shopId, amount: amount,
          method: method, date: date, issuedBy: attByShop[account.shopId],
          issuedTo: customer.name, balanceAfter: SC.round2(total - SC.sum(seed.payments.slice(0, pIndex + 1), function (x) { return x[0]; }))
        });
        payCounter++;
        receiptCounter++;
      });

      return account;
    });

    /* Notifications ----------------------------------------------------- */
    var notifications = [
      {
        id: "n_1", audience: "shop", shopId: "sh_1", title: "New credit application",
        body: "Faith Achieng submitted a goods credit request worth TZS 211.00 for review.",
        type: "info", icon: "fa-file-signature", read: false, date: at(0, 8, 20),
        href: "shop/application-details.html?id=app_1"
      },
      {
        id: "n_2", audience: "shop", shopId: "sh_1", title: "Repayment received",
        body: "TZS 180.00 was recorded against ACC-3044 for John Mutua.",
        type: "success", icon: "fa-hand-holding-dollar", read: true, date: at(1, 14, 5),
        href: "shop/credit-details.html?id=acct_4"
      },
      {
        id: "n_3", audience: "shop", shopId: "sh_1", title: "Account 12 days overdue",
        body: "Kevin Ochieng's goods credit balance of TZS 468.00 needs follow-up.",
        type: "danger", icon: "fa-triangle-exclamation", read: false, date: at(0, 9, 10),
        href: "shop/overdue.html"
      },
      {
        id: "n_4", audience: "user", userId: "u_cust1", title: "Your application was approved",
        body: "The TZS 650.00 cash loan from Mwangaza General Store is approved. Visit the shop to collect.",
        type: "success", icon: "fa-circle-check", read: false, date: at(8, 11, 30),
        href: "customer/application-details.html?id=app_3"
      },
      {
        id: "n_5", audience: "user", userId: "u_cust1", title: "Payment received",
        body: "We received TZS 90.00 towards your active cash loan. Thank you.",
        type: "success", icon: "fa-receipt", read: true, date: at(5, 16, 12),
        href: "customer/credit-details.html?id=acct_2"
      },
      {
        id: "n_6", audience: "user", userId: "u_cust1", title: "Application under review",
        body: "Your TZS 440.00 goods credit application is being reviewed by the shop.",
        type: "info", icon: "fa-magnifying-glass", read: false, date: at(3, 9, 40),
        href: "customer/application-details.html?id=app_11"
      },
      {
        id: "n_7", audience: "admin", title: "New shop registered",
        body: "Bloom & Co. Boutique completed onboarding and joined the platform.",
        type: "info", icon: "fa-store", read: false, date: at(1, 10, 15),
        href: "admin/shops.html?id=sh_5"
      },
      {
        id: "n_8", audience: "admin", title: "Shop suspended",
        body: "Urban Threads was suspended pending ownership verification.",
        type: "warning", icon: "fa-ban", read: true, date: at(4, 13, 0),
        href: "admin/shops.html?id=sh_9"
      },
      {
        id: "n_9", audience: "shop", shopId: "sh_1", title: "Attendant added",
        body: "Mercy Wanjiku now has access to the credit desk at Mwangaza General Store.",
        type: "info", icon: "fa-user-plus", read: true, date: at(12, 9, 25),
        href: "shop/attendants.html"
      },
      {
        id: "n_10", audience: "user", userId: "u_cust1", title: "Receipt ready",
        body: "Receipt RCT-7002 for TZS 90.00 is available to view and print.",
        type: "info", icon: "fa-receipt", read: true, date: at(5, 16, 20),
        href: "customer/receipts.html"
      },
      {
        id: "n_11", audience: "shop", shopId: "sh_1", title: "New credit application",
        body: "Samuel Kiptoo requested a TZS 800.00 cash loan over 3 months.",
        type: "info", icon: "fa-file-signature", read: false, date: at(1, 7, 50),
        href: "shop/application-details.html?id=app_2"
      },
      {
        id: "n_12", audience: "admin", title: "Monthly platform report ready",
        body: "The November portfolio, collection and overdue report is ready.",
        type: "info", icon: "fa-chart-pie", read: false, date: at(0, 6, 45),
        href: "admin/reports.html"
      },
      {
        id: "n_13", audience: "user", userId: "u_cust1", title: "Upcoming installment",
        body: "Your next installment of TZS 90.00 on ACC-3042 is due in 15 days.",
        type: "warning", icon: "fa-calendar-day", read: false, date: at(1, 8, 0),
        href: "customer/credit-details.html?id=acct_2"
      },
      {
        id: "n_14", audience: "shop", shopId: "sh_1", title: "Overdue portfolio increased",
        body: "Two accounts are now past their installment due date. Review the overdue book.",
        type: "warning", icon: "fa-triangle-exclamation", read: false, date: at(0, 7, 30),
        href: "shop/overdue.html"
      }
    ];

    /* Activity logs ----------------------------------------------------- */
    var logSeeds = [
      ["Amina Yusuf", "shop", "Approved application APP-2043", "Cash loan of TZS 650.00 approved for Daniel Mwangi.", "application", 8, "sh_1"],
      ["Amina Yusuf", "shop", "Rejected application APP-2046", "Reason: limited repayment history.", "application", 17, "sh_1"],
      ["Grace Njeri", "attendant", "Issued credit ACC-3047", "Cash loan of TZS 320.00 disbursed to Faith Achieng.", "account", 62, "sh_1"],
      ["Grace Njeri", "attendant", "Recorded repayment PAY-6010", "TZS 80.00 cash received for ACC-3045.", "repayment", 5, "sh_1"],
      ["Grace Njeri", "attendant", "Recorded repayment PAY-6004", "TZS 90.00 mobile money received for ACC-3042.", "repayment", 5, "sh_1"],
      ["Amina Yusuf", "shop", "Approved application APP-2044", "Goods credit of TZS 310.00 approved for Halima Noor.", "application", 5, "sh_1"],
      ["Grace Njeri", "attendant", "Recorded repayment PAY-6007", "TZS 120.00 mobile money received for ACC-3047.", "repayment", 40, "sh_1"],
      ["Amina Yusuf", "shop", "Added attendant Mercy Wanjiku", "Invited to the Mwangaza credit desk.", "user", 12, "sh_1"],
      ["Peter Okafor", "admin", "Suspended shop Urban Threads", "Pending ownership verification.", "shop", 4, ""],
      ["Grace Bello", "shop", "Approved application APP-2058", "Cash loan of TZS 700.00 approved for Esther Nyambura.", "application", 29, "sh_2"],
      ["Brian Otieno", "attendant", "Recorded repayment PAY-6011", "TZS 200.00 bank transfer received for ACC-3049.", "repayment", 10, "sh_2"],
      ["Linda Adeyemi", "shop", "Issued credit ACC-3051", "Cash loan of TZS 450.00 disbursed to Mark Odhiambo.", "account", 15, "sh_3"],
      ["Linda Adeyemi", "shop", "Approved application APP-2061", "Goods credit of TZS 580.00 approved for Lucy Wambui.", "application", 4, "sh_3"],
      ["Peter Okafor", "admin", "Reviewed monthly report", "Platform collections up 12.4% month on month.", "system", 2, ""],
      ["Peter Okafor", "admin", "Approved shop registration", "Mama Asha Kitchen Supplies verified.", "shop", 88, ""],
      ["Sofia Njoroge", "shop", "Issued credit ACC-3052", "Cash loan of TZS 600.00 disbursed to Bilal Hassan.", "account", 18, "sh_5"],
      ["Ahmed Khan", "shop", "Issued credit ACC-3053", "Cash loan of TZS 900.00 disbursed to Collins Wekesa.", "account", 35, "sh_6"],
      ["Clara Mensah", "shop", "Closed credit account ACC-3054", "Final installment received. Account settled.", "account", 34, "sh_7"],
      ["Paul Otieno", "shop", "Approved application APP-2069", "Goods credit of TZS 230.00 approved for Brian Kimani.", "application", 3, "sh_8"],
      ["Asha Mohamed", "shop", "Issued credit ACC-3055", "Goods credit of TZS 260.00 issued to David Maina.", "account", 12, "sh_10"],
      ["Grace Njeri", "attendant", "Sent overdue reminder", "Reminder sent to Kevin Ochieng for ACC-3043.", "system", 1, "sh_1"],
      ["Peter Okafor", "admin", "Updated platform settings", "Default interest reference set to 12% per annum.", "system", 6, ""]
    ];
    var logs = logSeeds.map(function (l, i) {
      return {
        id: "log_" + (i + 1),
        actorName: l[0], actorRole: l[1], action: l[2], detail: l[3],
        type: l[4], date: stamp(l[5]), shopId: l[6] || ""
      };
    });

    /* Settings ---------------------------------------------------------- */
    var settings = {
      platform: {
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
      },
      shops: {
        sh_1: { defaultRate: 12, graceDays: 3, autoReminders: true, smsAlerts: true, emailReceipts: true, maxLimit: 5000 },
        sh_2: { defaultRate: 10, graceDays: 5, autoReminders: true, smsAlerts: false, emailReceipts: true, maxLimit: 3000 },
        sh_5: { defaultRate: 13, graceDays: 3, autoReminders: true, smsAlerts: true, emailReceipts: false, maxLimit: 3500 }
      }
    };

    return {
      version: 1,
      seededAt: new Date().toISOString(),
      users: users,
      shops: shops,
      customers: customers,
      applications: apps,
      accounts: accounts,
      repayments: repayments,
      receipts: receipts,
      notifications: notifications,
      logs: logs,
      settings: settings
    };
  };
})();
