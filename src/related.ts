/*
 * "Read more" links on the service pages, so each service page links to the
 * case studies, places, industries and guides that back it up. Paths are the
 * content pages' folders (content/**.md `path`), relative to the site root.
 */
import type { PageId } from './site';

export interface RelatedLink { path: string; label: string }
export interface RelatedGroup { title: string; links: RelatedLink[] }

const CS = (slug: string, label: string): RelatedLink => ({ path: `case-studies/${slug}`, label });
const PUNE: RelatedLink = { path: 'warehouse-in-pune', label: 'Warehouse and logistics services in Pune' };
const LOCATIONS: RelatedLink = { path: 'locations', label: 'All cities we serve' };

export const RELATED: Partial<Record<PageId, RelatedGroup[]>> = {
  warehousing: [
    { title: 'Brands we store for', links: [CS('gharsoap', 'Gharsoap: one warehouse for every channel'), CS('bhs-pharma', 'BHS Pharma: storage by batch and expiry'), CS('milletology', 'Milletology: millet foods to every channel')] },
    { title: 'Where', links: [PUNE, { path: 'logistics-in-chakan', label: 'Warehousing in Chakan' }, LOCATIONS] },
    { title: 'Guides', links: [{ path: 'guides/shared-vs-dedicated-warehousing', label: 'Shared vs dedicated warehousing' }, { path: 'guides/godown-to-3pl', label: 'Moving from your own godown to a 3PL' }, { path: 'guides/choose-3pl-warehouse-pune', label: 'How to choose a 3PL warehouse in Pune' }] },
  ],
  b2b: [
    { title: 'Brands we ship B2B for', links: [CS('gharsoap', 'Gharsoap'), CS('proads', 'Proads: salon and distributor orders'), CS('milletology', 'Milletology')] },
    { title: 'Industries', links: [{ path: 'fmcg-warehousing', label: 'FMCG warehousing and distribution' }, { path: 'food-and-beverage-warehousing', label: 'Food and beverage warehousing' }, PUNE] },
    { title: 'Guides', links: [{ path: 'guides/b2b-vs-b2c-fulfillment', label: 'B2B vs B2C fulfilment' }, { path: 'guides/gst-and-warehousing', label: 'GST and warehousing' }] },
  ],
  ecom: [
    { title: 'Brands we fulfil for', links: [CS('sknpop', 'SKNPOP: skincare on every channel'), CS('poppik', 'Poppik: makeup fulfilment'), CS('avimee-herbal', 'Avimee Herbal: hair oils from Pune'), CS('truth-be-told', 'Truth Be Told: glass and paper packaging')] },
    { title: 'Where and who', links: [{ path: 'ecommerce-fulfillment-pune', label: 'Ecommerce fulfilment in Pune' }, { path: 'personal-care-ayurvedic-warehousing', label: 'Personal care and Ayurvedic warehousing' }] },
    { title: 'Guides', links: [{ path: 'guides/3pl-returns-handling', label: 'How returns are handled by a 3PL' }, { path: 'guides/quick-commerce-vs-ecommerce-fulfillment', label: 'Quick commerce vs ecommerce fulfilment' }] },
  ],
  qc: [
    { title: 'Dark stores we run', links: [CS('zepto', 'Zepto: running quick commerce dark stores'), CS('blinkit', 'Blinkit: people and process for dark stores')] },
    { title: 'Guides', links: [{ path: 'guides/supplying-quick-commerce-dark-stores', label: 'How brands supply quick commerce dark stores' }, { path: 'guides/quick-commerce-vs-ecommerce-fulfillment', label: 'Quick commerce vs ecommerce fulfilment' }] },
    { title: 'Where', links: [PUNE, LOCATIONS] },
  ],
  cf: [
    { title: 'Brands we are C&F for', links: [CS('bhs-pharma', 'BHS Pharma: C&F for pharma stock'), CS('androwash', 'Androwash: C&F for medical stock'), CS('proads', 'Proads')] },
    { title: 'Where and who', links: [{ path: 'cf-agent-in-pune', label: 'C&F agent services in Pune' }, { path: 'fmcg-warehousing', label: 'FMCG warehousing and distribution' }, { path: 'pharma-warehousing', label: 'Pharma and healthcare warehousing' }] },
    { title: 'Guides', links: [{ path: 'guides/what-does-a-cf-agent-do', label: 'What does a C&F agent do for an FMCG brand?' }, { path: 'guides/gst-and-warehousing', label: 'GST and warehousing' }] },
  ],
  stock: [
    { title: 'See it in practice', links: [CS('bhs-pharma', 'BHS Pharma: batch and expiry control'), CS('idli-express', 'Idli Express: storage and dispatch'), { path: 'pharma-warehousing', label: 'Pharma and healthcare warehousing' }] },
    { title: 'Guides', links: [{ path: 'guides/choose-3pl-warehouse-pune', label: 'How to choose a 3PL warehouse in Pune' }, { path: 'guides/logistics-companies-pune-what-to-compare', label: 'Logistics companies in Pune: what to compare' }] },
  ],
  industries: [
    { title: 'By industry', links: [{ path: 'fmcg-warehousing', label: 'FMCG warehousing and distribution' }, { path: 'personal-care-ayurvedic-warehousing', label: 'Personal care and Ayurvedic warehousing' }, { path: 'food-and-beverage-warehousing', label: 'Food and beverage warehousing' }, { path: 'pharma-warehousing', label: 'Pharma and healthcare warehousing' }] },
    { title: 'Case studies', links: [CS('gharsoap', 'Gharsoap'), CS('sknpop', 'SKNPOP'), CS('milletology', 'Milletology'), CS('bhs-pharma', 'BHS Pharma'), { path: 'case-studies', label: 'All case studies' }] },
  ],
  contact: [
    { title: 'Before you call', links: [{ path: 'case-studies', label: 'Case studies: brands we work with' }, PUNE, { path: 'faq', label: 'Frequently asked questions' }, { path: 'guides', label: 'Guides' }, LOCATIONS] },
  ],
};
