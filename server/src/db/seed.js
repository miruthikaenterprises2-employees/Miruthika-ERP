const { getDb, transaction } = require('./connection');
const { DEFAULT_TERMS } = require('./constants-seed-terms');
const { todayISO, shiftDateISO } = require('../utils/helpers');
const { makeServicePosterSVG } = require('../utils/placeholderImage');
const { nextDocumentNumber } = require('../utils/numbering');

const CATEGORIES = [
  ['Digital Marketing', 'SEO, social media ads, Google Ads and online growth campaigns'],
  ['Product Photography', 'Professional e-commerce, catalogue and commercial product photo shoots'],
  ['Product Videography', 'High-quality product showcase and commercial product videos'],
  ['Camera Shooting', 'Event, indoor and outdoor professional camera shooting services'],
  ['Video Editing', 'Professional video editing, colour grading, sound mix and motion graphics'],
  ['Reels Creation', 'Trendy Instagram reels and YouTube shorts that attract customers'],
  ['Social Media Content Creation', 'Monthly social media posters, carousels, stories and content calendars'],
  ['Promotional Video', 'Brand story, corporate profile and offer promotional videos'],
  ['Advertisement Design', 'Posters, banners, pamphlets, brochures, flex and standee designs'],
  ['Other Services', 'Custom branding and tailor-made advertising solutions'],
];

// [name, categoryName, pricingType, price, moq, description, features[], notes, status]
const SERVICES = [
  [
    'Social Media Marketing (Monthly Package)',
    'Digital Marketing',
    'starting_from',
    15000,
    1,
    'Complete monthly social media management to build your brand presence and generate quality leads on Facebook and Instagram.',
    ['12–15 creative posts per month', 'Page management & hashtag strategy', 'Audience engagement & follower growth', 'Monthly performance & leads report'],
    'Meta / Google ad spend is charged separately based on your target audience.',
    'active',
  ],
  [
    'Google & Meta Ads Campaign Management',
    'Digital Marketing',
    'starting_from',
    8500,
    1,
    'Targeted lead generation and sales campaigns on Google Search and Meta platforms with continuous optimization.',
    ['Campaign setup & precise audience targeting', 'Ad creatives & persuasive ad copy', 'Conversion & WhatsApp lead tracking', 'Weekly optimization & transparent reports'],
    'Recommended minimum ad budget: ₹10,000 per month (paid directly to the ad platform).',
    'active',
  ],
  [
    'Product Photography (20 Products Pack)',
    'Product Photography',
    'fixed',
    6000,
    20,
    'Professional studio product photography package for catalogues, brochures and online stores.',
    ['High-resolution retouched images', 'Up to 3 angles per product', 'Basic background cleanup included', 'Delivery within 3 working days'],
    'Model shoot, props or advanced creative styling quoted separately.',
    'active',
  ],
  [
    'White Background E-commerce Product Shoot',
    'Product Photography',
    'starting_from',
    250,
    25,
    'Clean white-background product photos compliant with Amazon, Flipkart and online catalogue standards.',
    ['Marketplace guideline compliant', 'Pure white background removal', 'Colour correction & sharpening', 'Bulk discounts for 100+ products'],
    'Minimum 25 products per session.',
    'active',
  ],
  [
    'Product Videography (30–60 sec Commercial)',
    'Product Videography',
    'starting_from',
    12000,
    1,
    'Cinematic product showcase video highlighting features, textures and benefits to boost conversions.',
    ['Concept & storyboard planning', '4K product cinematography', 'Professional studio lighting setup', 'Music, titles & colour grading'],
    'Props, models and outdoor location charges extra if required.',
    'active',
  ],
  [
    'Camera Shooting (Half Day / 4 Hours)',
    'Camera Shooting',
    'starting_from',
    8000,
    1,
    'Professional camera crew for events, shop openings, factory shoots, interviews and commercial shoots.',
    ['Professional 4K camera & lens kit', 'Experienced cinematographer', 'Up to 4 hours continuous shooting', 'Raw footage handover included'],
    'Additional hours charged at ₹1,500 per hour.',
    'active',
  ],
  [
    'Professional Video Editing (Up to 5 Minutes)',
    'Video Editing',
    'fixed',
    3500,
    1,
    'Polished video editing that turns raw footage into an engaging, professional story.',
    ['Clean cuts, transitions & pacing', 'Colour correction & audio cleanup', 'Background music & titles', 'Up to 2 free revisions'],
    'Raw footage and logo files to be shared by the client.',
    'active',
  ],
  [
    'Instagram Reels Creation (Shoot + Edit)',
    'Reels Creation',
    'starting_from',
    2500,
    4,
    'Scroll-stopping Instagram reels planned, shot and edited to match current trends in your industry.',
    ['Trend-researched reel concepts', 'On-location shooting (up to 30 min per reel)', 'Trending audio, subtitles & motion text', 'Attractive reel cover design'],
    'Ideal for retail stores, salons, restaurants, real estate and service businesses.',
    'active',
  ],
  [
    'Social Media Content Pack (15 Posts + 5 Stories)',
    'Social Media Content Creation',
    'fixed',
    16500,
    1,
    'A month of ready-to-post branded content including festival greetings, offer creatives and stories.',
    ['15 custom-designed brand creatives', '5 matching Instagram / WhatsApp stories', 'Festival & special day post designs', 'Monthly content calendar planning'],
    'Brand logo, fonts and brand colours are incorporated in every design.',
    'active',
  ],
  [
    'Business Promotional Video (60–90 Seconds)',
    'Promotional Video',
    'starting_from',
    25000,
    1,
    'Complete promotional video for your brand, showroom or factory — perfect for websites, WhatsApp and ad campaigns.',
    ['Script writing & professional voiceover', 'HD/4K shooting with crew', 'Cinematic B-roll & location shots', 'Premium editing, graphics & sound mix'],
    'Includes one pre-production planning meeting at no extra cost.',
    'active',
  ],
  [
    'Offer Poster & Festival Greeting Design',
    'Advertisement Design',
    'fixed',
    1200,
    1,
    'Eye-catching offer posters and festival greeting designs that carry your brand identity.',
    ['Original custom creative layout', 'Brand logo & brand colours integrated', 'Print-ready PDF + social media JPG', '2 free minor revisions'],
    'Delivery within 24–48 hours after content confirmation.',
    'active',
  ],
  [
    'Pamphlet / Brochure Design (A4 Two-Side)',
    'Advertisement Design',
    'fixed',
    3000,
    1,
    'Professional A4 pamphlet or brochure design that presents your products and offers clearly.',
    ['Attractive front & back page layout', 'Product photo cleanup & placement', 'Print-ready CMYK PDF file', 'Source file available on request'],
    'Printing cost is separate and can be arranged on request.',
    'active',
  ],
  [
    'Custom Branding & Campaign Consultation',
    'Other Services',
    'custom_quote',
    0,
    1,
    'Have a unique idea? Get a tailor-made advertising package designed around your business goals and budget.',
    ['One-on-one brand requirement discussion', 'Custom package built around your budget', 'Multi-channel campaign plan', 'Flexible deliverables & timelines'],
    'Call us on 99407 51620 to discuss your custom requirement.',
    'active',
  ],
];

async function seedDatabase() {
  const db = getDb();
  const meta = (await db.prepare("SELECT value FROM app_meta WHERE key = 'seed_completed'").get());
  if (meta && meta.value === '1') return;

  const today = todayISO();

  (await transaction(async () => {
    const insertCategory = db.prepare('INSERT INTO categories (name, description) VALUES (?, ?)');
    const categoryIds = {};
    for (const [name, description] of CATEGORIES) {
      const res = (await insertCategory.run(name, description));
      categoryIds[name] = Number(res.lastInsertRowid);
    }

    const insertService = db.prepare(`
      INSERT INTO services (name, category_id, description, pricing_type, price, moq, image_data, image_mime, features, notes, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const serviceIds = {};
    for (let idx = 0; idx < SERVICES.length; idx++) {
      const s = SERVICES[idx];
      const [name, catName, pricingType, price, moq, description, features, notes, status] = s;
      const catId = categoryIds[catName];
      const svg = makeServicePosterSVG(name, catName, idx);
      const res = (await insertService.run(
        name,
        catId,
        description,
        pricingType,
        price,
        moq,
        svg,
        'image/svg+xml',
        features.join('\n'),
        notes,
        status
      ));
      serviceIds[name] = Number(res.lastInsertRowid);
    }

    // Sample advertisements
    const insertAd = db.prepare(`
      INSERT INTO advertisements (title, offer_details, discount_info, validity_date, terms_conditions)
      VALUES (?, ?, ?, ?, ?)
    `);
    const insertAdService = db.prepare(`
      INSERT INTO advertisement_services (advertisement_id, service_id, sort_order) VALUES (?, ?, ?)
    `);

    const ad1 = (await insertAd.run(
      'Grand Festival Offer — Digital Growth & Reels Combo',
      'Launch your festive season campaign with our all-in-one digital growth package. Get trendy reels, branded social media creatives and professional ad campaign management together at one special combo price.',
      'Flat 20% OFF on the total combo package + 1 Free Festival Offer Poster',
      shiftDateISO(today, 25),
      DEFAULT_TERMS
    ));
    const ad1Id = Number(ad1.lastInsertRowid);
    const ad1Services = [
      'Instagram Reels Creation (Shoot + Edit)',
      'Social Media Content Pack (15 Posts + 5 Stories)',
      'Google & Meta Ads Campaign Management',
      'Offer Poster & Festival Greeting Design',
    ];
    for (let i = 0; i < ad1Services.length; i++) {
      (await insertAdService.run(ad1Id, serviceIds[ad1Services[i]], i));
    }


    const ad2 = (await insertAd.run(
      'Product Launch Studio Package — Shoot, Video & Reels',
      'Everything your new product needs to look stunning online: studio product photography, a cinematic product showcase video and promotional reels ready to post.',
      'Special bundle savings: Free Offer Poster Design worth ₹1,200 with this package',
      shiftDateISO(today, 45),
      DEFAULT_TERMS
    ));
    const ad2Id = Number(ad2.lastInsertRowid);
    const ad2Services = [
      'Product Photography (20 Products Pack)',
      'Product Videography (30–60 sec Commercial)',
      'Instagram Reels Creation (Shoot + Edit)',
      'Offer Poster & Festival Greeting Design',
    ];
    for (let i = 0; i < ad2Services.length; i++) {
      (await insertAdService.run(ad2Id, serviceIds[ad2Services[i]], i));
    }

    // Sample customers
    const insertCustomer = db.prepare(`
      INSERT INTO customers (name, business_name, phone, whatsapp, location, email, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const customersSeed = [
      ['Ramesh Kumar', 'Sri Sakthi Textiles', '9842211122', '9842211122', 'Coimbatore', 'ramesh@srisakthi.example', 'Interested in monthly reels for textile shop'],
      ['Kavitha R', 'Kaveri Silks', '9845544455', '9845544455', 'Salem', 'contact@kaverisilks.example', 'Repeat customer — prefers weekend shoots'],
      ['Vikram Raj', 'VR Fitness Studio', '9848877788', '9848877788', 'Coimbatore', 'info@vrfitness.example', 'Requested monthly reel packages'],
      ['Arun Prasath', 'FreshBake Bakery', '9844433344', '9844433344', 'Erode', '', 'Wants birthday cake reel videos'],
    ];
    const customerIds = {};
    for (const c of customersSeed) {
      const res = (await insertCustomer.run(...c));
      customerIds[c[2]] = Number(res.lastInsertRowid);
    }

    // Sample enquiries
    const insertEnquiry = db.prepare(`
      INSERT INTO enquiries
        (customer_name, business_name, phone, whatsapp, service_id, interested_service_name, location, budget, requirements, enquiry_date, status, next_follow_up_date, customer_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertFollowup = db.prepare(`
      INSERT INTO enquiry_followups (enquiry_id, note, status, next_follow_up_date) VALUES (?, ?, ?, ?)
    `);

    const enquiriesSeed = [
      {
        name: 'Ramesh Kumar', biz: 'Sri Sakthi Textiles', phone: '9842211122', service: 'Instagram Reels Creation (Shoot + Edit)',
        loc: 'Coimbatore', budget: 20000, req: 'Need 4 reels per month for new cotton saree arrivals and festival offers.',
        date: today, status: 'New', nextDate: today, notes: [],
      },
      {
        name: 'Priya Sharma', biz: 'Glow Beauty Salon', phone: '9843322233', service: 'Social Media Content Pack (15 Posts + 5 Stories)',
        loc: 'Tiruppur', budget: 18000, req: 'Monthly posters for bridal packages, skincare offers and festival greetings.',
        date: shiftDateISO(today, -1), status: 'Contacted', nextDate: shiftDateISO(today, 2),
        notes: [['Called customer and explained monthly content pack deliverables.', 'Contacted', shiftDateISO(today, 2)]],
      },
      {
        name: 'Arun Prasath', biz: 'FreshBake Bakery', phone: '9844433344', service: 'Social Media Marketing (Monthly Package)',
        loc: 'Erode', budget: 15000, req: 'Want local online orders for custom cakes and bakery combos.',
        date: shiftDateISO(today, -3), status: 'Follow-up', nextDate: today,
        notes: [
          ['Introductory call completed. Shared company portfolio on WhatsApp.', 'Contacted', shiftDateISO(today, -2)],
          ['Customer asked for a sample content calendar; to follow up with cake reel pricing.', 'Follow-up', today],
        ],
      },
      {
        name: 'Kavitha R', biz: 'Kaveri Silks', phone: '9845544455', service: 'Product Photography (20 Products Pack)',
        loc: 'Salem', budget: 25000, req: 'Catalogue shoot for 30 silk saree designs plus launch reels.',
        date: shiftDateISO(today, -6), status: 'Converted', nextDate: '',
        notes: [['Quotation accepted by customer. Advance payment received.', 'Converted', '']],
      },
      {
        name: 'Senthil Nathan', biz: 'Sri Krishna Jewellers', phone: '9846655566', service: 'Business Promotional Video (60–90 Seconds)',
        loc: 'Madurai', budget: 50000, req: 'Showroom brand film for anniversary celebration campaign.',
        date: today, status: 'New', nextDate: shiftDateISO(today, 1), notes: [],
      },
      {
        name: 'Meena Krishnan', biz: 'Little Steps Kids Wear', phone: '9847766677', service: 'Pamphlet / Brochure Design (A4 Two-Side)',
        loc: 'Coimbatore', budget: 5000, req: 'Season sale pamphlet design enquiry; decided to postpone to next season.',
        date: shiftDateISO(today, -15), status: 'Closed', nextDate: '',
        notes: [['Customer closed enquiry for this season; keep in touch for festive offers.', 'Closed', '']],
      },
      {
        name: 'Vikram Raj', biz: 'VR Fitness Studio', phone: '9848877788', service: 'Instagram Reels Creation (Shoot + Edit)',
        loc: 'Coimbatore', budget: 25000, req: 'Transformation reels and trainer workout tips reels, 8 reels per month.',
        date: shiftDateISO(today, -4), status: 'Follow-up', nextDate: shiftDateISO(today, -1),
        notes: [['Sent 8-reel gym package estimate on WhatsApp. Awaiting confirmation from owner.', 'Follow-up', shiftDateISO(today, -1)]],
      },
      {
        name: 'Deepika M', biz: 'Anandha Sweets', phone: '9849988899', service: 'Offer Poster & Festival Greeting Design',
        loc: 'Tiruppur', budget: 5000, req: 'Festival sweet box offer posters in Tamil and English (3 designs).',
        date: today, status: 'Contacted', nextDate: shiftDateISO(today, 3), notes: [],
      },
    ];

    const enquiryIds = [];
    for (const e of enquiriesSeed) {
      const sid = serviceIds[e.service] || null;
      const res = (await insertEnquiry.run(
        e.name, e.biz, e.phone, e.phone, sid, e.service,
        e.loc, e.budget, e.req, e.date, e.status, e.nextDate, customerIds[e.phone] || null
      ));
      const eid = Number(res.lastInsertRowid);
      enquiryIds.push(eid);
      for (const [note, st, nd] of e.notes) {
        (await insertFollowup.run(eid, note, st, nd || ''));
      }
    }

    // Sample quotations
    const insertQuote = db.prepare(`
      INSERT INTO quotations
        (quote_number, enquiry_id, customer_id, customer_name, business_name, phone, location, quote_date, validity_date,
         discount_amount, tax_percent, subtotal, tax_amount, total, notes, terms, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertQuoteItem = db.prepare(`
      INSERT INTO quotation_items (quotation_id, service_id, service_name, description, quantity, unit_price, line_total, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const q1Number = (await nextDocumentNumber(db, 'quotations', 'quote_number', ''));
    // Move date so number is deterministic with current year
    const q1Subtotal = 6000 + 10000;
    const q1Discount = 1000;
    const q1Tax = 0;
    const q1Total = q1Subtotal - q1Discount;
    const q1Res = (await insertQuote.run(
      q1Number, enquiryIds[3], customerIds['9845544455'], 'Kavitha R', 'Kaveri Silks', '9845544455', 'Salem',
      shiftDateISO(today, -5), shiftDateISO(today, 20), q1Discount, q1Tax, q1Subtotal, q1Tax, q1Total,
      'Includes photography for 20 silk saree designs and 4 launch reels.',
      DEFAULT_TERMS, 'Accepted'
    ));
    const q1Id = Number(q1Res.lastInsertRowid);
    (await insertQuoteItem.run(q1Id, serviceIds['Product Photography (20 Products Pack)'], 'Product Photography (20 Products Pack)', '20 products x 3 angles', 1, 6000, 6000, 0));
    (await insertQuoteItem.run(q1Id, serviceIds['Instagram Reels Creation (Shoot + Edit)'], 'Instagram Reels Creation (Shoot + Edit)', '4 launch reels', 4, 2500, 10000, 1));

    const q2Number = (await nextDocumentNumber(db, 'quotations', 'quote_number', ''));
    const q2Subtotal = 15000;
    const q2TaxPercent = 18;
    const q2Tax = Math.round(q2Subtotal * q2TaxPercent) / 100;
    const q2Total = q2Subtotal + q2Tax;
    const q2Res = (await insertQuote.run(
      q2Number, enquiryIds[2], customerIds['9844433344'], 'Arun Prasath', 'FreshBake Bakery', '9844433344', 'Erode',
      shiftDateISO(today, -1), shiftDateISO(today, 14), 0, q2TaxPercent, q2Subtotal, q2Tax, q2Total,
      'Monthly social media management package. Ad spend extra.',
      DEFAULT_TERMS, 'Sent'
    ));
    const q2Id = Number(q2Res.lastInsertRowid);
    (await insertQuoteItem.run(q2Id, serviceIds['Social Media Marketing (Monthly Package)'], 'Social Media Marketing (Monthly Package)', '1 month management', 1, 15000, 15000, 0));

    // Sample job from accepted quotation
    const jobNumber = (await nextDocumentNumber(db, 'jobs', 'job_number', 'JOB'));
    (await db.prepare(`
      INSERT INTO jobs
        (job_number, quotation_id, enquiry_id, customer_id, customer_name, business_name, phone, title, description, status,
         total_amount, paid_amount, start_date, due_date, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      jobNumber, q1Id, enquiryIds[3], customerIds['9845544455'], 'Kavitha R', 'Kaveri Silks', '9845544455',
      'Kaveri Silks Catalogue Shoot & Launch Reels', 'Photography of 20 saree designs + 4 launch reels as per quotation.',
      'In Progress', q1Total, 10000, today, shiftDateISO(today, 7), 'Shoot scheduled at studio on Saturday morning.'
    ));

    (await db.prepare(`
      UPDATE company_settings SET default_terms = ? WHERE id = 1
    `).run(DEFAULT_TERMS));

    (await db.prepare("INSERT INTO app_meta (key, value) VALUES ('seed_completed', '1') ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value").run());
  }));
}

module.exports = { seedDatabase };
