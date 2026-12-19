# Hindi Label Review & WCAG AA Accessibility Checklist

| Screen / Element | English Label | Hindi Label | Status | Reviewer Notes |
| --- | --- | --- | --- | --- |
| Navigation: Dashboard | Dashboard | डैशबोर्ड | OK | Clear & concise |
| Navigation: Patients | Patients | रोगी | OK | Clinical phrasing reviewed |
| Navigation: Add Patient | Add Patient | नया रोगी जोड़ें | OK | Fits 44px mobile tap target |
| Navigation: Handover | Shift Handover | शिफ्ट हैंडओवर | OK | Widely understood in Indian hospitals |
| Triage: Red / Critical | Critical (Red) | गंभीर (लाल) | OK | High contrast + color + icon (not color-only) |
| Triage: Orange | Very Urgent | अति आवश्यक | OK | Matches ER protocol |
| Triage: Yellow | Urgent | आवश्यक | OK | High contrast in light/dark mode |
| Triage: Green | Non-Urgent | सामान्य | OK | Readable |
| Offline Banner | Offline Mode | ऑफ़लाइन मोड | Pending Clinical QA | Verify Hindi toggle inside `OfflineDowntimeBanner.jsx` |
| Consent Checkbox | DPDP Consent | डेटा गोपनीयता सहमति | Pending Legal QA | Legal team sign-off required before go-live |

## WCAG AA Checks
- Minimum tap target: `min-h-[44px]` enforced across BottomNav, Sidebar, and primary form actions.
- Color-blind safety: Triage uses text labels + badges in addition to color stripes.
- Keyboard navigation: `Ctrl+K` Command Palette supported; focus states present.
- Automated Axe scan (`@axe-core/playwright`): add to CI once Playwright browsers are installed.
