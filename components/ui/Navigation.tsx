'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Container from '@/shared/ui/Container';
import { IconMenu, IconX } from '@/shared/ui/icons';
import {
  flagshipDropdown,
  primaryNavLinks,
  utilityDropdown,
  utilityGroups,
  type NavDropdownGroup,
  type NavItem,
} from '@/lib/navigation';

const isAccountEnabled =
  process.env['NEXT_PUBLIC_FEATURE_ACCOUNT_ENABLED'] !== '0' &&
  process.env['NEXT_PUBLIC_FEATURE_ACCOUNT_ENABLED'] !== 'false';

function isPathActive(pathname: string, href: string): boolean {
  if (href.startsWith('http')) {
    return false;
  }
  if (href === '/') {
    return pathname === '/';
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function DropdownGroup({ group }: { group: NavDropdownGroup }) {
  return (
    <div className="py-1">
      <div className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-(--text-muted)">
        {group.label}
      </div>
      {group.items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className="block px-3 py-2 text-sm font-medium text-(--text-primary) transition-colors hover:bg-[rgb(var(--color-primary-rgb)/0.08)] hover:text-primary rounded-lg"
        >
          {item.label}
        </Link>
      ))}
    </div>
  );
}

function DesktopDropdown({
  label,
  groups,
  extraLinks,
}: {
  label: string;
  groups: NavDropdownGroup[];
  extraLinks?: NavItem[];
}) {
  const [isOpen, setIsOpen] = useState(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout>>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const open = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }
    setIsOpen(true);
  }, []);

  const close = useCallback(() => {
    timeoutRef.current = setTimeout(() => setIsOpen(false), 150);
  }, []);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const onEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('keydown', onEscape);
    return () => document.removeEventListener('keydown', onEscape);
  }, [isOpen]);

  return (
    <div
      ref={containerRef}
      className="relative"
      onMouseEnter={open}
      onMouseLeave={close}
      onFocus={open}
      onBlur={(e) => {
        if (!containerRef.current?.contains(e.relatedTarget as Node)) {
          close();
        }
      }}
    >
      <button
        type="button"
        aria-expanded={isOpen}
        aria-haspopup="true"
        className="flex items-center gap-1 rounded-full px-3 py-2 text-sm font-bold text-(--text-primary) transition-all duration-(--motion-fast) hover:bg-(--surface-2) focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary"
      >
        {label}
        <svg
          className={`h-3 w-3 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          aria-hidden="true"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {isOpen ? (
        <div
          role="menu"
          className="absolute top-full right-0 z-50 mt-2 max-h-[calc(100dvh-8rem)] min-w-[240px] overflow-y-auto overscroll-contain rounded-lg border border-(--border-light) bg-(--surface-1) p-2 shadow-strong"
        >
          {groups.map((group) => (
            <DropdownGroup key={group.label} group={group} />
          ))}
          {extraLinks && extraLinks.length > 0 ? (
            <div className="border-t border-(--border-light) py-1">
              {extraLinks.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="block px-3 py-2 text-sm font-medium text-(--text-primary) transition-colors hover:bg-[rgb(var(--color-primary-rgb)/0.08)] hover:text-primary rounded-lg"
                >
                  {item.label}
                </Link>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export default function Navigation() {
  const [isMobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isHydrated, setIsHydrated] = useState(false);
  const [closeRequest, requestClose] = useState(0);
  const mobileDisclosureRef = useRef<HTMLDetailsElement>(null);
  const setIsMobileMenuOpen = useCallback((open: boolean) => {
    setMobileMenuOpen(open);
    if (!open) {
      requestClose((request) => request + 1);
    }
  }, []);
  useEffect(() => {
    // Keep native toggles independent of React render timing. Close only in
    // response to an explicit action, after link activation has completed.
    if (closeRequest > 0 && mobileDisclosureRef.current) {
      mobileDisclosureRef.current.open = false;
    }
  }, [closeRequest]);
  const [isDark, setIsDark] = useState(false);

  const mobileMenuRef = useRef<HTMLDivElement>(null);
  const firstFocusableRef = useRef<HTMLAnchorElement>(null);
  const lastFocusableRef = useRef<HTMLAnchorElement>(null);
  const pathname = usePathname() ?? '';

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    const stored = localStorage.getItem('theme');
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const shouldBeDark = stored === 'dark' || (!stored && prefersDark);
    setIsDark(shouldBeDark);
    document.documentElement.classList.toggle('dark', shouldBeDark);
    document.documentElement.classList.toggle('light', !shouldBeDark);
  }, []);

  const toggleTheme = () => {
    const next = !isDark;
    setIsDark(next);
    document.documentElement.classList.toggle('dark', next);
    document.documentElement.classList.toggle('light', !next);
    localStorage.setItem('theme', next ? 'dark' : 'light');
  };

  const previousPathname = useRef(pathname);
  useEffect(() => {
    // The browser may have opened the disclosure before React was ready.
    setMobileMenuOpen(mobileDisclosureRef.current?.open ?? false);
    setIsHydrated(true);
  }, []);
  useEffect(() => {
    if (previousPathname.current !== pathname) {
      setIsMobileMenuOpen(false);
    }
    previousPathname.current = pathname;
  }, [pathname, setIsMobileMenuOpen]);

  useEffect(() => {
    const onSearchShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === 'k') {
        event.preventDefault();
        window.location.href = '/search';
      }
    };
    document.addEventListener('keydown', onSearchShortcut);
    return () => document.removeEventListener('keydown', onSearchShortcut);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // The native panel is already visible before its queued toggle updates React.
      const disclosure = mobileDisclosureRef.current;
      if (event.key === 'Escape' && !event.defaultPrevented && disclosure?.open) {
        setIsMobileMenuOpen(false);
        disclosure.querySelector('summary')?.focus({ preventScroll: true });
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [setIsMobileMenuOpen]);

  useEffect(() => {
    if (isMobileMenuOpen) {
      const scrollY = window.scrollY;
      document.body.style.position = 'fixed';
      document.body.style.top = `-${scrollY}px`;
      document.body.style.width = '100%';
    } else {
      const scrollY = document.body.style.top;
      document.body.style.position = '';
      document.body.style.top = '';
      document.body.style.width = '';
      if (scrollY) {
        window.scrollTo(0, -parseInt(scrollY, 10));
      }
    }
  }, [isMobileMenuOpen, setIsMobileMenuOpen]);

  useEffect(() => {
    if (!isMobileMenuOpen || !mobileMenuRef.current) {
      return;
    }
    const focusableElements = mobileMenuRef.current.querySelectorAll(
      'a[href], button:not([disabled])',
    );
    const firstElement = focusableElements[0] as HTMLAnchorElement;
    const lastElement = focusableElements[focusableElements.length - 1] as HTMLAnchorElement;
    firstFocusableRef.current = firstElement;
    lastFocusableRef.current = lastElement;
    const handleTab = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') {
        return;
      }
      if (event.shiftKey) {
        if (document.activeElement === firstElement) {
          event.preventDefault();
          lastElement?.focus();
        }
      } else {
        if (document.activeElement === lastElement) {
          event.preventDefault();
          firstElement?.focus();
        }
      }
    };
    document.addEventListener('keydown', handleTab);
    firstElement?.focus();
    return () => {
      document.removeEventListener('keydown', handleTab);
    };
  }, [isMobileMenuOpen, setIsMobileMenuOpen]);

  return (
    <header
      className="sticky top-0 z-50 border-b border-(--border-light) bg-(--surface-1)/85 backdrop-blur-xl shadow-subtle"
      role="banner"
    >
      <Container className="flex items-center justify-between gap-2 py-3">
        <Link
          href="/"
          aria-label="صفحهٔ اصلی جعبه ابزار فارسی"
          className="flex min-w-0 items-center gap-2 rounded-lg p-1.5 text-(--text-primary) focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary"
          onClick={() => setIsMobileMenuOpen(false)}
        >
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-(--border-light) bg-(--surface-2) shadow-subtle">
            <Image
              src="/icon-128.png"
              alt="لوگوی جعبه ابزار فارسی"
              width={32}
              height={32}
              className="h-8 w-8"
              aria-hidden="true"
            />
          </span>
          <span className="hidden min-w-0 flex-col min-[420px]:flex">
            <span className="text-sm whitespace-nowrap font-black leading-tight md:text-lg">
              جعبه ابزار فارسی
            </span>
            <span className="text-[10px] whitespace-nowrap font-medium text-(--text-muted)">
              ابزارهای آنلاین رایگان
            </span>
          </span>
        </Link>

        <nav className="hidden lg:flex items-center gap-0.5" aria-label="ناوبری اصلی">
          <DesktopDropdown
            label={utilityDropdown.label}
            groups={utilityDropdown.groups}
            extraLinks={[{ label: 'همه ابزارهای رایگان', href: '/topics', role: 'discover' }]}
          />

          <DesktopDropdown label={flagshipDropdown.label} groups={flagshipDropdown.groups} />

          {primaryNavLinks.map((item) => {
            const navLinkClass = [
              'rounded-full px-3 py-2 text-sm font-bold transition-all duration-(--motion-fast)',
              'hover:bg-(--surface-2) focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary',
              isPathActive(pathname, item.href) ? 'text-primary' : 'text-(--text-primary)',
            ].join(' ');
            return (
              <Link
                key={item.href}
                prefetch={item.href === '/blog' ? false : null}
                href={item.href}
                className={navLinkClass}
              >
                {item.label}
              </Link>
            );
          })}

          <Link
            href="/search"
            className="flex items-center gap-1.5 rounded-full border border-(--border-light) px-3 py-2 text-sm font-medium text-(--text-muted) transition-all duration-(--motion-fast) hover:border-primary hover:bg-[rgb(var(--color-primary-rgb)/0.1)] hover:text-primary"
          >
            <svg
              className="h-3.5 w-3.5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
            جستجو
          </Link>
        </nav>

        <div className="flex items-center gap-1.5">
          <Link
            href="/topics"
            className="hidden md:flex items-center rounded-full bg-primary px-4 py-2 text-sm font-black text-(--text-inverted) transition-opacity hover:opacity-90 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-(--surface-1)"
          >
            شروع رایگان
          </Link>

          {isAccountEnabled ? (
            <Link
              href="/account"
              className="hidden sm:flex items-center gap-1.5 rounded-full border border-(--border-light) px-3 py-2 text-sm font-bold text-(--text-primary) transition-all duration-(--motion-fast) hover:border-primary hover:bg-[rgb(var(--color-primary-rgb)/0.1)] hover:text-primary focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary"
            >
              <svg
                className="h-4 w-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                />
              </svg>
              حساب
            </Link>
          ) : null}

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'حالت روشن' : 'حالت تاریک'}
            className="flex items-center justify-center rounded-full p-2 text-(--text-primary) transition-all duration-300 hover:bg-(--surface-2) focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span
              className="inline-block transition-transform duration-300"
              style={{ transform: isDark ? 'rotate(180deg)' : 'rotate(0deg)' }}
            >
              {isDark ? (
                <svg
                  className="h-5 w-5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"
                  />
                </svg>
              ) : (
                <svg
                  className="h-5 w-5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"
                  />
                </svg>
              )}
            </span>
          </button>

          <details
            ref={mobileDisclosureRef}
            suppressHydrationWarning
            className="lg:hidden"
            onToggle={(event) => setMobileMenuOpen(event.currentTarget.open)}
          >
            <summary
              role="button"
              data-testid="mobile-menu"
              aria-label="منوی ناوبری"
              aria-expanded={isHydrated ? isMobileMenuOpen : undefined}
              aria-controls="mobile-menu-panel"
              className="list-none [&::-webkit-details-marker]:hidden flex items-center gap-2 rounded-full p-2 text-(--text-primary) transition-all duration-(--motion-fast) hover:bg-(--surface-2)"
            >
              <span className="inline-flex transition-transform duration-(--motion-fast)">
                {isMobileMenuOpen ? (
                  <IconX className="h-6 w-6" />
                ) : (
                  <IconMenu className="h-6 w-6" />
                )}
              </span>
            </summary>
            <div
              ref={mobileMenuRef}
              id="mobile-menu-panel"
              role="dialog"
              aria-label="منوی ناوبری"
              className="absolute inset-x-0 top-full max-h-[80vh] overflow-y-auto border-t border-(--border-light) bg-(--surface-1) shadow-subtle"
            >
              <Container className="space-y-1 py-4">
                <Link
                  href="/search"
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="flex items-center gap-3 rounded-md border border-[var(--color-primary-rgb)/0.35] bg-[rgb(var(--color-primary-rgb)/0.08)] px-4 py-3 text-sm font-bold text-primary transition-all duration-(--motion-fast)"
                >
                  <svg
                    className="h-4 w-4"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                    />
                  </svg>
                  جستجوی ابزارهای رایگان
                </Link>

                <details className="group/section pt-2" suppressHydrationWarning>
                  <summary
                    role="button"
                    className="list-none [&::-webkit-details-marker]:hidden flex w-full items-center justify-between px-3 py-2 text-sm font-bold text-(--text-muted)"
                  >
                    ابزارهای رایگان
                    <svg
                      className="h-4 w-4 transition-transform duration-200 group-open/section:rotate-180"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      aria-hidden="true"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M19 9l-7 7-7-7"
                      />
                    </svg>
                  </summary>
                  <div className="space-y-1 ps-2">
                    {utilityGroups.map((group) => (
                      <div key={group.label}>
                        <div className="px-3 py-1.5 text-xs font-bold text-(--text-muted)">
                          {group.label}
                        </div>
                        {group.items.map((item) => (
                          <Link
                            key={item.href}
                            href={item.href}
                            onClick={() => setIsMobileMenuOpen(false)}
                            className={`flex items-center gap-3 rounded-full border px-4 py-3 text-sm font-semibold transition-all duration-(--motion-fast) ${
                              isPathActive(pathname, item.href)
                                ? 'border-[rgb(var(--color-primary-rgb)/0.35)] bg-[rgb(var(--color-primary-rgb)/0.1)] text-primary'
                                : 'border-transparent text-(--text-primary) hover:bg-(--surface-2)'
                            }`}
                          >
                            {item.label}
                          </Link>
                        ))}
                      </div>
                    ))}
                    <Link
                      href="/topics"
                      onClick={() => setIsMobileMenuOpen(false)}
                      className="flex items-center gap-3 rounded-full border border-transparent px-4 py-3 text-sm font-semibold text-(--text-primary) hover:bg-(--surface-2)"
                    >
                      همه ابزارهای رایگان
                    </Link>
                  </div>
                </details>

                <details className="group/section pt-2" suppressHydrationWarning>
                  <summary
                    role="button"
                    className="list-none [&::-webkit-details-marker]:hidden flex w-full items-center justify-between px-3 py-2 text-sm font-bold text-(--text-muted)"
                  >
                    خروجی حرفه‌ای
                    <svg
                      className="h-4 w-4 transition-transform duration-200 group-open/section:rotate-180"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      aria-hidden="true"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M19 9l-7 7-7-7"
                      />
                    </svg>
                  </summary>
                  <div className="space-y-1 ps-2">
                    {flagshipDropdown.groups[0]?.items.map((item) => (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setIsMobileMenuOpen(false)}
                        className={`flex items-center gap-3 rounded-full border px-4 py-3 text-sm font-semibold transition-all duration-(--motion-fast) ${
                          isPathActive(pathname, item.href)
                            ? 'border-[rgb(var(--color-primary-rgb)/0.35)] bg-[rgb(var(--color-primary-rgb)/0.1)] text-primary'
                            : 'border-transparent text-(--text-primary) hover:bg-(--surface-2)'
                        }`}
                      >
                        {item.label}
                      </Link>
                    ))}
                  </div>
                </details>

                <div className="pt-1">
                  {primaryNavLinks.map((item) => (
                    <Link
                      key={item.href}
                      prefetch={item.href === '/blog' ? false : null}
                      href={item.href}
                      onClick={() => setIsMobileMenuOpen(false)}
                      className={`flex items-center gap-3 rounded-full border px-4 py-3 text-sm font-semibold transition-all duration-(--motion-fast) ${
                        isPathActive(pathname, item.href)
                          ? 'border-[rgb(var(--color-primary-rgb)/0.35)] bg-[rgb(var(--color-primary-rgb)/0.1)] text-primary'
                          : 'border-transparent text-(--text-primary) hover:bg-(--surface-2)'
                      }`}
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>

                {isAccountEnabled ? (
                  <div className="border-t border-(--border-light) pt-2">
                    <Link
                      href="/account"
                      onClick={() => setIsMobileMenuOpen(false)}
                      className={`flex items-center gap-3 rounded-full border px-4 py-3 text-sm font-semibold transition-all duration-(--motion-fast) ${isPathActive(pathname, '/account') ? 'border-[rgb(var(--color-primary-rgb)/0.35)] bg-[rgb(var(--color-primary-rgb)/0.1)] text-primary' : 'border-transparent text-(--text-primary) hover:bg-(--surface-2)'}`}
                    >
                      <svg
                        className="h-4 w-4"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        aria-hidden="true"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                        />
                      </svg>
                      حساب کاربری
                    </Link>
                  </div>
                ) : null}
              </Container>
            </div>
          </details>
        </div>
      </Container>
    </header>
  );
}
