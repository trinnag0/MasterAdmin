## Blocking Issues

- Netlify published the frontend successfully, but the backend is still referenced through the documented Emergent preview URL rather than a dedicated production backend.
- The local FastAPI server and pytest suite were not run. MongoDB did not install locally (MSI exit code 1603), and `pip install -r requirements.txt` could not resolve `emergentintegrations==0.2.0`.
- Browser authorization succeeded for the Netlify dashboard, but Netlify CLI continues to report `Not logged in`. The deployed update was published through Netlify Drop.

| Test | Endpoint / Screen | Expected | Actual | Pass/Fail | Notes |
|---|---|---|---|---|---|
| Netlify deployment | [EduFlow on Netlify](https://schooladminccc-dshboard-raindrop.netlify.app/) | Public site serves the Expo web app | Site published and login screen rendered | Pass | Published through Netlify Drop. |
| SPA nested route | `/home` | Direct navigation loads the Expo app and applies client-side routing | Route resolved to the login screen | Pass | Added `frontend/public/_redirects` and included it in the published export. |
| Login all roles | Deployed login screen | Each demo account authenticates and reaches its matching role dashboard | Admin, HOD, Teacher, and Parent each returned HTTP 200 and reached the matching dashboard | Pass | Tested through the deployed UI; logged out between accounts. |
| Frontend TypeScript | `tsc --noEmit` | No TypeScript diagnostics | Completed with no diagnostics | Pass |  |
| Web export API target | Compiled web bundle | Use a reachable backend URL, not localhost | Bundle contains the documented preview backend URL and no loopback URL | Pass | The deployed login requests reached the preview API. |
| Backend setup | FastAPI on port 8001 | Start cleanly against MongoDB | Not started locally | Blocked | MongoDB installer returned MSI exit code 1603. |
| Backend dependency install | `pip install -r requirements.txt` | Install all pinned requirements | Failed: `No matching distribution found for emergentintegrations==0.2.0` | Blocked | Direct server runtime dependencies installed separately. |
| Backend pytest suite | `pytest` from `backend/` | Full configured suite passes | Not run | Not run | Local backend unavailable; avoids repeating previously verified state-mutating flows. |
