import type { ResumeDraft } from './types';
import { toEnglishDigits } from '@/shared/utils/numbers';
import { DISCLAIMER, WATERMARK_TEXT, webLink, localPhoto } from './types';
import {
  toPersianDigits,
  formatDate,
  formatDateEn,
  getDocumentTitle,
  getCurrentDate,
} from './calculations';
import { getResumeThemeById } from './themes';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function safeWebLink(raw?: string): string | null {
  const url = webLink(raw);
  return url ? escapeHtml(url) : null;
}

const englishTerms = new Map([
  ['مبتدی', 'Beginner'],
  ['متوسط', 'Intermediate'],
  ['پیشرفته', 'Advanced'],
  ['حرفه‌ای', 'Professional'],
  ['خوب', 'Good'],
  ['عالی', 'Excellent'],
  ['مادری', 'Native'],
  ['دیپلم', 'High School Diploma'],
  ['کاردانی', 'Associate degree'],
  ['کارشناسی', "Bachelor's degree"],
  ['کارشناسی ارشد', "Master's degree"],
  ['دکترا', 'Doctorate'],
  ['other', 'Other'],
]);

function term(value: string, isRtl: boolean) {
  return escapeHtml(isRtl ? value : (englishTerms.get(value) ?? value));
}

function contacts(profile: ResumeDraft['profile'], isRtl: boolean) {
  const email = profile.email?.trim();
  const phone = toEnglishDigits(profile.phone?.trim() ?? '');
  const parts: string[] = [];
  if (email) {
    parts.push(escapeHtml(email));
  }
  if (phone) {
    parts.push(`<bdi dir="ltr">${escapeHtml(isRtl ? toPersianDigits(phone) : phone)}</bdi>`);
  }
  return parts;
}

function renderProfileSection(profile: ResumeDraft['profile'], isRtl: boolean): string {
  const name = escapeHtml(profile.fullName);
  const contactParts = contacts(profile, isRtl);
  if (profile.address) {
    contactParts.push(escapeHtml(profile.address));
  }
  const contactLine =
    contactParts.length > 0 ? `<div class="contact">${contactParts.join(' | ')}</div>` : '';

  const linkParts: string[] = [];
  for (const [value, label] of [
    [profile.linkedin, 'LinkedIn'],
    [profile.github, 'GitHub'],
    [profile.portfolio, isRtl ? 'نمونه‌کار' : 'Portfolio'],
  ] as const) {
    const link = safeWebLink(value);
    if (link) {
      linkParts.push(`<a href="${link}">${label}</a>`);
    }
  }
  const linksLine =
    linkParts.length > 0 ? `<div class="links">${linkParts.join(' &middot; ')}</div>` : '';

  const photoSection =
    profile.photoDataUrl && localPhoto(profile.photoDataUrl)
      ? `<img class="photo" src="${escapeHtml(profile.photoDataUrl)}" alt="${name}" />`
      : '';

  const summarySection = profile.summary
    ? `<div class="summary">${escapeHtml(profile.summary)}</div>`
    : '';

  return `
    <div class="profile">
      ${photoSection}
      <h1>${name}</h1>
      ${contactLine}
      ${linksLine}
      ${summarySection}
    </div>`;
}

function renderExperiencesSection(experiences: ResumeDraft['experiences'], isRtl: boolean): string {
  if (experiences.length === 0) {
    return '';
  }
  const items = experiences
    .map((exp) => {
      let dateRange: string;
      if (exp.isCurrent) {
        const start = isRtl ? formatDate(exp.startDate) : formatDateEn(exp.startDate);
        const present = isRtl ? 'تاکنون' : 'Present';
        dateRange = start ? `${start}${isRtl ? ' تا ' : ' - '}${present}` : present;
      } else if (exp.endDate) {
        dateRange = isRtl
          ? `${formatDate(exp.startDate)} تا ${formatDate(exp.endDate)}`
          : `${formatDateEn(exp.startDate)} - ${formatDateEn(exp.endDate)}`;
      } else {
        dateRange = isRtl ? formatDate(exp.startDate) : formatDateEn(exp.startDate);
      }
      const descLines = (exp.description ?? '')
        .split('\n')
        .filter((l) => l.trim())
        .map((l) => `<li>${escapeHtml(l.trim())}</li>`)
        .join('');
      const descBlock = descLines ? `<ul>${descLines}</ul>` : '';
      return `
        <div class="entry">
          <div class="entry-header">
            <div class="entry-left">
              <span class="entry-title">${escapeHtml(exp.position)}</span>
              <span class="entry-subtitle">${escapeHtml(exp.company)}</span>
            </div>
            <span class="entry-date">${dateRange}</span>
          </div>
          ${descBlock}
        </div>`;
    })
    .join('');
  const heading = isRtl ? 'سوابق شغلی' : 'Work Experience';
  return `
    <div class="section">
      <h2>${heading}</h2>
      ${items}
    </div>`;
}

function renderEducationSection(education: ResumeDraft['education'], isRtl: boolean): string {
  if (education.length === 0) {
    return '';
  }
  const items = education
    .map((edu) => {
      let dateRange: string;
      if (edu.endDate) {
        dateRange = isRtl
          ? `${formatDate(edu.startDate)} تا ${formatDate(edu.endDate)}`
          : `${formatDateEn(edu.startDate)} - ${formatDateEn(edu.endDate)}`;
      } else {
        dateRange = isRtl ? formatDate(edu.startDate) : formatDateEn(edu.startDate);
      }
      const descBlock = edu.description
        ? `<div class="entry-desc">${escapeHtml(edu.description)}</div>`
        : '';
      return `
        <div class="entry">
          <div class="entry-header">
            <div class="entry-left">
              <span class="entry-title">${term(edu.degree ?? '', isRtl)} ${edu.field ? `- ${escapeHtml(edu.field)}` : ''}</span>
              <span class="entry-subtitle">${escapeHtml(edu.institution)}</span>
            </div>
            <span class="entry-date">${dateRange}</span>
          </div>
          ${descBlock}
        </div>`;
    })
    .join('');
  const heading = isRtl ? 'تحصیلات' : 'Education';
  return `
    <div class="section">
      <h2>${heading}</h2>
      ${items}
    </div>`;
}

function renderSkillsSection(skills: ResumeDraft['skills'], isRtl: boolean): string {
  if (skills.length === 0) {
    return '';
  }
  const items = skills
    .map((s) => {
      const levelText = s.level ? ` (${term(s.level, isRtl)})` : '';
      return `<span class="tag">${escapeHtml(s.name)}${levelText}</span>`;
    })
    .join('');
  const heading = isRtl ? 'مهارت‌ها' : 'Skills';
  return `
    <div class="section">
      <h2>${heading}</h2>
      <div class="tags">${items}</div>
    </div>`;
}

function renderLanguagesSection(languages: ResumeDraft['languages'], isRtl: boolean): string {
  if (languages.length === 0) {
    return '';
  }
  const items = languages
    .map((l) => {
      const levelText = l.level ? ` - ${term(l.level, isRtl)}` : '';
      return `<span class="tag">${escapeHtml(l.name)}${levelText}</span>`;
    })
    .join('');
  const heading = isRtl ? 'زبان‌ها' : 'Languages';
  return `
    <div class="section">
      <h2>${heading}</h2>
      <div class="tags">${items}</div>
    </div>`;
}

function renderProjectsSection(projects: ResumeDraft['projects'], isRtl: boolean): string {
  if (projects.length === 0) {
    return '';
  }
  const items = projects
    .map((proj) => {
      const techBlock = proj.technologies
        ? `<div class="entry-desc">${escapeHtml(proj.technologies)}</div>`
        : '';
      const projectLink = safeWebLink(proj.url);
      const urlBlock = projectLink
        ? `<a href="${projectLink}" class="entry-link">${escapeHtml(proj.url ?? '')}</a>`
        : '';
      const descBlock = proj.description
        ? `<div class="entry-desc">${escapeHtml(proj.description)}</div>`
        : '';
      return `
        <div class="entry">
          <span class="entry-title">${escapeHtml(proj.name)}</span>
          ${urlBlock}
          ${techBlock}
          ${descBlock}
        </div>`;
    })
    .join('');
  const heading = isRtl ? 'پروژه‌ها' : 'Projects';
  return `
    <div class="section">
      <h2>${heading}</h2>
      ${items}
    </div>`;
}

function renderCertificationsSection(
  certifications: ResumeDraft['certifications'],
  isRtl: boolean,
): string {
  if (certifications.length === 0) {
    return '';
  }
  const items = certifications
    .map((cert) => {
      const parts: string[] = [escapeHtml(cert.name)];
      if (cert.issuer) {
        parts.push(` - ${escapeHtml(cert.issuer)}`);
      }
      if (cert.date) {
        parts.push(isRtl ? ` (${formatDate(cert.date)})` : ` (${formatDateEn(cert.date)})`);
      }
      const certificateLink = safeWebLink(cert.url);
      const link = certificateLink
        ? ` <a href="${certificateLink}">${isRtl ? 'مشاهده' : 'View'}</a>`
        : '';
      return `<div class="entry"><span class="entry-title">${parts.join('')}${link}</span></div>`;
    })
    .join('');
  const heading = isRtl ? 'گواهینامه‌ها و دوره‌ها' : 'Certifications';
  return `
    <div class="section">
      <h2>${heading}</h2>
      ${items}
    </div>`;
}

function renderCoverLetter(draft: ResumeDraft, isRtl: boolean): string {
  const greeting = isRtl ? 'بسم‌الله الرحمن الرحیم' : '';
  const senderName = escapeHtml(draft.profile.fullName);
  const defaultRecipient = isRtl ? 'سَرکار خانم / جناب آقای [نام]' : 'Dear [Name]';
  const recipient = draft.coverLetterRecipient
    ? escapeHtml(draft.coverLetterRecipient)
    : defaultRecipient;
  const defaultCompany = isRtl ? '[نام شرکت]' : '[Company Name]';
  const company = draft.coverLetterCompany ? escapeHtml(draft.coverLetterCompany) : defaultCompany;
  const defaultPosition = isRtl ? '[عنوان شغلی]' : '[Position]';
  const position = draft.coverLetterPosition
    ? escapeHtml(draft.coverLetterPosition)
    : defaultPosition;
  const body = draft.coverLetterBody
    ? escapeHtml(draft.coverLetterBody).replace(/\n/g, '<br/>')
    : '';
  const dateStr = isRtl ? formatDate(getCurrentDate()) : formatDateEn(getCurrentDate());
  const closing = isRtl ? 'با احترام' : 'Sincerely,';
  const contact = draft.includeContact === true ? contacts(draft.profile, isRtl) : [];
  const signatureBlock = `
    <div class="signature">
      <br/>${closing}<br/><br/>
      <strong>${senderName}</strong>
    </div>`;

  return `
    <div class="letter">
      ${greeting ? `<div class="letter-greeting">${greeting}</div>` : ''}
      <div class="letter-date">${dateStr}</div>
      <div class="letter-recipient">
        ${recipient}<br/>
        ${company}
      </div>
      <div class="letter-subject">
        ${isRtl ? 'موضوع: درخواست شغل' : 'Subject: Job Application'} — ${position}
      </div>
      <div class="letter-body">${body}</div>
      ${signatureBlock}
      ${contact.length ? `<div class="contact" dir="ltr">${contact.join(' | ')}</div>` : ''}
    </div>`;
}

function getBaseStyles(isRtl: boolean, theme: ReturnType<typeof getResumeThemeById>): string {
  const fontStack = isRtl
    ? "'Vazirmatn', 'Tahoma', 'Arial', sans-serif"
    : "'Inter', 'Helvetica Neue', 'Arial', sans-serif";
  const dir = isRtl ? 'rtl' : 'ltr';
  return `
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    font-family: ${fontStack};
    direction: ${dir};
    background: ${theme.colors.background};
    color: ${theme.colors.text};
    line-height: 1.6;
  }
  .container {
    max-width: 800px;
    margin: 20px auto;
    background: ${theme.colors.surface};
    padding: 32px;
    border-radius: 12px;
    box-shadow: 0 1px 3px rgba(0,0,0,0.1);
  }
  .profile {
    text-align: center;
    margin-bottom: 24px;
    padding-bottom: 16px;
    border-bottom: 2px solid ${theme.colors.primary};
  }
  .profile h1 {
    font-size: 24px;
    color: ${theme.colors.primary};
    margin-bottom: 8px;
  }
  .photo {
    width: 96px;
    height: 96px;
    border-radius: 50%;
    object-fit: cover;
    margin-bottom: 12px;
    border: 2px solid ${theme.colors.border};
  }
  .contact {
    font-size: 13px;
    color: ${theme.colors.textSecondary};
    margin-bottom: 4px;
  }
  .links {
    font-size: 13px;
    color: ${theme.colors.link};
    margin-bottom: 8px;
  }
  .links a {
    color: ${theme.colors.link};
    text-decoration: none;
  }
  .summary {
    font-size: 14px;
    color: ${theme.colors.secondary};
    margin-top: 12px;
    text-align: ${isRtl ? 'right' : 'left'};
    line-height: 1.8;
  }
  .section {
    margin-bottom: 20px;
  }
  .section h2 {
    font-size: 16px;
    color: ${theme.colors.primary};
    margin-bottom: 12px;
    padding-bottom: 6px;
    border-bottom: 1px solid ${theme.colors.border};
  }
  .entry {
    margin-bottom: 16px;
  }
  .entry-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 4px;
  }
  .entry-left {
    display: flex;
    flex-direction: column;
  }
  .entry-title {
    font-weight: 600;
    font-size: 14px;
    color: ${theme.colors.primary};
  }
  .entry-subtitle {
    font-size: 13px;
    color: ${theme.colors.secondary};
  }
  .entry-date {
    font-size: 12px;
    color: ${theme.colors.textSecondary};
    white-space: nowrap;
  }
  .entry-desc {
    font-size: 13px;
    color: ${theme.colors.secondary};
    margin-top: 4px;
  }
  .entry-link {
    font-size: 12px;
    color: ${theme.colors.link};
    text-decoration: none;
  }
  .entry ul {
    margin-top: 4px;
    padding-${isRtl ? 'right' : 'left'}: 20px;
    font-size: 13px;
    color: ${theme.colors.secondary};
  }
  .entry ul li {
    margin-bottom: 2px;
  }
  .tags {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .tag {
    display: inline-block;
    padding: 4px 12px;
    background: ${theme.colors.background};
    border: 1px solid ${theme.colors.border};
    border-radius: 20px;
    font-size: 13px;
    color: ${theme.colors.text};
  }
  .letter {
    line-height: 2;
    font-size: 14px;
  }
  .letter-greeting {
    text-align: center;
    font-size: 16px;
    font-weight: 600;
    margin-bottom: 16px;
  }
  .letter-date {
    margin-bottom: 16px;
    font-size: 13px;
    color: ${theme.colors.textSecondary};
  }
  .letter-recipient {
    margin-bottom: 16px;
    font-size: 14px;
  }
  .letter-subject {
    margin-bottom: 16px;
    font-weight: 600;
  }
  .letter-body {
    margin-bottom: 24px;
    white-space: pre-wrap;
  }
  .signature {
    font-size: 14px;
  }
  .watermark {
    position: fixed;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%) rotate(-45deg);
    font-size: 48px;
    color: rgba(220, 38, 38, 0.08);
    font-weight: bold;
    pointer-events: none;
    z-index: 1000;
  }
  .disclaimer {
    margin-top: 24px;
    padding: 12px;
    background: #fffbeb;
    border: 1px solid #fde68a;
    border-radius: 8px;
    font-size: 11px;
    color: #92400e;
    line-height: 1.8;
  }
  @media print {
    body { background: ${theme.colors.surface}; }
    .container { box-shadow: none; margin: 0; padding: 20px; max-width: 100%; }
    .watermark { display: none; }
  }`;
}

export function renderDocument(
  draft: ResumeDraft,
  options: { watermark?: boolean; rtl?: boolean; theme?: string },
): string {
  const theme = getResumeThemeById(options.theme ?? 'professional');
  const isRtl = options.rtl ?? draft.documentType !== 'resume-en';
  const dir = isRtl ? 'rtl' : 'ltr';
  const lang = isRtl ? 'fa' : 'en';
  const isCoverLetter = draft.documentType === 'cover-letter';
  const englishTitle = isCoverLetter ? 'Cover Letter' : 'Resume';
  const docTitle = isRtl ? getDocumentTitle(draft.documentType) : englishTitle;
  const disclaimer = isRtl
    ? DISCLAIMER
    : 'This tool creates drafts from the information you provide. It does not provide career, immigration or legal advice or guarantee employment. You are responsible for checking the document before submitting or using it.';

  let contentSections: string;
  if (isCoverLetter) {
    contentSections = renderCoverLetter(draft, isRtl);
  } else {
    const parts: string[] = [renderProfileSection(draft.profile, isRtl)];
    parts.push(renderExperiencesSection(draft.experiences, isRtl));
    parts.push(renderEducationSection(draft.education, isRtl));
    parts.push(renderSkillsSection(draft.skills, isRtl));
    parts.push(renderLanguagesSection(draft.languages, isRtl));
    parts.push(renderProjectsSection(draft.projects, isRtl));
    parts.push(renderCertificationsSection(draft.certifications, isRtl));
    contentSections = parts.join('');
  }

  const watermarkOverlay = options.watermark
    ? `<div class="watermark">${escapeHtml(isRtl ? WATERMARK_TEXT : 'Created with PersianToolbox')}</div>`
    : '';

  return `<!DOCTYPE html>
<html lang="${lang}" dir="${dir}">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(docTitle)}</title>
<style>
${getBaseStyles(isRtl, theme)}
</style>
</head>
<body>
${watermarkOverlay}
<div class="container">
  ${contentSections}
  <div class="disclaimer">
    ${escapeHtml(disclaimer)}
  </div>
</div>
</body>
</html>`;
}
