'use client';

import { useMemo } from 'react';
import parse from 'html-react-parser';
import render from 'dom-serializer';
import EventCarouselBlock from './block/EventCarouselBlock';
import NewsActivityBlock from './block/NewsActivityBlock';
import WhatsOnBlock from './block/WhatsOnBlock';
import BitecLiveCarouselBlock from './block/BitecLiveCarouselBlock';
import BitecLiveGalleryBlock from './block/BitecLiveGalleryBlock';
import BitecLiveFacilitiesBlock from './block/BitecLiveFacilitiesBlock';
import QueryGalleryByTypeBlock from './block/QueryGalleryByTypeBlock';
import NewsActivitySustainabilityBlock from './block/NewsActivitySustainabilityBlock';
import TabAccordionBlock from './block/TabAccordionBlock';
import EventHallCarouselBlock from './block/EventHallCarouselBlock';
import BitecLiveHallCarouselBlock from './block/BitecLiveHallCarouselBlock';
import PhotoGalleryBlock from './block/PhotoGalleryBlock';
import QueryHotelCarouselBlock from './block/QueryHotelCarouselBlock';
import RecommendedHotelCarouselBlock from './block/RecommendedHotelCarouselBlock';
import HotelMapBlock from './block/HotelMapBlock';
import SimpleGalleryCarouselBlock from './block/SimpleGalleryCarouselBlock';
import GalleryBlock from './block/GalleryBlock';
import RetailInformationBlock from './block/RetailInformationBlock';

// Block mapping for efficient lookup - order preserved by array order
const BLOCK_MAP = [
    { id: 'block-event-carousel', component: EventCarouselBlock },
    { id: 'block-news-activity', component: NewsActivityBlock },
    { id: 'block-whats-on', component: WhatsOnBlock },
    { id: 'block-bitec-live-carousel', component: BitecLiveCarouselBlock },
    { id: 'block-bitec-live-gallery', component: BitecLiveGalleryBlock },
    { id: 'block-bitec-live-facilities', component: BitecLiveFacilitiesBlock },
    { id: 'block-query-gallery-by-type', component: QueryGalleryByTypeBlock },
    { id: 'block-news-activity-sustainability', component: NewsActivitySustainabilityBlock },
    { id: 'block-tab-accordion', component: TabAccordionBlock },
    { id: 'block-event-hall-carousel', component: EventHallCarouselBlock, startsWith: true },
    { id: 'block-bitec-live-hall-carousel', component: BitecLiveHallCarouselBlock, startsWith: true },
    { id: 'block-photo-gallery', component: PhotoGalleryBlock },
    { id: 'block-query-hotel-carousel', component: QueryHotelCarouselBlock },
    { id: 'block-recommended-hotel-carousel', component: RecommendedHotelCarouselBlock },
    { id: 'block-hotel-map', component: HotelMapBlock },
    // ordinal: the component receives `blockOrdinal` (0 = first block of this
    // type in the page), which matches the blockIndex its query data uses.
    { id: 'block-simple-gallery-carousel', component: SimpleGalleryCarouselBlock, startsWith: true, ordinal: true },
    { id: 'block-display-gallery', component: GalleryBlock },
    { id: 'block-retail-information', component: RetailInformationBlock, startsWith: true },
];

export default function BlockRenderer({ content }) {

    // Memoize parsed content to prevent re-parsing on every render
    const parsedContent = useMemo(() => {
        if (!content || typeof content !== 'string') {
            return null;
        }

        // Per-parse count of `ordinal` blocks. html-react-parser calls replace in
        // document order, so the count is the same on the server and the client.
        const ordinals = new Map();
        const renderBlock = (block, attribs) => {
            const Component = block.component;
            if (!block.ordinal) {
                return <Component key={attribs.id} {...attribs} />;
            }
            const blockOrdinal = ordinals.get(block.id) || 0;
            ordinals.set(block.id, blockOrdinal + 1);
            return <Component key={attribs.id} {...attribs} blockOrdinal={blockOrdinal} />;
        };

        const replace = (domNode) => {
            // Ensure domNode and attribs exist before processing
            if (!domNode || !domNode.attribs || !domNode.attribs.id) {
                return undefined;
            }

            // GreenShift accordion → render as raw, React-uncontrolled HTML.
            // html-react-parser otherwise makes each item a React element whose
            // className AND inline style React owns; when the accordion handler
            // toggles gsopen / sets an inline max-height on click, React's render
            // flush reverts both, so the panel never opens. dangerouslySetInnerHTML
            // hands this subtree to the browser as plain DOM the handler can drive.
            const className = domNode.attribs.class || '';
            if (className.split(/\s+/).includes('gs-accordion')) {
                return (
                    <div
                        key={domNode.attribs.id}
                        dangerouslySetInnerHTML={{ __html: render(domNode) }}
                    />
                );
            }

            const blockId = domNode.attribs.id;

            // First, check for exact matches (more efficient and preserves order)
            for (const block of BLOCK_MAP) {
                if (!block.startsWith && blockId === block.id) {
                    return renderBlock(block, domNode.attribs);
                }
            }

            // Then, check for startsWith matches (for blocks with dynamic IDs)
            for (const block of BLOCK_MAP) {
                if (block.startsWith && blockId.startsWith(block.id)) {
                    return renderBlock(block, domNode.attribs);
                }
            }

            return undefined;
        };

        try {
            // Parse with replace function - html-react-parser preserves DOM order by default
            return parse(content, { 
                replace,
                // Preserve order by processing nodes sequentially
                trim: false,
            });
        } catch (error) {
            console.error('Error parsing content in BlockRenderer:', error);
            // Fallback: render the content as-is if parsing fails
            return <div dangerouslySetInnerHTML={{ __html: content }} />;
        }
    }, [content]);

    return parsedContent;
}
