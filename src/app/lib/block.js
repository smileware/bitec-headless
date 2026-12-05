import { gql } from "graphql-request";
import { graphQLClient, requestGraphQL } from "./api";
import { slugCandidates } from "./slugRenames";

function handleBlockRequestError(error, options, fallback, message) {
    // A 1.5s prefetch-budget cancellation is expected: the client continues
    // through the allowlisted same-origin API. Keep real origin failures noisy.
    if (error?.name !== 'AbortError') {
        console.error(`${message} name=${error?.name || 'Error'}`);
    }
    if (options?.throwOnError) throw error;
    return fallback;
}

function withPageCacheTags(slug, options = {}) {
    const normalizedSlug = String(slug || '').replace(/^\/+|\/+$/g, '').toLowerCase();
    return {
        ...options,
        tags: [
            ...(options.tags || []),
            'wp:page',
            ...(normalizedSlug ? [`wp:page:${normalizedSlug}`] : []),
        ],
    };
}

export async function GetPageWithBitecLiveGallery(slug, preferTranslation = false, options = {}) {
    const query = gql`
        query GetPageWithBitecLiveGallery($uri: String!) {
            pageBy(uri: $uri) {
                translations { 
                    editorBlocks {
                        ... on AcfBitecLiveGallery {
                            blockBitecLiveGallery {
                                bitecLiveGallery {
                                    nodes {
                                        id
                                        mediaItemUrl
                                        altText
                                        caption
                                    }
                                }
                            }
                        }
                    }
                }
                editorBlocks {
                    ... on AcfBitecLiveGallery {
                        blockBitecLiveGallery {
                            bitecLiveGallery {
                                nodes {
                                    id
                                    mediaItemUrl
                                    altText
                                    caption
                                }
                            }
                        }
                    }
                }
            }
        }
    `;
    const variables = { uri: slug };
    let data;
    try {
        data = await requestGraphQL(query, variables, withPageCacheTags(slug, options));
    } catch (error) {
        return handleBlockRequestError(error, options, [], "GraphQL fetch error:");
    }
    // Manage Translate Content.
    const baseBlocks = data?.pageBy?.editorBlocks || [];
    const transBlocks = data?.pageBy?.translations?.[0]?.editorBlocks || [];
    const blocks = (preferTranslation && transBlocks?.length) ? transBlocks : baseBlocks;
    // const blocks = data?.pageBy?.editorBlocks || [];

    const galleryBlock = blocks.find(
        (block) =>
            block?.blockBitecLiveGallery?.bitecLiveGallery?.nodes?.length > 0
    );
    if (!galleryBlock) {
        return [];
    }
    const nodes = galleryBlock.blockBitecLiveGallery.bitecLiveGallery.nodes;
    // Map to array of image objects
    const images = nodes.map((node) => ({
        url: node.mediaItemUrl,
        alt: node.altText || "",
        caption: node.caption || "",
    }));
    return images;
}

export async function GetPageWithBitecLiveFacilities(slug, preferTranslation = false, options = {}) {
    const query = gql`
        query GetPageWithBitecLiveFacilities($uri: String!) {
            pageBy(uri: $uri) {
                translations { 
                    editorBlocks {
                        ... on AcfBitecLiveFacilities {
                            blockBitecLiveFacilities {
                                bitecLiveFacilities {
                                    facilityName
                                    facilityDescription
                                    facilityImage {
                                        node {
                                            id
                                            sourceUrl
                                            altText
                                            mimeType
                                            mediaDetails {
                                                width
                                                height
                                            }
                                        }
                                    }
                                    facilityGallery {
                                        nodes {
                                            sourceUrl
                                            altText
                                            mediaDetails {
                                                width
                                                height
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
                editorBlocks {
                    ... on AcfBitecLiveFacilities {
                        blockBitecLiveFacilities {
                            bitecLiveFacilities {
                                facilityName
                                facilityDescription
                                facilityImage {
                                    node {
                                        id
                                        sourceUrl
                                        altText
                                        mimeType
                                        mediaDetails {
                                            width
                                            height
                                        }
                                    }
                                }
                                facilityGallery {
                                    nodes {
                                        sourceUrl
                                        altText
                                        mediaDetails {
                                            width
                                            height
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    `;
    const variables = { uri: slug };
    let data;
    try {
        data = await requestGraphQL(query, variables, withPageCacheTags(slug, options));
      
    } catch (error) {
        return handleBlockRequestError(error, options, [], "GraphQL fetch error:");
    }

    const baseBlocks = data?.pageBy?.editorBlocks || [];
    const transBlocks = data?.pageBy?.translations?.[0]?.editorBlocks || [];
    const blocks = (preferTranslation && transBlocks?.length) ? transBlocks : baseBlocks;

    // const blocks = data?.pageBy?.editorBlocks || [];
    // Find all facilities arrays and flatten them
    const facilitiesArrays = blocks
        .map((block) => block?.blockBitecLiveFacilities?.bitecLiveFacilities)
        .filter(Boolean);
    const facilities = facilitiesArrays.flat().map((facility) => ({
        name: facility.facilityName || "",
        image: facility.facilityImage || "",
        description: facility.facilityDescription || "", 
        gallery: facility.facilityGallery?.nodes || []
    }));
    return facilities;
}

export async function GetPageWithQueryGalleryByType(slug, preferTranslation = false, options = {}) {
    const query = gql`
        query GetPageWithQueryGalleryByType($uri: String!) {
            pageBy(uri: $uri) {
                translations { 
                    editorBlocks {
                        ... on AcfQueryGalleryByType {
                            blockQueryGalleryByType {
                                fieldGroupName
                                queryGalleryDescription
                                queryGalleryTitle
                                queryGalleryLink {
                                    target
                                    title
                                    url
                                }
                                queryGalleryByType {
                                    edges {
                                        node {
                                            id
                                            name
                                            slug
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
                editorBlocks {
                    ... on AcfQueryGalleryByType {
                        blockQueryGalleryByType {
                            fieldGroupName
                            queryGalleryDescription
                            queryGalleryTitle
                            queryGalleryLink {
                                target
                                title
                                url
                            }
                            queryGalleryByType {
                                edges {
                                    node {
                                        id
                                        name
                                        slug
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    `;
    const variables = { uri: slug };
    let data;
    try {
        data = await requestGraphQL(query, variables, withPageCacheTags(slug, options));
    } catch (error) {
        return handleBlockRequestError(error, options, null, "GraphQL fetch error:");
    }

    const baseBlocks = data?.pageBy?.editorBlocks || [];
    const transBlocks = data?.pageBy?.translations?.[0]?.editorBlocks || [];
    const blocks = (preferTranslation && transBlocks?.length) ? transBlocks : baseBlocks;

    // const blocks = data?.pageBy?.editorBlocks || [];
    const galleryBlock = blocks.find((block) => block?.blockQueryGalleryByType);

    if (!galleryBlock) {
        return null;
    }

    const blockData = galleryBlock.blockQueryGalleryByType;

    // Extract the first taxonomy term from the edges
    const taxonomyTerm = blockData.queryGalleryByType?.edges?.[0]?.node;
    const result = {
        queryGalleryByType: taxonomyTerm?.slug || null,
        queryGalleryTitle: blockData.queryGalleryTitle,
        queryGalleryDescription: blockData.queryGalleryDescription,
        queryGalleryLink: blockData.queryGalleryLink,
    };
    return result;
}

export async function GetGalleryByTaxonomyType(taxonomySlug, limit = 12, options = {}) {
    const language = options.language === 'th' ? 'th' : 'en';

    // Query galleries filtered by taxonomy slug
    const taxonomyQuery = gql`
        query GetGalleryByTaxonomyType(
            $taxonomySlug: [String]!
            $limit: Int!
            $language: String!
        ) {
            galleries(
                where: {
                    language: $language
                    taxQuery: {
                        taxArray: [
                            {
                                taxonomy: GALLERYTYPE
                                terms: $taxonomySlug
                                field: SLUG
                                operator: IN
                            }
                        ]
                    }
                }
                first: $limit
            ) {
                nodes {
                    id
                    title
                    slug
                    date
                    featuredImage {
                        node {
                            id
                            sourceUrl
                            altText
                            mediaDetails {
                                width
                                height
                            }
                        }
                    }
                }
            }
        }
    `;

    try {
        const data = await requestGraphQL(taxonomyQuery, {
            taxonomySlug: [taxonomySlug],
            limit,
            language,
        }, options);
        return data?.galleries?.nodes || [];
    } catch (error) {
        return handleBlockRequestError(error, options, [], "GraphQL fetch error for gallery items:");
    }
}

export async function GetPageWithDisplayGalleryByType(slug, preferTranslation = false, options = {}) {
    const query = gql`
        query GetPageWithDisplayGalleryByType($uri: String!) {
            pageBy(uri: $uri) {
                translations { 
                    editorBlocks {
                        ... on AcfGallery {
                            blockDisplayGalleryByType {
                                fieldGroupName
                                displayGalleryByType {
                                    edges {
                                        node {
                                            id
                                            name
                                            slug
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
                editorBlocks {
                    ... on AcfGallery {
                        blockDisplayGalleryByType {
                            fieldGroupName
                            displayGalleryByType {
                                edges {
                                    node {
                                        id
                                        name
                                        slug
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    `;
    
    const variables = { uri: slug };
    
    try {
        const data = await requestGraphQL(query, variables, withPageCacheTags(slug, options));
        const baseBlocks = data?.pageBy?.editorBlocks || [];
        const transBlocks = data?.pageBy?.translations?.[0]?.editorBlocks || [];
        const blocks = (preferTranslation && transBlocks?.length) ? transBlocks : baseBlocks;
        
        const galleryBlock = blocks.find((block) => block?.blockDisplayGalleryByType);
        
        if (!galleryBlock) {
            return null;
        }
        
        const blockData = galleryBlock.blockDisplayGalleryByType;
        
        // Extract all selected taxonomy terms (can be multiple since it's checkbox)
        const selectedTypes = blockData.displayGalleryByType?.edges?.map(edge => edge.node.slug) || [];
        
        return {
            displayGalleryByType: selectedTypes.length > 0 ? selectedTypes : null,
        };
    } catch (error) {
        return handleBlockRequestError(error, options, null, "GraphQL fetch error:");
    }
}

export async function GetGalleriesByTypes(
    typeSlugs = null,
    page = 1,
    perPage = 12,
    language = 'en',
    options = {}
) {
    const size = Math.min(Math.max(perPage, 1), 24);
    const offset = (Math.max(page, 1) - 1) * size;
    const contentLanguage = language === 'th' ? 'th' : 'en';

    // Query with filters
    const queryWithFilter = gql`
        query GetGalleriesByTypes(
            $typeSlugs: [String]!
            $size: Int!
            $offset: Int!
            $language: String!
        ) {
            galleries(
                where: {
                    offsetPagination: { size: $size, offset: $offset }
                    language: $language
                    taxQuery: {
                        taxArray: [
                            {
                                taxonomy: GALLERYTYPE
                                terms: $typeSlugs
                                field: SLUG
                                operator: IN
                            }
                        ]
                    }
                }
            ) {
                pageInfo {
                    offsetPagination { total }
                }
                nodes {
                    id
                    title
                    slug
                    date
                    featuredImage {
                        node {
                            id
                            sourceUrl
                            altText
                            mediaDetails {
                                width
                                height
                            }
                        }
                    }
                }
            }
        }
    `;
    
    // Query without filters (get all)
    const queryAll = gql`
        query GetAllGalleries($size: Int!, $offset: Int!, $language: String!) {
            galleries(
                where: {
                    offsetPagination: { size: $size, offset: $offset }
                    language: $language
                }
            ) {
                pageInfo {
                    offsetPagination { total }
                }
                nodes {
                    id
                    title
                    slug
                    date
                    featuredImage {
                        node {
                            id
                            sourceUrl
                            altText
                            mediaDetails {
                                width
                                height
                            }
                        }
                    }
                }
            }
        }
    `;
    
    try {
        let data;
        
        if (typeSlugs && typeSlugs.length > 0) {
            // Fetch galleries by selected types
            data = await requestGraphQL(queryWithFilter, {
                typeSlugs: typeSlugs,
                size,
                offset,
                language: contentLanguage,
            }, options);
        } else {
            // No types selected, fetch all galleries
            data = await requestGraphQL(queryAll, {
                size,
                offset,
                language: contentLanguage,
            }, options);
        }
        
        return {
            content: data?.galleries?.nodes || [],
            pageInfo: data?.galleries?.pageInfo || {
                offsetPagination: { total: 0 },
            },
        };
    } catch (error) {
        return handleBlockRequestError(error, options, {
            content: [],
            pageInfo: { offsetPagination: { total: 0 } },
        }, "GraphQL fetch error for galleries:");
    }
}

export async function GetPageWithTabToAccordion(slug, options = {}) {
    const query = gql`
        query GetPageWithTabToAccordion($uri: String!) {
            pageBy(uri: $uri) {
                editorBlocks {
                    ... on AcfTabToAccordion {
                        blockTabToAccordion {
                            tabToAccordionTitle
                            tabToAccordion {
                                tabButton
                                tabPopupTrigger
                                tabImageContent {
                                    node {
                                        id
                                        sourceUrl
                                        altText
                                        mediaDetails {
                                            width
                                            height
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    `;
    // The Plan an Event slug is being renamed in WordPress (plan-and-event →
    // plan-an-event); try the new slug first, then the old one.
    let data;
    for (const uri of slugCandidates(slug)) {
        try {
            data = await requestGraphQL(query, { uri }, withPageCacheTags(uri, options));
        } catch (error) {
            return handleBlockRequestError(error, options, null, "GraphQL fetch error:");
        }
        if (data?.pageBy) break;
    }
    const blocks = data?.pageBy?.editorBlocks || [];
    const tabBlock = blocks.find((block) => block?.blockTabToAccordion);

    if (!tabBlock) {
        return null;
    }

    const blockData = tabBlock.blockTabToAccordion;
    const tabs = (blockData.tabToAccordion || []).map((tab) => {
        return {
            tabButton: tab.tabButton || "",
            tabPopupTrigger: tab.tabPopupTrigger || null,
            tabImage: tab.tabImageContent?.node?.sourceUrl || null,
            altText: tab.tabImageContent?.node?.altText || tab.tabButton || "",
            imageDetails: tab.tabImageContent?.node?.mediaDetails || null,
        };
    });

    return {
        title: blockData.tabToAccordionTitle || "",
        tabs: tabs,
    };
}

export async function GetPageWithEventHallCarousel(slug, preferTranslation = false, options = {}) {
    const query = gql`
        query GetPageWithEventHallCarousel($uri: String!) {
            pageBy(uri: $uri) {
                translations { 
                    editorBlocks {
                        ... on AcfEventHallCarousel {
                            blockEventHallCarousel {
                                blockIdentifierId
                                eventHallCarousel {
                                    eventHallImage {
                                        node {
                                            sourceUrl
                                            altText
                                            mediaDetails {
                                                width
                                                height
                                            }
                                        }
                                    }
                                    eventHallTitle
                                    eventHallDescription
                                    eventHallSize
                                    eventHallBoothSize
                                    eventHallTheaterCapacity
                                    eventHallClassroomCapacity
                                    eventHallTags {
                                        tagName
                                    }
                                    eventHallGallery {
                                        nodes {
                                            sourceUrl
                                            altText
                                            mediaDetails {
                                                width
                                                height
                                            }
                                        }
                                    }
                                    eventHallDetail { 
                                        iconImage {
                                            node {
                                                sourceUrl
                                                altText
                                                mediaDetails {
                                                    width
                                                    height
                                                }
                                            }
                                        }
                                        iconSvg
                                        iconDetail
                                    }
                                }
                            }
                        }
                    }
                }
                editorBlocks {
                    ... on AcfEventHallCarousel {
                        blockEventHallCarousel {
                            blockIdentifierId
                            eventHallCarousel {
                                eventHallImage {
                                    node {
                                        sourceUrl
                                        altText
                                        mediaDetails {
                                            width
                                            height
                                        }
                                    }
                                }
                                eventHallTitle
                                eventHallDescription
                                eventHallSize
                                eventHallBoothSize
                                eventHallTheaterCapacity
                                eventHallClassroomCapacity
                                eventHallTags {
                                    tagName
                                }
                                eventHallGallery {
                                    nodes {
                                        sourceUrl
                                        altText
                                        mediaDetails {
                                            width
                                            height
                                        }
                                    }
                                }
                                eventHallDetail { 
                                    iconImage {
                                        node {
                                            sourceUrl
                                            altText
                                            mediaDetails {
                                                width
                                                height
                                            }
                                        }
                                    }
                                    iconSvg
                                    iconDetail
                                }
                            }
                        }
                    }
                }
            }
        }
    `;
    const variables = { uri: slug };
    let data;
    try {
        data = await requestGraphQL(query, variables, withPageCacheTags(slug, options));
    } catch (error) {
        return handleBlockRequestError(error, options, null, "GraphQL fetch error:");
    }

    // Manage Translate Content.
    const baseBlocks = data?.pageBy?.editorBlocks || [];
    const transBlocks = data?.pageBy?.translations?.[0]?.editorBlocks || [];
    const blocks = (preferTranslation && transBlocks?.length) ? transBlocks : baseBlocks;

    const eventHallBlocks = blocks.filter(
        (block) => block?.blockEventHallCarousel
    );

    if (eventHallBlocks.length === 0) {
        return null;
    }

    // Process all blocks and return them as separate items
    // IMPORTANT: Preserve the order - blockIndex 0 = first block, blockIndex 1 = second block, etc.
    const allEventHalls = eventHallBlocks.map((block, blockIndex) => {
        const blockData = block.blockEventHallCarousel;
        const blockIdentifierId = blockData.blockIdentifierId || null;
        
        const eventHalls = (blockData.eventHallCarousel || []).map((eventHall, hallIndex) => {
            return {
                id: `event-hall-${blockIndex}-${hallIndex}`,
                blockIndex: blockIndex,
                blockIdentifierId: blockIdentifierId, // Include the identifier
                image: eventHall.eventHallImage?.node?.sourceUrl || null,
                altText:
                    eventHall.eventHallImage?.node?.altText ||
                    eventHall.eventHallTitle ||
                    "",
                title: eventHall.eventHallTitle || "",
                size: eventHall.eventHallSize || "",
                boothSize: eventHall.eventHallBoothSize || "",
                theaterCapacity: eventHall.eventHallTheaterCapacity || "",
                classroomCapacity: eventHall.eventHallClassroomCapacity || "",
                tags: (eventHall.eventHallTags || []).map(
                    (tag) => tag.tagName || ""
                ),
                description: eventHall.eventHallDescription || "",
                gallery: eventHall.eventHallGallery?.nodes || [],
                detail: eventHall.eventHallDetail || []
            };
        });
        
        return eventHalls;
    });
    
    // Create a mapping of blockIndex to blockIdentifierId in order
    // This preserves the relationship: blockIndex 0 → first identifier, blockIndex 1 → second identifier
    const blockIndexToIdentifier = {};
    eventHallBlocks.forEach((block, index) => {
        const blockIdentifierId = block.blockEventHallCarousel?.blockIdentifierId;
        if (blockIdentifierId) {
            blockIndexToIdentifier[index] = blockIdentifierId;
        }
    });

    // Flatten the array to get all event halls from all blocks
    const eventHalls = allEventHalls.flat();

    return {
        eventHalls: eventHalls,
        blockIndexToIdentifier: blockIndexToIdentifier, // Include the mapping
    };
}

export async function GetPageWithBitecLiveHallCarousel(slug, preferTranslation = false, options = {}) {
    const query = gql`
        query GetPageWithBitecLiveHallCarousel($uri: String!) {
            pageBy(uri: $uri) {
                translations { 
                    editorBlocks {
                        ... on AcfBitecLiveHallCarousel {
                            blockBitecLiveHallCarousel {
                                bitecLiveHallGallery {
                                    nodes {
                                        id
                                        mediaItemUrl
                                        altText
                                        caption
                                    }
                                }
                                bitecLiveHallTitle
                                bitecLiveHallSize
                                bitecLiveHallCapacity
                                bitecLiveHallLink {
                                    url
                                    title
                                    target
                                }
                            }
                        }
                    }
                }
                editorBlocks {
                    ... on AcfBitecLiveHallCarousel {
                        blockBitecLiveHallCarousel {
                            bitecLiveHallGallery {
                                nodes {
                                    id
                                    mediaItemUrl
                                    altText
                                    caption
                                }
                            }
                            bitecLiveHallTitle
                            bitecLiveHallSize
                            bitecLiveHallCapacity
                            bitecLiveHallLink {
                                url
                                title
                                target
                            }
                        }
                    }
                }
            }
        }
    `;
    const variables = { uri: slug };
    let data;
    try {
        data = await requestGraphQL(query, variables, withPageCacheTags(slug, options));
    } catch (error) {
        return handleBlockRequestError(error, options, null, "GraphQL fetch error:");
    }

    // Manage Translate Content.
    const baseBlocks = data?.pageBy?.editorBlocks || [];
    const transBlocks = data?.pageBy?.translations?.[0]?.editorBlocks || [];
    const blocks = (preferTranslation && transBlocks?.length) ? transBlocks : baseBlocks;

    const bitecLiveHallBlocks = blocks.filter(
        (block) => block?.blockBitecLiveHallCarousel
    );
    
    if (!bitecLiveHallBlocks.length) {
        return null;
    }
    
    const bitecLiveHalls = bitecLiveHallBlocks.map((block, blockIndex) => {
        const blockData = block.blockBitecLiveHallCarousel;
        const gallery = (blockData.bitecLiveHallGallery?.nodes || []).map((node) => ({
            url: node.mediaItemUrl,
            alt: node.altText || "",
            caption: node.caption || "",
        }));
        return {
            blockIndex,
            gallery,
            title: blockData.bitecLiveHallTitle || "",
            size: blockData.bitecLiveHallSize || "",
            capacity: blockData.bitecLiveHallCapacity || "",
            link: blockData.bitecLiveHallLink?.url || "",
            linkTitle: blockData.bitecLiveHallLink?.title || "",
            linkTarget: blockData.bitecLiveHallLink?.target || "",
        };
    });
    
    return { bitecLiveHalls };
}

export async function GetPageWithPhotoGallery(slug, preferTranslation = false, options = {}) {
    const query = gql`
        query GetPageWithPhotoGallery($uri: String!) {
            pageBy(uri: $uri) {
                translations { 
                    editorBlocks {
                        ... on AcfPhotoGallery {
                            blockPhotoGallery {
                                photoGallery {
                                    nodes {
                                        id
                                        mediaItemUrl
                                        altText
                                        caption
                                        mediaDetails {
                                            width
                                            height
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
                editorBlocks {
                    ... on AcfPhotoGallery {
                        blockPhotoGallery {
                            photoGallery {
                                nodes {
                                    id
                                    mediaItemUrl
                                    altText
                                    caption
                                    mediaDetails {
                                        width
                                        height
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    `;
    const variables = { uri: slug };
    let data;
    try {
        data = await requestGraphQL(query, variables, withPageCacheTags(slug, options));
    } catch (error) {
        return handleBlockRequestError(
            error,
            options,
            { photoGalleries: [] },
            "GraphQL fetch error:"
        );
    }
    

    // Manage Translate Content.
    const baseBlocks = data?.pageBy?.editorBlocks || [];
    const transBlocks = data?.pageBy?.translations?.[0]?.editorBlocks || [];
    const blocks = (preferTranslation && transBlocks?.length) ? transBlocks : baseBlocks;

    // const blocks = data?.pageBy?.editorBlocks || [];
    const photoGalleryBlocks = blocks.filter((block) => block?.blockPhotoGallery);
    
    if (photoGalleryBlocks.length === 0) {
        return { photoGalleries: [] };
    }
    
    const photoGalleries = photoGalleryBlocks.map((block, blockIndex) => {
        const blockData = block.blockPhotoGallery;
        const gallery = blockData.photoGallery?.nodes || [];
        const images = gallery.map((node) => ({
            id: node.id,
            url: node.mediaItemUrl,
            alt: node.altText || "",
            caption: node.caption || "",
            width: node.mediaDetails?.width || 0,
            height: node.mediaDetails?.height || 0,
        }));
        
        return {
            blockIndex: blockIndex,
            photoGallery: {
                nodes: images
            }
        };
    });
    
    return { photoGalleries: photoGalleries };
}

export async function GetPageWithSimpleGalleryCarousel(slug, options = {}) {
    const query = gql`
        query GetPageWithSimpleGalleryCarousel($uri: String!) {
            pageBy(uri: $uri) {
                editorBlocks {
                    ... on AcfSimpleGalleryCarousel {
                        blockSimpleGalleryCarousel {
                            simpleGalleryCarousel {
                                nodes {
                                    id
                                    mediaItemUrl
                                    altText
                                    caption
                                    mediaDetails {
                                        width
                                        height
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    `;
    const variables = { uri: slug };
    let data;
    try {
        data = await requestGraphQL(query, variables, withPageCacheTags(slug, options));
    } catch (error) {
        return handleBlockRequestError(
            error,
            options,
            { simpleGalleryCarousels: [] },
            "GraphQL fetch error:"
        );
    }
    
    const blocks = data?.pageBy?.editorBlocks || [];
    const simpleGalleryCarouselBlocks = blocks.filter((block) => block?.blockSimpleGalleryCarousel);
    
    if (simpleGalleryCarouselBlocks.length === 0) {
        return { simpleGalleryCarousels: [] };
    }
    
    const simpleGalleryCarousels = simpleGalleryCarouselBlocks.map((block, blockIndex) => {
        const blockData = block.blockSimpleGalleryCarousel;
        const gallery = blockData.simpleGalleryCarousel?.nodes || [];
        const images = gallery.map((node) => ({
            id: node.id,
            url: node.mediaItemUrl,
            alt: node.altText || "",
            caption: node.caption || "",
            width: node.mediaDetails?.width || 0,
            height: node.mediaDetails?.height || 0,
        }));
        
        return {
            blockIndex: blockIndex,
            simpleGalleryCarousel: {
                nodes: images
            }
        };
    });
    
    return { simpleGalleryCarousels: simpleGalleryCarousels };
}

export async function GetHotels(limit = 8, options = {}) {
    const query = gql`
        query GetHotels($limit: Int!) {
            hotels(
                first: $limit
                where: { orderby: { field: DATE, order: DESC } }
            ) {
                nodes {
                    id
                    title
                    slug
                    excerpt
                    date
                    hotelDetail {
                        hotelShortAddress
                        hotelTransportation
                    }
                    hotelCategories {
                        nodes {
                            id
                            name
                            slug
                        }
                    }
                    featuredImage {
                        node {
                            id
                            sourceUrl
                            altText
                            mediaDetails {
                                width
                                height
                            }
                        }
                    }
                    translations {
                        title
                        slug
                        excerpt
                    }
                }
            }
        }
    `;

    try {
        const data = await requestGraphQL(query, { limit }, options);
        return data?.hotels?.nodes || [];
    } catch (error) {
        return handleBlockRequestError(error, options, [], "GraphQL fetch error for hotels:");
    }
}

export async function GetRecommendedHotels(limit = 8, isTH = false, options = {}) {
    const terms = isTH ? ["recommend-th"] : ["recommend", "highlight"];
    const query = gql`
        query GetRecommendedHotels($limit: Int!, $terms: [String]) {
            hotels(
                first: $limit
                where: { 
                    orderby: { field: DATE, order: DESC }
                    taxQuery: {
                        taxArray: [
                            {
                                taxonomy: HOTELCATEGORY
                                terms: $terms
                                field: SLUG
                                operator: IN
                            }
                        ]
                    }
                }
            ) {
                nodes {
                    id
                    title
                    slug
                    excerpt
                    date
                    hotelDetail {
                        hotelShortAddress
                        hotelTransportation
                    }
                    hotelCategories {
                        nodes {
                            id
                            name
                            slug
                        }
                    }
                    featuredImage {
                        node {
                            id
                            sourceUrl
                            altText
                            mediaDetails {
                                width
                                height
                            }
                        }
                    }
                    translations {
                        id
                        title
                        slug
                        excerpt
                        date
                        hotelDetail {
                            hotelShortAddress
                            hotelTransportation
                        }
                        hotelCategories {
                            nodes {
                                id
                                name
                                slug
                            }
                        }
                        featuredImage {
                            node {
                                id
                                sourceUrl
                                altText
                                mediaDetails {
                                    width
                                    height
                                }
                            }
                        }
                    }
                }
            }
        }
    `;

    try {
        const data = await requestGraphQL(query, { limit, terms }, options);
        const nodes = data?.hotels?.nodes || [];
      
        if (!isTH) return nodes;
      
        return nodes.map(h => {
            const t = h.translations?.[0];
            if (!t) return h; 
            return {
                ...h,
                title: t.title ?? h.title,
                slug: t.slug ?? h.slug,
                excerpt: t.excerpt ?? h.excerpt,
                date: t.date ?? h.date,
                hotelDetail: t.hotelDetail ?? h.hotelDetail,
                hotelCategories: t.hotelCategories ?? h.hotelCategories,
                featuredImage: t.featuredImage ?? h.featuredImage,
            };
        });
        
    } catch (error) {
        return handleBlockRequestError(
            error,
            options,
            [],
            "GraphQL fetch error for recommended hotels:"
        );
    }
}

export async function GetAllHotels(isTH = false, options = {}) {
    const query = gql`
        query GetAllHotels {
            hotels(
                first: 200
                where: { orderby: { field: DATE, order: DESC } }
            ) {
                nodes {
                    id
                    title
                    slug
                    excerpt
                    date
                    hotelDetail {
                        hotelShortAddress
                        hotelTransportation
                        latitude
                        longitude
                    }
                    hotelCategories {
                        nodes {
                            id
                            name
                            slug
                        }
                    }
                    featuredImage {
                        node {
                            id
                            sourceUrl
                            altText
                            mediaDetails {
                                width
                                height
                            }
                        }
                    }
                    translations {
                        id
                        title
                        slug
                        excerpt
                        date
                        hotelDetail {
                            hotelShortAddress
                            hotelTransportation
                            latitude
                            longitude
                        }
                        hotelCategories {
                            nodes {
                                id
                                name
                                slug
                            }
                        }
                        featuredImage {
                            node {
                                id
                                sourceUrl
                                altText
                                mediaDetails {
                                    width
                                    height
                                }
                            }
                        }
                    }
                }
            }
        }
    `;

    try {
        const data = await requestGraphQL(query, {}, options);
        const nodes = data?.hotels?.nodes || [];
    
        // EN (default)
        if (!isTH) return nodes;
    
        // TH: override fields with the first translation (WPGraphQL returns “other locales” here)
        return nodes.map(h => {
          const t = h.translations?.[0];
          if (!t) return h; // fallback to base if no TH
          return {
            ...h,
            title: t.title ?? h.title,
            slug: t.slug ?? h.slug,
            excerpt: t.excerpt ?? h.excerpt,
            date: t.date ?? h.date,
            hotelDetail: t.hotelDetail ?? h.hotelDetail,
            hotelCategories: t.hotelCategories ?? h.hotelCategories,
            featuredImage: t.featuredImage ?? h.featuredImage,
          };
        });
    } catch (error) {
        return handleBlockRequestError(
            error,
            options,
            [],
            "GraphQL fetch error for hotels with coordinates:"
        );
    }
}


export async function GetAllCategories(isTH = false, options = {}) {
    const query = gql`
      query GetAllCategories {
        hotelCategories {
          nodes {
            id
            name
            slug
            count
            translations {
              id
              name
              slug
              count
            }
          }
        }
      }
    `;
    
    try {
        const data = await requestGraphQL(query, {}, options);
        const nodes = data?.hotelCategories?.nodes ?? [];
        const cats = nodes
            .map(c => {
                const t = isTH && c.translations?.[0] ? c.translations[0] : null;
                return {
                id: t?.id ?? c.id,
                name: t?.name ?? c.name,
                slug: t?.slug ?? c.slug,
                count: (isTH ? t?.count : c.count) ?? 0,
                };
            })
            .filter(c => c.count > 0); // ✅ only categories that have posts
        return cats.map(({ count, ...rest }) => rest);

    } catch (error) {
        return handleBlockRequestError(
            error,
            options,
            [],
            "GraphQL fetch error for hotel categories:"
        );
    }
}

export async function GetPageWithRetailInformation(slug, preferTranslation = false, options = {}) {
    const query = gql`
        query GetPageWithRetailInformation($uri: String!) {
            pageBy(uri: $uri) {
                translations {
                    editorBlocks {
                        ... on AcfRetailInformation {
                            blockRetailInformation {
                                retailInformation {
                                    popupTriggerText
                                    popupTriggerImage {
                                        node {
                                            sourceUrl
                                            altText
                                        }
                                    }
                                    popupContentTitle
                                    popupContent
                                    popupContentImage {
                                        node {
                                            sourceUrl
                                            altText
                                        }
                                    }
                                    popupContentMeta {
                                        popupContentLocation
                                        popupContentBusinessHour
                                        popupContentCapacity
                                    }
                                }
                            }
                        }
                    }
                }
                editorBlocks {
                    ... on AcfRetailInformation {
                        blockRetailInformation {
                            retailInformation {
                                popupTriggerText
                                popupTriggerImage {
                                    node {
                                        sourceUrl
                                        altText
                                    }
                                }
                                popupContentTitle
                                popupContent
                                popupContentImage {
                                    node {
                                        sourceUrl
                                        altText
                                    }
                                }
                                popupContentMeta {
                                    popupContentLocation
                                    popupContentBusinessHour
                                    popupContentCapacity
                                }
                            }
                        }
                    }
                }
            }
        }
    `;

    const variables = { uri: slug };
    let data;
    try {
        data = await requestGraphQL(query, variables, withPageCacheTags(slug, options));
    } catch (error) {
        return handleBlockRequestError(
            error,
            options,
            [],
            "GraphQL fetch error for retail information:"
        );
    }

    const baseBlocks = data?.pageBy?.editorBlocks || [];
    const transBlocks = data?.pageBy?.translations?.[0]?.editorBlocks || [];
    const blocks = (preferTranslation && transBlocks?.length) ? transBlocks : baseBlocks;

    return blocks
        .filter(b => b?.blockRetailInformation)
        .map(b => {
            const bd = b.blockRetailInformation;
            return {
                items: (bd.retailInformation || []).map(item => ({
                    triggerText: item.popupTriggerText || '',
                    triggerImage: item.popupTriggerImage?.node?.sourceUrl || null,
                    triggerImageAlt: item.popupTriggerImage?.node?.altText || '',
                    contentTitle: item.popupContentTitle || '',
                    content: item.popupContent || '',
                    contentImage: item.popupContentImage?.node?.sourceUrl || null,
                    contentImageAlt: item.popupContentImage?.node?.altText || '',
                    location: item.popupContentMeta?.popupContentLocation || '',
                    businessHour: item.popupContentMeta?.popupContentBusinessHour || '',
                    capacity: item.popupContentMeta?.popupContentCapacity || '',
                })),
            };
        });
}
