/*
 * The site's pages. Each one is its own HTML file (generated from index.html
 * by scripts/gen-pages.mjs) with its own title, description and h1, so every
 * page can rank for its own search. Paths use "fulfillment", the spelling
 * Indian searchers use; page text keeps "fulfilment".
 */
export type PageId =
  | 'home'
  | 'warehousing'
  | 'b2b'
  | 'ecom'
  | 'qc'
  | 'cf'
  | 'stock'
  | 'industries'
  | 'contact';

export interface PageInfo {
  id: PageId;
  /** Folder the page is served from ('' = site root). */
  path: string;
  /** <title>, under 60 characters. */
  title: string;
  description: string;
  /** Visible page heading (inner pages). */
  h1: string;
  lede: string;
  /** Short name for menus and breadcrumbs. */
  nav: string;
}

export const PAGES: PageInfo[] = [
  {
    id: 'home',
    path: '',
    title: 'PREMPAN: warehousing and logistics in India',
    description:
      'PREMPAN runs warehousing, fulfilment and transport for growing brands: storage, B2B and ecommerce fulfilment, quick commerce, C&F and distribution.',
    h1: '',
    lede: '',
    nav: 'Home',
  },
  {
    id: 'warehousing',
    path: 'warehousing-services',
    title: 'Warehousing services in Pune and India | PREMPAN',
    description:
      'Shared or dedicated warehousing run by the PREMPAN team: inventory management, inbound and outbound handling, storage, distribution and value-added services.',
    h1: 'Warehousing services',
    lede: 'Shared or dedicated space run by our team, with inventory management, inbound and outbound handling, distribution and value-added services.',
    nav: 'Warehousing',
  },
  {
    id: 'b2b',
    path: 'b2b-fulfillment',
    title: 'B2B fulfillment services | PREMPAN',
    description:
      'Bulk orders picked, packed and dispatched to distributors, retail chains and institutional buyers. Contract warehousing, PO-based dispatch and planned truck loads.',
    h1: 'B2B fulfilment services',
    lede: 'Bulk orders for distributors, retail chains and modern trade, handled without building your own logistics team.',
    nav: 'B2B fulfilment',
  },
  {
    id: 'ecom',
    path: 'ecommerce-fulfillment',
    title: 'Ecommerce fulfillment services | PREMPAN',
    description:
      'Ecommerce fulfilment for D2C brands and marketplace sellers: pick, pack and label to each marketplace’s rules, courier hand-over and returns handling.',
    h1: 'Ecommerce fulfilment services',
    lede: 'Single orders from your website and online marketplaces, picked, packed and handed to courier partners the same way every time.',
    nav: 'Ecommerce fulfilment',
  },
  {
    id: 'qc',
    path: 'quick-commerce-fulfillment',
    title: 'Quick commerce fulfillment and warehousing | PREMPAN',
    description:
      'Warehousing for brands selling through quick commerce platforms: PO management, appointment-led dispatch, platform-compliant packing and regular replenishment.',
    h1: 'Quick commerce fulfilment',
    lede: 'We hold your stock, prepare each purchase order to the platform’s format and dispatch to the booked appointment.',
    nav: 'Quick commerce',
  },
  {
    id: 'cf',
    path: 'cf-agent-services',
    title: 'C&F agent services for brands | PREMPAN',
    description:
      'Carrying and forwarding agent services: factory-to-depot receiving, storage, invoicing and dispatch to distributors, with stock and sales reporting by channel.',
    h1: 'C&F agent services',
    lede: 'We receive stock from your factory, hold it, bill and dispatch to your distributors and channel partners, and keep the paperwork straight.',
    nav: 'C&F and distribution',
  },
  {
    id: 'stock',
    path: 'stock-visibility',
    title: 'Stock and order visibility for brands | PREMPAN',
    description:
      'See your stock by SKU and batch, every order’s status and regular inward, outward and returns reports, without calling the warehouse.',
    h1: 'Stock and order visibility',
    lede: 'Your team gets a clear view of what is on our floor and where every order is.',
    nav: 'Stock visibility',
  },
  {
    id: 'industries',
    path: 'industries',
    title: 'Industries we serve: FMCG, pharma, food | PREMPAN',
    description:
      'Warehousing and fulfilment for FMCG, food and beverages, pharma, personal care, Ayurvedic, home care, retail, electronics, fashion and industrial goods.',
    h1: 'Industries we serve',
    lede: 'Handling, storage and dispatch set up for the way each kind of product moves.',
    nav: 'Industries',
  },
  {
    id: 'contact',
    path: 'contact',
    title: 'Contact PREMPAN: warehousing and logistics',
    description:
      'Tell PREMPAN what you need to move. Call, email or WhatsApp the team, or send your requirements through the enquiry form.',
    h1: 'Contact Prempan',
    lede: 'Tell us what you move, your monthly volumes and where it needs to go.',
    nav: 'Contact',
  },
];

export const PAGE_ID = (document.documentElement.dataset.page as PageId | undefined) ?? 'home';
export const PAGE = PAGES.find((p) => p.id === PAGE_ID) ?? PAGES[0];

/** Relative path from this page to the site root ('' on the homepage, '../' on inner pages). */
export const ROOT = document.documentElement.dataset.root ?? '';

/** Link to a page by id, relative to the current page. */
export const pageHref = (id: PageId) => {
  const p = PAGES.find((x) => x.id === id)!;
  return p.path ? `${ROOT}${p.path}/` : ROOT || './';
};

/** Link to a homepage section: a plain hash on the homepage, else via the root. */
export const homeHref = (hash: string) => (PAGE_ID === 'home' ? hash : `${ROOT}${hash}`);

/**
 * The story, page by page: each inner page ends with a link to the next
 * chapter. Network is a homepage section.
 */
export const CHAPTERS: (PageId | 'network')[] = ['warehousing', 'b2b', 'ecom', 'qc', 'cf', 'stock', 'network', 'contact'];
