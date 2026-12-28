{{-- Mobile Chrome/Safari stability fix for Vaul bottom drawers & forms in Xboard admin --}}
<style id="xboard-admin-mobile-fix-css">
  @media (max-width: 767px) {
    /*
     * 1. Stop Vaul's visualViewport repositionInputs loop and drag transforms
     *    from bouncing or pushing bottom drawers off-screen on mobile Chrome.
     */
    [data-vaul-drawer][data-vaul-drawer-direction="bottom"] {
      top: auto !important;
      left: 0 !important;
      right: 0 !important;
      bottom: var(--xboard-mobile-kb, 0px) !important;
      height: auto !important;
      max-height: var(--xboard-mobile-drawer-max-h, 88vh) !important;
      max-height: var(--xboard-mobile-drawer-max-h, 88dvh) !important;
      margin-top: 0 !important;
      transform: none !important;
      transition: none !important;
      animation: none !important;
      touch-action: pan-y !important;
      overscroll-behavior: contain;
      padding-bottom: env(safe-area-inset-bottom, 0px);
    }

    /* Hide the drag handle pill while swipe-to-dismiss is disabled on forms */
    [data-vaul-drawer][data-vaul-no-drag] > div.mx-auto.mt-4.h-2 {
      display: none !important;
    }

    /* Keep background page still (disable Vaul shouldScaleBackground jitter) */
    [data-vaul-drawer-wrapper] {
      transform: none !important;
      border-radius: 0 !important;
      transition: none !important;
    }

    /* Compact drawer header, form spacing, and horizontal 1-row footer so more fields stay visible with keyboard open */
    [data-vaul-drawer] > div.border-b {
      padding: 12px 16px 10px !important;
    }

    [data-vaul-drawer] > div.overflow-y-auto > div {
      padding: 12px 16px !important;
    }

    [data-vaul-drawer] > div.border-t {
      padding: 10px 16px !important;
    }

    [data-vaul-drawer] > div.border-t > div.flex.flex-col {
      flex-direction: row !important;
      flex-wrap: wrap !important;
      gap: 8px !important;
    }

    [data-vaul-drawer] > div.border-t > div.flex.flex-col > div {
      flex: 1 0 100% !important;
    }

    [data-vaul-drawer] > div.border-t > div.flex.flex-col > button {
      flex: 1 1 0% !important;
      height: 38px !important;
    }

    /* Ensure the scrollable form body inside the drawer scrolls smoothly */
    [data-vaul-drawer] .overflow-y-auto {
      -webkit-overflow-scrolling: touch;
      overscroll-behavior: contain;
      touch-action: pan-y !important;
    }

    /*
     * 2. Prevent iOS/mobile Chrome auto-zoom on <16px inputs, stop flex
     *    inputs (e.g. email_prefix + @ + email_suffix) from overflowing, and
     *    neutralize Vaul's translateY(-2000px) focus hack.
     */
    [data-vaul-drawer] input,
    [data-vaul-drawer] textarea,
    [data-vaul-drawer] select,
    [role="dialog"] input,
    [role="dialog"] textarea,
    [role="dialog"] select {
      font-size: 16px !important;
      min-width: 0;
      transform: none !important;
    }

    [data-vaul-drawer] form .flex.items-center.gap-0 input {
      padding-inline: 8px !important;
    }

    [data-vaul-drawer] .grid > *,
    [role="dialog"] .grid > * {
      min-width: 0;
    }

    /* Stack multi-column form grids on narrow mobile screens and keep button text inside bounds */
    [data-vaul-drawer] form .grid.grid-cols-2,
    [data-vaul-drawer] form .grid.grid-cols-3 {
      grid-template-columns: minmax(0, 1fr) !important;
    }

    [data-vaul-drawer] form button.text-left,
    [data-vaul-drawer] form button[role="combobox"],
    [data-vaul-drawer] form button[aria-haspopup] {
      justify-content: space-between !important;
      max-width: 100% !important;
      overflow: hidden !important;
    }

    [data-vaul-drawer] form button.text-left > span,
    [data-vaul-drawer] form button[role="combobox"] > span,
    [data-vaul-drawer] form button[aria-haspopup] > span {
      min-width: 0 !important;
      overflow: hidden !important;
      text-overflow: ellipsis !important;
      white-space: nowrap !important;
    }

    [data-vaul-drawer] form button > svg {
      flex-shrink: 0 !important;
    }

    /* 3. Keep Radix Select / DatePicker popovers cleanly above the drawer, and center calendar popovers */
    [data-radix-popper-content-wrapper] {
      z-index: 60 !important;
      max-width: calc(100vw - 16px) !important;
    }

    [data-radix-popper-content-wrapper]:has(table) {
      position: fixed !important;
      top: 50% !important;
      left: 50% !important;
      transform: translate(-50%, -50%) !important;
      max-width: calc(100vw - 24px) !important;
      max-height: calc(100dvh - 32px) !important;
      overflow: auto !important;
      border-radius: 12px;
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.28);
    }
  }
</style>
<script id="xboard-admin-mobile-fix-js">
  (() => {
    if (window.__xboardAdminMobileFixInstalled) {
      return;
    }
    window.__xboardAdminMobileFixInstalled = true;

    const MOBILE_QUERY = '(max-width: 767px)';
    const isMobile = () =>
      typeof window.matchMedia === 'function' &&
      window.matchMedia(MOBILE_QUERY).matches;

    const isEditable = (el) => {
      if (!(el instanceof HTMLElement)) return false;
      const tag = el.tagName;
      if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
      if (tag === 'INPUT') {
        const type = (el.getAttribute('type') || 'text').toLowerCase();
        return !['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'range'].includes(type);
      }
      return el.isContentEditable;
    };

    /*
     * 1. Stop Vaul's onPress from calling setPointerCapture on form inputs,
     *    buttons, and scroll containers inside mobile drawers.
     */
    const origSetPointerCapture = Element.prototype.setPointerCapture;
    if (typeof origSetPointerCapture === 'function') {
      Element.prototype.setPointerCapture = function (pointerId) {
        if (
          isMobile() &&
          typeof this.closest === 'function' &&
          this.closest('[data-vaul-drawer]') &&
          !(typeof this.matches === 'function' && this.matches('input[type="range"], [role="slider"]'))
        ) {
          return;
        }
        return origSetPointerCapture.call(this, pointerId);
      };
    }

    /*
     * 2. Mark every Vaul drawer with Vaul's own data-vaul-no-drag attribute on
     *    mobile so scrolling or tapping inside forms can never trigger swipe
     *    dismissal.
     */
    const syncDrawerDragLock = () => {
      const mobile = isMobile();
      const drawers = document.querySelectorAll('[data-vaul-drawer]');
      for (const drawer of drawers) {
        if (mobile) {
          if (!drawer.hasAttribute('data-vaul-no-drag')) {
            drawer.setAttribute('data-vaul-no-drag', '');
          }
        } else if (drawer.hasAttribute('data-vaul-no-drag')) {
          drawer.removeAttribute('data-vaul-no-drag');
        }
      }
    };

    /*
     * 3. Sync clean CSS variables for keyboard offset & max-height instead of
     *    Vaul's jittery inline height/bottom mutations.
     */
    let vpRaf = 0;
    const syncViewportVars = () => {
      vpRaf = 0;
      const root = document.documentElement;
      if (!isMobile() || !document.querySelector('[data-vaul-drawer]')) {
        root.style.removeProperty('--xboard-mobile-kb');
        root.style.removeProperty('--xboard-mobile-drawer-max-h');
        return;
      }

      const vv = window.visualViewport;
      if (!vv) {
        root.style.setProperty('--xboard-mobile-kb', '0px');
        root.style.setProperty('--xboard-mobile-drawer-max-h', '88dvh');
        return;
      }

      // Do not fight user pinch-zoom.
      if (vv.scale && vv.scale > 1.02) {
        return;
      }

      // With interactive-widget=resizes-content on Android Chrome, innerHeight
      // shrinks alongside visualViewport.height so rawKb stays ~0. On iOS
      // WebKit, rawKb tracks the keyboard height; ignore small URL-bar shifts.
      const rawKb = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      const kb = rawKb >= 60 ? rawKb : 0;
      const maxH = Math.max(240, Math.floor(vv.height * (kb > 0 ? 0.96 : 0.92)));

      root.style.setProperty('--xboard-mobile-kb', `${kb}px`);
      root.style.setProperty('--xboard-mobile-drawer-max-h', `${maxH}px`);
    };

    const scheduleViewportSync = () => {
      if (vpRaf) return;
      vpRaf = window.requestAnimationFrame(syncViewportVars);
    };

    let suppressOverlayUntil = 0;

    /*
     * 4. If the soft keyboard is open while editing a drawer form, tapping the
     *    backdrop overlay first dismisses the keyboard instead of closing the
     *    whole drawer and losing half-filled input.
     */
    const guardOverlayDismiss = (event) => {
      if (!isMobile()) return;
      const target = event.target instanceof Element ? event.target : null;
      if (!target || !target.matches('[data-vaul-overlay]')) return;

      const now = Date.now();
      if (now < suppressOverlayUntil) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }

      const active = document.activeElement;
      if (event.type === 'pointerdown' && isEditable(active) && active.closest('[data-vaul-drawer]')) {
        suppressOverlayUntil = now + 350;
        event.preventDefault();
        event.stopPropagation();
        active.blur();
      }
    };

    document.addEventListener('pointerdown', guardOverlayDismiss, true);
    document.addEventListener('mousedown', guardOverlayDismiss, true);
    document.addEventListener('click', guardOverlayDismiss, true);

    /*
     * 5. Keep the focused input comfortably visible inside the drawer once the
     *    soft keyboard finishes opening.
     */
    document.addEventListener(
      'focusin',
      (event) => {
        if (!isMobile()) return;
        const target = event.target;
        if (!isEditable(target) || !target.closest('[data-vaul-drawer]')) return;
        scheduleViewportSync();
        window.setTimeout(() => {
          if (document.activeElement === target && target.isConnected) {
            scheduleViewportSync();
            try {
              target.scrollIntoView({ block: 'center', behavior: 'smooth' });
            } catch {
              target.scrollIntoView(false);
            }
          }
        }, 220);
      },
      true
    );

    document.addEventListener(
      'focusout',
      () => {
        if (!isMobile()) return;
        window.setTimeout(scheduleViewportSync, 120);
      },
      true
    );

    const nodeTouchesDrawer = (node) =>
      node instanceof Element &&
      (node.matches('[data-vaul-drawer]') || Boolean(node.querySelector('[data-vaul-drawer]')));

    const startObserver = () => {
      syncDrawerDragLock();
      scheduleViewportSync();

      if (!document.body) return;
      const observer = new MutationObserver((records) => {
        for (const record of records) {
          for (const node of record.addedNodes) {
            if (nodeTouchesDrawer(node)) {
              syncDrawerDragLock();
              scheduleViewportSync();
              return;
            }
          }
          for (const node of record.removedNodes) {
            if (nodeTouchesDrawer(node)) {
              scheduleViewportSync();
              return;
            }
          }
        }
      });
      observer.observe(document.body, {
        childList: true,
        subtree: true,
      });
    };

    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', scheduleViewportSync);
      window.visualViewport.addEventListener('scroll', scheduleViewportSync);
    }
    window.addEventListener('resize', () => {
      syncDrawerDragLock();
      scheduleViewportSync();
    });

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', startObserver, { once: true });
    } else {
      startObserver();
    }
  })();
</script>
