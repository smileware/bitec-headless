<?php
/**
 * Plugin Name: BITEC Headless Origin Controls
 * Description: Lean event REST API, Popup Maker popups for the frontend, a grayscale (mourning) mode setting, targeted Next.js revalidation, an optional GraphQL origin gate, a hidden public user list, 301s from public backend pages to the frontend, and core REST wiring kept on wp_block.
 * Version: 1.6.0
 */

defined('ABSPATH') || exit;

/**
 * Required wp-config.php constants (values must never be committed):
 * BITEC_REVALIDATE_URL
 * BITEC_REVALIDATE_SECRET
 * BITEC_GRAPHQL_ORIGIN_SECRET
 * BITEC_GRAPHQL_GATE_ENABLED (keep false until the frontend rollout is verified)
 */

function bitec_headless_graphql_gate() {
    if (!defined('BITEC_GRAPHQL_GATE_ENABLED') || !BITEC_GRAPHQL_GATE_ENABLED) {
        return;
    }

    $path = wp_parse_url(isset($_SERVER['REQUEST_URI']) ? $_SERVER['REQUEST_URI'] : '', PHP_URL_PATH);
    if (rtrim((string) $path, '/') !== '/graphql') {
        return;
    }

    if (is_user_logged_in() && current_user_can('manage_options')) {
        return;
    }

    $expected = defined('BITEC_GRAPHQL_ORIGIN_SECRET') ? (string) BITEC_GRAPHQL_ORIGIN_SECRET : '';
    $provided = isset($_SERVER['HTTP_X_BITEC_ORIGIN_KEY'])
        ? (string) $_SERVER['HTTP_X_BITEC_ORIGIN_KEY']
        : '';

    if ($expected !== '' && $provided !== '' && hash_equals($expected, $provided)) {
        return;
    }

    status_header(403);
    nocache_headers();
    wp_send_json_error(array('message' => 'GraphQL origin access denied'), 403);
}
add_action('init', 'bitec_headless_graphql_gate', 0);

function bitec_headless_event_timestamp($value) {
    if (!$value) {
        return null;
    }
    $timestamp = strtotime((string) $value);
    return $timestamp === false ? null : $timestamp;
}

function bitec_headless_event_overlaps_period($start, $end, $month, $year) {
    if (!$month && !$year) {
        return true;
    }

    $start_year = (int) gmdate('Y', $start);
    $end_year = (int) gmdate('Y', $end);
    $first_year = $year ? (int) $year : $start_year;
    $last_year = $year ? (int) $year : $end_year;

    for ($candidate_year = $first_year; $candidate_year <= $last_year; $candidate_year++) {
        $candidate_month = $month ? (int) $month : 1;
        $period_start = gmmktime(0, 0, 0, $candidate_month, 1, $candidate_year);
        $period_end = $month
            ? gmmktime(23, 59, 59, $candidate_month + 1, 0, $candidate_year)
            : gmmktime(23, 59, 59, 12, 31, $candidate_year);
        if ($start <= $period_end && $end >= $period_start) {
            return true;
        }
    }
    return false;
}

function bitec_headless_event_term_nodes($post_id, $taxonomy) {
    $terms = wp_get_post_terms($post_id, $taxonomy);
    if (is_wp_error($terms)) {
        return array();
    }

    return array_map(function ($term) use ($taxonomy) {
        $node = array(
            'id' => (string) $term->term_id,
            'name' => $term->name,
            'slug' => $term->slug,
        );
        if ($taxonomy === 'event-location') {
            $color = function_exists('get_field')
                ? get_field('event_location_color', $taxonomy . '_' . $term->term_id)
                : null;
            $node['taxonomyEventLocation'] = array('eventLocationColor' => $color ?: '');
        }
        return $node;
    }, $terms);
}

function bitec_headless_event_node($post_id) {
    $image_id = get_post_thumbnail_id($post_id);
    $image_url = $image_id ? wp_get_attachment_image_url($image_id, 'full') : '';
    $image_alt = $image_id ? get_post_meta($image_id, '_wp_attachment_image_alt', true) : '';

    return array(
        'id' => (string) $post_id,
        'slug' => get_post_field('post_name', $post_id),
        'title' => html_entity_decode(get_the_title($post_id), ENT_QUOTES | ENT_HTML5, 'UTF-8'),
        'translations' => array(),
        'featuredImage' => $image_url ? array(
            'node' => array(
                'sourceUrl' => $image_url,
                'altText' => $image_alt ?: get_the_title($post_id),
            ),
        ) : null,
        'eventFieldGroup' => array(
            'eventStartdate' => get_post_meta($post_id, 'event_startdate', true),
            'eventEnddate' => get_post_meta($post_id, 'event_enddate', true),
            'eventHall' => get_post_meta($post_id, 'event_hall', true),
            'fieldGroupName' => 'eventFieldGroup',
        ),
        'eventCategories' => array(
            'nodes' => bitec_headless_event_term_nodes($post_id, 'event-category'),
        ),
        'eventLocation' => array(
            'nodes' => bitec_headless_event_term_nodes($post_id, 'event-location'),
        ),
    );
}

function bitec_headless_event_ids($language) {
    $query = new WP_Query(array(
        'post_type' => 'event',
        'post_status' => 'publish',
        'posts_per_page' => -1,
        'fields' => 'ids',
        'no_found_rows' => true,
        'orderby' => 'none',
        'lang' => $language,
        'update_post_meta_cache' => true,
        'update_post_term_cache' => true,
    ));
    return $query->posts;
}

function bitec_headless_event_matches_bitec_live($post_id) {
    foreach (array('event-category', 'event-location') as $taxonomy) {
        $terms = wp_get_post_terms($post_id, $taxonomy);
        if (is_wp_error($terms)) {
            continue;
        }
        foreach ($terms as $term) {
            if (strpos(strtolower($term->name), 'bitec live') !== false || $term->slug === 'bitec-live') {
                return true;
            }
        }
    }
    return false;
}

function bitec_headless_events_rest(WP_REST_Request $request) {
    $mode = sanitize_key($request->get_param('mode') ?: 'filtered');
    $allowed_modes = array('filtered', 'recent', 'bitec-live', 'categories', 'years');
    if (!in_array($mode, $allowed_modes, true)) {
        return new WP_Error('invalid_mode', 'Invalid event mode', array('status' => 400));
    }

    $language = $request->get_param('language') === 'th' ? 'th' : 'en';
    $previous_language = apply_filters('wpml_current_language', null);
    do_action('wpml_switch_language', $language);

    try {
        $ids = bitec_headless_event_ids($language);

        if ($mode === 'categories') {
            $terms = get_terms(array(
                'taxonomy' => 'event-category',
                'hide_empty' => true,
                'lang' => $language,
            ));
            if (is_wp_error($terms)) {
                return $terms;
            }
            return array_values(array_map(function ($term) {
                return array(
                    'id' => (string) $term->term_id,
                    'name' => $term->name,
                    'slug' => $term->slug,
                    'count' => (int) $term->count,
                );
            }, $terms));
        }

    if ($mode === 'years') {
        $years = array();
        foreach ($ids as $post_id) {
            foreach (array('event_startdate', 'event_enddate') as $meta_key) {
                $timestamp = bitec_headless_event_timestamp(get_post_meta($post_id, $meta_key, true));
                if ($timestamp) {
                    $years[(int) gmdate('Y', $timestamp)] = true;
                }
            }
        }
        $result = array_keys($years);
        rsort($result, SORT_NUMERIC);
        return $result;
    }

    $event_type = $request->get_param('eventType') === 'past' ? 'past' : 'upcoming';
    $month = absint($request->get_param('month'));
    $year = absint($request->get_param('year'));
    $category_id = absint($request->get_param('categoryId'));
    $today = strtotime(gmdate('Y-m-d 00:00:00'));
    $matches = array();

    foreach ($ids as $post_id) {
        $start = bitec_headless_event_timestamp(get_post_meta($post_id, 'event_startdate', true));
        if (!$start) {
            continue;
        }
        $end = bitec_headless_event_timestamp(get_post_meta($post_id, 'event_enddate', true)) ?: $start;
        $is_upcoming = $end >= $today;
        if (($event_type === 'upcoming' && !$is_upcoming) || ($event_type === 'past' && $is_upcoming)) {
            continue;
        }
        if ($category_id && !has_term($category_id, 'event-category', $post_id)) {
            continue;
        }
        if (!bitec_headless_event_overlaps_period($start, $end, $month, $year)) {
            continue;
        }
        if ($mode === 'bitec-live' && !bitec_headless_event_matches_bitec_live($post_id)) {
            continue;
        }
        $matches[] = array('id' => $post_id, 'start' => $start);
    }

    usort($matches, function ($left, $right) use ($event_type) {
        return $event_type === 'past'
            ? $right['start'] <=> $left['start']
            : $left['start'] <=> $right['start'];
    });

    $limit = min(24, max(1, absint($request->get_param('limit') ?: 9)));
    $per_page = min(24, max(1, absint($request->get_param('perPage') ?: 12)));
    $page = max(1, absint($request->get_param('page') ?: 1));
    $page_size = in_array($mode, array('recent', 'bitec-live'), true) ? $limit : $per_page;
    $offset = in_array($mode, array('recent', 'bitec-live'), true) ? 0 : ($page - 1) * $page_size;
    $selected = array_slice($matches, $offset, $page_size);
    $nodes = array_map(function ($item) {
        return bitec_headless_event_node($item['id']);
    }, $selected);

    if (in_array($mode, array('recent', 'bitec-live'), true)) {
        return $nodes;
    }

        return array(
            'events' => $nodes,
            'hasMore' => $offset + count($nodes) < count($matches),
            'total' => count($matches),
        );
    } finally {
        if ($previous_language) {
            do_action('wpml_switch_language', $previous_language);
        }
    }
}

/**
 * Popup Maker on the headless site.
 *
 * Popup Maker prints popups and their JS into the WordPress theme's footer,
 * which the Next.js frontend never loads. GET /wp-json/bitec/v1/popups?language=en
 * returns every enabled popup with its rendered content and the settings the
 * frontend's PopupManager implements, so editors keep using Popup Maker in
 * wp-admin.
 *
 * Supported (anything else is reported in `unsupported` and never shows):
 *   triggers:   auto_open (delay), click_open (extra selectors), exit_intent
 *               plus the built-in .popmake-{ID} / .popmake-{slug} / #popmake-{ID}
 *   cookies:    on_popup_open, on_popup_close (session or a duration)
 *   conditions: front page, blog index, all/selected/ID/children/index of
 *               page, post, event, gallery, hotel; the "not" toggle.
 *               Groups are ANDed and conditions in a group ORed, as in Popup Maker.
 */
function bitec_headless_popup_settings($popup_id) {
    if (function_exists('pum_get_popup')) {
        $popup = pum_get_popup($popup_id);
        if ($popup && method_exists($popup, 'get_settings')) {
            $settings = $popup->get_settings();
            if (is_array($settings)) {
                return $settings;
            }
        }
    }
    $settings = get_post_meta($popup_id, 'popup_settings', true);
    return is_array($settings) ? $settings : array();
}

function bitec_headless_popup_is_enabled($popup_id) {
    if (function_exists('pum_get_popup')) {
        $popup = pum_get_popup($popup_id);
        if ($popup && method_exists($popup, 'is_enabled')) {
            return (bool) $popup->is_enabled();
        }
    }
    $enabled = get_post_meta($popup_id, 'enabled', true);
    return $enabled === '' || (bool) $enabled;
}

/** Frontend path ("/about-bitec", "/th/event/…") of a post in one language, or null. */
function bitec_headless_post_path($post_id, $language) {
    $post_type = get_post_type($post_id);
    if (!$post_type) {
        return null;
    }
    $translated_id = (int) apply_filters('wpml_object_id', (int) $post_id, $post_type, false, $language);
    if (!$translated_id || get_post_status($translated_id) !== 'publish') {
        return null;
    }
    $language_prefix = $language === 'th' ? '/th' : '';

    if ($post_type === 'page') {
        $front_id = (int) get_option('page_on_front');
        $front_translated = $front_id
            ? (int) apply_filters('wpml_object_id', $front_id, 'page', false, $language)
            : 0;
        if ($front_translated && $front_translated === $translated_id) {
            return $language_prefix === '' ? '/' : $language_prefix;
        }
        $uri = trim(rawurldecode((string) get_page_uri($translated_id)), '/');
        return $uri === '' ? null : $language_prefix . '/' . $uri;
    }

    $prefixes = array('post' => 'news', 'event' => 'event', 'gallery' => 'gallery', 'hotel' => 'hotel');
    $slug = rawurldecode((string) get_post_field('post_name', $translated_id));
    if (!isset($prefixes[$post_type]) || $slug === '') {
        return null;
    }
    return $language_prefix . '/' . $prefixes[$post_type] . '/' . $slug;
}

function bitec_headless_popup_ids_setting($value) {
    if (is_string($value)) {
        $value = explode(',', $value);
    }
    if (!is_array($value)) {
        return array();
    }
    return array_values(array_filter(array_map('absint', $value)));
}

/**
 * One Popup Maker condition → a rule the frontend checks against the URL path:
 *   exact     path equals one of `paths`
 *   prefix    path starts with one of `paths`
 *   pages     path is in this language and not under a CPT detail prefix
 *   unsupported  never matches
 */
function bitec_headless_popup_condition($condition, $language) {
    $target = isset($condition['target']) ? (string) $condition['target'] : '';
    $settings = isset($condition['settings']) && is_array($condition['settings']) ? $condition['settings'] : array();
    $rule = array(
        'target' => $target,
        'not' => !empty($condition['not_operand']),
        'match' => 'unsupported',
        'paths' => array(),
    );
    $language_prefix = $language === 'th' ? '/th' : '';
    $detail_prefixes = array('post' => '/news/', 'event' => '/event/', 'gallery' => '/gallery/', 'hotel' => '/hotel/');
    $archives = array(
        'post' => '/news-and-activity',
        'event' => '/whats-on',
        'gallery' => '/gallery',
        'hotel' => '/visitor-guide',
    );

    if ($target === 'is_front_page') {
        $rule['match'] = 'exact';
        $rule['paths'] = array($language_prefix === '' ? '/' : $language_prefix);
        return $rule;
    }
    if ($target === 'is_home') {
        $rule['match'] = 'exact';
        $rule['paths'] = array($language_prefix . $archives['post']);
        return $rule;
    }
    if (!preg_match('/^(page|post|event|gallery|hotel)_(all|selected|ID|children|index)$/', $target, $parts)) {
        return $rule;
    }
    list(, $post_type, $kind) = $parts;

    if ($kind === 'all') {
        if ($post_type === 'page') {
            $rule['match'] = 'pages';
            $rule['paths'] = array_map(function ($prefix) use ($language_prefix) {
                return $language_prefix . $prefix;
            }, array_values($detail_prefixes));
        } else {
            $rule['match'] = 'prefix';
            $rule['paths'] = array($language_prefix . $detail_prefixes[$post_type]);
        }
        return $rule;
    }
    if ($kind === 'index') {
        if (isset($archives[$post_type])) {
            $rule['match'] = 'exact';
            $rule['paths'] = array($language_prefix . $archives[$post_type]);
        }
        return $rule;
    }

    $paths = array();
    foreach (bitec_headless_popup_ids_setting(isset($settings['selected']) ? $settings['selected'] : array()) as $id) {
        $path = bitec_headless_post_path($id, $language);
        if ($path !== null) {
            $paths[] = $path;
        }
    }
    if ($kind === 'children') {
        if ($post_type !== 'page') {
            return $rule;
        }
        $rule['match'] = 'prefix';
        $rule['paths'] = array_map(function ($path) {
            return rtrim($path, '/') . '/';
        }, $paths);
        return $rule;
    }
    $rule['match'] = 'exact';
    $rule['paths'] = $paths;
    return $rule;
}

/** A Popup Maker number setting ("640", "640px", 100) as a number string, or ''. */
function bitec_headless_popup_number($settings, $key) {
    if (!isset($settings[$key]) || $settings[$key] === '' || !is_numeric(preg_replace('/[^0-9.\-]/', '', (string) $settings[$key]))) {
        return '';
    }
    return (string) (0 + preg_replace('/[^0-9.\-]/', '', (string) $settings[$key]));
}

function bitec_headless_popup_unit($settings, $key, $default = 'px') {
    $unit = isset($settings[$key]) ? strtolower((string) $settings[$key]) : '';
    return in_array($unit, array('px', '%', 'em', 'rem', 'vw', 'vh'), true) ? $unit : $default;
}

function bitec_headless_popup_theme_settings($theme_id) {
    $theme_id = absint($theme_id);
    if (!$theme_id && function_exists('pum_get_default_theme_id')) {
        $theme_id = absint(pum_get_default_theme_id());
    }
    if (!$theme_id) {
        return array();
    }
    if (function_exists('pum_get_theme')) {
        $theme = pum_get_theme($theme_id);
        if ($theme && method_exists($theme, 'get_settings')) {
            $settings = $theme->get_settings();
            if (is_array($settings)) {
                return $settings;
            }
        }
    }
    $settings = get_post_meta($theme_id, 'popup_theme_settings', true);
    return is_array($settings) ? $settings : array();
}

/**
 * Size, position and close behaviour from the popup's Display / Close tabs,
 * plus the container padding and corner radius of its Popup Theme. Colours,
 * fonts and the close-button look of Popup Themes stay with the site's style.
 */
function bitec_headless_popup_display($settings) {
    $theme = bitec_headless_popup_theme_settings(isset($settings['theme_id']) ? $settings['theme_id'] : 0);
    return array(
        'size' => isset($settings['size']) ? (string) $settings['size'] : 'medium',
        'responsiveMinWidth' => bitec_headless_popup_number($settings, 'responsive_min_width'),
        'responsiveMinWidthUnit' => bitec_headless_popup_unit($settings, 'responsive_min_width_unit', '%'),
        'responsiveMaxWidth' => bitec_headless_popup_number($settings, 'responsive_max_width'),
        'responsiveMaxWidthUnit' => bitec_headless_popup_unit($settings, 'responsive_max_width_unit', '%'),
        'customWidth' => bitec_headless_popup_number($settings, 'custom_width'),
        'customWidthUnit' => bitec_headless_popup_unit($settings, 'custom_width_unit'),
        'customHeightAuto' => !empty($settings['custom_height_auto']),
        'customHeight' => bitec_headless_popup_number($settings, 'custom_height'),
        'customHeightUnit' => bitec_headless_popup_unit($settings, 'custom_height_unit'),
        'scrollableContent' => !empty($settings['scrollable_content']),
        'location' => isset($settings['location']) ? (string) $settings['location'] : 'center top',
        'positionTop' => bitec_headless_popup_number($settings, 'position_top'),
        'positionBottom' => bitec_headless_popup_number($settings, 'position_bottom'),
        'positionLeft' => bitec_headless_popup_number($settings, 'position_left'),
        'positionRight' => bitec_headless_popup_number($settings, 'position_right'),
        'overlay' => empty($settings['overlay_disabled']),
        'closeOnOverlayClick' => !empty($settings['close_on_overlay_click']),
        'closeOnEsc' => !empty($settings['close_on_esc_press']),
        'closeButtonDelay' => absint(isset($settings['close_button_delay']) ? $settings['close_button_delay'] : 0),
        'disableOnMobile' => !empty($settings['disable_on_mobile']),
        'disableOnTablet' => !empty($settings['disable_on_tablet']),
        'closeText' => isset($settings['close_text']) ? (string) $settings['close_text'] : '',
        'padding' => bitec_headless_popup_number($theme, 'container_padding'),
        'borderRadius' => bitec_headless_popup_number($theme, 'container_border_radius'),
    );
}

function bitec_headless_popup_node($popup_id, $language) {
    $settings = bitec_headless_popup_settings($popup_id);
    $slug = (string) get_post_field('post_name', $popup_id);
    $unsupported = array();

    $cookies = array();
    $cookie_names = array();
    foreach (isset($settings['cookies']) && is_array($settings['cookies']) ? $settings['cookies'] : array() as $cookie) {
        $event = isset($cookie['event']) ? (string) $cookie['event'] : '';
        $cookie_settings = isset($cookie['settings']) && is_array($cookie['settings']) ? $cookie['settings'] : array();
        $name = !empty($cookie_settings['name']) ? (string) $cookie_settings['name'] : 'pum-' . $popup_id;
        $key = !empty($cookie_settings['key']) ? (string) $cookie_settings['key'] : '';
        $full_name = preg_replace('/[^A-Za-z0-9_-]/', '', $name . ($key !== '' ? '-' . $key : ''));
        $cookie_names[$name] = $full_name;
        if (!in_array($event, array('on_popup_open', 'on_popup_close'), true)) {
            $unsupported[] = 'cookie:' . $event;
            continue;
        }
        $session = !empty($cookie_settings['session']);
        $time = !empty($cookie_settings['time']) ? (string) $cookie_settings['time'] : '1 month';
        $seconds = $session ? 0 : (int) strtotime('+' . $time, 0);
        $cookies[] = array(
            'event' => $event,
            'name' => $full_name,
            'maxAge' => max(0, $seconds),
        );
    }

    $triggers = array();
    foreach (isset($settings['triggers']) && is_array($settings['triggers']) ? $settings['triggers'] : array() as $trigger) {
        $type = isset($trigger['type']) ? (string) $trigger['type'] : '';
        $trigger_settings = isset($trigger['settings']) && is_array($trigger['settings']) ? $trigger['settings'] : array();
        $blocked_by = isset($trigger_settings['cookie_name']) ? (array) $trigger_settings['cookie_name'] : array();
        $blocked_by = array_values(array_filter(array_map(function ($name) use ($cookie_names) {
            $name = (string) $name;
            return isset($cookie_names[$name]) ? $cookie_names[$name] : preg_replace('/[^A-Za-z0-9_-]/', '', $name);
        }, $blocked_by)));

        if ($type === 'auto_open') {
            $triggers[] = array(
                'type' => 'auto_open',
                'delay' => isset($trigger_settings['delay']) ? absint($trigger_settings['delay']) : 500,
                'cookies' => $blocked_by,
            );
        } elseif ($type === 'click_open') {
            $triggers[] = array(
                'type' => 'click_open',
                'selectors' => isset($trigger_settings['extra_selectors']) ? (string) $trigger_settings['extra_selectors'] : '',
                'cookies' => $blocked_by,
            );
        } elseif ($type === 'exit_intent') {
            $triggers[] = array('type' => 'exit_intent', 'cookies' => $blocked_by);
        } elseif ($type !== '') {
            $unsupported[] = 'trigger:' . $type;
        }
    }

    $groups = array();
    foreach (isset($settings['conditions']) && is_array($settings['conditions']) ? $settings['conditions'] : array() as $group) {
        if (!is_array($group)) {
            continue;
        }
        $rules = array();
        foreach ($group as $condition) {
            if (!is_array($condition)) {
                continue;
            }
            $rule = bitec_headless_popup_condition($condition, $language);
            if ($rule['match'] === 'unsupported') {
                $unsupported[] = 'condition:' . $rule['target'];
            }
            $rules[] = $rule;
        }
        if ($rules) {
            $groups[] = $rules;
        }
    }

    $post = get_post($popup_id);
    $content = $post ? (string) $post->post_content : '';
    $content = has_filter('pum_popup_content')
        ? apply_filters('pum_popup_content', $content, $popup_id)
        : apply_filters('the_content', $content);

    return array(
        'id' => (int) $popup_id,
        'slug' => $slug,
        'title' => html_entity_decode((string) get_post_meta($popup_id, 'popup_title', true), ENT_QUOTES | ENT_HTML5, 'UTF-8'),
        'content' => $content,
        'css' => (string) get_post_meta($popup_id, '_gspb_post_css', true),
        'triggers' => $triggers,
        'cookies' => $cookies,
        'conditions' => $groups,
        'display' => bitec_headless_popup_display($settings),
        'unsupported' => array_values(array_unique($unsupported)),
    );
}

function bitec_headless_popups_rest(WP_REST_Request $request) {
    if (!post_type_exists('popup')) {
        return array();
    }
    $language = $request->get_param('language') === 'th' ? 'th' : 'en';
    $previous_language = apply_filters('wpml_current_language', null);
    do_action('wpml_switch_language', $language);

    try {
        $query = new WP_Query(array(
            'post_type' => 'popup',
            'post_status' => 'publish',
            'posts_per_page' => 50,
            'fields' => 'ids',
            'no_found_rows' => true,
            'orderby' => 'menu_order date',
            'order' => 'ASC',
            'lang' => $language,
            'suppress_filters' => false,
        ));
        $nodes = array();
        foreach ($query->posts as $popup_id) {
            if (bitec_headless_popup_is_enabled($popup_id)) {
                $nodes[] = bitec_headless_popup_node($popup_id, $language);
            }
        }
        return $nodes;
    } finally {
        if ($previous_language) {
            do_action('wpml_switch_language', $previous_language);
        }
    }
}

/**
 * Grayscale (mourning) mode: Settings → Grayscale in wp-admin. The client sets
 * how gray the site turns (0–100%), on every page or the home page only; the
 * frontend reads /wp-json/bitec/v1/grayscale (tag wp:grayscale) and
 * applies `filter: grayscale()` to <html>. Saving the page revalidates the site.
 */
const BITEC_GRAYSCALE_OPTION = 'bitec_grayscale';

function bitec_headless_grayscale_defaults() {
    return array(
        'enabled' => false,
        'amount' => 100,
        'scope' => 'all',
    );
}

function bitec_headless_grayscale_sanitize($input) {
    $defaults = bitec_headless_grayscale_defaults();
    $input = is_array($input) ? $input : array();
    return array(
        'enabled' => !empty($input['enabled']),
        'amount' => isset($input['amount']) ? max(0, min(100, (int) $input['amount'])) : $defaults['amount'],
        'scope' => isset($input['scope']) && $input['scope'] === 'home' ? 'home' : 'all',
    );
}

function bitec_headless_grayscale_settings() {
    return bitec_headless_grayscale_sanitize(wp_parse_args(
        (array) get_option(BITEC_GRAYSCALE_OPTION, array()),
        bitec_headless_grayscale_defaults()
    ));
}

function bitec_headless_grayscale_rest() {
    $settings = bitec_headless_grayscale_settings();
    return array(
        'enabled' => $settings['enabled'],
        'amount' => $settings['amount'],
        'scope' => $settings['scope'],
    );
}

add_action('admin_init', function () {
    register_setting('bitec_grayscale', BITEC_GRAYSCALE_OPTION, array(
        'type' => 'array',
        'sanitize_callback' => 'bitec_headless_grayscale_sanitize',
        'default' => bitec_headless_grayscale_defaults(),
        'show_in_rest' => false,
    ));
});

add_action('admin_menu', function () {
    add_options_page(
        'Grayscale (ไว้อาลัย)',
        'Grayscale (ไว้อาลัย)',
        'manage_options',
        'bitec-grayscale',
        'bitec_headless_grayscale_page'
    );
});

function bitec_headless_grayscale_page() {
    if (!current_user_can('manage_options')) {
        return;
    }
    $settings = bitec_headless_grayscale_settings();
    $name = BITEC_GRAYSCALE_OPTION;
    ?>
    <div class="wrap">
        <h1>Grayscale (ไว้อาลัย)</h1>
        <p>Turns the website black and white. Changes appear on the live site within about a minute of saving.<br>
            ปรับหน้าเว็บเป็นโทนขาว-ดำ หลังกดบันทึก หน้าเว็บจะเปลี่ยนภายในประมาณ 1 นาที</p>
        <form method="post" action="options.php">
            <?php settings_fields('bitec_grayscale'); ?>
            <table class="form-table" role="presentation">
                <tr>
                    <th scope="row">Status / สถานะ</th>
                    <td><label><input type="checkbox" name="<?php echo esc_attr($name); ?>[enabled]" value="1" <?php checked($settings['enabled']); ?>>
                        Turn on grayscale / เปิดโหมดขาว-ดำ</label></td>
                </tr>
                <tr>
                    <th scope="row"><label for="bitec-grayscale-amount">Grayscale / ความเป็นขาว-ดำ</label></th>
                    <td>
                        <input type="range" id="bitec-grayscale-range" min="0" max="100" step="1" value="<?php echo esc_attr($settings['amount']); ?>" style="width:280px;vertical-align:middle">
                        <input type="number" id="bitec-grayscale-amount" name="<?php echo esc_attr($name); ?>[amount]" min="0" max="100" step="1" value="<?php echo esc_attr($settings['amount']); ?>" class="small-text"> %
                        <p class="description">0% = normal colours / สีปกติ, 100% = fully black and white / ขาว-ดำทั้งหมด</p>
                        <div id="bitec-grayscale-preview" style="margin-top:10px;width:280px;height:36px;border-radius:4px;background:linear-gradient(90deg,#e30613,#f39200,#ffd500,#3aaa35,#009fe3,#662483);filter:grayscale(<?php echo esc_attr($settings['amount']); ?>%)"></div>
                    </td>
                </tr>
                <tr>
                    <th scope="row">Pages / หน้าที่แสดง</th>
                    <td>
                        <label><input type="radio" name="<?php echo esc_attr($name); ?>[scope]" value="all" <?php checked($settings['scope'], 'all'); ?>> Whole website / ทุกหน้า</label><br>
                        <label><input type="radio" name="<?php echo esc_attr($name); ?>[scope]" value="home" <?php checked($settings['scope'], 'home'); ?>> Home page only / เฉพาะหน้าแรก</label>
                    </td>
                </tr>
            </table>
            <?php submit_button(); ?>
        </form>
    </div>
    <script>
        (function () {
            var range = document.getElementById('bitec-grayscale-range');
            var amount = document.getElementById('bitec-grayscale-amount');
            var preview = document.getElementById('bitec-grayscale-preview');
            function sync(value) {
                value = Math.max(0, Math.min(100, parseInt(value, 10) || 0));
                range.value = value;
                amount.value = value;
                preview.style.filter = 'grayscale(' + value + '%)';
            }
            range.addEventListener('input', function () { sync(range.value); });
            amount.addEventListener('input', function () { sync(amount.value); });
        })();
    </script>
    <?php
}

function bitec_headless_queue_grayscale_revalidation() {
    $GLOBALS['bitec_headless_revalidation']['grayscale'] = array(
        'contentType' => 'grayscale',
        'paths' => array(),
    );
}
add_action('add_option_' . BITEC_GRAYSCALE_OPTION, 'bitec_headless_queue_grayscale_revalidation');
add_action('update_option_' . BITEC_GRAYSCALE_OPTION, 'bitec_headless_queue_grayscale_revalidation');

function bitec_headless_register_rest_routes() {
    register_rest_route('bitec/v1', '/events', array(
        'methods' => WP_REST_Server::READABLE,
        'callback' => 'bitec_headless_events_rest',
        'permission_callback' => '__return_true',
    ));
    register_rest_route('bitec/v1', '/popups', array(
        'methods' => WP_REST_Server::READABLE,
        'callback' => 'bitec_headless_popups_rest',
        'permission_callback' => '__return_true',
    ));
    register_rest_route('bitec/v1', '/grayscale', array(
        'methods' => WP_REST_Server::READABLE,
        'callback' => 'bitec_headless_grayscale_rest',
        'permission_callback' => '__return_true',
    ));
}
add_action('rest_api_init', 'bitec_headless_register_rest_routes');

function bitec_headless_public_paths($post_id, $post_type) {
    $paths = array();
    $languages = apply_filters('wpml_active_languages', null, array('skip_missing' => 0));
    if (!is_array($languages) || !$languages) {
        $languages = array('en' => array('language_code' => 'en'));
    }

    $prefixes = array(
        'post' => 'news',
        'event' => 'event',
        'gallery' => 'gallery',
        'hotel' => 'hotel',
    );

    foreach ($languages as $language) {
        $code = isset($language['language_code']) ? $language['language_code'] : 'en';
        $translated_id = apply_filters('wpml_object_id', $post_id, $post_type, false, $code);
        if (!$translated_id) {
            continue;
        }
        $language_prefix = $code === 'th' ? '/th' : '';
        if ($post_type === 'page') {
            $uri = trim((string) get_page_uri($translated_id), '/');
            $paths[] = $language_prefix . ($uri ? '/' . $uri : '/');
        } elseif (isset($prefixes[$post_type])) {
            $slug = get_post_field('post_name', $translated_id);
            if ($slug) {
                $paths[] = $language_prefix . '/' . $prefixes[$post_type] . '/' . $slug;
            }
        }
    }
    $archive_paths = array(
        'post' => array('/news-and-activity', '/th/news-and-activity'),
        'event' => array('/whats-on', '/th/whats-on'),
        'gallery' => array('/gallery', '/th/gallery'),
        'hotel' => array('/visitor-guide', '/th/visitor-guide'),
    );
    $related = isset($archive_paths[$post_type]) ? $archive_paths[$post_type] : array();
    $related = apply_filters('bitec_headless_archive_paths', $related, $post_type);
    return array_values(array_unique(array_merge($paths, $related)));
}

function bitec_headless_queue_content_type($post_type) {
    $paths = bitec_headless_public_paths(0, $post_type);
    $GLOBALS['bitec_headless_revalidation'][$post_type] = array(
        'contentType' => $post_type,
        'paths' => $paths,
    );
}

function bitec_headless_queue_revalidation($post_id) {
    if (wp_is_post_revision($post_id) || wp_is_post_autosave($post_id)) {
        return;
    }
    $post_type = get_post_type($post_id);
    $post_slug = (string) get_post_field('post_name', $post_id);
    if (in_array($post_type, array('wp_block', 'reusable_block'), true) && $post_slug === 'theme-footer') {
        $GLOBALS['bitec_headless_revalidation']['footer'] = array(
            'contentType' => 'footer',
            'slug' => 'theme-footer',
            'paths' => array(),
        );
        return;
    }
    if ($post_type === 'popup') {
        // Popups are fetched once per root layout under the wp:popup tag.
        $GLOBALS['bitec_headless_revalidation']['popup'] = array(
            'contentType' => 'popup',
            'paths' => array(),
        );
        return;
    }
    if (!in_array($post_type, array('page', 'post', 'event', 'gallery', 'hotel'), true)) {
        return;
    }

    if (!isset($GLOBALS['bitec_headless_revalidation'])) {
        $GLOBALS['bitec_headless_revalidation'] = array();
    }
    $GLOBALS['bitec_headless_revalidation'][$post_type] = array(
        'contentType' => $post_type,
        'slug' => $post_slug,
        'paths' => bitec_headless_public_paths($post_id, $post_type),
    );
}
add_action('save_post', 'bitec_headless_queue_revalidation', 20);
add_action('trashed_post', 'bitec_headless_queue_revalidation', 20);
add_action('before_delete_post', 'bitec_headless_queue_revalidation', 20);
// Popup Maker saves its settings (and the list-table enable toggle) after save_post.
add_action('pum_save_popup', 'bitec_headless_queue_revalidation', 20);
add_action('updated_post_meta', function ($meta_id, $object_id, $meta_key) {
    if (in_array($meta_key, array('enabled', 'popup_settings'), true) && get_post_type($object_id) === 'popup') {
        bitec_headless_queue_revalidation($object_id);
    }
}, 20, 3);
add_action('set_object_terms', function ($object_id) {
    bitec_headless_queue_revalidation($object_id);
}, 20);
add_action('edited_term', function ($term_id, $term_taxonomy_id, $taxonomy) {
    $taxonomy_types = array(
        'category' => 'post',
        'event-category' => 'event',
        'event-location' => 'event',
        'gallery-type' => 'gallery',
        'hotel-category' => 'hotel',
    );
    if (isset($taxonomy_types[$taxonomy])) {
        bitec_headless_queue_content_type($taxonomy_types[$taxonomy]);
    }
}, 20, 3);
add_action('delete_term', function ($term_id, $term_taxonomy_id, $taxonomy) {
    $taxonomy_types = array(
        'category' => 'post',
        'event-category' => 'event',
        'event-location' => 'event',
        'gallery-type' => 'gallery',
        'hotel-category' => 'hotel',
    );
    if (isset($taxonomy_types[$taxonomy])) {
        bitec_headless_queue_content_type($taxonomy_types[$taxonomy]);
    }
}, 20, 3);
add_action('wp_update_nav_menu', function () {
    $GLOBALS['bitec_headless_revalidation']['navigation'] = array(
        'contentType' => 'navigation',
        'paths' => array(),
    );
}, 20);

function bitec_headless_send_revalidation() {
    $queue = isset($GLOBALS['bitec_headless_revalidation'])
        ? $GLOBALS['bitec_headless_revalidation']
        : array();
    if (!$queue || !defined('BITEC_REVALIDATE_URL') || !defined('BITEC_REVALIDATE_SECRET')) {
        return;
    }

    foreach ($queue as $payload) {
        wp_remote_post(BITEC_REVALIDATE_URL, array(
            'timeout' => 1,
            'blocking' => false,
            'headers' => array(
                'Content-Type' => 'application/json',
                'x-revalidate-secret' => BITEC_REVALIDATE_SECRET,
            ),
            'body' => wp_json_encode($payload),
        ));
    }
}
add_action('shutdown', 'bitec_headless_send_revalidation', 20);

/**
 * The bitec theme's functions.php re-registers the core wp_block post type
 * (init, priority 20) to expose the footer to GraphQL as reusableBlock. That
 * full re-registration drops core's REST wiring: wp_block moves from
 * /wp/v2/blocks (WP_REST_Blocks_Controller) to /wp/v2/wp_block on the generic
 * posts controller, which omits content.raw in view context. The block editor
 * loads saved patterns with context=view, gets undefined content, and crashes
 * on every post-new.php / post.php with
 * "Cannot read properties of undefined (reading 'length')".
 *
 * This filter runs on every register_post_type('wp_block') call, the theme's
 * included, and puts core's REST settings back. GraphQL exposure is untouched.
 */
add_filter('register_post_type_args', function ($args, $post_type) {
    if ($post_type !== 'wp_block') {
        return $args;
    }
    $args['show_in_rest'] = true;
    $args['rest_base'] = 'blocks';
    $args['rest_controller_class'] = 'WP_REST_Blocks_Controller';
    return $args;
}, 10, 2);

/**
 * SEO audit #13: anonymous visitors must not be able to list WordPress users
 * (GET /wp-json/wp/v2/users exposes usernames). Logged-in users keep the
 * routes, because the block editor uses them for the author picker.
 */
add_filter('rest_endpoints', function ($endpoints) {
    if (is_user_logged_in()) {
        return $endpoints;
    }
    foreach (array_keys($endpoints) as $route) {
        if (preg_match('#^/wp/v2/users(?:/|$)#', $route)) {
            unset($endpoints[$route]);
        }
    }
    return $endpoints;
});

/**
 * SEO audit #2/#9: the backend renders a full copy of the site. Send anonymous
 * visitors (and crawlers) on public pages to the same page on the frontend with
 * a 301, so links that still point at the backend pass their value to www.
 *
 * Never redirected: logged-in users (previews, "View page"), wp-admin, AJAX,
 * cron, REST (/wp-json, incl. Rank Math getHead), GraphQL, feeds, robots and
 * sitemaps, and files under /wp-content (served by the web server, not WP).
 * Requests that have no frontend equivalent (search, 404, author…) are left
 * alone; the backend's noindex header still covers them.
 *
 * Kill switch: define('BITEC_BACKEND_REDIRECT_DISABLED', true) in wp-config.php.
 * Frontend origin: BITEC_FRONTEND_URL (default https://www.bitec.co.th).
 */
function bitec_headless_frontend_path() {
    $language_prefix = apply_filters('wpml_current_language', null) === 'th' ? '/th' : '';

    if (is_front_page()) {
        return $language_prefix === '' ? '/' : $language_prefix;
    }

    if (is_singular()) {
        $post = get_queried_object();
        if (!$post instanceof WP_Post || $post->post_status !== 'publish') {
            return null;
        }
        if ($post->post_type === 'page') {
            $uri = trim((string) get_page_uri($post), '/');
            return $uri === '' ? ($language_prefix === '' ? '/' : $language_prefix) : $language_prefix . '/' . $uri;
        }
        $prefixes = array('post' => 'news', 'event' => 'event', 'gallery' => 'gallery', 'hotel' => 'hotel');
        if (isset($prefixes[$post->post_type]) && $post->post_name !== '') {
            return $language_prefix . '/' . $prefixes[$post->post_type] . '/' . $post->post_name;
        }
        return null;
    }

    $archives = array(
        'post' => '/news-and-activity',
        'event' => '/whats-on',
        'gallery' => '/gallery',
        'hotel' => '/visitor-guide',
    );
    if (is_home() || is_category() || is_tag()) {
        return $language_prefix . $archives['post'];
    }
    foreach (array('event', 'gallery', 'hotel') as $post_type) {
        if (is_post_type_archive($post_type)) {
            return $language_prefix . $archives[$post_type];
        }
    }
    $taxonomies = array(
        'event-category' => 'event',
        'event-location' => 'event',
        'gallery-type' => 'gallery',
        'hotel-category' => 'hotel',
    );
    foreach ($taxonomies as $taxonomy => $post_type) {
        if (is_tax($taxonomy)) {
            return $language_prefix . $archives[$post_type];
        }
    }
    return null;
}

function bitec_headless_redirect_backend_pages() {
    if (defined('BITEC_BACKEND_REDIRECT_DISABLED') && BITEC_BACKEND_REDIRECT_DISABLED) {
        return;
    }
    if (is_user_logged_in() || is_admin() || wp_doing_ajax() || wp_doing_cron()) {
        return;
    }
    if ((defined('REST_REQUEST') && REST_REQUEST) || (function_exists('is_graphql_http_request') && is_graphql_http_request())) {
        return;
    }
    if (is_preview() || is_customize_preview() || is_feed() || is_robots() || is_trackback() || is_embed()) {
        return;
    }
    $method = isset($_SERVER['REQUEST_METHOD']) ? strtoupper((string) $_SERVER['REQUEST_METHOD']) : 'GET';
    if ($method !== 'GET' && $method !== 'HEAD') {
        return;
    }
    $request_path = (string) wp_parse_url(isset($_SERVER['REQUEST_URI']) ? $_SERVER['REQUEST_URI'] : '', PHP_URL_PATH);
    if (preg_match('#^/(?:wp-|graphql|xmlrpc\.php)|\.(?:xml|xsl|txt)$#i', $request_path)) {
        return;
    }

    $path = bitec_headless_frontend_path();
    if ($path === null) {
        return;
    }

    // Keep campaign parameters; drop WordPress query vars (?p=, ?lang=…).
    $query = array();
    foreach ($_GET as $key => $value) {
        if (is_string($value) && preg_match('/^(?:utm_[a-z]+|gclid|fbclid)$/i', (string) $key)) {
            $query[$key] = $value;
        }
    }
    $frontend = defined('BITEC_FRONTEND_URL') ? rtrim((string) BITEC_FRONTEND_URL, '/') : 'https://www.bitec.co.th';
    $target = $frontend . $path . ($query ? '?' . http_build_query($query) : '');

    nocache_headers();
    wp_redirect($target, 301, 'BITEC headless');
    exit;
}
add_action('template_redirect', 'bitec_headless_redirect_backend_pages', 0);
