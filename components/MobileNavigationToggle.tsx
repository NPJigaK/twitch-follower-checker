import { useEffect, useRef } from "react";
import { MenuIcon } from "nextra/icons";
import { useMenu } from "nextra-theme-docs";

export default function MobileNavigationToggle() {
  const { menu, setMenu } = useMenu();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const focusSearchOnOpen = useRef(false);
  const focusHomeOnClose = useRef(false);

  useEffect(() => {
    const button = buttonRef.current;
    if (!button) return;

    const desktop = window.matchMedia("(min-width: 768px)");
    const navbar = button.closest("nav");
    const getSearch = () =>
      document.querySelector<HTMLInputElement>(
        '.nextra-sidebar-container input[type="search"]',
      );
    const isPanelTarget = (target: EventTarget | null) =>
      target instanceof Element &&
      // Nextra's theme picker can move focus into a Headless UI portal.
      Boolean(
        target.closest(".nextra-sidebar-container, #headlessui-portal-root"),
      );

    let panelHasFocus = isPanelTarget(document.activeElement);
    let toggleHasFocus = document.activeElement === button;
    let searchFrame: number | undefined;
    let focusObserver: MutationObserver | undefined;

    // The theme picker and search suggestions can keep the header inert
    // until Headless UI finishes dismissing the mobile popup on rotation.
    const focusHome = () => {
      const home = navbar?.querySelector<HTMLAnchorElement>('a[href="/"]');
      if (!home || !desktop.matches) return;
      const active = document.activeElement;
      if (active !== document.body && active !== button && !isPanelTarget(active)) {
        return;
      }
      const blocked = home.closest("[inert]");
      if (blocked) {
        focusObserver = new MutationObserver(() => {
          focusObserver?.disconnect();
          focusHome();
        });
        focusObserver.observe(blocked, { attributeFilter: ["inert"] });
      } else {
        home.focus({ preventScroll: true });
      }
    };

    if (!menu && focusHomeOnClose.current) {
      focusHomeOnClose.current = false;
      focusHome();
    }

    if (menu && focusSearchOnOpen.current) {
      focusSearchOnOpen.current = false;
      // Nextra makes the panel visible in its effect for the open state.
      searchFrame = window.requestAnimationFrame(() => {
        if (!desktop.matches) getSearch()?.focus({ preventScroll: true });
      });
    }

    const handleFocus = ({ target }: FocusEvent) => {
      panelHasFocus = isPanelTarget(target);
      toggleHasFocus = target === button;
      // Tab may continue to the page beyond this non-modal disclosure.
      if (
        menu &&
        !desktop.matches &&
        !panelHasFocus &&
        target instanceof Node &&
        !navbar?.contains(target)
      ) {
        setMenu(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (
        menu &&
        !desktop.matches &&
        event.key === "Escape" &&
        !event.defaultPrevented
      ) {
        event.preventDefault();
        button.focus({ preventScroll: true });
        setMenu(false);
      }
    };

    const handleSearchShortcut = (event: KeyboardEvent) => {
      const isSearchShortcut =
        (event.key === "/" && !event.ctrlKey && !event.metaKey) ||
        (event.key === "k" && (event.ctrlKey || event.metaKey));
      if (desktop.matches || event.defaultPrevented || event.altKey || !isSearchShortcut) {
        return;
      }

      const focused = document.activeElement;
      if (
        focused instanceof HTMLElement &&
        (focused.isContentEditable || focused.matches("input, select, textarea"))
      ) {
        return;
      }

      const input = getSearch();
      if (!input) return;

      event.preventDefault();
      // Nextra's window listener attempts to focus the hidden input immediately.
      event.stopPropagation();
      if (menu) {
        input.focus({ preventScroll: true });
      } else {
        focusSearchOnOpen.current = true;
        setMenu(true);
      }
    };

    const handleBreakpoint = () => {
      focusObserver?.disconnect();
      if (!desktop.matches) return;
      focusSearchOnOpen.current = false;
      if (menu) {
        focusHomeOnClose.current = toggleHasFocus || panelHasFocus;
        setMenu(false);
      } else if (toggleHasFocus) {
        focusHome();
      }
    };

    document.addEventListener("focusin", handleFocus);
    document.addEventListener("keydown", handleSearchShortcut);
    window.addEventListener("keydown", handleEscape);
    desktop.addEventListener("change", handleBreakpoint);
    return () => {
      document.removeEventListener("focusin", handleFocus);
      document.removeEventListener("keydown", handleSearchShortcut);
      window.removeEventListener("keydown", handleEscape);
      desktop.removeEventListener("change", handleBreakpoint);
      focusObserver?.disconnect();
      if (searchFrame !== undefined) {
        window.cancelAnimationFrame(searchFrame);
      }
      // Nextra can also close the panel when its backdrop or a link is clicked.
      if (menu && panelHasFocus && !desktop.matches && button.isConnected) {
        button.focus({ preventScroll: true });
      }
    };
  }, [menu, setMenu]);

  return (
    <button
      ref={buttonRef}
      type="button"
      aria-label="Menu"
      aria-expanded={menu}
      className="application-menu-toggle nextra-hamburger nextra-focus _rounded md:_hidden"
      onClick={() => {
        buttonRef.current?.focus({ preventScroll: true });
        setMenu(!menu);
      }}
    >
      <MenuIcon aria-hidden="true" className={menu ? "open" : undefined} />
    </button>
  );
}
