'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';

/*
 * Shows Popup Maker popups on the headless site. WordPress does the editing;
 * the mu-plugin (bitec/v1/popups) hands over each popup's rendered content and
 * the settings below, already turned into frontend URL paths.
 *
 *   triggers   auto_open (after `delay` ms), click_open (extra selectors),
 *              exit_intent, and always .popmake-{ID} / .popmake-{slug} /
 *              a[href="#popmake-{ID}"] like Popup Maker itself
 *   cookies    set on open or close; a trigger whose cookie exists is skipped
 *   conditions groups ANDed, rules in a group ORed; no conditions = every page
 *
 * One popup is open at a time. Elements with .pum-close / .popmake-close inside
 * a popup close it.
 */

const SIZE_WIDTHS = {
  nano: '10%',
  micro: '20%',
  tiny: '30%',
  small: '40%',
  medium: '60%',
  normal: '70%',
  large: '80%',
  xlarge: '95%',
  auto: 'fit-content',
};

const CLOSE_LABEL = { en: 'Close', th: 'ปิด' };

function decodePath(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function normalizePath(value) {
  const path = decodePath(String(value || '/').split(/[?#]/)[0]);
  return path.length > 1 ? path.replace(/\/+$/, '') : '/';
}

function isInLanguage(path, lang) {
  const isThai = path === '/th' || path.startsWith('/th/');
  return lang === 'th' ? isThai : !isThai;
}

/** "/event/foo" is under "/event/"; "/event" itself is not. */
function isUnder(path, prefix) {
  return `${path}/`.startsWith(prefix) && path !== normalizePath(prefix);
}

function ruleMatches(rule, path, lang) {
  const paths = Array.isArray(rule?.paths) ? rule.paths.map(decodePath) : [];
  let matched;
  switch (rule?.match) {
    case 'exact':
      matched = paths.some((candidate) => normalizePath(candidate) === path);
      break;
    case 'prefix':
      matched = paths.some((prefix) => isUnder(path, prefix));
      break;
    case 'pages':
      matched = isInLanguage(path, lang) && !paths.some((prefix) => isUnder(path, prefix));
      break;
    default:
      // A Popup Maker condition this site cannot check never matches,
      // so a popup is never shown somewhere the editor did not intend.
      return false;
  }
  return rule.not ? !matched : matched;
}

function popupAppliesTo(popup, path, lang) {
  const groups = Array.isArray(popup.conditions) ? popup.conditions : [];
  if (!groups.length) return true;
  return groups.every((group) => group.some((rule) => ruleMatches(rule, path, lang)));
}

function deviceAllows(popup) {
  const width = window.innerWidth;
  if (popup.display?.disableOnMobile && width < 768) return false;
  if (popup.display?.disableOnTablet && width >= 768 && width < 1024) return false;
  return true;
}

function hasCookie(name) {
  if (!name) return false;
  return document.cookie.split(';').some((part) => part.trim().startsWith(`${name}=`));
}

function setCookie(name, maxAge) {
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  const age = maxAge > 0 ? `; Max-Age=${maxAge}` : '';
  document.cookie = `${name}=1; Path=/; SameSite=Lax${age}${secure}`;
}

function blockedByCookie(trigger) {
  return (trigger?.cookies || []).some(hasCookie);
}

function clickSelector(popup) {
  const selectors = [
    `.popmake-${popup.id}`,
    `a[href="#popmake-${popup.id}"]`,
  ];
  if (popup.slug && /^[\w-]+$/.test(popup.slug)) selectors.push(`.popmake-${popup.slug}`);
  return selectors.join(', ');
}

function closestMatch(target, selector) {
  if (!selector || !(target instanceof Element)) return null;
  try {
    return target.closest(selector);
  } catch {
    // An invalid "extra selectors" value typed in wp-admin.
    return null;
  }
}

const UNITS = new Set(['px', '%', 'em', 'rem', 'vw', 'vh']);
const VIEWPORT_GAP = 32; // px kept free around a popup on small screens

/** "640" + "px" → "640px"; '' or 0 → null. Popup Maker may save "640px". */
function cssLength(value, unit = 'px') {
  const number = parseFloat(value);
  if (!(number > 0)) return null;
  return `${number}${UNITS.has(unit) ? unit : 'px'}`;
}

function cssOffset(value) {
  const number = parseFloat(value);
  return `${number > 0 ? number : 0}px`;
}

/** "center top", "left bottom"… → { x, y } */
function popupLocation(location) {
  const parts = String(location || 'center top').split(/\s+/);
  return {
    x: parts.find((part) => part === 'left' || part === 'right') || 'center',
    y: parts.find((part) => part === 'top' || part === 'bottom') || 'center',
  };
}

/**
 * Inline styles for Popup Maker's Display tab: size (responsive presets with
 * min/max width, auto, or custom width/height) and position (location plus
 * the offset from that edge). Never wider or taller than the window.
 */
function dialogStyle(display = {}) {
  const style = {};
  const { x, y } = popupLocation(display.location);
  const fullWidth = `calc(100vw - ${VIEWPORT_GAP}px)`;

  if (display.size === 'custom') {
    style.width = cssLength(display.customWidth, display.customWidthUnit) || SIZE_WIDTHS.medium;
    if (!display.customHeightAuto) {
      const height = cssLength(display.customHeight, display.customHeightUnit);
      if (height) style.height = height;
    }
  } else if (display.size === 'auto') {
    style.width = SIZE_WIDTHS.auto;
  } else {
    style.width = SIZE_WIDTHS[display.size] || SIZE_WIDTHS.medium;
    const min = cssLength(display.responsiveMinWidth, display.responsiveMinWidthUnit);
    const max = cssLength(display.responsiveMaxWidth, display.responsiveMaxWidthUnit);
    if (min) style.minWidth = `min(${min}, ${fullWidth})`;
    if (max) style.maxWidth = `min(${max}, ${fullWidth})`;
  }

  let verticalSpace = VIEWPORT_GAP;
  if (y === 'top') {
    style.marginTop = cssOffset(display.positionTop);
    style.marginBottom = 'auto';
    verticalSpace = parseFloat(style.marginTop) + VIEWPORT_GAP / 2;
  } else if (y === 'bottom') {
    style.marginBottom = cssOffset(display.positionBottom);
    style.marginTop = 'auto';
    verticalSpace = parseFloat(style.marginBottom) + VIEWPORT_GAP / 2;
  }
  style.maxHeight = `calc(100dvh - ${verticalSpace}px)`;
  if (style.height) style.height = `min(${style.height}, ${style.maxHeight.slice(5, -1)})`;

  if (x === 'left') {
    style.marginLeft = cssOffset(display.positionLeft);
    style.marginRight = 'auto';
  } else if (x === 'right') {
    style.marginRight = cssOffset(display.positionRight);
    style.marginLeft = 'auto';
  }

  // Popup Theme container padding / corner radius (Popup Maker → Popup Themes).
  const padding = parseFloat(display.padding);
  if (padding >= 0) style['--bitec-popup-padding'] = `${padding}px`;
  const radius = parseFloat(display.borderRadius);
  if (radius >= 0) style.borderRadius = `${radius}px`;

  return { style, x, y };
}

/**
 * @param {{ popups: Array<object>, lang: 'en'|'th' }} props
 */
export default function PopupManager({ popups, lang }) {
  const pathname = usePathname();
  const path = normalizePath(pathname);
  const [openId, setOpenId] = useState(null);
  const dialogRef = useRef(null);
  const openIdRef = useRef(null);

  const activePopups = useMemo(
    () => popups.filter((popup) => popupAppliesTo(popup, path, lang)),
    [popups, path, lang]
  );

  const openPopup = useCallback((popup) => {
    if (openIdRef.current !== null || !deviceAllows(popup)) return;
    openIdRef.current = popup.id;
    (popup.cookies || [])
      .filter((cookie) => cookie.event === 'on_popup_open')
      .forEach((cookie) => setCookie(cookie.name, cookie.maxAge));
    setOpenId(popup.id);
  }, []);

  // Auto-open and exit-intent triggers, once per page view.
  useEffect(() => {
    const timers = [];
    const exitIntent = [];

    activePopups.forEach((popup) => {
      (popup.triggers || []).forEach((trigger) => {
        if (blockedByCookie(trigger)) return;
        if (trigger.type === 'auto_open') {
          timers.push(window.setTimeout(() => openPopup(popup), Number(trigger.delay) || 0));
        } else if (trigger.type === 'exit_intent') {
          exitIntent.push(popup);
        }
      });
    });

    const onMouseOut = (event) => {
      if (event.relatedTarget || event.clientY > 0) return;
      const popup = exitIntent.shift();
      if (popup) openPopup(popup);
    };
    if (exitIntent.length) document.addEventListener('mouseout', onMouseOut);

    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      document.removeEventListener('mouseout', onMouseOut);
    };
  }, [activePopups, openPopup]);

  // Click triggers, delegated so they work for content rendered later.
  useEffect(() => {
    if (!activePopups.length) return undefined;

    const onClick = (event) => {
      if (event.defaultPrevented || event.button !== 0) return;
      for (const popup of activePopups) {
        let hit = closestMatch(event.target, clickSelector(popup));
        if (!hit) {
          const trigger = (popup.triggers || []).find(
            (item) => item.type === 'click_open'
              && item.selectors
              && !blockedByCookie(item)
              && closestMatch(event.target, item.selectors)
          );
          hit = trigger ? event.target : null;
        }
        if (hit) {
          event.preventDefault();
          openPopup(popup);
          return;
        }
      }
    };

    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [activePopups, openPopup]);

  const popup = openId === null ? null : popups.find((item) => item.id === openId);
  const display = popup?.display || {};

  // Show the dialog once it is in the DOM; lock page scroll while it is modal.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!popup || !dialog || dialog.open) return undefined;

    const previousFocus = document.activeElement;
    const html = document.documentElement;
    const previousOverflow = html.style.overflow;
    if (display.overlay) {
      dialog.showModal();
      html.style.overflow = 'hidden';
    } else {
      dialog.show();
    }
    return () => {
      html.style.overflow = previousOverflow;
      if (previousFocus instanceof HTMLElement) previousFocus.focus({ preventScroll: true });
    };
  }, [popup, display.overlay]);

  // Esc for a non-modal popup (a modal <dialog> handles Esc itself).
  useEffect(() => {
    if (!popup || display.overlay || !display.closeOnEsc) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') dialogRef.current?.close();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [popup, display.overlay, display.closeOnEsc]);

  // Every way of closing ends in the dialog's close event.
  const handleClose = useCallback(() => {
    if (popup) {
      (popup.cookies || [])
        .filter((cookie) => cookie.event === 'on_popup_close')
        .forEach((cookie) => setCookie(cookie.name, cookie.maxAge));
    }
    openIdRef.current = null;
    setOpenId(null);
  }, [popup]);

  if (!popup) return null;

  const { style, x, y } = dialogStyle(display);
  const titleId = `bitec-popup-title-${popup.id}`;
  const closeDelay = Number(display.closeButtonDelay) || 0;

  return (
    <dialog
      ref={dialogRef}
      className="bitec-popup"
      data-popup-id={popup.id}
      data-size={display.size || 'medium'}
      data-x={x}
      data-y={y}
      style={style}
      aria-labelledby={popup.title ? titleId : undefined}
      aria-label={popup.title ? undefined : popup.slug || 'Popup'}
      onClose={handleClose}
      onCancel={(event) => {
        if (!display.closeOnEsc) event.preventDefault();
      }}
      onClick={(event) => {
        // A click on the dialog box itself (not its content) is the backdrop.
        if (event.target === dialogRef.current && display.closeOnOverlayClick) {
          dialogRef.current.close();
          return;
        }
        if (closestMatch(event.target, '.pum-close, .popmake-close')) {
          event.preventDefault();
          dialogRef.current?.close();
        }
      }}
    >
      {popup.css ? <style dangerouslySetInnerHTML={{ __html: popup.css }} /> : null}
      <div className="bitec-popup__inner">
        <button
          type="button"
          className="bitec-popup__close"
          // Popup Maker's "close button delay": hidden for that many ms.
          style={closeDelay ? { animationDelay: `${closeDelay}ms` } : undefined}
          data-delayed={closeDelay ? '' : undefined}
          aria-label={CLOSE_LABEL[lang] || CLOSE_LABEL.en}
          onClick={() => dialogRef.current?.close()}
        >
          {display.closeText || <span aria-hidden="true">×</span>}
        </button>
        {popup.title ? (
          <h2 id={titleId} className="bitec-popup__title">{popup.title}</h2>
        ) : null}
        <div
          className="bitec-popup__content entry-content"
          dangerouslySetInnerHTML={{ __html: popup.content }}
        />
      </div>
    </dialog>
  );
}
