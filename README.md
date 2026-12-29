# T&T Apartments | Production website

Use a private repository. Keep GitHub Pages disabled. The Node server serves the guest website at `/` and the reservations desk at `/desk/`. Do not publish the desk files as a static website.

Read [START-HERE.txt](START-HERE.txt) for local testing, Render settings, domain records, backups and launch checks.

- Node.js 24, no external packages. Run `npm test` with the local server stopped, then `npm start`.
- Keep the entire site folder, including assets. Use the repository root for deployment.
- Set DESK_SECRET only in the hosting dashboard. Keep backups and credentials outside GitHub.
- Use one persistent disk at /var/data. The new hosted calendar starts paused. Review existing bookings and holds before enabling availability.
- Guest enquiries open WhatsApp or email drafts. The FAQ uses local keyword matching. A staff member must record and confirm each booking. Staff record payments manually.
- The public guest site has no dashboard navigation link. Bookmark /desk/ separately.
