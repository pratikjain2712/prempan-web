/*
 * All page copy in one place. Brief rule: no invented statistics, client
 * logos, certifications, testimonials, locations or coverage.
 */
export const HERO = {
  title: 'Moving business forward.',
  sub: 'Smarter warehousing. Seamless logistics.',
  lede: 'Storage, fulfilment and transport for growing brands, run from one godown floor to your customer’s door.',
  primary: { label: 'Explore our solutions', href: '#solutions' },
  secondary: { label: 'Talk to our team', href: '#contact' },
};

/**
 * Warehousing section (v3 Prompt 3). Services listed here are the ones the
 * existing site copy already offers; confirm each with the client.
 */
export const WAREHOUSING = {
  title: 'More than storage. A smarter way to move inventory.',
  text: 'Flexible warehousing and logistics support designed to help businesses manage inventory, fulfil orders and scale operations.',
  services: [
    {
      id: 'space',
      name: 'Shared and dedicated warehousing',
      text: 'Start in shared space and move to dedicated space as your volumes grow.',
    },
    {
      id: 'inventory',
      name: 'Inventory management',
      text: 'Every pallet and bin location recorded as stock moves in and out, with batch and expiry tracking.',
    },
    {
      id: 'handling',
      name: 'Inbound and outbound handling',
      text: 'Loads unloaded, counted and checked against your purchase order. Orders picked, packed and handed over for dispatch.',
    },
    {
      id: 'distribution',
      name: 'Storage and distribution',
      text: 'Full and part truck loads on planned routes to your distributors, retailers and marketplaces.',
    },
    {
      id: 'vas',
      name: 'Value-added services',
      text: 'Kitting, relabelling, bundling and quality checks before your goods leave the godown.',
    },
  ],
} as const;

/** The one carton's journey. A real sequence, so it is numbered. */
export const JOURNEY_TITLE = 'Follow one carton through our godown';
export const JOURNEY = [
  {
    id: 'receive',
    name: 'Received',
    title: 'Every shipment. Accounted for.',
    text: 'Inbound loads are unloaded, counted and checked against your purchase order before anything goes to a rack.',
  },
  {
    id: 'scan',
    name: 'Scanned',
    title: 'Scanned in. Never guessed.',
    text: 'Each carton is scanned and registered, so stock on our floor and stock in your system always match.',
  },
  {
    id: 'store',
    name: 'Stored',
    title: 'Space managed. Inventory controlled.',
    text: 'Shared or dedicated space, with every pallet and bin location recorded as stock moves in and out.',
  },
  {
    id: 'pack',
    name: 'Picked and packed',
    title: 'From order to fulfilment.',
    text: 'B2B, B2C and marketplace orders are picked from their bin, packed, sealed and labelled to the channel’s rules.',
  },
  {
    id: 'dispatch',
    name: 'Dispatched',
    title: 'Connected to every destination.',
    text: 'Sorted by route and loaded for full loads, part loads, distribution and the last mile.',
  },
] as const;

export const SERVICES = [
  { name: 'Warehousing and storage', text: 'Shared or dedicated space, run by our team.' },
  { name: 'Third-party logistics (3PL)', text: 'Storage, fulfilment and transport under one contract.' },
  { name: 'B2B fulfilment', text: 'Bulk orders for distributors, retailers and modern trade.' },
  { name: 'B2C and ecommerce fulfilment', text: 'Single orders picked, packed and sent to homes.' },
  { name: 'Transportation and distribution', text: 'Full and part loads moved on planned routes.' },
  { name: 'Inventory management', text: 'Every location recorded as stock moves in and out.' },
  { name: 'Reverse logistics', text: 'Returns received, checked, restocked or written off.' },
  { name: 'Value-added services', text: 'Kitting, relabelling, bundling and quality checks.' },
  { name: 'Quick commerce fulfilment', text: 'PO-ready stock dispatched to the booked appointment.' },
  { name: 'C&F agent services', text: 'Receiving, billing and dispatch to your distributors.' },
] as const;

/** How an engagement starts. A real sequence. */
export const STEPS = [
  { name: 'Tell us what you move', text: 'Product type, monthly volumes and where it needs to go.' },
  { name: 'We plan the operation', text: 'Space, handling, systems and routes sized to your volumes.' },
  { name: 'We onboard your stock', text: 'Inbound, labelling and system set-up before your first order.' },
  { name: 'We run it, you see it', text: 'Daily operations, with stock and orders visible to your team.' },
] as const;

export const INDUSTRIES = [
  { name: 'FMCG', text: 'Fast-moving cartons, batch tracking and steady replenishment.' },
  { name: 'Retail and ecommerce', text: 'Store replenishment, marketplace orders and returns.' },
  { name: 'Electronics', text: 'Serial-tracked, high-value stock handled with care.' },
  { name: 'Fashion', text: 'Size and colour variants, seasonal peaks and returns.' },
  { name: 'Manufacturing', text: 'Raw material inbound and finished goods outbound.' },
  { name: 'Industrial goods', text: 'Heavy, bulky and palletised loads.' },
  { name: 'Consumer products', text: 'Mixed SKUs for distributors, retailers and homes.' },
] as const;

export const SERVICE_OPTIONS = [...SERVICES.map((s) => s.name), 'Not sure yet'];

/* ------------------------------------------------------------------
 * Expanded content (structure modelled on Godamwale's homepage; facts are
 * Prempan's own: services confirmed by the client, brands from prempan.com).
 * Still no invented numbers, testimonials, certifications or software names.
 * ------------------------------------------------------------------ */

/** Why brands outgrow their logistics set-up. */
export const CHALLENGE = {
  title: 'Why brands outgrow their logistics partner',
  text: 'Growing in India means more channels, more cities and more paperwork. Most set-ups were not built for that.',
  problems: [
    { name: 'Too many vendors', text: 'One godown for B2B, another for ecommerce, a separate transporter. Different rates, different invoices, no single view of stock.' },
    { name: 'Missed platform slots', text: 'Quick commerce and marketplace dispatches run on appointments. A late truck or a wrong label means rejected stock and penalties.' },
    { name: 'Yesterday’s stock data', text: 'Restocking on old numbers leads to stock-outs in peak weeks and dead stock the rest of the year.' },
  ],
} as const;

export const SOLUTION = {
  title: 'One partner. Fully managed.',
  text: 'Prempan runs storage, fulfilment, C&F and transport as one operation, with one team and one point of contact.',
  points: [
    'One partner, a single point of contact',
    'Warehousing, fulfilment and transport under one contract',
    'Stock and order visibility',
    'Platform-compliant dispatch for quick commerce and marketplaces',
    'Clear SOPs and transparent pricing',
    'Flexible space that grows with your volumes',
  ],
} as const;

/** Ways a brand sells; each is a tab. */
export const SOLUTIONS_TITLE = 'Solutions for every way you sell';

/** One line under the homepage overview naming the services around the four models. */
export const SERVICES_ALSO =
  'Around all four: warehousing, transport and distribution, returns, value-added services and stock visibility for your team.';

/** Business models (v3 Prompt 5). No delivery-time or platform-partnership claims. */
export const SOLUTIONS = [
  {
    id: 'b2b',
    tab: 'B2B fulfilment',
    message: 'Reliable bulk fulfilment for business operations.',
    title: 'Scale your B2B distribution',
    kicker: 'Distributors, retailers and modern trade',
    text: 'Bulk orders picked, packed and dispatched to distributors, retail chains and institutional buyers, without building your own logistics team.',
    points: ['Contract warehousing, shared or dedicated', 'PO-based order processing and dispatch', 'Full and part truck loads on planned routes', 'Batch and expiry tracking'],
    tags: ['Bulk dispatch', 'Batch management', 'Reverse logistics'],
  },
  {
    id: 'ecom',
    tab: 'Ecommerce fulfilment',
    message: 'From order to doorstep, efficiently managed.',
    title: 'Ecommerce fulfilment for growing brands',
    kicker: 'D2C websites and marketplaces',
    text: 'Single orders from your website and online marketplaces, picked, packed and handed to courier partners the same way every time.',
    points: ['Pick, pack and label to each marketplace’s rules', 'Courier hand-over and dispatch tracking', 'Returns received, checked and restocked', 'Custom packaging and inserts'],
    tags: ['Pick and pack', 'Last-mile dispatch', 'Returns handling'],
  },
  {
    id: 'qc',
    tab: 'Quick commerce',
    message: 'Supporting fast-moving commerce operations.',
    title: 'Stock that keeps dark stores full',
    kicker: 'Brands selling through quick commerce platforms',
    text: 'Quick commerce runs on appointments, purchase orders and strict packing rules. We hold your stock, prepare each PO to the platform’s format and dispatch to the booked appointment.',
    points: ['PO management and appointment-led dispatch', 'Scan-based picking and platform-compliant packing', 'Regular replenishment to platform warehouses', 'Rejection and RTO handling'],
    tags: ['Replenishment', 'Appointment dispatch', 'PO management'],
  },
  {
    id: 'cf',
    tab: 'C&F and distribution',
    message: 'Structured storage and distribution support.',
    title: 'Clearing and forwarding, handled',
    kicker: 'C&F agent services for brands',
    text: 'As your carrying and forwarding agent we receive stock from your factory, hold it, bill and dispatch to your distributors and channel partners, and keep the paperwork straight.',
    points: ['Factory-to-depot receiving and storage', 'Invoicing and dispatch to distributors', 'Channel partner and distributor support', 'Stock and sales reporting by channel'],
    tags: ['Stock replenishment', 'Multi-point dispatch', 'Distribution management'],
  },
] as const;

/** How each service runs, step by step. Built from each model's points above; no new claims. */
export const SOLUTION_STEPS: Record<string, readonly { name: string; text: string }[]> = {
  b2b: [
    { name: 'Stock received', text: 'Inbound loads are counted and checked against your purchase order.' },
    { name: 'Stored by batch', text: 'Put away with batch and expiry recorded, in shared or dedicated space.' },
    { name: 'Orders picked to PO', text: 'Each purchase order is picked, packed and made ready for dispatch.' },
    { name: 'Dispatched in planned loads', text: 'Full and part truck loads on planned routes to distributors and retail chains.' },
  ],
  ecom: [
    { name: 'Orders come in', text: 'Single orders from your website and online marketplaces.' },
    { name: 'Picked and packed', text: 'Packed to each marketplace’s rules, with your custom packaging and inserts.' },
    { name: 'Handed to couriers', text: 'Labelled and handed over to courier partners, with dispatch tracked.' },
    { name: 'Returns handled', text: 'Returns received, checked and restocked.' },
  ],
  qc: [
    { name: 'Stock held by SKU', text: 'Your stock stored and ready to pick, SKU by SKU.' },
    { name: 'PO prepared', text: 'Each platform purchase order prepared to the platform’s format.' },
    { name: 'Picked and packed', text: 'Scan-based picking and platform-compliant packing.' },
    { name: 'Dispatched to the appointment', text: 'Sent to the booked appointment, with rejections and RTOs handled.' },
  ],
  cf: [
    { name: 'Factory stock received', text: 'Stock from your factory received into the depot and stored.' },
    { name: 'Orders invoiced', text: 'Distributor orders billed on your behalf.' },
    { name: 'Dispatched to distributors', text: 'Sent to distributors and channel partners.' },
    { name: 'Reported by channel', text: 'Stock and sales reporting by channel, so the paperwork stays straight.' },
  ],
};

/** Inventory visibility (v3 Prompt 6). Demonstration data only; no live-system or integration claims. */
export const INVENTORY = {
  title: 'Your stock. Your orders. Your visibility.',
  text: 'Better inventory visibility and structured operational processes help businesses make informed decisions.',
  note: 'The dashboard on this page is an illustration with demonstration data. It is not a live PREMPAN system.',
};

/** Visibility for the client's team. Kept generic: no named software. */
export const VISIBILITY = {
  title: 'See your stock and orders, any time',
  text: 'Your team gets a clear view of what is on our floor and where every order is, without calling the warehouse.',
  points: [
    { name: 'Stock by SKU and batch', text: 'Quantities by SKU and batch, recorded as stock moves in and out.' },
    { name: 'Order status', text: 'Every order from received to dispatched, with its dispatch details.' },
    { name: 'Regular reports', text: 'Inward, outward, returns and ageing reports to plan restocking.' },
  ],
} as const;

export const WHY = {
  title: 'Why brands choose Prempan',
  reasons: [
    { name: 'Lower cost', text: 'Shared space, better stock placement and one partner instead of several vendors.' },
    { name: 'More sales', text: 'Orders are packed and dispatched to plan, so your shelves stay stocked across the channels you sell on.' },
    { name: 'Less to manage', text: 'No godown lease, no warehouse staff to hire, no platform penalties to chase. We run the operation.' },
  ],
} as const;

/** From prempan.com "Brands We Cater"; the client confirmed these can be shown. */
export const BRANDS = [
  'Zepto', 'Blinkit', 'Gharsoap', 'Idli Express', 'Androwash', 'WAAYU', 'SKNPOP', 'Milletology',
  'Truth Be Told', 'Proads', 'ColorNow', 'Poppik', 'Avimee Herbal', 'BHS Pharma',
] as const;

/** What we run for a client, shown under its name on the homepage wall. */
export const BRAND_NOTE: Partial<Record<(typeof BRANDS)[number], string>> = {
  Zepto: 'Dark stores',
  Blinkit: 'Dark stores',
};

/** Wider list for the industries section. */
export const INDUSTRIES_ALL = [
  { name: 'FMCG', text: 'Fast-moving cartons, batch tracking and steady replenishment.' },
  { name: 'Food and beverages', text: 'Batch and expiry control, first-expiry-first-out dispatch.' },
  { name: 'Pharma and healthcare', text: 'Batch-wise storage and careful handling for regulated stock.' },
  { name: 'Personal care and beauty', text: 'Many small SKUs, marketplace and quick commerce orders.' },
  { name: 'Ayurvedic and herbal', text: 'Mixed SKUs for retail, ecommerce and distributors.' },
  { name: 'Home and cleaning products', text: 'Liquids and bulk packs handled and stacked safely.' },
  { name: 'Retail and ecommerce', text: 'Store replenishment, marketplace orders and returns.' },
  { name: 'Electronics', text: 'Serial-tracked, high-value stock handled with care.' },
  { name: 'Fashion and textiles', text: 'Size and colour variants, seasonal peaks and returns.' },
  { name: 'Industrial goods', text: 'Heavy, bulky and palletised loads.' },
] as const;

export const FAQ = [
  { q: 'What does Prempan do?', a: 'We store, fulfil and transport goods for brands: warehousing, B2B and ecommerce fulfilment, quick commerce supply, C&F agent services and distribution.' },
  { q: 'Can you supply our stock to quick commerce platforms?', a: 'Yes. We prepare purchase orders to each platform’s packing and labelling rules and dispatch to their warehouses on the booked appointment.' },
  { q: 'Can I get shared space instead of a whole warehouse?', a: 'Yes. You can start in shared space and move to dedicated space as your volumes grow.' },
  { q: 'Can my team see stock and orders?', a: 'Yes. You get stock by SKU and batch, order status and regular inward, outward and returns reports. Talk to us about how your team will see them.' },
  { q: 'Do you handle returns?', a: 'Yes. Returns are received, checked, and then restocked or set aside as damaged, and your stock updates accordingly.' },
  { q: 'How do we get started?', a: 'Send us your product type, monthly volumes and the cities you ship to using the form below. We will come back with a plan and pricing.' },
] as const;

/** From prempan.com. */
export const CONTACT_INFO = {
  phones: ['+91 93730 66982', '+91 98220 22099'],
  email: 'support@prempan.com',
  whatsapp: 'https://wa.me/919373066982',
} as const;

/** Head office and Pune warehouse (same site), as registered (December 2026). Used on the page and in search markup. */
export const ADDRESS = {
  street: 'Shop 10, Amrut Kalash, Amba Mata Mandir Road, near Dhareshwar Temple',
  locality: 'Dhayari',
  city: 'Pune',
  region: 'Maharashtra',
  postalCode: '411041',
  country: 'IN',
} as const;

export const ADDRESS_LINE = `${ADDRESS.street}, ${ADDRESS.locality}, ${ADDRESS.city}, ${ADDRESS.region} ${ADDRESS.postalCode}`;
export const MAP_LINK = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${ADDRESS.street}, ${ADDRESS.locality}, ${ADDRESS.city} ${ADDRESS.postalCode}`)}`;

/* India network (Prompt 7). The map only names locations listed in src/cities.ts. */
export const NETWORK = {
  title: 'Connected logistics for growing businesses.',
  text: 'From our head office and warehouse in Pune, we serve brands in 15 cities across India.',
  conceptNote:
    'The routes on this map illustrate how a logistics network connects. They are not a map of PREMPAN’s coverage.',
  placeholderNote:
    'Placeholder locations for preview, not confirmed PREMPAN locations. The final list will replace them.',
  cta: 'Tell us where your stock needs to go',
} as const;

/* Closing delivery (Prompt 8). */
export const CLOSING = {
  title: 'From our warehouse floor to your customer’s door.',
  text: 'Let’s build a smarter, more connected logistics operation for your business.',
  cta: 'Let’s move your business forward.',
} as const;
