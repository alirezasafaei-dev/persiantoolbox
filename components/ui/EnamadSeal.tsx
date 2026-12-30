'use client';

import { useEffect, useRef, useState } from 'react';

const ENAMAD_URL = 'https://trustseal.enamad.ir/?id=747528&Code=FoqexOpavF6DTKEaYNaVlvGZ1sYeU5vv';
const ENAMAD_IMG_URL =
  'https://trustseal.enamad.ir/logo.aspx?id=747528&Code=FoqexOpavF6DTKEaYNaVlvGZ1sYeU5vv';

export default function EnamadSeal() {
  const [imgError, setImgError] = useState(false);

  const [visible, setVisible] = useState(false);
  const seal = useRef<HTMLAnchorElement>(null);

  // Native lazy loading may contact the external site before the footer is viewed.
  // Keep the verification link usable even without JavaScript or the image service.
  useEffect(() => {
    const target = seal.current;
    if (!target || typeof IntersectionObserver === 'undefined') {
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        observer.disconnect();
        setVisible(true);
      }
    });
    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  if (imgError || !visible) {
    return (
      <a
        ref={seal}
        href={ENAMAD_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="مشاهده نماد اعتماد الکترونیکی جعبه ابزار فارسی"
        className="inline-flex items-center gap-2 rounded-md border border-(--border-light) bg-(--surface-1) px-3 py-2 text-xs text-(--text-muted) hover:border-primary transition-all"
      >
        <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path
            d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span>نماد اعتماد الکترونیکی</span>
      </a>
    );
  }

  return (
    <a
      href={ENAMAD_URL}
      target="_blank"
      rel="noopener noreferrer"
      referrerPolicy="origin"
      aria-label="مشاهده نماد اعتماد الکترونیکی جعبه ابزار فارسی"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        referrerPolicy="origin"
        src={ENAMAD_IMG_URL}
        alt="نماد اعتماد الکترونیکی enamad"
        style={{ cursor: 'pointer' }}
        onError={() => setImgError(true)}
        loading="lazy"
      />
    </a>
  );
}
